"""Moves projects through the pipeline: builds job inputs from the database and applies finished results."""
import shutil
import time
from collections import Counter

from . import bus, config, db, jobs, publisher, recommend, sources, text
from .config import merge


class DuplicateProject(ValueError):
    def __init__(self, pid):
        super().__init__("This video is already in your library")
        self.project_id = pid


def emit(kind, id_):
    if kind == "project":
        r = db.get("projects", id_)
        bus.publish("project", r and {k: r[k] for k in ("id", "title", "status", "stage", "error", "duration")} or {"id": id_, "deleted": True})
    else:
        r = db.get("clips", id_)
        bus.publish("clip", r and {k: r[k] for k in ("id", "project_id", "title", "status", "score", "review", "error")} or {"id": id_, "deleted": True})


def create_project(url=None, file_rel=None, permission_id=None, title=None, options=None, creator_id=None, pid=None, creator_name=None):
    if bad := publisher.permission_problem(permission_id):
        raise ValueError(bad)
    platform, ext = ("upload", None) if file_rel else sources.identify(url)
    if ext and (d := db.val("SELECT id FROM projects WHERE platform=? AND ext_id=? AND status!='failed'", platform, ext)):
        raise DuplicateProject(d)
    now, pid = time.time(), pid or db.uid()
    db.insert("projects", id=pid, title=title or (sources.filename_title(url) if platform == "direct" else url or "Upload"), creator_name=creator_name, platform=platform,
              url=url, ext_id=ext, permission_id=permission_id, creator_id=creator_id, status="processing", stage="import", options=options or {},
              media={"file": file_rel} if file_rel else {}, created=now, updated=now)
    jobs.enqueue("import", project_id=pid)
    emit("project", pid)
    return pid


def set_stage(pid, stage, status="processing", error=None):
    db.update("projects", pid, stage=stage, status=status, error=error, updated=time.time())
    emit("project", pid)


def edit_options(proj, clip=None):
    e = merge(db.setting("edit"), {})
    acc = (proj["options"].get("auto") or {}).get("account_ids")
    if (cap := recommend.learned(acc).get("caption")) and cap != "none" and "caption" not in (db.val("SELECT value FROM settings WHERE key='edit'") or ""):
        e = merge(e, {"caption": {"preset": cap}})        # learned default, only while the person has not chosen their own
    e = merge(e, proj["options"].get("edit"))
    return merge(e, clip["edit"]) if clip else e


def discovery_options(proj):
    return merge(db.setting("discovery"), proj["options"].get("discovery"))


# ---------- inputs ----------
def payload(j):
    """Built when a worker claims the job, so it always reflects the latest edits. None drops a job whose subject is gone."""
    p = db.get("projects", j["project_id"])
    if not p:
        return None
    m, t = p["media"], j["type"]
    if publisher.permission_problem(p["permission_id"]):
        return None
    if t == "import":
        src = {"kind": "file", "rel": m["file"]} if m.get("file") else {"kind": "url", "url": p["url"], "platform": p["platform"]}
        return {"dir": f"projects/{p['id']}", "source": src, "max_height": 1080}
    if t == "transcribe":
        ai = db.setting("ai")
        return {"audio": m["audio"], "duration": p["duration"], "model": ai["whisper_model"], "language": ai["language"]}
    if t == "analyze":
        return {"audio": m.get("audio"), "proxy": m["proxy"], "duration": p["duration"], "info": m["info"]}
    if t == "discover":
        tr = db.get_data(p["id"], "transcript") or {"words": []}
        acc = (p["options"].get("auto") or {}).get("account_ids")
        return {"signals": db.get_data(p["id"], "signals"), "words": tr["words"], "duration": p["duration"], "info": m["info"],
                "heatmap": m.get("meta", {}).get("heatmap"), "options": discovery_options(p), "learned": recommend.learned(acc), "ai": db.setting("ai")}
    c = db.get("clips", j["clip_id"])
    if not c:
        return None
    if t == "write":
        tr = db.get_data(p["id"], "transcript") or {"words": []}
        bg = Counter(w for x in tr["words"] if (w := text.clean(x["w"])) and w not in text.STOP)
        win = [r["title"] for r in sorted(recommend.outcomes(), key=lambda r: -r["y"])[:5]] if db.setting("publishing")["learn"] else []
        return {"words": [w for w in c["words"] if not w.get("cut")], "category": c["category"], "creator": p["creator_name"], "source_title": p["title"],
                "background": dict(bg.most_common(3000)), "winners": win, "ai": db.setting("ai")}
    if t == "render":
        brand = merge(db.setting("brand"), p["options"].get("brand"))
        sel = c["selected"]
        sig = db.get_data(p["id"], "signals") or {}
        return {"name": f"{c['id']}-{j['id'][:6]}", "dir": f"projects/{p['id']}/clips", "source": m["source"], "info": m["info"], "start": c["start"], "end": c["end"],
                "words": c["words"], "edit": edit_options(p, c), "brand": brand, "facecam": m.get("facecam") or sig.get("facecam"), "kind": sig.get("kind"),
                "reasons": c["reasons"], "hook_text": sel.get("hook") or (c["content"].get("hooks") or [None])[0]}


