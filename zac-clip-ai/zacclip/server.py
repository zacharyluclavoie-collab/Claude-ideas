"""HTTP server: dashboard API, worker API, live events and background schedulers."""
import asyncio
import contextlib
import json
import os
import pathlib
import re
import secrets
import shutil
import threading
import time
import zipfile

from fastapi import APIRouter, Body, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, bus, captions, config, db, discovery, flow, jobs, monitor, platforms, publisher, recommend, security, sources
from .config import merge
from .tasks.discover import NAMES, WEIGHTS

stop = threading.Event()
INSTANCE = None
COOKIE = "zacclip"


def _every(seconds, fn, name):
    def loop():
        while not stop.wait(seconds):
            try:
                fn()
            except Exception as e:
                db.log("error", name, f"{type(e).__name__}: {e}")
    threading.Thread(target=loop, daemon=True, name=name).start()


def _reap():
    for jid in jobs.reap():
        flow.failed(db.get("jobs", jid))


def boot():
    global INSTANCE
    db.connect()
    f = config.DATA / ".instance"
    INSTANCE = f.read_text().strip() if f.exists() else secrets.token_urlsafe(32)
    if not f.exists():
        fd = os.open(f, os.O_WRONLY | os.O_CREAT, 0o600)
        with os.fdopen(fd, "w") as h:
            h.write(INSTANCE)
    publisher.recover()
    # Workers may still be running their jobs, so give every lease a fresh window instead of assuming they died.
    db.run("UPDATE jobs SET lease_until=? WHERE status='running'", time.time() + config.LEASE)


@contextlib.asynccontextmanager
async def lifespan(app):
    stop.clear()
    boot()
    bus.attach(asyncio.get_running_loop())
    _every(2, _reap, "recovery")
    _every(5, publisher.tick, "publish")
    _every(30, monitor.tick, "monitor")
    _every(300, publisher.collect, "analytics")
    _every(3600, flow.clean_storage, "storage")
    threading.Thread(target=discovery.announce, args=(stop,), daemon=True).start()
    db.log("info", "server", f"ZAC CLIP AI {__version__} started")
    yield
    stop.set()


