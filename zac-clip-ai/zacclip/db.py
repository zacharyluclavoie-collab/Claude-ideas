"""SQLite project database. One connection, one lock: the server is the only writer."""
import contextlib
import json
import sqlite3
import threading
import time
import uuid

from . import config

SCHEMA = """
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY, created REAL, expires REAL);
CREATE TABLE devices(id TEXT PRIMARY KEY, name TEXT, address TEXT, secret_hash TEXT, status TEXT DEFAULT 'pending',
  role TEXT DEFAULT 'auto', boot_id TEXT, capabilities TEXT DEFAULT '[]', hardware TEXT DEFAULT '{}',
  stats TEXT DEFAULT '{}', version TEXT, created REAL, last_seen REAL, restarts INTEGER DEFAULT 0, paused INTEGER DEFAULT 0);
CREATE TABLE permissions(id TEXT PRIMARY KEY, holder TEXT NOT NULL, kind TEXT NOT NULL, notes TEXT DEFAULT '',
  evidence TEXT DEFAULT '', valid_until REAL, revoked_at REAL, created REAL);
CREATE TABLE creators(id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, url TEXT NOT NULL UNIQUE,
  permission_id TEXT NOT NULL REFERENCES permissions(id), monitor INTEGER DEFAULT 0, interval_min INTEGER DEFAULT 60,
  auto_publish INTEGER DEFAULT 0, account_ids TEXT DEFAULT '[]', options TEXT DEFAULT '{}', last_checked REAL,
  last_error TEXT, baseline_done INTEGER DEFAULT 0, created REAL);
CREATE TABLE creator_items(id TEXT PRIMARY KEY, creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  ext_id TEXT NOT NULL, title TEXT, url TEXT, duration REAL, status TEXT, project_id TEXT, seen REAL,
  UNIQUE(creator_id, ext_id));
CREATE TABLE projects(id TEXT PRIMARY KEY, title TEXT, creator_name TEXT, platform TEXT, url TEXT, ext_id TEXT,
  fingerprint TEXT, permission_id TEXT NOT NULL REFERENCES permissions(id), creator_id TEXT, status TEXT, stage TEXT,
  error TEXT, options TEXT DEFAULT '{}', media TEXT DEFAULT '{}', duration REAL, width INTEGER, height INTEGER,
  created REAL, updated REAL);
CREATE INDEX projects_ext ON projects(platform, ext_id);
CREATE INDEX projects_fp ON projects(fingerprint);
CREATE TABLE project_data(project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, kind TEXT, value TEXT,
  PRIMARY KEY(project_id, kind));
CREATE TABLE clips(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  start REAL, end REAL, title TEXT, category TEXT, status TEXT, review TEXT DEFAULT 'pending', score REAL,
  scores TEXT DEFAULT '{}', reasons TEXT DEFAULT '[]', features TEXT DEFAULT '{}', words TEXT DEFAULT '[]',
  edit TEXT DEFAULT '{}', content TEXT DEFAULT '{}', selected TEXT DEFAULT '{}', render TEXT DEFAULT '{}',
  error TEXT, created REAL, updated REAL);
CREATE INDEX clips_project ON clips(project_id);
CREATE TABLE jobs(id TEXT PRIMARY KEY, type TEXT NOT NULL, project_id TEXT, clip_id TEXT, payload TEXT DEFAULT '{}',
  status TEXT NOT NULL, priority INTEGER DEFAULT 0, weight TEXT DEFAULT 'heavy', attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 4, recoveries INTEGER DEFAULT 0, dedupe_key TEXT, device_id TEXT, lease_until REAL,
  progress REAL DEFAULT 0, message TEXT DEFAULT '', checkpoint TEXT, error TEXT, not_before REAL DEFAULT 0,
  created REAL, started REAL, finished REAL, metrics TEXT DEFAULT '{}');
CREATE UNIQUE INDEX jobs_dedupe ON jobs(dedupe_key) WHERE status IN ('queued','running');
CREATE INDEX jobs_status ON jobs(status, priority);
CREATE TABLE accounts(id TEXT PRIMARY KEY, platform TEXT NOT NULL, ext_id TEXT NOT NULL, name TEXT, avatar TEXT,
  token_enc TEXT, expires_at REAL, status TEXT, meta TEXT DEFAULT '{}', created REAL, UNIQUE(platform, ext_id));
CREATE TABLE oauth_states(state TEXT PRIMARY KEY, platform TEXT, verifier TEXT, created REAL);
CREATE TABLE posts(id TEXT PRIMARY KEY, clip_id TEXT REFERENCES clips(id) ON DELETE SET NULL,
  account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL, platform TEXT NOT NULL, status TEXT NOT NULL, mode TEXT NOT NULL,
  scheduled_at REAL, title TEXT, description TEXT, hashtags TEXT DEFAULT '[]', privacy TEXT, options TEXT DEFAULT '{}',
  attempts INTEGER DEFAULT 0, next_try REAL DEFAULT 0, error TEXT, remote_id TEXT, remote_url TEXT,
  upload_state TEXT DEFAULT '{}', fingerprint TEXT, features TEXT DEFAULT '{}', created REAL, approved_at REAL, published_at REAL);
CREATE INDEX posts_due ON posts(status, scheduled_at);
CREATE TABLE metrics(post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, ts REAL, views REAL, likes REAL,
  comments REAL, shares REAL, saves REAL, watch_seconds REAL, avg_view_seconds REAL, retention REAL, followers REAL,
  source TEXT, PRIMARY KEY(post_id, ts));
CREATE TABLE account_metrics(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, ts REAL, followers REAL,
  PRIMARY KEY(account_id, ts));
CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL, level TEXT, kind TEXT, message TEXT, ref TEXT);
"""
MIGRATIONS = [SCHEMA]
JSON_COLS = {"capabilities", "hardware", "stats", "account_ids", "options", "media", "scores", "reasons", "features",
             "words", "edit", "content", "selected", "render", "payload", "checkpoint", "metrics", "meta", "hashtags",
             "upload_state"}

