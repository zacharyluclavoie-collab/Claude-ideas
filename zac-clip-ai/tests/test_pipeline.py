"""Whole-system tests with real processes, real speech recognition and real video. Run: python -m pytest -m slow"""
import os
import pathlib
import signal
import socket
import subprocess
import sys
import time

import httpx
import psutil
import pytest

pytestmark = pytest.mark.slow
ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS = os.environ.get("ZACCLIP_MODELS", str(ROOT / "worker-data" / "models"))


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Stack:
    def __init__(self, tmp):
        self.tmp, self.port, self.procs = tmp, free_port(), []
        self.beacon = free_port()
        self.web = httpx.Client(base_url=f"http://localhost:{self.port}", timeout=60, trust_env=False)

    def run(self, *args, worker="w", **env):
        e = {**os.environ, "PYTHONPATH": str(ROOT), "ZACCLIP_DATA": str(self.tmp / "data"), "ZACCLIP_WORKER_DATA": str(self.tmp / worker), "ZACCLIP_MODELS": MODELS,
             "ZACCLIP_PORT": str(self.port), "ZACCLIP_BEACON_PORT": str(self.beacon), "ZACCLIP_LEASE": "12", "ZACCLIP_HEARTBEAT": "2", "ZACCLIP_KEYRING": "0", **env}
        p = subprocess.Popen([sys.executable, "-m", "zacclip", *args], env=e, stdout=open(self.tmp / f"{worker}-{args[0]}.log", "a"), stderr=subprocess.STDOUT)
        self.procs.append(p)
        return p

    def ready(self):
        self.wait(lambda: self.up(), 40)
        assert self.web.post("/api/setup", json={"password": "long-enough"}).status_code == 200

    def up(self):
        try:
            return self.web.get("/healthz").status_code == 200
        except httpx.HTTPError:
            return False

    def get(self, u):
        for _ in range(60):
            try:
                r = self.web.get("/api" + u)
                r.raise_for_status()
                return r.json()
            except httpx.TransportError:
                time.sleep(.5)
        raise AssertionError("server did not come back")

    def wait(self, fn, seconds):
        end = time.time() + seconds
        while time.time() < end:
            if v := fn():
                return v
            time.sleep(.4)
        raise AssertionError("timed out\n" + "\n".join(f"== {f.name}\n{f.read_text()[-1500:]}" for f in self.tmp.glob("*.log")))

    def upload(self, file):
        p = self.web.post("/api/permissions", json={"holder": "Test", "kind": "own", "confirm": True}).json()["id"]
        r = self.web.put("/api/uploads", params={"name": "Boss fight.mp4", "permission_id": p, "options": '{"discovery":{"min_score":1,"max_clips":2,"min_len":15,"max_len":20}}'}, content=file.read_bytes())
        assert r.status_code == 200, r.text
        return r.json()["id"]

    def finished(self, pid):
        def f():
            p = self.get("/projects/" + pid)
            assert p["status"] != "failed", p["error"]
            return p if p["status"] == "ready" else None
        return self.wait(f, 240)

    def check_clips(self, p):
        assert p["clips"] and all(c["status"] == "ready" for c in p["clips"]), p["clips"]
        for c in p["clips"]:
            o = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,duration,r_frame_rate,pix_fmt", "-of", "json", str(self.tmp / "data" / c["file"])],
                               capture_output=True, text=True, check=True)
            s = {x["codec_type"]: x for x in __import__("json").loads(o.stdout)["streams"]}
            assert (s["video"]["width"], s["video"]["height"], s["video"]["pix_fmt"]) == (1080, 1920, "yuv420p")
            assert abs(float(s["video"]["duration"]) - float(s["audio"]["duration"])) < .1

    def close(self):
        for p in self.procs:
            try:
                kids = psutil.Process(p.pid).children(recursive=True)
            except psutil.NoSuchProcess:
                kids = []
            p.send_signal(signal.SIGTERM) if p.poll() is None else None
            try:
                p.wait(10)
            except subprocess.TimeoutExpired:
                p.kill()
            for k in kids:
                if k.is_running():
                    k.kill()


@pytest.fixture
def stack(tmp_path):
    s = Stack(tmp_path)
    yield s
    s.close()


@pytest.fixture(scope="module")
def video(tmp_path_factory):
    out = tmp_path_factory.mktemp("v") / "in.mp4"
    speech = ROOT / "tests" / "speech.ogg"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=36", "-i", str(speech),
                    "-filter_complex", "[1:a]aresample=48000[a]", "-map", "0:v", "-map", "[a]", "-t", "36", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", str(out)], check=True)
    return out


def child(p, name):
    return next(c for c in psutil.Process(p.pid).children(recursive=True) if name in c.cmdline() and "--child" in c.cmdline())


def test_worker_crash_and_server_kill_recover(stack, video):
    main = stack.run("start", ZACCLIP_TEST_CRASH="transcribe")
    stack.ready()
    pid = stack.upload(video)
    stack.wait(lambda: any(j["recoveries"] for j in stack.get("/projects/" + pid)["jobs"]), 120)       # the worker died and came back
    stack.wait(lambda: any(j["type"] == "render" and j["status"] == "running" for j in stack.get("/projects/" + pid)["jobs"]), 120)
    child(main, "server").kill()                 # power cut on the server while a clip is being edited
    time.sleep(1)
    p = stack.finished(pid)
    stack.check_clips(p)
    child(main, "worker").kill()                 # and one more on the worker, during a second edit
    cid = p["clips"][0]["id"]
    assert stack.web.patch(f"/api/clips/{cid}", json={"edit": {"caption": {"preset": "box"}}, "render": True}).status_code == 200
    stack.wait(lambda: stack.get("/clips/" + cid)["status"] == "ready", 120)
    jobs = stack.get("/projects/" + pid)["jobs"]
    assert not [j for j in jobs if j["status"] == "failed"]
    kinds = [(j["type"], j["clip_id"]) for j in jobs if j["type"] != "render"]
    assert len(kinds) == len(set(kinds))         # recovery resumed work, it did not duplicate it


def test_two_computers_over_the_network(stack, video):
    stack.run("server")
    stack.ready()
    stack.run("worker", "--role", "heavy", worker="omen", ZACCLIP_FILES_OVER_NETWORK="1")        # no address given: found by broadcast
    stack.run("worker", "--role", "light", "--server", f"http://127.0.0.1:{stack.port}", worker="ally", ZACCLIP_FILES_OVER_NETWORK="1")
    ds = stack.wait(lambda: (d := stack.get("/workers")["devices"]) and len(d) == 2 and d, 120)
    assert all(d["status"] == "pending" for d in ds)
    pid = stack.upload(video)
    time.sleep(3)
    assert all(j["status"] == "queued" for j in stack.get("/projects/" + pid)["jobs"])            # nothing runs before approval
    for d in ds:
        assert stack.web.post(f"/api/workers/{d['id']}/approve").status_code == 200
    p = stack.finished(pid)
    stack.check_clips(p)
    role = {d["id"]: d["role"] for d in stack.get("/workers")["devices"]}
    by = {}
    for j in p["jobs"]:
        by.setdefault(j["type"], set()).add(role[j["device_id"]])
    assert by["render"] == by["transcribe"] == by["analyze"] == {"heavy"} and by["discover"] == by["write"] == {"light"}, by
    assert not list((stack.tmp / "data").rglob("*.part"))