app = FastAPI(title="ZAC CLIP AI", version=__version__, lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(req: Request, call_next):
    """Reject cross-site writes and foreign Host headers (DNS rebinding), and set safe headers."""
    host = (req.headers.get("host") or "").rsplit(":", 1)[0].strip("[]").lower()
    import ipaddress
    try:
        ok = not ipaddress.ip_address(host).is_global or host in config.PUBLIC_URL
    except ValueError:
        ok = host in ("localhost", "testserver") or "." not in host or host.endswith(".local") or host == config.PUBLIC_URL.split("//")[1].split(":")[0].split("/")[0].lower()
    if not ok:
        return JSONResponse({"detail": "Unknown host"}, 421)
    origin = req.headers.get("origin")
    if req.method not in ("GET", "HEAD") and origin and origin.split("//")[-1] != req.headers.get("host"):
        return JSONResponse({"detail": "Cross-site request blocked"}, 403)
    r = await call_next(req)
    r.headers.setdefault("X-Content-Type-Options", "nosniff")
    r.headers.setdefault("X-Frame-Options", "DENY")
    r.headers.setdefault("Referrer-Policy", "same-origin")
    r.headers.setdefault("Content-Security-Policy", "default-src 'self'; img-src 'self' https: data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:")
    if req.url.path.startswith("/api"):
        r.headers.setdefault("Cache-Control", "no-store")
    elif not req.url.path.startswith("/media"):
        r.headers.setdefault("Cache-Control", "no-cache")
    return r


@app.exception_handler(ValueError)
async def bad_value(req, e):
    if isinstance(e, flow.DuplicateProject):
        return JSONResponse({"detail": str(e), "project_id": e.project_id}, 409)
    if isinstance(e, publisher.Duplicate):
        return JSONResponse({"detail": str(e), "duplicates": e.items}, 409)
    return JSONResponse({"detail": str(e)}, 400)


def login(req: Request):
    if not security.valid_session(req.cookies.get(COOKIE)):
        raise HTTPException(401, "Sign in")


def need(table, id_):
    r = db.get(table, id_)
    if not r:
        raise HTTPException(404, "Not found")
    return r


def inside(rel):
    """A path under the data folder; anything that escapes it is refused."""
    p = (config.DATA / rel).resolve()
    if not p.is_relative_to(config.DATA) or p.name.startswith(".") or p.parent == config.DATA:
        raise HTTPException(404, "Not found")
    return p


# ---------- sign-in ----------
class Password(BaseModel):
    password: str = Field(min_length=8, max_length=200)


_tries = {}


def _sign_in(resp, req):
    resp.set_cookie(COOKIE, security.new_session(), max_age=30 * 86400, httponly=True, samesite="lax", secure=req.url.scheme == "https")
    return resp


@app.get("/api/session")
def session(req: Request):
    return {"setup": not db.setting("admin"), "signed_in": security.valid_session(req.cookies.get(COOKIE)), "version": __version__}


@app.post("/api/setup")
def setup(b: Password, req: Request):
    import ipaddress
    if db.setting("admin"):
        raise HTTPException(409, "Already set up")
    ip = req.client.host if req.client else ""
    if ip != "testclient" and not ipaddress.ip_address(ip).is_loopback:
        raise HTTPException(403, "Create the password on the server computer itself, at http://localhost:" + str(config.PORT))
    db.set_setting("admin", security.hash_password(b.password))
    return _sign_in(JSONResponse({"ok": True}), req)


@app.post("/api/login")
def do_login(b: Password, req: Request):
    ip = req.client.host if req.client else ""
    n, t = _tries.get(ip, (0, 0))
    if n >= 8 and time.time() - t < 300:
        raise HTTPException(429, "Too many attempts. Wait five minutes.")
    if not db.setting("admin") or not security.check_password(b.password, db.setting("admin")):
        _tries[ip] = (n + 1 if time.time() - t < 300 else 1, time.time())
        raise HTTPException(401, "Wrong password")
    _tries.pop(ip, None)
    return _sign_in(JSONResponse({"ok": True}), req)


@app.post("/api/logout")
def logout(req: Request):
    db.run("DELETE FROM sessions WHERE token_hash=?", security.sha(req.cookies.get(COOKIE) or ""))
    r = JSONResponse({"ok": True})
    r.delete_cookie(COOKIE)
    return r


api = APIRouter(prefix="/api", dependencies=[Depends(login)])


@api.get("/events")
async def events(req: Request):
    async def gen():
        q = bus.subscribe()
        try:
            yield "retry: 2000\n\n"
            while not stop.is_set():
                try:
                    kind, data = await asyncio.wait_for(q.get(), 10)
                    yield f"event: {kind}\ndata: {json.dumps(data)}\n\n"
                except asyncio.TimeoutError:
                    if await req.is_disconnected():
                        return
                    yield ": keep-alive\n\n"
        finally:
            bus.unsubscribe(q)
    return StreamingResponse(gen(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})


# ---------- overview ----------
def _devices():
    now, out = time.time(), []
    for d in db.rows("SELECT id,name,address,status,role,capabilities,hardware,stats,version,created,last_seen,restarts,paused FROM devices ORDER BY created"):
        d["online"] = now - (d["last_seen"] or 0) < 30
        d["jobs"] = db.rows(f"SELECT {jobs.PUBLIC} FROM jobs WHERE device_id=? AND status='running'", d["id"])
        d["done"] = db.val("SELECT COUNT(*) FROM jobs WHERE device_id=? AND status='done'", d["id"])
        out.append(d)
    return out


@api.get("/overview")
def overview():
    now, day = time.time(), 86400
    tot = db.one("SELECT COALESCE(SUM(views),0) v, COALESCE(SUM(likes),0) l FROM metrics m WHERE ts=(SELECT MAX(ts) FROM metrics x WHERE x.post_id=m.post_id)")
    return {
        "counts": {"projects": db.val("SELECT COUNT(*) FROM projects"), "clips": db.val("SELECT COUNT(*) FROM clips WHERE status='ready'"),
                   "review": db.val("SELECT COUNT(*) FROM clips WHERE status='ready' AND review='pending'"),
                   "scheduled": db.val("SELECT COUNT(*) FROM posts WHERE status='scheduled'"), "published": db.val("SELECT COUNT(*) FROM posts WHERE status='published'"),
                   "failed": db.val("SELECT COUNT(*) FROM jobs WHERE status='failed' AND finished>?", now - 7 * day),
                   "attention": db.val("SELECT COUNT(*) FROM posts WHERE status IN ('failed','check','manual')"), "views": tot["v"], "likes": tot["l"]},
        "active": db.rows(f"SELECT {jobs.PUBLIC}, (SELECT title FROM projects WHERE id=project_id) AS project_title FROM jobs WHERE status IN ('running','queued') "
                          "ORDER BY status='queued', priority DESC, created LIMIT 40"),
        "queued": db.val("SELECT COUNT(*) FROM jobs WHERE status='queued'"),
        "best": [_clip_card(c) for c in db.rows("SELECT * FROM clips WHERE status='ready' AND review='pending' ORDER BY score DESC LIMIT 8")],
        "next": _posts("p.status IN ('scheduled','draft') ORDER BY p.scheduled_at LIMIT 6"),
        "projects": db.rows("SELECT id,title,status,stage,error,duration,created FROM projects ORDER BY created DESC LIMIT 5"),
        "events": db.rows("SELECT * FROM events ORDER BY id DESC LIMIT 14"), "devices": _devices(),
        "disk_free_gb": round(shutil.disk_usage(config.DATA).free / 2**30, 1)}


# ---------- permissions ----------
class Permission(BaseModel):
    holder: str = Field(min_length=1, max_length=200)
    kind: str = Field(pattern="^(own|written|license|public_domain)$")
    notes: str = Field("", max_length=4000)
    evidence: str = Field("", max_length=1000)
    valid_until: float | None = None
    confirm: bool = False


@api.get("/permissions")
def permissions():
    return [{**p, "problem": publisher.permission_problem(p["id"]), "projects": db.val("SELECT COUNT(*) FROM projects WHERE permission_id=?", p["id"])}
            for p in db.rows("SELECT * FROM permissions ORDER BY created DESC")]


@api.post("/permissions")
def add_permission(b: Permission):
    if not b.confirm:
        raise ValueError("Confirm that you own this content or have permission to repurpose it")
    if b.kind in ("written", "license") and not (b.evidence.strip() or b.notes.strip()):
        raise ValueError("Add a note or link that shows the permission you were given")
    return {"id": db.insert("permissions", id=db.uid(), created=time.time(), **b.model_dump(exclude={"confirm"}))}


@api.post("/permissions/{pid}/revoke")
def revoke(pid: str):
    need("permissions", pid)
    db.update("permissions", pid, revoked_at=time.time())
    db.run("UPDATE creators SET monitor=0 WHERE permission_id=?", pid)
    n = db.run("UPDATE posts SET status='cancelled', error='Permission was revoked' WHERE status IN ('draft','scheduled','manual') AND clip_id IN "
               "(SELECT c.id FROM clips c JOIN projects p ON p.id=c.project_id WHERE p.permission_id=?)", pid)
    db.log("warn", "permission", f"Permission revoked, {n} planned posts cancelled", pid)
    return {"cancelled": n}


# ---------- projects ----------
class NewProject(BaseModel):
    url: str = Field(min_length=8, max_length=2000)
    permission_id: str
    options: dict = {}


def _clean_options(o):
    """Only known keys with sane ranges reach the pipeline."""
    out = {}
    if d := o.get("discovery"):
        lo = max(15, min(180, float(d.get("min_len", 15))))
        hi = max(lo, min(180, float(d.get("max_len", 60))))
        out["discovery"] = {"min_len": lo, "max_len": hi, "min_score": max(0, min(95, float(d.get("min_score", 55)))),
                            "max_clips": max(0, min(200, int(d.get("max_clips", 0)))), "auto_render": bool(d.get("auto_render", True))}
    if e := o.get("edit"):
        out["edit"] = _clean_edit(e)
    if a := o.get("auto"):
        out["auto"] = {"account_ids": [str(x) for x in a.get("account_ids", [])], "publish": bool(a.get("publish"))}
    return out


def _clean_edit(e):
    num = lambda v, a, b: None if v is None else max(a, min(b, float(v)))
    hexc = lambda v: v if isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v) else None
    rules = {"layout": lambda v: v if v in ("auto", "track", "split", "pip", "duo", "fit", "center") else "auto", "fps": lambda v: 60 if int(v) == 60 else 30,
             "zoom": lambda v: v if v in ("off", "subtle", "strong") else "subtle", "remove_silence": bool, "silence_gap": lambda v: num(v, .25, 3),
             "remove_fillers": bool, "denoise": bool, "loudness": lambda v: num(v, -24, -9), "progress_bar": bool,
             "transition": lambda v: v if v in ("none", "punch", "flash", "crossfade") else "punch", "crop_x": lambda v: num(v, 0, 1), "split_ratio": lambda v: num(v, .25, .55),
             "facecam": lambda v: [max(0., min(1., float(q))) for q in v] if isinstance(v, list) and len(v) == 4 and v[2] > .02 and v[3] > .02 else None}
    out = {k: rules[k](v) for k, v in e.items() if k in rules}
    if c := e.get("caption"):
        cr = {"enabled": bool, "preset": lambda v: v if v in captions.PRESETS else "pop", "y": lambda v: num(v, .1, .9), "size": lambda v: num(v, .5, 1.6),
              "words": lambda v: int(num(v, 1, 6)), "uppercase": bool, "color": hexc, "highlight": hexc, "speaker_colors": bool}
        out["caption"] = {k: cr[k](v) for k, v in c.items() if k in cr}
    if h := e.get("hook"):
        hr = {"enabled": bool, "text": lambda v: None if v is None else str(v)[:120], "seconds": lambda v: num(v, 1, 10)}
        out["hook"] = {k: hr[k](v) for k, v in h.items() if k in hr}
    if b := e.get("brand"):
        out["brand"] = {"enabled": bool(b.get("enabled", True))}
    return out


@api.get("/projects")
def projects():
    return db.rows("SELECT id,title,creator_name,platform,url,status,stage,error,duration,width,height,created,permission_id,"
                   "(SELECT COUNT(*) FROM clips WHERE project_id=projects.id) clips, (SELECT MAX(score) FROM clips WHERE project_id=projects.id) best,"
                   "(SELECT AVG(progress) FROM jobs WHERE project_id=projects.id AND status='running') progress FROM projects ORDER BY created DESC")


@api.post("/projects")
def new_project(b: NewProject):
    plat, _ = sources.identify(b.url)
    if plat == "direct":
        from . import netguard
        netguard.check(b.url)
    return {"id": flow.create_project(url=b.url.strip(), permission_id=b.permission_id, options=_clean_options(b.options))}


