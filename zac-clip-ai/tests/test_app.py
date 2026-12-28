import io
import json
import math
import time
import zipfile

import pytest
from fastapi.testclient import TestClient
from helpers import account, clip, permission, words
from zacclip import captions, config, db, flow, jobs, monitor, netguard, platforms, publisher, recommend, security, server, sources, text
from zacclip.tasks import discover, render, write


@pytest.fixture
def web():
    server.INSTANCE = "instance-secret"
    server._tries.clear()
    c = TestClient(server.app)
    assert c.post("/api/setup", json={"password": "long-enough"}).status_code == 200
    return c


# ---------- security ----------
def test_every_api_needs_sign_in(web):
    anon = TestClient(server.app)
    n = 0
    for r in [*server.app.routes, *server.api.routes, *server.W.routes]:
        path = getattr(r, "path", "")
        if path.startswith("/api/") and path not in ("/api/session", "/api/setup", "/api/login", "/api/logout", "/api/worker/hello", "/api/worker/register"):
            for m in r.methods - {"HEAD", "OPTIONS"}:
                url = path.replace("{rel:path}", "x")
                url = "".join(p if not p.startswith("{") else "x" for p in __import__("re").split(r"(\{[^}]+\})", url))
                assert anon.request(m, url).status_code in (401, 403), (m, path)
                n += 1
    assert n > 40
    assert anon.get("/media/projects/x/source.mp4").status_code == 401
    assert anon.post("/api/setup", json={"password": "take-it-over"}).status_code == 409


def test_password_rate_limit_and_change(web):
    c = TestClient(server.app)
    codes = [c.post("/api/login", json={"password": "wrong-one"}).status_code for _ in range(9)]
    assert codes[:8] == [401] * 8 and codes[8] == 429
    assert c.post("/api/login", json={"password": "long-enough"}).status_code == 429
    assert "long-enough" not in json.dumps(db.setting("admin"))


def test_cross_site_and_foreign_host_blocked(web):
    assert web.post("/api/permissions", json={}, headers={"origin": "https://evil.example"}).status_code == 403
    assert web.get("/api/session", headers={"host": "evil.example.com"}).status_code == 421
    assert web.get("/api/session", headers={"host": "192.168.1.20:8420"}).status_code == 200


@pytest.mark.parametrize("path", ["../zacclip.db", "zacclip.db", ".instance", "secret.key", "projects/../secret.key", "%2e%2e/%2e%2e/etc/passwd", "/etc/passwd"])
def test_files_outside_media_are_never_served(web, path):
    security.fernet()
    assert web.get("/media/" + path).status_code in (401, 404)


def test_worker_needs_approval_and_can_only_write_its_own_job(web):
    c = TestClient(server.app, headers={"x-device": "a" * 12, "x-secret": "s" * 30})
    reg = {"name": "Ally", "secret": "s" * 30, "boot_id": "1", "version": "1", "role": "light", "capabilities": ["media", "vision"], "hardware": {}}
    assert c.post("/api/worker/register", json=reg).json() == {"status": "pending", "shared": False}
    assert c.post("/api/worker/claim", json={}).status_code == 403
    assert c.post("/api/worker/register", json={**reg, "secret": "x" * 30}).status_code == 401      # nobody can take over a known id
    web.post(f"/api/workers/{'a' * 12}/approve")
    db.update("devices", "a" * 12, role="auto")
    cid = clip()
    pid = db.get("clips", cid)["project_id"]
    jobs.enqueue("render", project_id=pid, clip_id=cid)
    j = jobs.claim(db.get("devices", "a" * 12))
    put = lambda p: c.put(f"/api/worker/files/{p}?job={j['id']}", content=b"x").status_code
    assert put(f"projects/{pid}/clips/z.mp4") == 200
    assert put("projects/other/z.mp4") == 403 and put(f"projects/{pid}/evil.py") == 403 and put(f"projects/{pid}/../../x.mp4") in (403, 404, 405)
    web.post(f"/api/workers/{'a' * 12}/revoke")
    assert c.post("/api/worker/claim", json={}).status_code == 403


def test_local_network_links_are_blocked(monkeypatch):
    monkeypatch.setattr(config, "ALLOW_PRIVATE_URLS", False)
    for u in ("http://127.0.0.1/a.mp4", "http://[::1]/a.mp4", "http://169.254.169.254/x.mp4", "http://10.0.0.1/a.mp4", "file:///etc/passwd"):
        with pytest.raises(ValueError):
            netguard.check(u)


