"""Publishing queue: approval, scheduling, permission checks, duplicate detection, recovery and statistics."""
import threading
import time
from datetime import datetime, timedelta, timezone

from . import bus, config, db, platforms, recommend, security, text
from .platforms import Reconnect, Rejected, Transient, Uncertain

LIVE = ("draft", "scheduled", "publishing", "processing", "inbox", "manual", "published", "check")
_busy = threading.Lock()


def emit(pid):
    p = db.get("posts", pid)
    if p:
        p.pop("upload_state", None)
        bus.publish("post", p)


def app_credentials(platform):
    a = db.setting("platform_apps").get(platform)
    return security.unseal(a) if a else None


def account_token(acc):
    """A valid token, refreshed and re-encrypted when close to expiry."""
    if acc["status"] != "connected" or not acc["token_enc"]:
        raise Reconnect("This account needs to be connected again")
    t = security.unseal(acc["token_enc"])
    if acc["expires_at"] is not None and acc["expires_at"] < time.time() + 300:
        app = app_credentials(acc["platform"])
        if not app:
            raise Reconnect("The app credentials for this platform were removed")
        t, exp = platforms.get(acc["platform"]).refresh(app, t)
        db.update("accounts", acc["id"], token_enc=security.seal(t), expires_at=exp)
    return t


def permission_problem(permission_id):
    p = db.get("permissions", permission_id) if permission_id else None
    if not p:
        return "No permission record"
    if p["revoked_at"]:
        return f"Permission from {p['holder']} was revoked"
    if p["valid_until"] and p["valid_until"] < time.time():
        return f"Permission from {p['holder']} has expired"
    return None


def hamming(a, b):
    n = min(len(a), len(b)) // 16
    return sum(bin(int(a[i * 16:i * 16 + 16], 16) ^ int(b[i * 16:i * 16 + 16], 16)).count("1") for i in range(n)) / (64 * n) if n else 1.0


def duplicates(clip, account_id, platform, exclude=None):
    """Posts on the same account that show the same clip, near-identical pictures, or the same words."""
    out = []
    said = text.join(clip["words"])
    for p in db.rows(f"SELECT p.id,p.clip_id,p.title,p.status,p.fingerprint,c.words FROM posts p LEFT JOIN clips c ON c.id=p.clip_id "
                     f"WHERE p.platform=? AND COALESCE(p.account_id,'')=COALESCE(?,'') AND p.status IN ({','.join('?' * len(LIVE))})", platform, account_id, *LIVE):
        if p["id"] == exclude:
            continue
        if p["clip_id"] == clip["id"]:
            why = "This clip is already queued or posted on this account"
        elif clip["render"].get("phash") and p["fingerprint"] and hamming(clip["render"]["phash"], p["fingerprint"]) < .09:
            why = "The picture is nearly identical to an earlier post"
        elif said and p["words"] and text.similarity(said, text.join(p["words"])) > .7:
            why = "The words are nearly identical to an earlier post"
        else:
            continue
        out.append({"post_id": p["id"], "title": p["title"], "status": p["status"], "why": why})
    return out


def create(clip_id, platform, account_id=None, mode="manual", scheduled_at=None, title=None, description=None, hashtags=None, privacy=None,
           options=None, approve=False, force=False):
    clip = db.get("clips", clip_id)
    if not clip or clip["status"] != "ready":
        raise ValueError("Render the clip before planning a post")
    if platform not in platforms.NAMES:
        raise ValueError("Unknown platform")
    P = platforms.get(platform)
    if mode not in P.MODES:
        raise ValueError(f"{platform} does not support {mode} posts")
    acc = db.get("accounts", account_id) if account_id else None
    if mode != "manual" and (not acc or acc["platform"] != platform):
        raise ValueError("Pick a connected account, or use manual posting")
    if mode != "manual" and acc["status"] != "connected":
        raise ValueError("This account needs to be connected again")
    proj = db.get("projects", clip["project_id"])
    if bad := permission_problem(proj["permission_id"]):
        raise ValueError(bad)
    if platform == "tiktok" and mode == "direct" and not privacy:
        raise ValueError("Choose who can see this TikTok")
    with db.tx():
        dup = duplicates(clip, account_id, platform)
        if dup and not force:
            raise Duplicate(dup)
        sel, con = clip["selected"], clip["content"]
        when = scheduled_at or time.time()
        t = local_time(when)
        pid = db.insert("posts", id=db.uid(), clip_id=clip_id, account_id=account_id, platform=platform, mode=mode, scheduled_at=when,
                        status="scheduled" if approve else "draft", approved_at=time.time() if approve else None,
                        title=title if title is not None else sel.get("title") or clip["title"],
                        description=description if description is not None else (sel.get("descriptions") or con.get("descriptions") or {}).get(platform, ""),
                        hashtags=hashtags if hashtags is not None else (sel.get("hashtags") or con.get("hashtags") or {}).get(platform, []),
                        privacy=privacy or {"youtube": "public", "instagram": "public"}.get(platform), options=options or {},
                        fingerprint=clip["render"].get("phash"), created=time.time(),
                        features={"category": clip["category"], "caption": clip["render"].get("caption_preset"), "layout": clip["render"].get("layout"),
                                  "seconds": clip["render"].get("duration"), "hour": t.hour, "weekday": t.weekday(), "score": clip["score"], "scores": clip["scores"]})
    emit(pid)
    return pid