# ---------- results ----------
def complete(j, r):
    """Applies a result and queues what comes next, in the same transaction that closes the job."""
    with db.tx():
        db.update("jobs", j["id"], status="done", progress=1, finished=time.time(), lease_until=None, checkpoint=None, message="Done")
        globals()["_done_" + j["type"]](j, r)
    jobs._emit(j["id"])
    if j["clip_id"]:
        emit("clip", j["clip_id"])
        _finish_project(j["project_id"])
    emit("project", j["project_id"])


def _done_import(j, r):
    p = db.get("projects", j["project_id"])
    if not p:
        return
    other = db.val("SELECT id FROM projects WHERE fingerprint=? AND id!=? AND status!='failed'", r["fingerprint"], p["id"])
    if other:
        db.update("projects", p["id"], status="failed", stage="import", updated=time.time(), media={},
                  error="This is the same file as another project: " + db.val("SELECT title FROM projects WHERE id=?", other))
        db.log("warn", "duplicate", f"\"{p['title']}\" is a duplicate and was not processed", p["id"])
        shutil.rmtree(config.DATA / "projects" / p["id"], ignore_errors=True)
        return
    i, meta = r["info"], r["meta"]
    subs = meta.pop("subs", None)
    db.update("projects", p["id"], title=(meta.get("title") if p["platform"] not in ("upload",) else None) or p["title"], creator_name=meta.get("creator") or p["creator_name"],
              fingerprint=r["fingerprint"], duration=i["duration"], width=i["width"], height=i["height"], stage="analyze", updated=time.time(),
              media={"source": r["source"], "audio": r["audio"], "proxy": r["proxy"], "info": i, "meta": meta})
    if subs and db.setting("ai")["use_existing_transcript"]:
        db.put_data(p["id"], "transcript", {"words": subs, "language": meta["transcripts"][0], "model": "creator transcript"})
    elif r["audio"]:
        jobs.enqueue("transcribe", project_id=p["id"])
    else:
        db.put_data(p["id"], "transcript", {"words": [], "language": None, "model": None})
    jobs.enqueue("analyze", project_id=p["id"])


def _maybe_discover(pid):
    have = {r["kind"] for r in db.rows("SELECT kind FROM project_data WHERE project_id=?", pid)}
    if {"transcript", "signals"} <= have:
        db.update("projects", pid, stage="discover", updated=time.time())
        jobs.enqueue("discover", project_id=pid)


def _done_transcribe(j, r):
    db.put_data(j["project_id"], "transcript", r)
    _maybe_discover(j["project_id"])


def _done_analyze(j, r):
    db.put_data(j["project_id"], "signals", r)
    _maybe_discover(j["project_id"])


