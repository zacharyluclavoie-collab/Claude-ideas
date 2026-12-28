"""Watches approved creators and folders, and queues new uploads. Never touches a source without a valid permission."""
import pathlib
import time

from . import config, db, flow, publisher, sources


def items(c, limit=15):
    if c["kind"] != "folder":
        return sources.list_channel(c["kind"], c["url"], limit)
    d = pathlib.Path(c["url"])
    if not d.is_dir():
        raise RuntimeError("That folder does not exist on the server")
    fs = [f for f in d.iterdir() if f.suffix.lower() in sources.VIDEO_EXT and f.is_file()]
    now = time.time()
    fs = [f for f in fs if now - f.stat().st_mtime > 20]         # still being written by a recorder
    return [{"ext_id": f"{f.name}:{f.stat().st_size}", "title": f.stem, "url": str(f), "duration": None}
            for f in sorted(fs, key=lambda f: -f.stat().st_mtime)[:limit]]


def import_item(c, it):
    """Queue one creator upload with that creator's saved options."""
    o = {**c["options"], "auto": {"account_ids": c["account_ids"], "publish": bool(c["auto_publish"])}}
    if c["kind"] == "folder":
        pid = db.uid()
        src = pathlib.Path(it["url"])
        rel = f"projects/{pid}/source{src.suffix.lower()}"
        dest = config.DATA / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        try:
            import os
            os.link(src, dest)              # same drive: no copy
        except OSError:
            import shutil
            shutil.copy2(src, dest)
        return flow.create_project(file_rel=rel, permission_id=c["permission_id"], title=it["title"], options=o, creator_id=c["id"], pid=pid, creator_name=c["name"])
    return flow.create_project(url=it["url"], permission_id=c["permission_id"], title=it["title"], options=o, creator_id=c["id"], creator_name=c["name"])


def check(c):
    """The first check records what already exists; only later uploads are processed automatically."""
    if bad := publisher.permission_problem(c["permission_id"]):
        db.update("creators", c["id"], monitor=0, last_error=bad + ". Monitoring was switched off.")
        db.log("warn", "monitor", f"{c['name']}: {bad}", c["id"])
        return 0
    try:
        found = items(c)
    except Exception as e:
        db.update("creators", c["id"], last_checked=time.time(), last_error=str(e)[:300])
        return 0
    new = 0
    for it in reversed(found):
        if db.val("SELECT 1 FROM creator_items WHERE creator_id=? AND ext_id=?", c["id"], it["ext_id"]):
            continue
        iid = db.insert("creator_items", id=db.uid(), creator_id=c["id"], ext_id=it["ext_id"], title=it["title"], url=it["url"], duration=it["duration"],
                        status="seen", seen=time.time())
        if c["monitor"] and c["baseline_done"]:
            new += queue_item(iid)
    db.update("creators", c["id"], last_checked=time.time(), last_error=None, baseline_done=1)
    if new:
        db.log("info", "monitor", f"{new} new from {c['name']}", c["id"])
    return new


def queue_item(iid):
    it = db.get("creator_items", iid)
    c = db.get("creators", it["creator_id"])
    try:
        db.update("creator_items", iid, project_id=import_item(c, it), status="queued")
        return 1
    except flow.DuplicateProject as e:
        db.update("creator_items", iid, project_id=e.project_id, status="duplicate")
    except ValueError as e:
        db.update("creator_items", iid, status="skipped")
        db.log("warn", "monitor", f"{it['title']}: {e}", c["id"])
    return 0


def tick():
    now = time.time()
    for c in db.rows("SELECT * FROM creators WHERE monitor=1 AND COALESCE(last_checked,0)+interval_min*60<?", now):
        check(c)