class Duplicate(ValueError):
    def __init__(self, items):
        super().__init__(items[0]["why"])
        self.items = items


def local_time(ts):
    return datetime.fromtimestamp(ts, timezone.utc) + timedelta(minutes=db.setting("publishing")["tz_offset_minutes"])


def _finish(p, res):
    if res["status"] == "published":
        t = local_time(time.time())
        db.update("posts", p["id"], features={**p["features"], "hour": t.hour, "weekday": t.weekday()})
        db.update("posts", p["id"], status="published", published_at=time.time(), error=None, remote_id=res.get("remote_id") or p["remote_id"],
                  remote_url=res.get("url") or p["remote_url"], privacy=res.get("privacy") or p["privacy"])
        note = ""
        if res.get("privacy") and p["privacy"] and res["privacy"] != p["privacy"]:
            note = f" The platform changed visibility to {res['privacy']}, which usually means the app has not passed its audit."
            db.update("posts", p["id"], error=note.strip())
        db.log("info", "publish", f"Posted \"{p['title']}\" to {p['platform']}.{note}", p["id"])
    elif res["status"] == "inbox":
        db.update("posts", p["id"], status="inbox", error=None)
        db.log("info", "publish", f"\"{p['title']}\" is in the TikTok inbox. Finish it in the TikTok app.", p["id"])
    else:
        db.update("posts", p["id"], status="processing", next_try=time.time() + 10)


def _guard(p, fn):
    """Run one step and turn every failure into a clear state."""
    try:
        _finish(p, fn())
    except Transient as e:
        n = p["attempts"] + 1
        if n >= 8:
            db.update("posts", p["id"], status="failed", error=str(e), attempts=n)
            db.log("error", "publish", f"Gave up on \"{p['title']}\": {e}", p["id"])
        else:
            wait = getattr(e, "retry_after", None) or min(3600, 20 * 2 ** n)
            db.update("posts", p["id"], status=p["status"] if p["status"] == "processing" else "scheduled", attempts=n, next_try=time.time() + wait,
                      error=f"{e}. Trying again in {round(wait / 60) or 1} min")
            db.log("warn", "publish", f"\"{p['title']}\": {e}, will retry", p["id"])
    except Reconnect as e:
        db.update("posts", p["id"], status="failed", error=f"{e}. Reconnect the account, then retry.")
        if p["account_id"]:
            db.update("accounts", p["account_id"], status="reconnect")
        db.log("error", "publish", str(e), p["id"])
    except Uncertain as e:
        db.update("posts", p["id"], status="check", error=str(e))
        db.log("warn", "publish", str(e), p["id"])
    except (Rejected, ValueError, OSError) as e:
        db.update("posts", p["id"], status="failed", error=str(e))
        db.log("error", "publish", f"\"{p['title']}\": {e}", p["id"])
    except Exception as e:                      # a bug must never cause a blind second upload
        db.update("posts", p["id"], status="check", error=f"Unexpected problem: {type(e).__name__}: {e}")
        db.log("error", "publish", f"{type(e).__name__}: {e}", p["id"])
    emit(p["id"])


def _publish(p):
    clip = db.get("clips", p["clip_id"]) if p["clip_id"] else None
    if not clip or not clip["render"].get("file"):
        raise Rejected("The clip or its video file no longer exists")
    proj = db.get("projects", clip["project_id"])
    if bad := permission_problem(proj["permission_id"]):
        raise Rejected(bad + ", so this was not posted")
    file = config.DATA / clip["render"]["file"]
    if not file.exists():
        raise Rejected("The rendered file is missing. Render the clip again.")
    if p["mode"] == "manual":
        db.update("posts", p["id"], status="manual")
        db.log("info", "publish", f"\"{p['title']}\" is due. Download it and post it by hand.", p["id"])
        return {"status": "manual"}
    acc = db.get("accounts", p["account_id"])
    if not acc:
        raise Rejected("The account was removed")
    tok = account_token(acc)
    state = p["upload_state"] or {}
    return platforms.get(p["platform"]).publish(tok, {**acc["meta"], "ext_id": acc["ext_id"]}, {**p, "account_ext": acc["ext_id"]}, file, state,
                                                lambda s: db.update("posts", p["id"], upload_state=s))


def _poll(p):
    acc = db.get("accounts", p["account_id"])
    if not acc:
        raise Rejected("The account was removed")
    if time.time() - max(p["scheduled_at"], p["approved_at"] or 0) > 2 * 86400:
        raise Uncertain("The platform never finished processing this post")
    return platforms.get(p["platform"]).poll(account_token(acc), {**acc["meta"], "ext_id": acc["ext_id"]}, {**p, "account_ext": acc["ext_id"]}, p["upload_state"],
                                             lambda s: db.update("posts", p["id"], upload_state=s))


