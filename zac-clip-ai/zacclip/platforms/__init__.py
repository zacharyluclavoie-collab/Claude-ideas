"""Official platform integrations. Tokens are used only inside the server process, never sent to workers."""
import httpx


class Transient(RuntimeError):
    """Worth retrying."""


class Rejected(RuntimeError):
    """The platform refused this post; retrying the same thing cannot help."""


class Reconnect(RuntimeError):
    """The account must be authorized again."""


class Uncertain(RuntimeError):
    """The post may already be live. A person must check before anything is sent again."""


def request(method, url, **kw):
    try:
        return httpx.request(method, url, timeout=kw.pop("timeout", 60), **kw)
    except httpx.HTTPError as e:
        raise Transient(f"Network problem: {type(e).__name__}")


def body(r):
    try:
        d = r.json()
        return d if isinstance(d, dict) else {}
    except ValueError:
        return {}


def get(name):
    from . import instagram, tiktok, youtube
    return {"youtube": youtube, "tiktok": tiktok, "instagram": instagram}[name]


NAMES = ("youtube", "tiktok", "instagram")