_conn = None
_lock = threading.RLock()


def uid(n=12):
    return uuid.uuid4().hex[:n]


def connect(path=None):
    global _conn
    with _lock:
        if _conn:
            _conn.close()
        path = path or config.DATA / "zacclip.db"
        path.parent.mkdir(parents=True, exist_ok=True)
        _conn = sqlite3.connect(path, check_same_thread=False, isolation_level=None, timeout=30)
        _conn.row_factory = sqlite3.Row
        for p in ("journal_mode=WAL", "synchronous=NORMAL", "foreign_keys=ON"):
            _conn.execute(f"PRAGMA {p}")
        have = _conn.execute("PRAGMA user_version").fetchone()[0]
        for i, sql in enumerate(MIGRATIONS[have:], have + 1):
            _conn.executescript(f"BEGIN;{sql};PRAGMA user_version={i};COMMIT;")
    return _conn


@contextlib.contextmanager
def tx():
    """Atomic block; nested use joins the outer transaction."""
    with _lock:
        if _conn.in_transaction:
            yield
            return
        _conn.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            _conn.execute("ROLLBACK")
            raise
        _conn.execute("COMMIT")


def _row(r):
    return {k: (json.loads(r[k]) if k in JSON_COLS and r[k] is not None else r[k]) for k in r.keys()}


def _enc(v):
    return json.dumps(v, separators=(",", ":")) if isinstance(v, (dict, list)) else v


def rows(sql, *a):
    with _lock:
        return [_row(r) for r in _conn.execute(sql, a).fetchall()]


def one(sql, *a):
    with _lock:
        r = _conn.execute(sql, a).fetchone()
    return _row(r) if r else None


def val(sql, *a):
    with _lock:
        r = _conn.execute(sql, a).fetchone()
    return r[0] if r else None


def run(sql, *a):
    with _lock:
        return _conn.execute(sql, a).rowcount


def insert(table, **kw):
    with _lock:
        _conn.execute(f"INSERT INTO {table}({','.join(kw)}) VALUES({','.join('?' * len(kw))})",
                      [_enc(v) for v in kw.values()])
    return kw.get("id")


def update(table, id_, **kw):
    if not kw:
        return 0
    with _lock:
        return _conn.execute(f"UPDATE {table} SET {','.join(k + '=?' for k in kw)} WHERE id=?",
                             [_enc(v) for v in kw.values()] + [id_]).rowcount


def get(table, id_):
    return one(f"SELECT * FROM {table} WHERE id=?", id_)


def setting(key, default=None):
    v = val("SELECT value FROM settings WHERE key=?", key)
    v = json.loads(v) if v is not None else None
    base = config.DEFAULT_SETTINGS.get(key, default)
    return config.merge(base, v) if isinstance(base, dict) and isinstance(v, dict) else (base if v is None else v)


def set_setting(key, value):
    run("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", key, json.dumps(value))


def put_data(pid, kind, value):
    run("INSERT INTO project_data VALUES(?,?,?) ON CONFLICT(project_id,kind) DO UPDATE SET value=excluded.value",
        pid, kind, json.dumps(value, separators=(",", ":")))


def get_data(pid, kind):
    v = val("SELECT value FROM project_data WHERE project_id=? AND kind=?", pid, kind)
    return json.loads(v) if v else None


def log(level, kind, message, ref=None):
    from . import bus
    ts = time.time()
    run("INSERT INTO events(ts,level,kind,message,ref) VALUES(?,?,?,?,?)", ts, level, kind, str(message)[:1000], ref)
    run("DELETE FROM events WHERE id < (SELECT MAX(id) FROM events) - 5000")
    bus.publish("log", {"ts": ts, "level": level, "kind": kind, "message": str(message)[:1000], "ref": ref})
