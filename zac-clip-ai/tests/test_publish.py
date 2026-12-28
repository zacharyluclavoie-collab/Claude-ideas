import hashlib
import time
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient
from helpers import account, app_keys, clip, permission
from zacclip import config, db, platforms, publisher, security, server


def due():
    db.run("UPDATE posts SET next_try=0")
    publisher.tick()


def post(platform, mode="direct", acc=None, cid=None, **kw):
    kw.setdefault("privacy", {"tiktok": "SELF_ONLY"}.get(platform))
    pid = publisher.create(cid or clip(), platform, acc or account(platform), mode, title="Castle boom", description="Look", hashtags=["gaming"], approve=True, **kw)
    return pid


st = lambda pid: db.get("posts", pid)


@pytest.mark.parametrize("name,sim_key,param", [("youtube", "yt", "code_challenge"), ("tiktok", "tt", "code_challenge"), ("instagram", None, None)])
def test_oauth_sign_in(sim, name, sim_key, param):
    c = TestClient(server.app, follow_redirects=False)
    assert c.post("/api/setup", json={"password": "long-enough"}).status_code == 200
    assert c.post(f"/api/platforms/{name}/connect").status_code == 400          # no keys yet
    c.put(f"/api/platforms/{name}/app", json={"client_id": "my-id", "client_secret": "very-secret"})
    q = {k: v[0] for k, v in parse_qs(urlparse(c.post(f"/api/platforms/{name}/connect").json()["url"]).query).items()}
    if sim_key:
        sim.challenge[sim_key] = q[param]
    bad = c.get(f"/oauth/{name}/callback?state=forged&code=x")
    assert "expired" in bad.headers["location"] and not db.rows("SELECT * FROM accounts")
    r = c.get(f"/oauth/{name}/callback?state={q['state']}&code=x")
    assert "ok=Connected" in r.headers["location"], r.headers["location"]
    assert "expired" in c.get(f"/oauth/{name}/callback?state={q['state']}&code=x").headers["location"]      # single use
    a = db.one("SELECT * FROM accounts")
    raw = (config.DATA / "zacclip.db").read_bytes() + (config.DATA / "zacclip.db-wal").read_bytes()
    assert a["status"] == "connected" and b"very-secret" not in raw
    tok = security.unseal(a["token_enc"])["access_token"]
    assert tok not in a["token_enc"] and tok not in c.get("/api/accounts").text and "very-secret" not in c.get("/api/settings").text


def test_youtube_upload_is_byte_exact(sim):
    cid = clip(size=20_000_000)
    pid = post("youtube", cid=cid)
    due()
    p = st(pid)
    v = sim.videos[p["remote_id"]]
    want = hashlib.sha256((config.DATA / db.get("clips", cid)["render"]["file"]).read_bytes()).hexdigest()
    assert p["status"] == "published" and v["sha"] == want and p["remote_url"].endswith("/shorts/vid1")
    due()
    assert len(sim.videos) == 1


@pytest.mark.parametrize("fault", ["before", "after", 503])
def test_youtube_connection_lost_mid_upload_resumes_once(sim, fault):
    pid = post("youtube", cid=clip(size=20_000_000))
    sim.fail = [("PUT /yt/session", fault)]
    due()
    assert st(pid)["status"] == "scheduled" and "Trying again" in st(pid)["error"]
    due()
    assert st(pid)["status"] == "published" and len(sim.videos) == 1 and len(sim.sessions) == 1


def test_youtube_final_reply_lost_does_not_post_twice(sim):
    pid = post("youtube")               # one chunk, so the lost reply is the confirmation itself
    sim.fail = [("PUT /yt/session", "after")]
    due()
    assert len(sim.videos) == 1 and st(pid)["status"] == "scheduled"
    due()
    assert st(pid)["status"] == "published" and len(sim.videos) == 1


def test_youtube_lost_session_after_full_upload_asks_a_person(sim):
    pid = post("youtube")
    sim.fail = [("PUT /yt/session", "after")]
    due()
    sim.sessions.clear()
    due()
    assert st(pid)["status"] == "check" and len(sim.videos) == 1


def test_server_restart_mid_upload_recovers(sim):
    pid = post("youtube", cid=clip(size=20_000_000))
    sim.fail = [("PUT /yt/session", "before")]
    due()
    db.update("posts", pid, status="publishing")        # what a power cut leaves behind
    publisher.recover()
    due()
    assert st(pid)["status"] == "published" and len(sim.sessions) == 1


def test_audit_lock_is_reported(sim):
    sim.privacy_override = "private"
    pid = post("youtube")
    due()
    assert st(pid)["privacy"] == "private" and "audit" in st(pid)["error"]


def test_expired_token_refreshes_and_revoked_asks_to_reconnect(sim):
    app_keys("youtube")
    a = account(expires=-10)
    old = db.get("accounts", a)["token_enc"]
    pid = post("youtube", acc=a)
    due()
    assert st(pid)["status"] == "published" and db.get("accounts", a)["token_enc"] != old
    db.update("accounts", a, expires_at=0, token_enc=security.seal({"access_token": "yt0", "refresh_token": "revoked"}))
    p2 = post("youtube", acc=a, cid=clip(phash="a5" * 32, text="a totally different set of spoken things here"))
    due()
    assert st(p2)["status"] == "failed" and "Reconnect" in st(p2)["error"] and db.get("accounts", a)["status"] == "reconnect"


