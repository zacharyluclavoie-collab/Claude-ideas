"""Distributed worker: finds the server, registers, then runs jobs with heartbeats, checkpoints and clean cancellation."""
import argparse
import contextlib
import json
import os
import pathlib
import secrets
import shutil
import socket
import sys
import tempfile
import threading
import time
import traceback
import uuid

import httpx

from . import __version__, config, discovery, hardware, llm, tasks


class Cancelled(Exception):
    pass


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def identity():
    f = config.WORKER_DATA / "device.json"
    if f.exists():
        return json.loads(f.read_text())
    d = {"id": uuid.uuid4().hex[:12], "secret": secrets.token_urlsafe(32), "name": socket.gethostname()}
    f.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as h:
        h.write(json.dumps(d))
    return d


class Ctx:
    """What a task may touch: progress, checkpoints and files. Files are read in place when the worker shares the
    server's disk, and moved over HTTP when it does not."""

    def __init__(self, w, job):
        self.w, self.job = w, job
        self.ckpt = job.get("checkpoint")
        self.bench, self.encoder = w.bench, w.bench["encoder"] or "libx264"
        self._p, self._m, self._stop, self._tmp = 0.0, "Starting", threading.Event(), None
        self._llm = None
        self.root = w.shared or config.WORKER_DATA / "cache"
        self.t = threading.Thread(target=self._beat, daemon=True)
        self.t.start()

    def _beat(self):
        misses = 0
        while not self._stop.wait(config.HEARTBEAT):
            try:
                if not self._send({}):
                    self._stop.set()
                misses = 0
            except httpx.HTTPError:
                misses += 1             # server restarting: keep working, the result is delivered when it returns
                if misses * config.HEARTBEAT > 600:
                    self._stop.set()

    def _send(self, extra):
        r = self.w.http.post(f"/api/worker/jobs/{self.job['id']}/heartbeat", json={"progress": self._p, "message": self._m, **extra})
        r.raise_for_status()
        return r.json()["ok"]

    def progress(self, p=None, message=None):
        self._p, self._m = self._p if p is None else float(p), message or self._m

    def checkpoint(self, data, p=None, message=None):
        self.ckpt, self._m = data, message or self._m
        if p is not None:
            self._p = float(p)
        for i in range(5):
            try:
                if not self._send({"checkpoint": data}):
                    self._stop.set()
                break
            except httpx.HTTPError:
                time.sleep(1 + i)
        self.check()

    def cancelled(self):
        return self._stop.is_set()

    def check(self):
        if self._stop.is_set():
            raise Cancelled

    @property
    def llm(self):
        """Ollama client, or None when it is switched off or not installed on this device."""
        if self._llm is None:
            ai = self.job["payload"].get("ai") or {}
            try:
                self._llm = llm.Ollama(ai.get("ollama_model", "auto")) if ai.get("use_ollama", True) else False
            except llm.Unavailable:
                self._llm = False
        return self._llm or None

    def out(self, rel):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        return p

    def tmp(self):
        self._tmp = self._tmp or pathlib.Path(tempfile.mkdtemp(prefix="job-", dir=self.out("tmp/x").parent))
        return self._tmp

    def exists(self, rel):
        if (self.root / rel).exists():
            return True
        return False if self.w.shared else self.w.http.head("/api/worker/files/" + rel).status_code == 200

    def fetch(self, rel):
        p = self.root / rel
        if p.exists() or self.w.shared:
            if not p.exists():
                raise tasks.Permanent(f"The file {rel} is missing from the library")
            return p
        self.out(rel)
        part = p.with_name(p.name + f".{self.job['id']}.part")
        with self.w.http.stream("GET", "/api/worker/files/" + rel, timeout=120) as r:
            if r.status_code == 404:
                raise tasks.Permanent(f"The file {rel} is missing from the library")
            r.raise_for_status()
            with open(part, "wb") as f:
                for b in r.iter_bytes(1 << 20):
                    self.check()
                    f.write(b)
        part.replace(p)
        return p

    def commit(self, rel):
        """Make an output visible to the server."""
        if self.w.shared:
            return
        p = self.root / rel

        def body():
            with open(p, "rb") as f:
                while b := f.read(1 << 20):
                    yield b
        r = self.w.http.put("/api/worker/files/" + rel, params={"job": self.job["id"]}, content=body(), timeout=600)
        r.raise_for_status()

    def close(self):
        self._stop.set()
        if self._tmp:
            shutil.rmtree(self._tmp, ignore_errors=True)