def tick():
    """One pass over due work. Only one pass runs at a time."""
    if not _busy.acquire(blocking=False):
        return
    try:
        now = time.time()
        for p in db.rows("SELECT * FROM posts WHERE status='processing' AND next_try<=?", now):
            _guard(p, lambda: _poll(p))
        for p in db.rows("SELECT * FROM posts WHERE status='scheduled' AND scheduled_at<=? AND next_try<=? ORDER BY scheduled_at", now, now):
            if not db.run("UPDATE posts SET status='publishing' WHERE id=? AND status='scheduled'", p["id"]):
                continue        # cancelled in the meantime
            emit(p["id"])
            if p["mode"] == "manual":
                try:
                    _publish(p)
                except (Rejected, ValueError) as e:
                    db.update("posts", p["id"], status="failed", error=str(e))
                emit(p["id"])
            else:
                _guard(p, lambda: _publish(p))
    finally:
        _busy.release()


def recover():
    """After a restart, resume half-finished uploads. Their saved session or container id prevents a second copy."""
    for p in db.rows("SELECT * FROM posts WHERE status='publishing'"):
        db.update("posts", p["id"], status="scheduled", next_try=0)
        db.log("warn", "recovery", f"Resuming the interrupted upload of \"{p['title']}\"", p["id"])


# ---------- statistics ----------
def _interval(age):
    return 3 * 3600 if age < 3 * 86400 else 86400 if age < 30 * 86400 else 7 * 86400


def add_metrics(post_id, source, **m):
    keys = ("views", "likes", "comments", "shares", "saves", "watch_seconds", "avg_view_seconds", "retention", "followers")
    row = {k: float(m[k]) for k in keys if m.get(k) is not None}
    db.insert("metrics", post_id=post_id, ts=time.time(), source=source, **row)
    if m.get("url"):
        db.run("UPDATE posts SET remote_url=COALESCE(remote_url,?) WHERE id=?", m["url"], post_id)


def collect(force=False):
    now, n = time.time(), 0
    for p in db.rows("SELECT p.*, (SELECT MAX(ts) FROM metrics m WHERE m.post_id=p.id) AS last FROM posts p WHERE status='published' AND remote_id IS NOT NULL "
                     "AND account_id IS NOT NULL AND published_at>?", now - 120 * 86400):
        if not force and p["last"] and now - p["last"] < _interval(now - p["published_at"]):
            continue
        acc = db.get("accounts", p["account_id"])
        if acc["status"] != "connected":
            continue
        try:
            m = platforms.get(p["platform"]).metrics(account_token(acc), {**acc["meta"], "ext_id": acc["ext_id"]},
                                                     {**p, "clip_seconds": p["features"].get("seconds")})
            add_metrics(p["id"], "api", **m)
            n += 1
        except Reconnect as e:
            db.update("accounts", acc["id"], status="reconnect")
            db.log("error", "analytics", str(e), acc["id"])
        except (Transient, Rejected) as e:
            db.log("warn", "analytics", f"\"{p['title']}\": {e}", p["id"])
    for a in db.rows("SELECT * FROM accounts WHERE status='connected'"):
        last = db.val("SELECT MAX(ts) FROM account_metrics WHERE account_id=?", a["id"])
        if force or not last or now - last > 6 * 3600:
            try:
                f = platforms.get(a["platform"]).followers(account_token(a), {**a["meta"], "ext_id": a["ext_id"]})
                if f is not None:
                    db.insert("account_metrics", account_id=a["id"], ts=now, followers=f)
            except Reconnect:
                db.update("accounts", a["id"], status="reconnect")
            except (Transient, Rejected):
                pass
    if n:
        bus.publish("metrics", {"posts": n})
    return n


def next_slot(account_id, platform, after=None):
    """The next free posting time, from learned hours when there is enough data, else the configured slots."""
    s = db.setting("publishing")
    off = timedelta(minutes=s["tz_offset_minutes"])
    after = max(after or 0, time.time() + 300)
    slots = recommend.best_slots(account_id) if s["learn"] else None
    slots = slots or s["slots"]
    taken = [r["scheduled_at"] for r in db.rows("SELECT scheduled_at FROM posts WHERE platform=? AND COALESCE(account_id,'')=COALESCE(?,'') AND status IN "
                                                "('draft','scheduled','publishing','processing','published') AND scheduled_at>?", platform, account_id, after - 86400)]
    day = (datetime.fromtimestamp(after, timezone.utc) + off).replace(hour=0, minute=0, second=0, microsecond=0)
    for d in range(120):
        for hm in sorted(slots):
            h, m = map(int, hm.split(":"))
            t = (day + timedelta(days=d, hours=h, minutes=m) - off).timestamp()
            if t > after and all(abs(t - x) >= s["min_gap_minutes"] * 60 for x in taken):
                return t
    return after