def test_gives_up_after_repeated_failures(sim):
    pid = post("youtube")
    sim.fail = [("POST /yt/upload", 503)] * 20
    for _ in range(9):
        due()
    assert st(pid)["status"] == "failed" and not sim.videos


def test_tiktok_draft_goes_to_inbox(sim):
    pid = post("tiktok", "draft")
    due()
    due()
    assert st(pid)["status"] == "inbox" and len(sim.inbox) == 1


def test_tiktok_big_file_uses_valid_chunks(sim):
    cid = clip(size=70 << 20)
    pid = post("tiktok", "draft", cid=cid)
    due()
    due()
    assert st(pid)["status"] == "inbox"
    assert sim.inbox[0]["data"] == (config.DATA / db.get("clips", cid)["render"]["file"]).read_bytes()


def test_tiktok_direct_rules(sim):
    with pytest.raises(ValueError, match="who can see"):
        publisher.create(clip(), "tiktok", account("tiktok"), "direct", approve=True)
    db.run("DELETE FROM accounts")
    pid = post("tiktok", privacy="PUBLIC_TO_EVERYONE")
    due()
    assert st(pid)["status"] == "failed" and "audit" in st(pid)["error"] and not sim.posts
    db.run("DELETE FROM accounts")
    pid = post("tiktok", privacy="SELF_ONLY", cid=clip(phash="a5" * 32, text="other words entirely in this one"))
    due()
    due()
    assert st(pid)["status"] == "published" and sim.posts[0]["info"]["title"] == "Look #gaming"


def test_tiktok_lost_confirmation_does_not_post_twice(sim, monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    pid = post("tiktok")
    sim.fail = [("PUT /tt/put", "after")] + [("PUT /tt/put", "before")] * 3
    due()
    assert st(pid)["status"] == "scheduled"
    due()
    due()
    assert st(pid)["status"] == "published" and len(sim.posts) == 1


def test_instagram_reel(sim):
    pid = post("instagram")
    for _ in range(5):
        due()
    p = st(pid)
    assert p["status"] == "published" and p["remote_url"].startswith("https://www.instagram.com") and len(sim.posts) == 1
    assert sim.posts[0]["caption"] == "Look\n\n#gaming"


def test_instagram_lost_publish_reply_is_settled_without_reposting(sim):
    pid = post("instagram")
    sim.fail = [("POST .*media_publish", "after")]
    for _ in range(6):
        due()
    assert st(pid)["status"] == "published" and len(sim.posts) == 1


def test_duplicates_are_refused(sim):
    a, cid = account(), clip()
    post("youtube", acc=a, cid=cid)
    for other, why in ((cid, "already"), (clip(text="completely unrelated speech over here", phash="0f" * 31 + "0e"), "picture"), (clip(phash="a5" * 32), "words")):
        with pytest.raises(publisher.Duplicate, match=why):
            publisher.create(other, "youtube", a, "direct")
    assert publisher.create(cid, "youtube", a, "direct", force=True)
    assert publisher.create(cid, "youtube", account("youtube") if False else None, "manual")       # a different destination is fine


def test_drafts_and_future_posts_wait(sim):
    pid = publisher.create(clip(), "youtube", account(), "direct")
    due()
    assert st(pid)["status"] == "draft"
    db.update("posts", pid, status="scheduled", scheduled_at=time.time() + 60)
    due()
    assert st(pid)["status"] == "scheduled" and not sim.videos


@pytest.mark.parametrize("change", [{"revoked_at": 1}, {"valid_until": 1}])
def test_permission_ending_blocks_a_planned_post(sim, change):
    perm = permission()
    pid = post("youtube", cid=clip(perm))
    db.update("permissions", perm, **change)
    due()
    assert st(pid)["status"] == "failed" and not sim.videos
    with pytest.raises(ValueError):
        publisher.create(clip(perm), "youtube", None, "manual")


def test_manual_flow_and_metrics(sim):
    c = TestClient(server.app)
    c.post("/api/setup", json={"password": "long-enough"})
    pid = publisher.create(clip(), "tiktok", None, "manual", approve=True)
    due()
    assert st(pid)["status"] == "manual"
    assert c.post(f"/api/posts/{pid}/posted", json={"url": "https://www.tiktok.com/@zac/video/1"}).status_code == 200
    assert c.post(f"/api/posts/{pid}/metrics", json={"views": 100, "likes": 5}).status_code == 200
    assert c.get("/api/analytics?days=30").json()["totals"]["views"] == 100


@pytest.mark.parametrize("name,views,retention", [("youtube", 5000, .825), ("tiktok", 9000, None), ("instagram", 2000, .45)])
def test_statistics_are_collected(sim, name, views, retention):
    sim.audited = True
    pid = post(name, privacy={"tiktok": "PUBLIC_TO_EVERYONE"}.get(name))
    for _ in range(5):
        due()
    db.run("UPDATE accounts SET meta=?", '{"ext_id":"17"}')
    assert publisher.collect(force=True) == 1
    m = db.one("SELECT * FROM metrics WHERE post_id=?", pid)
    assert m["views"] == views and m["retention"] == (pytest.approx(retention) if retention else None)
    assert db.val("SELECT followers FROM account_metrics") > 0


def test_unexpected_bug_never_blindly_reposts(sim, monkeypatch):
    monkeypatch.setattr(platforms.get("youtube"), "publish", lambda *a: 1 / 0)
    pid = post("youtube")
    due()
    due()
    assert st(pid)["status"] == "check"
