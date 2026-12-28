import json
import time

from helpers import permission
from zacclip import config, db, jobs


def device(id_="a", role="auto", caps=("media", "whisper", "vision"), **kw):
    db.insert("devices", id=id_, name=id_, status="approved", role=role, capabilities=list(caps), last_seen=time.time(), **kw)
    return db.get("devices", id_)


def test_identical_active_jobs_are_not_duplicated():
    a = jobs.enqueue("render", clip_id="c1")
    assert jobs.enqueue("render", clip_id="c1") == a and jobs.enqueue("render", clip_id="c2") != a
    assert db.val("SELECT COUNT(*) FROM jobs") == 2


def test_two_computers_never_get_the_same_job():
    import threading
    ds = [device(f"d{i}") for i in range(4)]
    for i in range(60):
        jobs.enqueue("render", clip_id=f"c{i}")
    got = []

    def pull(d):
        while j := jobs.claim(d):
            got.append(j["id"])
    ts = [threading.Thread(target=pull, args=(d,)) for d in ds]
    [t.start() for t in ts], [t.join() for t in ts]
    assert len(got) == 60 == len(set(got))


def test_dead_worker_job_resumes_from_checkpoint_on_another():
    a, b = device("a"), device("b")
    jid = jobs.enqueue("transcribe", project_id="p")
    jobs.claim(a)
    assert jobs.heartbeat(jid, "a", .4, "x", {"done": 3})
    db.update("jobs", jid, lease_until=time.time() - 1)
    jobs.reap()
    j = jobs.claim(b)
    assert j["id"] == jid and j["checkpoint"] == {"done": 3} and j["recoveries"] == 1
    assert not jobs.heartbeat(jid, "a")          # the first computer comes back and is told to stop


def test_a_job_that_always_crashes_is_stopped():
    d = device()
    jid = jobs.enqueue("render", clip_id="c")
    for _ in range(4):
        assert jobs.claim(d)
        db.update("jobs", jid, lease_until=0)
        dead = jobs.reap()
    assert dead == [jid] and db.get("jobs", jid)["status"] == "failed"


def test_retry_backoff_then_final():
    d = device()
    jid = jobs.enqueue("render", clip_id="c")
    waits = []
    for i in range(4):
        jobs.claim(d)
        final = jobs.fail(jid, "boom")
        waits.append(round(db.get("jobs", jid)["not_before"] - time.time()))
        assert final == (i == 3) and jobs.claim(d) is None
        db.update("jobs", jid, not_before=0)
    assert waits[:3] == [5, 15, 45] and jobs.retry(jid) and jobs.claim(d)


def test_light_and_heavy_routing():
    omen, ally = device("omen", "heavy"), device("ally", "light", ("whisper", "media", "vision"))
    jobs.enqueue("render", clip_id="c")
    w = jobs.enqueue("write", clip_id="c")
    assert jobs.claim(ally)["id"] == w and jobs.claim(ally) is None        # never renders
    w2 = jobs.enqueue("write", clip_id="d")
    assert jobs.claim(omen)["type"] == "render" and jobs.claim(omen) is None      # leaves light work for the handheld
    db.update("jobs", w2, created=time.time() - 30)
    assert jobs.claim(omen)["id"] == w2                                    # but not forever
    db.update("devices", "ally", last_seen=0)
    jobs.enqueue("write", clip_id="e")
    assert jobs.claim(omen)


def test_missing_capability_and_pause():
    d = device(caps=("media",))
    jobs.enqueue("transcribe", project_id="p")
    assert jobs.claim(d) is None
    jobs.enqueue("import", project_id="p")
    assert jobs.claim({**d, "paused": 1}) is None and jobs.claim(d)["type"] == "import"


def test_cancelled_job_tells_its_worker():
    d = device()
    jid = jobs.enqueue("render", clip_id="c")
    jobs.claim(d)
    jobs.cancel(jid)
    assert not jobs.heartbeat(jid, "a")


def test_database_survives_reopen():
    p = permission()
    db.connect(config.DATA / "zacclip.db")
    assert db.get("permissions", p)["holder"] == "Zac" and json.dumps(db.setting("edit"))