@api.put("/uploads")
async def upload(req: Request, name: str, permission_id: str, options: str = "{}"):
    """Streams the file straight to disk, so size is limited only by free space."""
    ext = pathlib.PurePath(name).suffix.lower()
    if ext not in sources.VIDEO_EXT:
        raise ValueError("Choose a video file (" + ", ".join(sorted(sources.VIDEO_EXT)) + ")")
    if bad := publisher.permission_problem(permission_id):
        raise ValueError(bad)
    size = int(req.headers.get("content-length") or 0)
    if size > shutil.disk_usage(config.DATA).free - (5 << 30):
        raise HTTPException(507, "Not enough free disk space for this file")
    pid = db.uid()
    rel = f"projects/{pid}/source{ext}"
    dest = config.DATA / rel
    dest.parent.mkdir(parents=True)
    got = 0
    try:
        with open(dest, "wb") as f:
            async for b in req.stream():
                await asyncio.to_thread(f.write, b)
                got += len(b)
        if not got or size and got != size:
            raise ValueError("The upload was interrupted")
        return {"id": flow.create_project(file_rel=rel, permission_id=permission_id, title=pathlib.PurePath(name).stem, options=_clean_options(json.loads(options)), pid=pid)}
    except BaseException:
        shutil.rmtree(dest.parent, ignore_errors=True)
        raise


@api.get("/projects/{pid}")
def project(pid: str):
    p = need("projects", pid)
    sig = db.get_data(pid, "signals") or {}
    tr = db.get_data(pid, "transcript") or {}
    p["curve"] = db.get_data(pid, "curve")
    p["analysis"] = {k: sig.get(k) for k in ("facecam", "kind", "face_rate")} | {"cuts": len(sig.get("cuts", []))} if sig else None
    p["transcript"] = {k: tr.get(k) for k in ("language", "model", "engine", "speed_x")} | {"words": len(tr["words"])} if tr else None
    p["media"].get("meta", {}).pop("heatmap", None)
    p["permission"] = db.get("permissions", p["permission_id"])
    p["jobs"] = db.rows(f"SELECT {jobs.PUBLIC} FROM jobs WHERE project_id=? ORDER BY created", pid)
    p["clips"] = [_clip_card(c) for c in db.rows("SELECT * FROM clips WHERE project_id=? ORDER BY score DESC", pid)]
    p["effective"] = {"discovery": flow.discovery_options(p)}
    return p


@api.post("/projects/{pid}/{action}")
def project_action(pid: str, action: str, b: dict = Body({})):
    p = need("projects", pid)
    if action == "retry":
        flow.retry_project(pid)
    elif action == "rediscover":
        if not db.get_data(pid, "signals"):
            raise ValueError("The video has not been analyzed yet")
        db.update("projects", pid, options=merge(p["options"], _clean_options(b)))
        flow.set_stage(pid, "discover")
        jobs.enqueue("discover", project_id=pid)
    elif action == "reanalyze":
        if not p["media"].get("proxy"):
            raise ValueError("The video has not been imported yet")
        db.run("DELETE FROM project_data WHERE project_id=? AND kind IN ('signals','transcript')", pid)
        flow.set_stage(pid, "analyze")
        jobs.enqueue("analyze", project_id=pid)
        if p["media"].get("audio"):
            jobs.enqueue("transcribe", project_id=pid)
        else:
            db.put_data(pid, "transcript", {"words": [], "language": None, "model": None})
    elif action == "cancel":
        for j in db.rows("SELECT id FROM jobs WHERE project_id=? AND status IN ('queued','running')", pid):
            jobs.cancel(j["id"])
        flow.set_stage(pid, p["stage"], "failed", "Stopped by you")
        db.run("UPDATE clips SET status='failed', error='Stopped by you' WHERE project_id=? AND status IN ('queued','writing')", pid)
    elif action == "clip":
        s, e = float(b["start"]), float(b["end"])
        if not (0 <= s < e <= p["duration"] + .5) or not 3 <= e - s <= 180:
            raise ValueError("Pick a range between 3 and 180 seconds inside the video")
        from .tasks import discover as D
        from . import text as T
        tr, sig = db.get_data(pid, "transcript"), db.get_data(pid, "signals")
        if not tr or not sig:
            raise ValueError("Wait for the analysis to finish first")
        sents = T.sentences(tr["words"])
        S = D.signals(sig, tr["words"], sents, p["duration"], p["media"].get("meta", {}).get("heatmap"))
        c = D.score(S, tr["words"], sents, sig, p["media"]["info"], s, e, recommend.learned())
        cid = db.insert("clips", id=db.uid(), project_id=pid, start=s, end=e, title=c["first"][:70] or "Custom clip", category=c["category"], status="writing", score=c["score"],
                        scores=c["scores"], reasons=c["reasons"], features={**c["features"], "manual": True}, words=[w for w in tr["words"] if s - .02 <= w["s"] and w["e"] <= e + .1],
                        created=time.time(), updated=time.time())
        jobs.enqueue("write", project_id=pid, clip_id=cid, priority=20)
        flow.set_stage(pid, "clips")
        return {"id": cid}
    else:
        raise HTTPException(404)
    return {"ok": True}


@api.delete("/projects/{pid}")
def del_project(pid: str):
    need("projects", pid)
    if db.val("SELECT 1 FROM posts p JOIN clips c ON c.id=p.clip_id WHERE c.project_id=? AND p.status IN ('publishing','processing')", pid):
        raise ValueError("A clip from this project is being published right now")
    flow.delete_project(pid)
    return {"ok": True}


# ---------- clips ----------
def _clip_card(c):
    r = c["render"]
    return {k: c[k] for k in ("id", "project_id", "start", "end", "title", "category", "status", "review", "score", "scores", "reasons", "error", "created")} | {
        "duration": r.get("duration") or round(c["end"] - c["start"], 1), "layout": r.get("layout"), "poster": r["frames"][0]["rel"] if r.get("frames") else None,
        "file": r.get("file"), "category_name": NAMES.get(c["category"], c["category"]), "posts": db.val("SELECT COUNT(*) FROM posts WHERE clip_id=? AND status!='cancelled'", c["id"])}


@api.get("/clips")
def clips(q: str = "", category: str = "", review: str = "", status: str = "", sort: str = "score", limit: int = 60, offset: int = 0):
    w, a = ["1=1"], []
    if q:
        w.append("(c.title LIKE ? OR c.words LIKE ? OR p.title LIKE ?)")
        a += [f"%{q}%"] * 3
    for k, v in (("c.category", category), ("c.review", review), ("c.status", status)):
        if v:
            w.append(k + "=?")
            a.append(v)
    o = {"score": "c.score DESC", "new": "c.created DESC", "short": "c.end-c.start"}.get(sort, "c.score DESC")
    where = " AND ".join(w)
    r = db.rows(f"SELECT c.*,p.title AS project_title FROM clips c JOIN projects p ON p.id=c.project_id WHERE {where} ORDER BY {o} LIMIT ? OFFSET ?", *a, min(limit, 200), offset)
    return {"total": db.val(f"SELECT COUNT(*) FROM clips c JOIN projects p ON p.id=c.project_id WHERE {where}", *a),
            "items": [_clip_card(c) | {"project_title": c["project_title"]} for c in r]}


