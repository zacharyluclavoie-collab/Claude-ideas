"""Thread-safe fan-out of live events to connected dashboards (Server-Sent Events)."""
import asyncio

_loop = None
_subs = set()


def attach(loop):
    global _loop
    _loop = loop


def subscribe():
    q = asyncio.Queue(maxsize=500)
    _subs.add(q)
    return q


def unsubscribe(q):
    _subs.discard(q)


def _deliver(msg):
    for q in list(_subs):
        try:
            q.put_nowait(msg)
        except asyncio.QueueFull:   # a stalled browser: drop it, EventSource reconnects and refetches
            _subs.discard(q)


def publish(kind, data):
    if _loop and _subs and not _loop.is_closed():
        _loop.call_soon_threadsafe(_deliver, (kind, data))