def _done_discover(j, r):
    pid, now = j["project_id"], time.time()
    p = db.get("projects", pid)
    db.put_data(pid, "curve", {"values": r["curve"], "step": r["curve_step"], "considered": r["considered"], "candidates": r["candidates"], "reviewed_by": r["reviewed_by"]})
    # A repeat search replaces untouched suggestions but never clips a person approved, edited or posted.
    db.run("DELETE FROM clips WHERE project_id=? AND review='pending' AND edit='{}' AND id NOT IN (SELECT clip_id FROM posts WHERE clip_id IS NOT NULL)", pid)
    kept = db.rows("SELECT start,end FROM clips WHERE project_id=?", pid)
    auto, n = discovery_options(p)["auto_render"], 0
    for c in r["clips"]:
        if any(min(c["end"], k["end"]) - max(c["start"], k["start"]) > .5 * (c["end"] - c["start"]) for k in kept):
            continue
        cid = db.insert("clips", id=db.uid(), project_id=pid, start=c["start"], end=c["end"], title=(c["first"][:70] or "Clip").strip(), category=c["category"],
                        status="writing" if auto else "found", score=c["score"], scores=c["scores"], reasons=c["reasons"], features=c["features"], words=c["words"],
                        created=now, updated=now)
        jobs.enqueue("write", project_id=pid, clip_id=cid, priority=int(c["score"] // 20))
        n += 1
    if n or kept:
        db.update("projects", pid, stage="clips", error=None, updated=now)
    else:
        db.update("projects", pid, stage="clips", status="ready", updated=now, error="No moment scored high enough. Lower the minimum score in the project options and search again.")
    db.log("info", "discover", f"Found {n} clips in \"{p['title']}\"", pid)


def _done_write(j, r):
    c = db.get("clips", j["clip_id"])
    if not c:
        return
    sel = c["selected"]
    # Keep any text the person already edited; fill in the rest.
    new = {"title": r["titles"][0], "hook": r["hooks"][0] if r["hooks"] else None, "descriptions": r["descriptions"], "hashtags": r["hashtags"],
           "thumb_text": (r["thumbnails"] or [{"text": ""}])[0]["text"], "thumb_frame": 0}
    sel = merge(new, {k: v for k, v in sel.items() if k in (sel.get("edited") or []) or k == "edited"})
    db.update("clips", c["id"], content=r, selected=sel, title=sel["title"], updated=time.time())
    if c["status"] == "writing":
        db.update("clips", c["id"], status="queued")
        jobs.enqueue("render", project_id=c["project_id"], clip_id=c["id"], priority=int(c["score"] // 20))


def _done_render(j, r):
    c = db.get("clips", j["clip_id"])
    if not c:
        return
    old = c["render"]
    r["at"] = time.time()
    db.update("clips", c["id"], render=r, status="ready", error=None, updated=time.time())
    keep = {f["rel"] for f in r["frames"]} | {r["file"]}
    for rel in [old.get("file")] + [f["rel"] for f in old.get("frames", [])]:
        if rel and rel not in keep:
            (config.DATA / rel).unlink(missing_ok=True)
    auto = db.get("projects", c["project_id"])["options"].get("auto") or {}
    if not auto.get("account_ids") or old.get("file"):
        return
    # Monitored creators: plan posts. They wait for approval unless automatic publishing was switched on for this creator.
    for aid in auto["account_ids"]:
        acc = db.get("accounts", aid)
        if not acc or acc["status"] != "connected":
            continue
        tt = acc["platform"] == "tiktok"        # TikTok requires a person to choose the audience for direct posts, so automation uses its inbox
        approve = bool(auto.get("publish")) and not db.setting("publishing")["require_approval"]
        try:
            publisher.create(c["id"], acc["platform"], aid, "draft" if tt else "direct", publisher.next_slot(aid, acc["platform"]), approve=approve)
        except publisher.Duplicate as e:
            db.log("warn", "duplicate", f"\"{c['title']}\" was not planned for {acc['name']}: {e}", c["id"])
        except ValueError as e:
            db.log("warn", "publish", f"\"{c['title']}\" was not planned for {acc['name']}: {e}", c["id"])
    if auto.get("publish") and not db.setting("publishing")["require_approval"]:
        db.update("clips", c["id"], review="approved")


def _finish_project(pid):
    if pid and db.val("SELECT status FROM projects WHERE id=?", pid) == "processing" and not db.val(
            "SELECT 1 FROM jobs WHERE project_id=? AND status IN ('queued','running')", pid):
        set_stage(pid, "clips", "ready")
        p = db.get("projects", pid)
        db.log("info", "project", f"\"{p['title']}\" is ready", pid)


def failed(j):
    """Called once a job has failed for good."""
    if j["clip_id"]:
        c = db.get("clips", j["clip_id"])
        if c and j["type"] == "write" and c["status"] == "writing":     # copy is optional: render anyway
            db.update("clips", c["id"], status="queued")
            jobs.enqueue("render", project_id=c["project_id"], clip_id=c["id"])
        elif c and j["type"] == "render":
            db.update("clips", c["id"], status="failed", error=j["error"])
        emit("clip", j["clip_id"])
        _finish_project(j["project_id"])
    elif j["project_id"]:
        set_stage(j["project_id"], j["type"], "failed", j["error"])


def retry_project(pid):
    p = db.get("projects", pid)
    n = 0
    for j in db.rows("SELECT * FROM jobs WHERE project_id=? AND status='failed'", pid):
        n += jobs.retry(j["id"])
        if j["type"] == "render":
            db.update("clips", j["clip_id"], status="queued", error=None)
    if not n and p["status"] == "failed":
        jobs.enqueue(p["stage"] if p["stage"] in jobs.TYPES else "import", project_id=pid)
    set_stage(pid, p["stage"])


def render_clip(cid):
    """Queue a render with the newest edits; an older render still in progress is replaced."""
    c = db.get("clips", cid)
    for j in db.rows("SELECT id FROM jobs WHERE clip_id=? AND type='render' AND status IN ('queued','running')", cid):
        jobs.cancel(j["id"])
    db.update("clips", cid, status="queued", error=None, updated=time.time())
    emit("clip", cid)
    return jobs.enqueue("render", project_id=c["project_id"], clip_id=cid, priority=30)


def delete_project(pid):
    for j in db.rows("SELECT id FROM jobs WHERE project_id=? AND status IN ('queued','running')", pid):
        jobs.cancel(j["id"])
    db.run("DELETE FROM projects WHERE id=?", pid)
    shutil.rmtree(config.DATA / "projects" / pid, ignore_errors=True)
    emit("project", pid)


def clean_storage():
    """Optionally drop large source files after N days. Finished clips stay; re-editing needs a new import."""
    days = db.setting("storage")["keep_source_days"]
    if not days:
        return
    for p in db.rows("SELECT * FROM projects WHERE status='ready' AND updated<?", time.time() - days * 86400):
        m = p["media"]
        if m.get("source") and not m.get("source_removed"):
            (config.DATA / m["source"]).unlink(missing_ok=True)
            db.update("projects", p["id"], media={**m, "source_removed": True})
            db.log("info", "storage", f"Removed the source file of \"{p['title']}\" to save space", p["id"])