@api.get("/clips/{cid}")
def clip(cid: str):
    c = need("clips", cid)
    p = db.get("projects", c["project_id"])
    sig = db.get_data(p["id"], "signals") or {}
    c["edit_effective"] = flow.edit_options(p, c)
    c["project"] = {"id": p["id"], "title": p["title"], "creator_name": p["creator_name"], "duration": p["duration"], "proxy": p["media"].get("proxy"), "width": p["width"], "height": p["height"],
                    "facecam": sig.get("facecam"), "source_removed": p["media"].get("source_removed", False)}
    a, b = int(max(0, c["start"] - 15)), int(c["end"] + 16)
    c["wave"] = {"from": a, "rms": sig.get("rms", [])[a:b]}
    tr = db.get_data(p["id"], "transcript") or {"words": []}
    c["around"] = [w for w in tr["words"] if c["start"] - 15 < w["s"] < c["end"] + 15]
    c["faces"] = [f for f in sig.get("faces", []) if c["start"] - 17 < f[0] < c["end"] + 17]
    c["category_name"] = NAMES.get(c["category"], c["category"])
    c["posts"] = _posts("p.clip_id=? ORDER BY p.created DESC", cid)
    c["job"] = db.one(f"SELECT {jobs.PUBLIC} FROM jobs WHERE clip_id=? AND type='render' ORDER BY created DESC LIMIT 1", cid)
    c["weights"] = WEIGHTS
    return c


class ClipPatch(BaseModel):
    start: float | None = None
    end: float | None = None
    words: list[dict] | None = None
    edit: dict | None = None
    selected: dict | None = None
    review: str | None = Field(None, pattern="^(pending|approved|rejected)$")
    render: bool = False


@api.patch("/clips/{cid}")
def patch_clip(cid: str, b: ClipPatch):
    c = need("clips", cid)
    p = db.get("projects", c["project_id"])
    kw = {"updated": time.time()}
    s, e = b.start if b.start is not None else c["start"], b.end if b.end is not None else c["end"]
    moved = abs(s - c["start"]) + abs(e - c["end"]) > .001
    if moved:
        if not (0 <= s < e <= p["duration"] + .5) or not 3 <= e - s <= 180.5:
            raise ValueError("A clip must be 3 to 180 seconds long and inside the video")
        kw.update(start=round(s, 2), end=round(e, 2))
    if b.words is not None:
        if len(b.words) > 3000:
            raise ValueError("Too many words")
        kw["words"] = sorted(({"w": str(w["w"])[:60], "s": float(w["s"]), "e": max(float(w["s"]) + .02, float(w["e"])), "p": float(w.get("p", 1)), **({"cut": True} if w.get("cut") else {})}
                              for w in b.words if str(w.get("w", "")).strip()), key=lambda w: w["s"])
    if moved:       # extend or shrink the word list with the range, keeping corrections
        cur = kw.get("words", c["words"])
        tr = (db.get_data(p["id"], "transcript") or {"words": []})["words"]
        have = {round(w["s"], 2) for w in cur}
        lo, hi = (cur[0]["s"], cur[-1]["e"]) if cur else (1e9, -1e9)
        kw["words"] = sorted([w for w in cur if s - .05 <= w["s"] and w["e"] <= e + .1] + [w for w in tr if s - .02 <= w["s"] and w["e"] <= e + .1 and round(w["s"], 2) not in have
                                                                                               and (w["s"] < lo or w["e"] > hi)], key=lambda w: w["s"])
    if b.edit is not None:
        kw["edit"] = merge(c["edit"], _clean_edit(b.edit))
    if b.selected is not None:
        ok = {"title": lambda v: str(v)[:150], "hook": lambda v: str(v or "")[:120], "thumb_text": lambda v: str(v or "")[:80], "thumb_frame": int,
              "descriptions": lambda v: {k: str(x)[:5000] for k, x in v.items() if k in platforms.NAMES},
              "hashtags": lambda v: {k: [re.sub(r"[^\w]", "", str(t))[:50] for t in x if str(t).strip("# ")][:30] for k, x in v.items() if k in platforms.NAMES}}
        sel = {k: ok[k](v) for k, v in b.selected.items() if k in ok}
        kw["selected"] = merge(c["selected"], sel) | {"edited": sorted(set(c["selected"].get("edited", [])) | set(sel))}
        kw["title"] = kw["selected"].get("title") or c["title"]
    if b.review:
        kw["review"] = b.review
    db.update("clips", cid, **kw)
    if b.render:
        if p["media"].get("source_removed"):
            raise ValueError("The source file was removed to save space. Import the video again to re-edit.")
        flow.render_clip(cid)
    else:
        flow.emit("clip", cid)
    return {"ok": True}


@api.post("/clips/{cid}/rewrite")
def rewrite(cid: str):
    c = need("clips", cid)
    sel = c["selected"]
    sel["edited"] = []
    db.update("clips", cid, selected=sel)
    return {"job": jobs.enqueue("write", project_id=c["project_id"], clip_id=cid, priority=30)}


@api.delete("/clips/{cid}")
def del_clip(cid: str):
    c = need("clips", cid)
    for j in db.rows("SELECT id FROM jobs WHERE clip_id=? AND status IN ('queued','running')", cid):
        jobs.cancel(j["id"])
    db.run("DELETE FROM clips WHERE id=?", cid)
    for f in [c["render"].get("file")] + [x["rel"] for x in c["render"].get("frames", [])]:
        if f:
            (config.DATA / f).unlink(missing_ok=True)
    flow.emit("clip", cid)
    return {"ok": True}


def _filename(c, ext):
    return (re.sub(r"[^\w\- ]+", "", c["title"]).strip()[:60] or "clip") + ext


@api.get("/clips/{cid}/video")
def clip_video(cid: str):
    c = need("clips", cid)
    if not c["render"].get("file"):
        raise HTTPException(404, "Not rendered yet")
    return FileResponse(inside(c["render"]["file"]), media_type="video/mp4", filename=_filename(c, ".mp4"))


@api.get("/clips/{cid}/captions.srt")
def clip_srt(cid: str):
    c = need("clips", cid)
    return Response(captions.srt(c["render"].get("words", [])), media_type="application/x-subrip",
                    headers={"Content-Disposition": f'attachment; filename="{_filename(c, ".srt").encode("ascii", "ignore").decode() or "clip.srt"}"'})


@api.get("/clips/{cid}/cover.jpg")
def clip_cover(cid: str, frame: int = 0, text: str = ""):
    c = need("clips", cid)
    fr = c["render"].get("frames") or []
    if not fr:
        raise HTTPException(404, "Not rendered yet")
    out = config.DATA / "tmp" / f"cover-{secrets.token_hex(6)}.jpg"
    out.parent.mkdir(exist_ok=True)
    captions.cover(inside(fr[max(0, min(frame, len(fr) - 1))]["rel"]), text[:80], out)
    d = out.read_bytes()
    out.unlink()
    return Response(d, media_type="image/jpeg")


@api.get("/clips/{cid}/package.zip")
def clip_package(cid: str):
    """Everything needed to post by hand."""
    c = need("clips", cid)
    if not c["render"].get("file"):
        raise HTTPException(404, "Not rendered yet")
    (config.DATA / "tmp").mkdir(exist_ok=True)
    out = config.DATA / "tmp" / f"package-{cid}.zip"
    s = c["selected"]
    lines = [c["title"], ""]
    for k in platforms.NAMES:
        lines += [k.upper(), (s.get("descriptions") or {}).get(k, ""), " ".join("#" + t for t in (s.get("hashtags") or {}).get(k, [])), ""]
    with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
        z.write(inside(c["render"]["file"]), "clip.mp4")
        z.writestr("captions.srt", captions.srt(c["render"].get("words", [])))
        z.writestr("post.txt", "\n".join(lines))
        if c["render"].get("frames"):
            cov = config.DATA / "tmp" / f"cover-{cid}.jpg"
            captions.cover(inside(c["render"]["frames"][min(s.get("thumb_frame", 0), len(c["render"]["frames"]) - 1)]["rel"]), s.get("thumb_text", ""), cov)
            z.write(cov, "cover.jpg")
            cov.unlink()
    return FileResponse(out, filename=_filename(c, ".zip"))


