"""Zero-configuration LAN discovery: the server broadcasts its name and port. No secrets are sent."""
import json
import os
import socket
import time

from . import config

MAGIC = "zac-clip-ai"


def _targets():
    import psutil
    t = {"255.255.255.255", "127.0.0.1"}
    for addrs in psutil.net_if_addrs().values():
        t |= {a.broadcast for a in addrs if a.family == socket.AF_INET and a.broadcast}
    return t


def announce(stop):
    msg = json.dumps({"app": MAGIC, "port": config.PORT, "name": socket.gethostname()}).encode()
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    while not stop.wait(2):
        for t in _targets():
            try:
                s.sendto(msg, (t, config.BEACON_PORT))
            except OSError:
                pass


def find(timeout=5):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    if hasattr(socket, "SO_REUSEPORT") and os.name != "nt":
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEPORT, 1)
    s.bind(("", config.BEACON_PORT))
    end = time.time() + timeout
    try:
        while (left := end - time.time()) > 0:
            s.settimeout(left)
            data, addr = s.recvfrom(2048)
            try:
                d = json.loads(data)
                if d.get("app") == MAGIC:
                    return f"http://{addr[0]}:{int(d['port'])}"
            except (ValueError, KeyError, AttributeError):
                continue
    except socket.timeout:
        return None
    finally:
        s.close()
