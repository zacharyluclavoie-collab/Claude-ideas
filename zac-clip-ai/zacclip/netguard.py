"""Blocks user-supplied URLs that point at this machine or the local network."""
import ipaddress
import socket
from urllib.parse import urlparse

from . import config


def check(url):
    u = urlparse(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        raise ValueError("Enter a full http or https link")
    if config.ALLOW_PRIVATE_URLS:
        return url
    try:
        ips = {a[4][0] for a in socket.getaddrinfo(u.hostname, u.port or 443)}
    except socket.gaierror:
        raise ValueError(f"Could not find {u.hostname}")
    if any(not ipaddress.ip_address(i.split("%")[0]).is_global for i in ips):
        raise ValueError("Links to local network addresses are not allowed")
    return url