@app.get("/media/{rel:path}", dependencies=[Depends(login)])
def media(rel: str):
    p = inside(rel)
    if p.suffix not in (".mp4", ".jpg", ".png", ".webp") or not p.is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(p, headers={"Cache-Control": "private, max-age=86400"})


# ---------- creators ----------
class Creator(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    kind: str = Field(pattern="^(youtube|twitch|kick|folder)$")
    url: str = Field(min_length=2, max_length=1000)
    permission_id: str
    monitor: bool = False
    interval_min: int = Field(60, ge=10, le=10080)
    auto_publish: bool = False
    account_ids: list[str] = []
    options: dict = {}


def _check_creator(b):
    if bad := publisher.permission_problem(b.permission_id):
        raise ValueError(bad)
    if b.kind == "folder":
        d = pathlib.Path(b.url)
        if not d.is_dir():
            raise ValueError("That folder does not exist on the server")
        if d.resolve() == config.DATA or config.DATA.is_relative_to(d.resolve()) or d.resolve().is_relative_to(config.DATA):
            raise ValueError("Pick a folder outside the app's own data folder")
    elif not re.match(rf"https?://(www\.)?{b.kind}\.(com|tv)/.+", b.url):
        raise ValueError(f"Enter the channel's {b.kind} link")


@api.get("/creators")
def creators():
    out = []
    for c in db.rows("SELECT * FROM creators ORDER BY created DESC"):
        c["permission"] = db.get("permissions", c["permission_id"])
        c["problem"] = publisher.permission_problem(c["permission_id"])
        c["items"] = db.rows("SELECT * FROM creator_items WHERE creator_id=? ORDER BY seen DESC, rowid DESC LIMIT 12", c["id"])
        out.append(c)
    return out


@api.post("/creators")
def add_creator(b: Creator):
    _check_creator(b)
    if db.val("SELECT 1 FROM creators WHERE url=?", b.url):
        raise ValueError("That source is already on the list")
    d = b.model_dump()
    d["options"] = _clean_options(d["options"])
    return {"id": db.insert("creators", id=db.uid(), created=time.time(), **{k: int(v) if isinstance(v, bool) else v for k, v in d.items()})}


@api.patch("/creators/{cid}")
def edit_creator(cid: str, b: dict = Body()):
    c = need("creators", cid)
    n = Creator(**{**{k: c[k] for k in Creator.model_fields}, **b})
    _check_creator(n)
    d = n.model_dump()
    d["options"] = _clean_options(d["options"])
    db.update("creators", cid, **{k: int(v) if isinstance(v, bool) else v for k, v in d.items()})
    return {"ok": True}


@api.post("/creators/{cid}/check")
def check_creator(cid: str):
    n = monitor.check(need("creators", cid))
    c = db.get("creators", cid)
    if c["last_error"]:
        raise ValueError(c["last_error"])
    return {"new": n}


@api.post("/creators/items/{iid}/import")
def import_item(iid: str):
    need("creator_items", iid)
    monitor.queue_item(iid)
    return db.get("creator_items", iid)


@api.delete("/creators/{cid}")
def del_creator(cid: str):
    db.run("DELETE FROM creators WHERE id=?", cid)
    return {"ok": True}


# ---------- accounts ----------
@api.get("/accounts")
def accounts():
    rows = db.rows("SELECT id,platform,name,avatar,status,expires_at,meta,created FROM accounts ORDER BY created")
    for a in rows:
        a["followers"] = db.val("SELECT followers FROM account_metrics WHERE account_id=? ORDER BY ts DESC LIMIT 1", a["id"])
        a["posts"] = db.val("SELECT COUNT(*) FROM posts WHERE account_id=? AND status='published'", a["id"])
    apps = db.setting("platform_apps")
    return {"accounts": rows, "platforms": {n: {"configured": n in apps, "redirect": f"{config.PUBLIC_URL}/oauth/{n}/callback", "modes": platforms.get(n).MODES} for n in platforms.NAMES},
            "key_location": security.key_location()}


class AppKeys(BaseModel):
    client_id: str = Field(min_length=4, max_length=300)
    client_secret: str = Field(min_length=4, max_length=300)


@api.put("/platforms/{name}/app")
def set_app(name: str, b: AppKeys):
    if name not in platforms.NAMES:
        raise HTTPException(404)
    db.set_setting("platform_apps", {**db.setting("platform_apps"), name: security.seal({"client_id": b.client_id.strip(), "client_secret": b.client_secret.strip()})})
    return {"ok": True}


@api.delete("/platforms/{name}/app")
def del_app(name: str):
    a = db.setting("platform_apps")
    a.pop(name, None)
    db.set_setting("platform_apps", a)
    return {"ok": True}


@api.post("/platforms/{name}/connect")
def connect(name: str):
    if name not in platforms.NAMES:
        raise HTTPException(404)
    a = publisher.app_credentials(name)
    if not a:
        raise ValueError("Add the app keys for this platform first")
    st, ver = secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    db.run("DELETE FROM oauth_states WHERE created<?", time.time() - 900)
    db.insert("oauth_states", state=st, platform=name, verifier=ver, created=time.time())
    return {"url": platforms.get(name).auth_url(a, f"{config.PUBLIC_URL}/oauth/{name}/callback", st, ver)}


@app.get("/oauth/{name}/callback", dependencies=[Depends(login)])
def callback(name: str, state: str = "", code: str = "", error: str = "", error_description: str = ""):
    s = db.one("SELECT * FROM oauth_states WHERE state=? AND platform=? AND created>?", state, name, time.time() - 900)
    db.run("DELETE FROM oauth_states WHERE state=?", state)     # single use
    from urllib.parse import quote
    back = lambda m, ok: RedirectResponse(f"/#/accounts?{'ok' if ok else 'error'}={quote(m)}", 303)
    if not s:
        return back("That sign-in link expired. Start again.", False)
    if error or not code:
        return back(error_description or error or "Sign-in was cancelled", False)
    try:
        found = platforms.get(name).exchange(publisher.app_credentials(name), code, f"{config.PUBLIC_URL}/oauth/{name}/callback", s["verifier"])
    except (platforms.Transient, platforms.Rejected, platforms.Reconnect) as e:
        return back(str(e), False)
    for a in found:
        tok = security.seal(a["token"])
        if old := db.val("SELECT id FROM accounts WHERE platform=? AND ext_id=?", name, a["ext_id"]):
            db.update("accounts", old, name=a["name"], avatar=a["avatar"], token_enc=tok, expires_at=a["expires_at"], status="connected", meta=a["meta"])
        else:
            db.insert("accounts", id=db.uid(), platform=name, ext_id=a["ext_id"], name=a["name"], avatar=a["avatar"], token_enc=tok, expires_at=a["expires_at"],
                      status="connected", meta=a["meta"], created=time.time())
    db.log("info", "account", f"Connected {', '.join(a['name'] for a in found)} on {name}")
    return back("Connected " + ", ".join(a["name"] for a in found), True)


@api.get("/accounts/{aid}/options")
def account_options(aid: str):
    a = need("accounts", aid)
    try:
        return platforms.get(a["platform"]).options(publisher.account_token(a), a["meta"])
    except platforms.Reconnect as e:
        db.update("accounts", aid, status="reconnect")
        raise ValueError(str(e))
    except (platforms.Transient, platforms.Rejected) as e:
        raise ValueError(str(e))


@api.delete("/accounts/{aid}")
def del_account(aid: str):
    need("accounts", aid)
    db.run("UPDATE posts SET status='cancelled', error='The account was disconnected' WHERE account_id=? AND status IN ('draft','scheduled')", aid)
    db.run("DELETE FROM accounts WHERE id=?", aid)
    return {"ok": True}


# ---------- posts ----------
def _posts(where, *a):
    rows = db.rows("SELECT p.id,p.clip_id,p.account_id,p.platform,p.status,p.mode,p.scheduled_at,p.title,p.description,p.hashtags,p.privacy,p.options,p.error,p.remote_url,p.attempts,"
                   "p.published_at,p.created,a.name AS account_name,c.render,c.review AS clip_review FROM posts p LEFT JOIN accounts a ON a.id=p.account_id LEFT JOIN clips c ON c.id=p.clip_id WHERE " + where, *a)
    for r in rows:
        rd = r.pop("render") or {}
        r["poster"] = rd["frames"][0]["rel"] if rd.get("frames") else None
    return rows


@api.get("/posts")
def posts(start: float = 0, end: float = 4e10, status: str = ""):
    if status:
        return _posts("p.status=? ORDER BY p.scheduled_at", status)
    return _posts("COALESCE(p.published_at,p.scheduled_at) BETWEEN ? AND ? AND p.status!='cancelled' ORDER BY p.scheduled_at", start, end)


class NewPost(BaseModel):
    clip_id: str
    platform: str
    account_id: str | None = None
    mode: str = "manual"
    scheduled_at: float | None = None
    auto_time: bool = False
    title: str | None = Field(None, max_length=150)
    description: str | None = Field(None, max_length=5000)
    hashtags: list[str] | None = None
    privacy: str | None = None
    options: dict = {}
    approve: bool = False
    force: bool = False


@api.post("/posts")
def new_post(b: NewPost):
    d = b.model_dump()
    if d.pop("auto_time"):
        d["scheduled_at"] = publisher.next_slot(b.account_id, b.platform)
    if d["hashtags"] is not None:
        d["hashtags"] = [t for x in d["hashtags"] if (t := re.sub(r"[^\w]", "", x))]
    return {"id": publisher.create(**d)}


@api.get("/posts/check")
def post_check(clip_id: str, platform: str, account_id: str = ""):
    return {"duplicates": publisher.duplicates(need("clips", clip_id), account_id or None, platform), "next_slot": publisher.next_slot(account_id or None, platform)}


@api.patch("/posts/{pid}")
def edit_post(pid: str, b: dict = Body()):
    p = need("posts", pid)
    if p["status"] not in ("draft", "scheduled", "manual", "failed"):
        raise ValueError("This post can no longer be changed")
    kw = {}
    if "scheduled_at" in b:
        kw["scheduled_at"] = float(b["scheduled_at"])
        if p["status"] == "manual" and kw["scheduled_at"] > time.time():
            kw["status"] = "scheduled"
    for k, n in (("title", 150), ("description", 5000), ("privacy", 60)):
        if k in b:
            kw[k] = str(b[k] or "")[:n] or None
    if "hashtags" in b:
        kw["hashtags"] = [t for x in b["hashtags"] if (t := re.sub(r"[^\w]", "", str(x)))]
    if isinstance(b.get("options"), dict):
        kw["options"] = b["options"]
    if p["upload_state"] and set(kw) - {"scheduled_at", "status"}:
        raise ValueError("The upload has already started, so the text can no longer change")
    db.update("posts", pid, **kw)
    publisher.emit(pid)
    return {"ok": True}


class Metrics(BaseModel):
    views: float = Field(ge=0)
    likes: float = Field(0, ge=0)
    comments: float = Field(0, ge=0)
    shares: float = Field(0, ge=0)
    avg_view_seconds: float | None = Field(None, ge=0)


@api.post("/posts/{pid}/metrics")
def manual_metrics(pid: str, b: Metrics):
    p = need("posts", pid)
    if p["status"] != "published":
        raise ValueError("Mark this post as published first")
    m = b.model_dump()
    if m["avg_view_seconds"] and p["features"].get("seconds"):
        m["retention"] = min(1.5, m["avg_view_seconds"] / p["features"]["seconds"])
    publisher.add_metrics(pid, "manual", **m)
    return {"ok": True}


@api.post("/posts/{pid}/{action}")
def post_action(pid: str, action: str, b: dict = Body({})):
    p = need("posts", pid)
    st, now = p["status"], time.time()
    allowed = {"approve": ("draft",), "retry": ("failed",), "cancel": ("draft", "scheduled", "manual", "failed", "check", "inbox"), "posted": ("manual", "inbox", "check", "processing"),
               "not_posted": ("check",), "now": ("draft", "scheduled")}
    if action not in allowed:
        raise HTTPException(404)
    if st not in allowed[action]:
        raise ValueError(f"This post is {st}, so that is not possible")
    if action == "approve":
        kw = {"status": "scheduled", "approved_at": now}
    elif action == "now":
        kw = {"status": "scheduled", "approved_at": now, "scheduled_at": now, "next_try": 0}
    elif action == "retry":
        kw = {"status": "scheduled", "attempts": 0, "next_try": 0, "error": None}
        if p["platform"] == "tiktok":       # keep the id so TikTok can be asked whether the last try went through
            kw["upload_state"] = {k: v for k, v in (p["upload_state"] or {}).items() if k == "publish_id"}
        elif p["platform"] == "instagram":
            kw["upload_state"] = {}
    elif action == "not_posted":
        kw = {"status": "scheduled", "attempts": 0, "next_try": 0, "error": None, "upload_state": {}}
    elif action == "cancel":
        kw = {"status": "cancelled"}
    else:
        url = str(b.get("url") or "").strip()
        if url and not re.match(r"https://([\w-]+\.)*(tiktok\.com|youtube\.com|youtu\.be|instagram\.com)/", url):
            raise ValueError("Paste the link to the live post")
        t = publisher.local_time(now)
        m = re.search(r"/video/(\d+)", url) if p["platform"] == "tiktok" else re.search(r"(?:shorts/|v=|youtu\.be/)([\w-]{11})", url) if p["platform"] == "youtube" else None
        kw = {"status": "published", "published_at": now, "remote_url": url or None, "remote_id": m[1] if m else p["remote_id"], "error": None,
              "features": {**p["features"], "hour": t.hour, "weekday": t.weekday()}}
    if not db.run("UPDATE posts SET status=? WHERE id=? AND status=?", kw["status"], pid, st):
        raise ValueError("This post changed in the meantime. Refresh and try again.")
    db.update("posts", pid, **kw)
    publisher.emit(pid)
    if action in ("now", "retry", "not_posted"):
        threading.Thread(target=publisher.tick, daemon=True).start()
    return {"ok": True}


# ---------- analytics ----------
@api.get("/analytics")
def analytics(account_id: str = "", days: int = 30):
    since = time.time() - days * 86400
    a = account_id or None
    rows = db.rows("""SELECT p.id,p.title,p.platform,p.account_id,p.published_at,p.remote_url,p.features,p.clip_id,m.views,m.likes,m.comments,m.shares,m.saves,m.watch_seconds,
        m.avg_view_seconds,m.retention,m.followers,m.source,m.ts,a.name AS account_name FROM posts p LEFT JOIN metrics m ON m.post_id=p.id AND m.ts=(SELECT MAX(ts) FROM metrics x WHERE x.post_id=p.id)
        LEFT JOIN accounts a ON a.id=p.account_id WHERE p.status='published' AND p.published_at>? AND (? IS NULL OR p.account_id=?) ORDER BY m.views DESC""", since, a, a)
    # daily gain: each reading minus the previous one for that post
    daily, prev = {}, {}
    for m in db.rows("SELECT m.post_id,m.ts,m.views FROM metrics m JOIN posts p ON p.id=m.post_id WHERE m.views IS NOT NULL AND (? IS NULL OR p.account_id=?) ORDER BY m.ts", a, a):
        gain = max(0, m["views"] - prev.get(m["post_id"], 0))
        prev[m["post_id"]] = m["views"]
        if m["ts"] > since:
            d = publisher.local_time(m["ts"]).strftime("%Y-%m-%d")
            daily[d] = daily.get(d, 0) + gain
    s = lambda k: sum(r[k] or 0 for r in rows)
    known = [r["retention"] for r in rows if r["retention"] is not None]
    return {"posts": rows, "daily": [{"day": d, "views": v} for d, v in sorted(daily.items())],
            "followers": db.rows("SELECT f.account_id,f.ts,f.followers,a.name,a.platform FROM account_metrics f JOIN accounts a ON a.id=f.account_id WHERE f.ts>? AND (? IS NULL OR f.account_id=?) ORDER BY f.ts", since, a, a),
            "totals": {k: s(k) for k in ("views", "likes", "comments", "shares", "watch_seconds", "followers")} | {"retention": sum(known) / len(known) if known else None, "posts": len(rows)},
            "advice": recommend.advice(a), "learned": recommend.learned([a] if a else None), "categories": NAMES}


@api.post("/analytics/refresh")
def refresh_metrics():
    return {"updated": publisher.collect(force=True)}


# ---------- workers (dashboard side) ----------
@api.get("/workers")
def workers():
    st = db.rows("SELECT type, COUNT(*) n, SUM(status='failed') failed, SUM(recoveries) recoveries, AVG(CASE WHEN status='done' THEN finished-started END) avg_seconds "
                 "FROM jobs WHERE created>? GROUP BY type", time.time() - 30 * 86400)
    return {"devices": _devices(), "stats": st, "queue": db.rows(f"SELECT {jobs.PUBLIC},(SELECT title FROM projects WHERE id=project_id) AS project_title FROM jobs ORDER BY "
            "CASE status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END, COALESCE(finished,created) DESC LIMIT 60"), "server": f"{config.PORT}", "commands": {}}


class DevicePatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=60)
    role: str | None = Field(None, pattern="^(auto|heavy|light)$")
    paused: bool | None = None


