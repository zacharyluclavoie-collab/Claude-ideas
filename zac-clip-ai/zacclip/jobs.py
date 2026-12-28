"""Shared job queue: leases, checkpoints, retries, recovery and duplicate prevention."""
import sqlite3
import time

from . import bus, config, db

# type -> (weight, capabilities needed, base priority)
TYPES = {
    "import": ("heavy", {"media"}, 30),
    "transcribe": ("heavy", {"whisper"}, 25),
    "analyze": ("heavy", {"media", "vision"}, 25),
    "discover": ("light", set(), 40),
    "write": ("light", set(), 35),
    "render": ("heavy", {"media", "vision"}, 20),
}
LIGHT_GRACE = 20      # seconds a light job waits for a light device before a heavy one may take it
PUBLIC = ("id,type,project_id,clip_id,status,priority,weight,attempts,max_attempts,recoveries,device_id,progress,message,"
          "error,not_before,created,started,finished,metrics")


def view(jid):
    return db.one(f"SELECT {PUBLIC} FROM jobs WHERE id=?", jid)


def _emit(jid):
    j = view(jid)
    if j:
        bus.publish("job", j)


def enqueue(type_, payload=None, project_id=None, clip_id=None, dedupe=None, priority=0):
    """Returns the job id. An identical active job is returned instead of a duplicate."""
    weight, _, base = TYPES[type_]
    dedupe = dedupe or f"{type_}:{clip_id or project_id}"
    jid = db.uid()
    try:
        db.insert("jobs", id=jid, type=type_, project_id=project_id, clip_id=clip_id, payload=payload or {}, status="queued",
                  priority=base + priority, weight=weight, dedupe_key=dedupe, created=time.time())
    except sqlite3.IntegrityError:
        return db.val("SELECT id FROM jobs WHERE dedupe_key=? AND status IN ('queued','running')", dedupe)
    _emit(jid)
    return jid


def light_device_online():
    return bool(db.val("SELECT 1 FROM devices WHERE status='approved' AND paused=0 AND role='light' AND last_seen>?",
                       time.time() - 30))


def claim(device, busy_types=()):
    """Atomically hand the best queued job to this device, or None."""
    if device["paused"]:
        return None
    caps, now, role = set(device["capabilities"]), time.time(), device["role"]
    defer_light = role != "light" and light_device_online()
    with db.tx():
        for j in db.rows("SELECT * FROM jobs WHERE status='queued' AND not_before<=? ORDER BY priority DESC, created LIMIT 200", now):
            weight, need, _ = TYPES[j["type"]]
            if not need <= caps or (role == "light" and weight == "heavy"):
                continue
            if j["type"] == "transcribe" and "transcribe" in busy_types:
                continue   # one speech model per device
            if weight == "light" and defer_light and now - max(j["created"], j["not_before"]) < LIGHT_GRACE:
                continue
            db.update("jobs", j["id"], status="running", device_id=device["id"], lease_until=now + config.LEASE,
                      attempts=j["attempts"] + 1, started=now, error=None, message="Starting")
            j["attempts"] += 1
            break
        else:
            return None
    _emit(j["id"])
    return j


def owned(jid, device_id):
    j = db.get("jobs", jid)
    return j if j and j["status"] == "running" and j["device_id"] == device_id else None


def heartbeat(jid, device_id, progress=None, message=None, checkpoint=None):
    """Extends the lease. False tells the worker to stop: the job was cancelled or reassigned."""
    j = owned(jid, device_id)
    if not j:
        return False
    kw = {"lease_until": time.time() + config.LEASE}
    if progress is not None:
        kw["progress"] = max(0, min(1, progress))
    if message is not None:
        kw["message"] = message[:300]
    if checkpoint is not None:
        kw["checkpoint"] = checkpoint
        kw["attempts"] = 1      # real progress was made, so earlier crashes no longer count against it
    db.update("jobs", jid, **kw)
    _emit(jid)
    return True


def fail(jid, error, permanent=False):
    """Retry with backoff, or give up. Returns True when the failure is final."""
    j = db.get("jobs", jid)
    final = permanent or j["attempts"] >= j["max_attempts"]
    if final:
        db.update("jobs", jid, status="failed", error=error[:2000], finished=time.time(), lease_until=None)
    else:
        delay = min(600, 5 * 3 ** (j["attempts"] - 1))
        db.update("jobs", jid, status="queued", error=error[:2000], not_before=time.time() + delay, device_id=None,
                  lease_until=None, message=f"Retrying in {delay} s")
    db.log("error" if final else "warn", "job", f"{j['type']} {'failed' if final else 'will retry'}: {error[:300]}", jid)
    _emit(jid)
    return final


def release(where, args, reason):
    """Put interrupted jobs back in the queue, keeping their checkpoints. Returns ids that ran out of attempts."""
    dead = []
    for j in db.rows(f"SELECT * FROM jobs WHERE status='running' AND {where}", *args):
        if j["attempts"] >= j["max_attempts"]:
            fail(j["id"], f"Interrupted {j['attempts']} times without progress ({reason})", permanent=True)
            dead.append(j["id"])
            continue
        db.update("jobs", j["id"], status="queued", device_id=None, lease_until=None, recoveries=j["recoveries"] + 1,
                  not_before=0, message=f"Recovered: {reason}")
        db.log("warn", "recovery", f"{j['type']} job recovered ({reason}), resuming from "
               + ("its checkpoint" if j["checkpoint"] else "the start"), j["id"])
        _emit(j["id"])
    return dead


def reap():
    return release("lease_until<?", (time.time(),), "worker stopped responding")


def cancel(jid):
    n = db.run("UPDATE jobs SET status='cancelled', finished=?, lease_until=NULL, message='Cancelled' "
               "WHERE id=? AND status IN ('queued','running')", time.time(), jid)
    _emit(jid)
    return bool(n)


def retry(jid):
    j = db.get("jobs", jid)
    if not j or j["status"] not in ("failed", "cancelled"):
        return False
    try:
        db.update("jobs", jid, status="queued", attempts=0, not_before=0, error=None, finished=None, device_id=None,
                  message="Queued again")
    except sqlite3.IntegrityError:
        return False    # an identical job is already active
    _emit(jid)
    return True