class Worker:
    def __init__(self, server=None, slots=None, role=None):
        self.id = identity()
        self.server, self.role = server, role
        self.boot = uuid.uuid4().hex
        self.bench = hardware.benchmark(log=log)
        self.hw = self.bench["hardware"]
        self.slots = slots or (2 if self.hw["cores"] >= 6 and self.hw["ram_gb"] >= 24 else 1)
        self.shared, self.active, self.lock, self.stop = None, {}, threading.Lock(), threading.Event()
        self.http = None

    def register(self):
        """Blocks until this device is approved in the dashboard (a worker on the server's own machine is approved at once)."""
        told = False
        while not self.stop.is_set():
            url = self.server or discovery.find()
            if not url:
                log("Looking for a ZAC CLIP AI server on this network")
                self.stop.wait(3)
                continue
            self.http = httpx.Client(base_url=url, timeout=30, headers={"X-Device": self.id["id"], "X-Secret": self.id["secret"]},
                                     transport=httpx.HTTPTransport(retries=2), trust_env=False)
            try:
                proof = None
                info = self.http.get("/api/worker/hello").json()
                marker = pathlib.Path(info["data"]) / ".instance"
                if os.environ.get("ZACCLIP_FILES_OVER_NETWORK") != "1":
                    with contextlib.suppress(OSError):
                        proof = marker.read_text().strip()      # readable only on the server's own machine
                r = self.http.post("/api/worker/register", json={
                    "name": self.id["name"], "secret": self.id["secret"], "boot_id": self.boot, "version": __version__,
                    "role": self.role or hardware.suggest_role(self.hw), "capabilities": hardware.capabilities(self.bench), "hardware": {
                        **self.hw, "bench": {k: v for k, v in self.bench.items() if k not in ("sig", "hardware")}, "slots": self.slots}, "proof": proof})
                r.raise_for_status()
                d = r.json()
            except (httpx.HTTPError, ValueError, KeyError) as e:
                log(f"Server {url} not ready: {str(e)[:120]}")
                self.stop.wait(3)
                continue
            if d["status"] == "approved":
                self.shared = pathlib.Path(info["data"]) if d["shared"] else None
                log(f"Connected to {url} as {self.id['name']} ({'shared disk' if self.shared else 'files over network'}, {self.slots} slots)")
                return True
            if d["status"] == "revoked":
                log("This device was removed in the dashboard. Approve it there to use it again.")
                self.stop.wait(30)
            elif not told:
                log(f"Waiting for approval: open {url}, AI workers, and approve \"{self.id['name']}\"")
                told = True
            self.stop.wait(3)

    def _stats_loop(self):
        while not self.stop.wait(config.HEARTBEAT):
            try:
                r = self.http.post("/api/worker/stats", json={"stats": hardware.stats(), "boot_id": self.boot, "capabilities": hardware.capabilities(self.bench)})
                if r.status_code == 403:
                    log("Device no longer approved, stopping")
                    os._exit(3)
                d = r.json() if r.status_code == 200 else {}
                if d.get("command") == "benchmark" and not self.active:
                    (config.WORKER_DATA / "benchmark.json").unlink(missing_ok=True)
                    os._exit(4)         # the supervisor restarts us and the benchmark runs fresh
                if d.get("command") == "restart":
                    os._exit(4)
                self._trim()
            except (httpx.HTTPError, OSError, ValueError):
                pass

    def _trim(self, days=3, keep_gb=20):
        """Remote workers cache media; keep that bounded."""
        c = config.WORKER_DATA / "cache"
        if self.shared or self.active or not c.exists():
            return
        fs = sorted((f for f in c.rglob("*") if f.is_file()), key=lambda f: f.stat().st_mtime)
        size = sum(f.stat().st_size for f in fs)
        for f in fs:
            st = f.stat()
            if size > keep_gb << 30 or time.time() - st.st_mtime > days * 86400:
                size -= st.st_size
                f.unlink(missing_ok=True)

    def _deliver(self, path, body):
        """Results survive a server restart: keep trying for ten minutes, well past any lease."""
        for i in range(120):
            try:
                r = self.http.post(path, json=body, timeout=60)
                if r.status_code < 500:
                    return r
            except httpx.HTTPError:
                pass
            self.stop.wait(min(5, 1 + i))
        log("Could not deliver a result; the server will reassign the job")

    def run_job(self, job):
        ctx = Ctx(self, job)
        t = time.time()
        log(f"Job {job['id']} {job['type']}" + (" (resuming)" if ctx.ckpt else ""))
        try:
            if (kill := os.environ.get("ZACCLIP_TEST_CRASH")) and kill == job["type"] and not ctx.ckpt and job["attempts"] == 1:
                time.sleep(1)
                os._exit(9)     # used by the recovery tests to simulate a power cut
            res = tasks.load(job["type"]).run(ctx, job["payload"])
            ctx.check()
            self._deliver(f"/api/worker/jobs/{job['id']}/complete", {"result": res, "seconds": round(time.time() - t, 2)})
            log(f"Job {job['id']} {job['type']} done in {time.time() - t:.1f}s")
        except (Cancelled, InterruptedError):
            log(f"Job {job['id']} stopped")
        except Exception as e:
            traceback.print_exc()
            self._deliver(f"/api/worker/jobs/{job['id']}/fail", {"error": f"{type(e).__name__}: {e}" if not isinstance(e, tasks.Permanent) else str(e),
                                                                "permanent": isinstance(e, tasks.Permanent)})
        finally:
            ctx.close()

    def _slot(self, n):
        while not self.stop.is_set():
            job = None
            try:
                with self.lock:
                    r = self.http.post("/api/worker/claim", json={"busy": list(self.active.values())})
                    if r.status_code == 200 and (job := r.json()["job"]):
                        self.active[job["id"]] = job["type"]
            except (httpx.HTTPError, ValueError):
                self.stop.wait(3)
                continue
            if not job:
                self.stop.wait(1.0)
                continue
            try:
                self.run_job(job)
            finally:
                with self.lock:
                    self.active.pop(job["id"], None)

    def main(self):
        self.register()
        threading.Thread(target=self._stats_loop, daemon=True).start()
        ts = [threading.Thread(target=self._slot, args=(i,), daemon=True) for i in range(self.slots)]
        for t in ts:
            t.start()
        while any(t.is_alive() for t in ts):
            time.sleep(.5)


def main(argv=None):
    a = argparse.ArgumentParser("zacclip worker")
    a.add_argument("--server", help="http://address:8420 (found automatically when omitted)")
    a.add_argument("--slots", type=int)
    a.add_argument("--role", choices=("auto", "heavy", "light"))
    o = a.parse_args(argv)
    try:
        Worker(o.server and o.server.rstrip("/"), o.slots, o.role).main()
    except KeyboardInterrupt:
        sys.exit(0)