_commands = {}


@api.patch("/workers/{did}")
def edit_device(did: str, b: DevicePatch):
    need("devices", did)
    db.update("devices", did, **{k: int(v) if isinstance(v, bool) else v for k, v in b.model_dump().items() if v is not None})
    return {"ok": True}


@api.post("/workers/{did}/{action}")
def device_action(did: str, action: str):
    need("devices", did)
    if action == "approve":
        db.update("devices", did, status="approved")
    elif action == "revoke":
        db.update("devices", did, status="revoked")
        for jid in jobs.release("device_id=?", (did,), "device removed"):
            flow.failed(db.get("jobs", jid))
    elif action in ("benchmark", "restart"):
        _commands[did] = action
    elif action == "forget":
        jobs.release("device_id=?", (did,), "device removed")
        db.run("DELETE FROM devices WHERE id=?", did)
    else:
        raise HTTPException(404)
    return {"ok": True}


@api.post("/jobs/{jid}/{action}")
def job_action(jid: str, action: str):
    j = need("jobs", jid)
    if action == "retry":
        if not jobs.retry(jid):
            raise ValueError("That job cannot be retried, or an identical one is already running")
        if j["type"] == "render":
            db.update("clips", j["clip_id"], status="queued", error=None)
        flow.set_stage(j["project_id"], j["type"] if not j["clip_id"] else "clips")
    elif action == "cancel":
        jobs.cancel(jid)
        flow.failed({**j, "error": "Stopped by you"})
    else:
        raise HTTPException(404)
    return {"ok": True}