# ---------- permissions and sources ----------
def test_no_import_without_permission(web):
    r = web.post("/api/projects", json={"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "permission_id": "nope"})
    assert r.status_code == 400 and not db.rows("SELECT * FROM projects")
    assert web.post("/api/permissions", json={"holder": "Zac", "kind": "own", "confirm": False}).status_code == 400
    assert web.post("/api/permissions", json={"holder": "Sam", "kind": "written", "confirm": True}).status_code == 400
    p = web.post("/api/permissions", json={"holder": "Zac", "kind": "own", "confirm": True}).json()["id"]
    a = web.post("/api/projects", json={"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "permission_id": p})
    b = web.post("/api/projects", json={"url": "https://youtu.be/dQw4w9WgXcQ?t=5", "permission_id": p})
    assert a.status_code == 200 and b.status_code == 409 and b.json()["project_id"] == a.json()["id"]


@pytest.mark.parametrize("url,plat", [("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "youtube"), ("https://youtube.com/live/dQw4w9WgXcQ", "youtube"),
                                      ("https://www.twitch.tv/videos/123456789", "twitch"), ("https://kick.com/zac/videos/0f3a5c1e-1111-2222-3333-444455556666", "kick"),
                                      ("https://cdn.example.com/a/stream.mp4?x=1", "direct")])
def test_links_are_recognised(url, plat):
    assert sources.identify(url)[0] == plat


def test_revoking_stops_everything(web):
    perm = permission()
    pid = publisher.create(clip(perm), "youtube", None, "manual", approve=True, scheduled_at=time.time() + 999)
    db.insert("creators", id="c", name="Sam", kind="folder", url="/x", permission_id=perm, monitor=1, created=0)
    assert web.post(f"/api/permissions/{perm}/revoke").json()["cancelled"] == 1
    assert db.get("posts", pid)["status"] == "cancelled" and not db.get("creators", "c")["monitor"]


def test_folder_watch(tmp_path):
    import os
    old, new = tmp_path / "old.mp4", tmp_path / "new.mp4"
    old.write_bytes(b"1" * 100)
    os.utime(old, (1, 1))
    db.insert("creators", id="c", name="OBS", kind="folder", url=str(tmp_path), permission_id=permission(), monitor=1, created=0)
    run = lambda: monitor.check(db.get("creators", "c"))
    assert run() == 0 and not db.rows("SELECT * FROM projects")         # existing files are listed, not processed
    new.write_bytes(b"2" * 100)
    assert run() == 0                                                    # still being recorded
    os.utime(new, (time.time() - 60,) * 2)
    assert run() == 1 and run() == 0
    assert db.val("SELECT COUNT(*) FROM jobs WHERE type='import'") == 1


def test_auto_posting_respects_approval():
    a = account("youtube")
    perm = permission()
    for need, want in ((True, "draft"), (False, "scheduled")):
        db.set_setting("publishing", {**db.setting("publishing"), "require_approval": need})
        cid = clip(perm, phash=("0f" if need else "a5") * 32, text="one set of words" if need else "another bunch of different sentences entirely")
        c = db.get("clips", cid)
        db.update("projects", c["project_id"], options={"auto": {"account_ids": [a], "publish": True}})
        jid = jobs.enqueue("render", project_id=c["project_id"], clip_id=cid)
        db.update("jobs", jid, status="running", device_id="d")
        db.update("clips", cid, status="queued", render={})
        flow.complete(db.get("jobs", jid), {**c["render"], "frames": []})
        p = db.one("SELECT * FROM posts WHERE clip_id=?", cid)
        assert p and p["status"] == want, (need, p and p["status"])


# ---------- editor API ----------
def test_clip_edit_values_are_checked(web):
    cid = clip()
    db.update("projects", db.get("clips", cid)["project_id"], duration=60)
    r = web.patch(f"/api/clips/{cid}", json={"edit": {"layout": "<script>", "fps": 60, "caption": {"preset": "zzz", "size": 99, "highlight": "red"}, "evil": 1}})
    e = db.get("clips", cid)["edit"]
    assert r.status_code == 200 and e["layout"] == "auto" and e["fps"] == 60 and e["caption"]["preset"] == "pop" and e["caption"]["size"] == 1.6 and "evil" not in e
    assert web.patch(f"/api/clips/{cid}", json={"start": 0, "end": 300}).status_code == 400
    assert web.patch(f"/api/clips/{cid}", json={"start": 30, "end": 20}).status_code == 400


def test_package_download(web):
    cid = clip()
    z = zipfile.ZipFile(io.BytesIO(web.get(f"/api/clips/{cid}/package.zip").content))
    assert any(n.endswith(".mp4") for n in z.namelist()) and any(n.endswith(".srt") for n in z.namelist())


def test_dead_links_404(web):
    for u in ("/api/clips/none", "/api/projects/none", "/media/projects/none.mp4", "/api/clips/none/video"):
        assert web.get(u).status_code == 404


# ---------- language and timeline ----------
def test_sentences_and_lost_words():
    w = words("This made me a profit. was the best lesson I ever learned. Then we left.")
    assert [text.join(w[a:b]) for a, b in text.sentences(w)] == ["This made me a profit. was the best lesson I ever learned.", "Then we left."]


def test_topics_skip_filler_words():
    k = text.keywords("nobody tells you the secret to beating this boss nobody tells you about the castle boss")
    assert k[0] == "boss" and "nobody" not in k and "tells" not in k


def test_same_moment_cut_twice_is_one_clip():
    short = "Oh my god no way the whole castle exploded and the boss is gone"
    long = short + ". Let me drink some water before I explain how the hidden lever under the bridge opens every single door in this dungeon"
    assert text.repeats(short, long) and not text.repeats(short, "My first business failed because customers never understood what the product did")


def test_srt():
    s = captions.srt(words("one two three four five six seven eight"))
    assert s.startswith("1\n00:00:00,000 --> ") and "2\n" in s


def test_silence_removal_keeps_every_word():
    import numpy as np
    rate = 16000
    ws = words("hello there friend", 1) + words("much later words", 6) + words("final bit", 11)
    a = np.random.default_rng(0).normal(0, .0005, rate * 14).astype("float32")
    for w in ws:
        a[int(w["s"] * rate):int(w["e"] * rate)] += np.sin(np.arange(int(w["e"] * rate) - int(w["s"] * rate)) * .2).astype("float32") * .3
    keep = render.keep_ranges(ws, .5, 12.5, a[int(.5 * rate):int(12.5 * rate), None], rate, config.merge(config.DEFAULT_EDIT, {}))
    keep = [(a + .5, b + .5) for a, b in keep]
    total = sum(r[1] - r[0] for r in keep)
    assert total < 7
    for w in ws:
        assert any(r[0] <= w["s"] + .02 and r[1] >= w["e"] - .02 for r in keep), w


def test_copy_without_a_language_model():
    ctx = type("C", (), {"llm": None, "progress": lambda *a, **k: None})()
    out = write.run(ctx, {"words": words("Nobody expected the castle to explode. I finally beat the hardest boss! What just happened? The castle is gone."), "category": "surprise",
                         "creator": "Zac", "source_title": "Friday stream", "background": {}})
    assert len(out["titles"]) >= 4 and len(out["hooks"]) >= 3 and set(out["descriptions"]) == {"tiktok", "youtube", "instagram"} and all(len(t) <= 100 for t in out["titles"])


def test_copy_with_ollama(monkeypatch):
    """A stand-in for Ollama's HTTP API: answers, then answers with rubbish, then disappears."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from zacclip import llm
    good = {"titles": ["Castle goes boom"], "hooks": ["Watch the castle"], "tiktok": "a", "youtube": "b", "instagram": "c", "tags": ["#castle"],
            "thumbnails": [{"text": "BOOM", "why": "short"}]}
    reply = [json.dumps(good)]

    class O(BaseHTTPRequestHandler):
        log_message = lambda *a: None

        def do(self):
            self.rfile.read(int(self.headers.get("content-length") or 0))
            b = json.dumps({"models": [{"name": "llama3.2:3b"}, {"name": "qwen3:8b"}]} if self.path == "/api/tags" else {"message": {"content": reply[0]}}).encode()
            self.send_response(200)
            self.send_header("content-length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)
        do_GET = do_POST = do
    s = HTTPServer(("127.0.0.1", 0), O)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    m = llm.Ollama(url=f"http://127.0.0.1:{s.server_port}")
    assert m.model == "qwen3:8b" and m.json("s", "u")["titles"] == good["titles"]
    ctx = type("C", (), {"llm": m, "progress": lambda *a, **k: None, "check": lambda *a: None})()
    p = {"words": words("The castle exploded. I cannot believe it worked."), "category": "surprise", "creator": "", "source_title": "S", "background": {}}
    out = write.run(ctx, p)
    assert "Castle goes boom" in out["titles"] and out["engine"] == "qwen3:8b"
    reply[0] = "not json at all"
    assert write.run(ctx, p)["engine"] == "transcript"
    s.shutdown()
    s.server_close()
    assert len(write.run(ctx, p)["titles"]) >= 3


# ---------- learning ----------
def seed(n=16, win="funny"):
    a, now = db.val("SELECT id FROM accounts") or account("youtube"), time.time()
    for i in range(n):
        good = i % 2 == 0
        pid = db.insert("posts", id=db.uid(), account_id=a, platform="youtube", status="published", mode="direct", title=f"t{i}", created=now, scheduled_at=now, published_at=now - 86400 * (3 + i % 5),
                        features={"category": win if good else "story", "caption": "comic" if good else "pop", "layout": "split", "seconds": 18 if good else 50, "hour": 18 if good else 9, "weekday": i % 7,
                                  "scores": {"hook": 85 if good else 50, "pacing": 60}})
        db.insert("metrics", post_id=pid, ts=now, source="api", views=8000 if good else 700, likes=600 if good else 20, comments=5, shares=30 if good else 0, retention=.8 if good else .4)
    return a


def test_recommendations_use_real_results():
    assert not recommend.advice()["ready"] and recommend.learned() == {}
    a = seed()
    v = {i["trait"]: i["value"] for i in recommend.advice(a)["items"]}
    L = recommend.learned()
    assert v["category"] == "funny" and v["hour"] == "18" and v["length"] == "under 20 s"
    assert L["caption"] == "comic" and L["weights"]["hook"] > 1.1 and L["categories"]["funny"] > 0 > L["categories"]["story"]
    assert recommend.best_slots(a) == ["18:00"]
    t = publisher.local_time(publisher.next_slot(a, "youtube"))
    assert (t.hour, t.minute) == (18, 0)
    assert recommend.advice("another account")["posts"] == 0
    db.set_setting("publishing", {**db.setting("publishing"), "learn": False})
    assert recommend.learned() == {}


def test_little_data_gives_small_opinions():
    seed(6)
    few = max(x["lift"] for x in recommend.lifts(recommend.outcomes())["category"].values())
    seed(40)
    many = max(x["lift"] for x in recommend.lifts(recommend.outcomes())["category"].values())
    assert few < many


def test_slots_keep_their_distance():
    now = time.time()
    t = publisher.next_slot(None, "youtube")
    cid = clip()
    publisher.create(cid, "youtube", None, "manual", scheduled_at=t, approve=True)
    assert publisher.next_slot(None, "youtube") - t >= 90 * 60 and t > now


def test_score_is_explained():
    n = 40
    sig = {"rms": [-20] * n, "motion": [.4] * n, "tags": {k: [0] * n for k in ("laugh", "cheer", "scream", "gasp", "action", "music", "speech")}, "cuts": [], "faces": [[i, [[.4, .2, .2, .3]]] for i in range(n)],
           "luma": [120] * n, "sharp": [200] * n, "face_rate": 1, "kind": "talking", "facecam": None}
    ws = words("Nobody expected this castle to explode. I finally beat the boss! That was insane. What just happened here?", 1, .4)
    s = text.sentences(ws)
    S = discover.signals(sig, ws, s, n, None)
    c = discover.score(S, ws, s, sig, {"width": 1920, "height": 1080, "fps": 30}, 0, 10)
    assert 0 <= c["score"] <= 100 and len(c["scores"]) == 8 and c["reasons"] and all(math.isfinite(v) for v in c["scores"].values())


def test_platform_errors_have_types():
    assert issubclass(platforms.Uncertain, RuntimeError) and set(platforms.NAMES) == {"youtube", "tiktok", "instagram"}


def test_invented_numbers_from_the_language_model_are_dropped():
    from types import SimpleNamespace
    from zacclip.tasks import write
    said = "One customer ordered 10,000 units after I slept in my car for eleven months and lost $1.5 million"
    words = [{"w": w, "s": i * .3, "e": i * .3 + .2} for i, w in enumerate(said.split())]
    reply = {"titles": ["10,00: The customer that changed everything", "One customer, 10k units", "11 months in a car", "I made 50,000 sales"],
             "hooks": ["Quit in 90 days", "He ordered 10,000 units"], "tiktok": "Sold 77 units", "youtube": "10000 units sold, $1.5m lost", "instagram": "No figures here",
             "tags": ["business"], "thumbnails": [{"text": "99 days", "why": ""}]}
    ctx = SimpleNamespace(llm=SimpleNamespace(json=lambda *a: reply, model="stub"), progress=lambda *a: None)
    out = write.run(ctx, {"words": words, "category": "story", "source_title": "Pod", "creator": ""})
    assert out["engine"] == "stub"
    assert out["titles"] == ["One customer, 10k units", "11 months in a car"] and out["hooks"] == ["He ordered 10,000 units"]
    assert "77" not in out["descriptions"]["tiktok"] and out["descriptions"]["youtube"].startswith("10000 units")
    assert out["thumbnails"] and all("99" not in x["text"] for x in out["thumbnails"])


def test_plain_caption_has_no_doubled_punctuation():
    from zacclip.tasks import write
    t = "What just happened? The whole castle exploded and nobody was ready."
    out = write.compose({"words": [{"w": w, "s": i * .3, "e": i * .3 + .2} for i, w in enumerate(t.split())], "category": "surprise", "source_title": "S", "creator": ""})
    assert "?." not in out["tiktok"] and "!." not in out["tiktok"]
