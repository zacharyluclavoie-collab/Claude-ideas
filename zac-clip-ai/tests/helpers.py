import os
import time

from zacclip import config, db, security


def words(s, t0=0.0, step=.3):
    return [{"w": w, "s": round(t0 + i * step, 2), "e": round(t0 + i * step + .25, 2), "p": .95} for i, w in enumerate(s.split())]


def permission(**kw):
    return db.insert("permissions", id=db.uid(), holder="Zac", kind="own", created=time.time(), **kw)


def clip(perm=None, text="nobody expected the castle to explode like that", phash="0f" * 32, size=300_000, **kw):
    perm = perm or permission()
    pid = db.insert("projects", id=db.uid(), title="Stream", permission_id=perm, status="ready", created=time.time())
    rel = f"projects/{pid}/clips/a.mp4"
    f = config.DATA / rel
    f.parent.mkdir(parents=True)
    f.write_bytes(os.urandom(1 << 16) * (size // (1 << 16) + 1))
    with open(f, "r+b") as h:
        h.truncate(size)
    return db.insert("clips", **{**dict(id=db.uid(), project_id=pid, start=0, end=20, title="Castle", category="surprise", status="ready", score=80, scores={"hook": 80}, words=words(text),
                     content={}, selected={}, render={"file": rel, "phash": phash, "duration": 20.0, "layout": "split", "caption_preset": "pop"}, created=time.time()), **kw})


def account(platform="youtube", expires=3600, token=None):
    pre = {"youtube": "yt0", "tiktok": "tt0", "instagram": "igpagetoken"}[platform]
    return db.insert("accounts", id=db.uid(), platform=platform, ext_id="17", name="Zac", status="connected", created=time.time(), expires_at=time.time() + expires,
                     token_enc=security.seal(token or {"access_token": pre, "refresh_token": "yr"}), meta={})


def app_keys(platform):
    db.set_setting("platform_apps", {platform: security.seal({"client_id": "id", "client_secret": "sec"})})