# ---------- settings ----------
@api.get("/settings")
def settings():
    return {k: db.setting(k) for k in ("edit", "discovery", "brand", "ai", "publishing", "storage")} | {
        "presets": captions.PRESETS, "whisper_models": ["auto", "tiny", "base", "small", "medium", "distil-large-v3", "large-v3-turbo", "large-v3"], "defaults": config.DEFAULT_SETTINGS,
        "data_dir": str(config.DATA), "learned": recommend.learned(), "categories": NAMES}


@api.patch("/settings")
def set_settings(b: dict = Body()):
    num = lambda v, a, z: max(a, min(z, float(v)))
    for k, v in b.items():
        if k == "edit":
            v = _clean_edit(v)
        elif k == "discovery":
            v = _clean_options({"discovery": merge(db.setting("discovery"), v)})["discovery"]
        elif k == "brand":
            v = {q: x for q, x in v.items() if q in ("handle", "logo_pos", "logo_scale", "logo_opacity", "color", "logo")}
            if "logo" in v and v["logo"] is not None:
                v.pop("logo")
            if "handle" in v:
                v["handle"] = str(v["handle"])[:40]
            if "logo_pos" in v and v["logo_pos"] not in ("tl", "tc", "tr", "bl", "bc", "br"):
                raise ValueError("Unknown logo position")
            if "color" in v and not re.fullmatch(r"#[0-9a-fA-F]{6}", v["color"]):
                raise ValueError("Pick a colour like #FF5A3C")
            for q, a, z in (("logo_scale", .05, .5), ("logo_opacity", .1, 1)):
                if q in v:
                    v[q] = num(v[q], a, z)
        elif k == "ai":
            v = {q: x for q, x in v.items() if q in config.DEFAULT_SETTINGS["ai"]}
        elif k == "publishing":
            v = {q: x for q, x in v.items() if q in config.DEFAULT_SETTINGS["publishing"]}
            if "slots" in v and (not v["slots"] or not all(re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", s) for s in v["slots"])):
                raise ValueError("Enter posting times like 17:30")
            if "min_gap_minutes" in v:
                v["min_gap_minutes"] = int(num(v["min_gap_minutes"], 0, 1440))
            if "tz_offset_minutes" in v:
                v["tz_offset_minutes"] = int(num(v["tz_offset_minutes"], -840, 840))
        elif k == "storage":
            v = {"keep_source_days": int(num(v.get("keep_source_days", 0), 0, 3650))}
        else:
            raise ValueError("Unknown setting")
        cur = json.loads(db.val("SELECT value FROM settings WHERE key=?", k) or "{}")
        db.set_setting(k, merge(cur, v))
    return {"ok": True}


@api.put("/settings/logo")
async def set_logo(req: Request):
    import io
    from PIL import Image
    d = await req.body()
    if len(d) > 8 << 20:
        raise ValueError("Use an image under 8 MB")
    try:
        im = Image.open(io.BytesIO(d))
        if im.format not in ("PNG", "JPEG", "WEBP"):
            raise OSError
        im = im.convert("RGBA")
        im.thumbnail((1000, 1000))
    except (OSError, Image.DecompressionBombError):
        raise ValueError("Use a PNG, JPEG or WebP image")
    rel = f"brand/logo-{secrets.token_hex(4)}.png"
    (config.DATA / "brand").mkdir(exist_ok=True)
    im.save(config.DATA / rel)
    cur = json.loads(db.val("SELECT value FROM settings WHERE key='brand'") or "{}")
    db.set_setting("brand", merge(cur, {"logo": rel}))
    return {"logo": rel}


@api.post("/settings/password")
def change_password(b: dict = Body()):
    if not security.check_password(str(b.get("old", "")), db.setting("admin")):
        raise ValueError("The current password is wrong")
    db.set_setting("admin", security.hash_password(Password(password=b.get("new", "")).password))
    db.run("DELETE FROM sessions")
    return {"ok": True}


app.include_router(api)


# ---------- worker API ----------
def device(req: Request):
    d = db.get("devices", req.headers.get("x-device", ""))
    if not d or not security.same(d["secret_hash"], security.sha(req.headers.get("x-secret", ""))):
        raise HTTPException(401, "Unknown device")
    if d["status"] != "approved":
        raise HTTPException(403, "Device not approved")
    return d


W = APIRouter(prefix="/api/worker")


@W.get("/hello")
def hello():
    return {"app": "zac-clip-ai", "version": __version__, "data": str(config.DATA)}


class Register(BaseModel):
    name: str = Field(max_length=100)
    secret: str = Field(min_length=20, max_length=200)
    boot_id: str
    version: str
    role: str = Field(pattern="^(auto|heavy|light)$")
    capabilities: list[str]
    hardware: dict
    proof: str | None = None


@W.post("/register")
def register(b: Register, req: Request):
    did = req.headers.get("x-device", "")
    if not re.fullmatch(r"[0-9a-f]{12}", did):
        raise HTTPException(400, "Bad device id")
    local = security.same(b.proof, INSTANCE)        # can read the server's private data folder, so it is the same machine
    d, now = db.get("devices", did), time.time()
    if d and not security.same(d["secret_hash"], security.sha(b.secret)):
        raise HTTPException(401, "Device secret does not match")
    if not d:
        if not local and db.val("SELECT COUNT(*) FROM devices WHERE status='pending'") >= 20:
            raise HTTPException(429, "Too many devices are waiting for approval")
        db.insert("devices", id=did, name=b.name, secret_hash=security.sha(b.secret), status="approved" if local else "pending", role=b.role, created=now)
        db.log("info", "worker", f"{b.name} {'joined' if local else 'was found and is waiting for approval'}", did)
        d = db.get("devices", did)
    restarted = d["boot_id"] and d["boot_id"] != b.boot_id
    db.update("devices", did, address=req.client.host if req.client else None, boot_id=b.boot_id, version=b.version, capabilities=b.capabilities, hardware=b.hardware, last_seen=now,
              restarts=d["restarts"] + bool(restarted))
    if restarted:       # its old process is gone, so its jobs can resume right away instead of waiting for leases
        for jid in jobs.release("device_id=?", (did,), "worker restarted"):
            flow.failed(db.get("jobs", jid))
    bus.publish("worker", {"id": did})
    return {"status": d["status"], "shared": local}


@W.post("/stats")
def worker_stats(b: dict = Body(), d=Depends(device)):
    db.update("devices", d["id"], stats=b.get("stats") or {}, capabilities=b.get("capabilities") or d["capabilities"], last_seen=time.time())
    bus.publish("worker", {"id": d["id"], "stats": b.get("stats")})
    return {"command": _commands.pop(d["id"], None)}


@W.post("/claim")
def worker_claim(b: dict = Body({}), d=Depends(device)):
    db.run("UPDATE devices SET last_seen=? WHERE id=?", time.time(), d["id"])
    while j := jobs.claim(d, b.get("busy", [])):
        try:
            p = flow.payload(j)
        except Exception as e:
            if jobs.fail(j["id"], f"Could not prepare the job: {type(e).__name__}: {e}", permanent=True):
                flow.failed(db.get("jobs", j["id"]))
            continue
        if p is None:
            jobs.fail(j["id"], "The project was deleted or its permission is no longer valid", permanent=True)
            flow.failed(db.get("jobs", j["id"]))
            continue
        return {"job": {"id": j["id"], "type": j["type"], "payload": {**p, **j["payload"]}, "checkpoint": j["checkpoint"], "attempts": j["attempts"]}}
    return {"job": None}


@W.post("/jobs/{jid}/heartbeat")
def worker_heartbeat(jid: str, b: dict = Body(), d=Depends(device)):
    db.run("UPDATE devices SET last_seen=? WHERE id=?", time.time(), d["id"])
    return {"ok": jobs.heartbeat(jid, d["id"], b.get("progress"), b.get("message"), b.get("checkpoint"))}


@W.post("/jobs/{jid}/complete")
def worker_complete(jid: str, b: dict = Body(), d=Depends(device)):
    j = jobs.owned(jid, d["id"])
    if not j:
        raise HTTPException(409, "This job was reassigned or cancelled")
    try:
        flow.complete(j, b["result"])
    except Exception as e:
        if jobs.fail(jid, f"Result could not be saved: {type(e).__name__}: {e}"):
            flow.failed(db.get("jobs", jid))
        raise HTTPException(422, "Result rejected")
    r = b["result"] if isinstance(b["result"], dict) else {}
    db.update("jobs", jid, metrics={"seconds": b.get("seconds"), **{k: r[k] for k in ("speed_x", "fps_render", "engine", "encoder", "model") if r.get(k)}})
    return {"ok": True}


@W.post("/jobs/{jid}/fail")
def worker_fail(jid: str, b: dict = Body(), d=Depends(device)):
    if not jobs.owned(jid, d["id"]):
        raise HTTPException(409, "This job was reassigned or cancelled")
    if jobs.fail(jid, str(b.get("error", "Unknown error")), bool(b.get("permanent"))):
        flow.failed(db.get("jobs", jid))
    return {"ok": True}


@W.api_route("/files/{rel:path}", methods=["GET", "HEAD"])
def worker_get(rel: str, d=Depends(device)):
    p = inside(rel)
    if not rel.startswith(("projects/", "brand/")) or not p.is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(p)


@W.put("/files/{rel:path}")
async def worker_put(rel: str, job: str, req: Request, d=Depends(device)):
    j = jobs.owned(job, d["id"])
    p = inside(rel)
    if not j or not rel.startswith(f"projects/{j['project_id']}/") or p.suffix.lower() not in sources.VIDEO_EXT | {".jpg", ".flac", ".vtt"}:
        raise HTTPException(403, "Not allowed")     # a device may only write files for the job it holds
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + "." + secrets.token_hex(4) + ".part")
    try:
        with open(tmp, "wb") as f:
            async for b in req.stream():
                await asyncio.to_thread(f.write, b)
        os.replace(tmp, p)
    finally:
        tmp.unlink(missing_ok=True)
    return {"ok": True}


app.include_router(W)


@app.get("/healthz")
def healthz():
    return {"ok": db.val("SELECT 1") == 1}


app.mount("/fonts", StaticFiles(directory=config.FONTS), name="fonts")
app.mount("/", StaticFiles(directory=config.WEB, html=True), name="web")
