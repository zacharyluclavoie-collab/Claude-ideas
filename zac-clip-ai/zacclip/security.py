"""Passwords, sessions, device secrets and encryption of platform tokens at rest."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time

from cryptography.fernet import Fernet, InvalidToken

from . import config, db

_fernet = None


def sha(s):
    return hashlib.sha256(s.encode()).hexdigest()


def same(a, b):
    return hmac.compare_digest((a or "").encode(), (b or "").encode())


def hash_password(pw):
    salt = os.urandom(16)
    h = hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1)
    return base64.b64encode(salt + h).decode()


def check_password(pw, stored):
    raw = base64.b64decode(stored)
    return hmac.compare_digest(hashlib.scrypt(pw.encode(), salt=raw[:16], n=2**14, r=8, p=1), raw[16:])


def new_session(days=30):
    t = secrets.token_urlsafe(32)
    now = time.time()
    db.run("DELETE FROM sessions WHERE expires<?", now)
    db.insert("sessions", token_hash=sha(t), created=now, expires=now + days * 86400)
    return t


def valid_session(t):
    return bool(t) and bool(db.val("SELECT 1 FROM sessions WHERE token_hash=? AND expires>?", sha(t), time.time()))


def _load_key():
    """Prefer the OS credential store (Windows Credential Manager, Keychain); else an owner-only file."""
    path = config.DATA / "secret.key"
    if path.exists():
        return path.read_bytes().strip()
    name = "key-" + sha(str(config.DATA))[:16]
    if os.environ.get("ZACCLIP_KEYRING", "1") == "1":
        try:
            import keyring
            k = keyring.get_password("zac-clip-ai", name)
            if not k:
                k = Fernet.generate_key().decode()
                keyring.set_password("zac-clip-ai", name, k)
            if keyring.get_password("zac-clip-ai", name) == k:
                return k.encode()
        except Exception:
            pass  # no usable OS store on this machine
    k = Fernet.generate_key()
    config.DATA.mkdir(parents=True, exist_ok=True)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(k)
    return k


def fernet():
    global _fernet
    if _fernet is None:
        _fernet = Fernet(_load_key())
    return _fernet


def key_location():
    fernet()
    return "owner-only key file" if (config.DATA / "secret.key").exists() else "system credential store"


def seal(obj):
    return fernet().encrypt(json.dumps(obj).encode()).decode()


def unseal(s):
    try:
        return json.loads(fernet().decrypt(s.encode()))
    except InvalidToken:
        raise RuntimeError("Stored credentials cannot be decrypted with this machine's key. Reconnect the account.")
