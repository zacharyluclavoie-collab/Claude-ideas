"""YouTube Data API v3 (resumable uploads) and YouTube Analytics API."""
import base64
import hashlib
import os
import re
import time
from datetime import datetime, timezone
from urllib.parse import urlencode

from . import Rejected, Reconnect, Transient, Uncertain, body, request

AUTH = os.environ.get("ZACCLIP_YT_AUTH", "https://accounts.google.com/o/oauth2/v2/auth")
TOKEN = os.environ.get("ZACCLIP_YT_TOKEN", "https://oauth2.googleapis.com/token")
API = os.environ.get("ZACCLIP_YT_API", "https://www.googleapis.com")
ANALYTICS = os.environ.get("ZACCLIP_YT_ANALYTICS", "https://youtubeanalytics.googleapis.com")
SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly"
MODES = ("direct", "manual")
CHUNK = 8 << 20


def auth_url(app, redirect, state, verifier):
    ch = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return AUTH + "?" + urlencode({"client_id": app["client_id"], "redirect_uri": redirect, "response_type": "code", "scope": SCOPES, "state": state,
                                   "access_type": "offline", "prompt": "consent select_account", "code_challenge": ch, "code_challenge_method": "S256"})


def _token(app, **kw):
    r = request("POST", TOKEN, data={"client_id": app["client_id"], "client_secret": app["client_secret"], **kw})
    d = body(r)
    if r.status_code >= 500:
        raise Transient("Google sign-in is temporarily unavailable")
    if "access_token" not in d:
        raise Reconnect(d.get("error_description") or d.get("error") or "Google refused the sign-in")
    return d


def _check(r):
    if r.status_code < 400:
        return body(r)
    e = body(r).get("error") or {}
    reason = ((e.get("errors") or [{}])[0].get("reason") or "") if isinstance(e, dict) else str(e)
    msg = re.sub(r"<[^>]+>", "", e.get("message", "") if isinstance(e, dict) else "") or f"HTTP {r.status_code}"
    if r.status_code == 401:
        raise Reconnect("YouTube access has expired or was removed")
    if reason in ("quotaExceeded", "rateLimitExceeded", "userRateLimitExceeded", "uploadLimitExceeded") or r.status_code in (429, 500, 502, 503, 504):
        t = Transient(f"YouTube: {msg}")
        t.retry_after = 6 * 3600 if "quota" in reason or "uploadLimit" in reason else None
        raise t
    raise Rejected(f"YouTube: {msg}")


def _get(token, path, base=None, **q):
    return _check(request("GET", (base or API) + path, params=q, headers={"Authorization": "Bearer " + token["access_token"]}))


def exchange(app, code, redirect, verifier):
    d = _token(app, code=code, grant_type="authorization_code", redirect_uri=redirect, code_verifier=verifier)
    tok = {"access_token": d["access_token"], "refresh_token": d.get("refresh_token")}
    out = []
    for c in _get(tok, "/youtube/v3/channels", part="snippet,statistics", mine="true").get("items", []):
        out.append({"ext_id": c["id"], "name": c["snippet"]["title"], "avatar": c["snippet"].get("thumbnails", {}).get("default", {}).get("url"),
                    "token": tok, "expires_at": time.time() + d.get("expires_in", 3600), "meta": {}})
    if not out:
        raise Rejected("This Google account has no YouTube channel")
    return out


def refresh(app, token):
    if not token.get("refresh_token"):
        raise Reconnect("Google did not grant offline access")
    d = _token(app, refresh_token=token["refresh_token"], grant_type="refresh_token")
    return {**token, "access_token": d["access_token"]}, time.time() + d.get("expires_in", 3600)


def options(token, meta):
    return {"privacy": ["public", "unlisted", "private"], "modes": MODES}


def publish(token, meta, post, file, state, save):
    """Resumable upload. `state` persists the session, so a restart continues the same upload rather than starting a second."""
    size = file.stat().st_size
    H = {"Authorization": "Bearer " + token["access_token"]}
    if not state.get("session"):
        tags = [t.lstrip("#") for t in post["hashtags"]]
        desc = (post["description"] or "").replace("<", "").replace(">", "")
        desc = (desc + "\n\n" + " ".join("#" + t for t in tags)).strip()[:4900]
        r = request("POST", API + "/upload/youtube/v3/videos", params={"uploadType": "resumable", "part": "snippet,status"},
                    headers={**H, "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": str(size)},
                    json={"snippet": {"title": (post["title"] or "Clip").replace("<", "").replace(">", "")[:100], "description": desc, "tags": tags[:15],
                                      "categoryId": str(post["options"].get("category", "24"))},
                          "status": {"privacyStatus": post["privacy"] or "private", "selfDeclaredMadeForKids": bool(post["options"].get("made_for_kids"))}})
        _check(r)
        state.update(session=r.headers["location"], sent=0)
        save(state)
        off = 0
    else:
        r = request("PUT", state["session"], headers={"Content-Range": f"bytes */{size}", "Content-Length": "0"})
        if r.status_code in (200, 201):
            return _done(body(r))
        if r.status_code in (404, 410):
            if state.get("sent", 0) >= size:
                raise Uncertain("The upload finished but YouTube's confirmation was lost. Check the channel before trying again.")
            state.clear()
            save(state)
            raise Transient("The YouTube upload session expired, starting a new one")
        if r.status_code != 308:
            _check(r)
        rng = r.headers.get("range")
        off = int(rng.rsplit("-", 1)[1]) + 1 if rng else 0
    with open(file, "rb") as f:
        while off < size:
            f.seek(off)
            b = f.read(CHUNK)
            state["sent"] = off + len(b)
            save(state)
            r = request("PUT", state["session"], content=b, headers={"Content-Range": f"bytes {off}-{off + len(b) - 1}/{size}"}, timeout=300)
            if r.status_code in (200, 201):
                return _done(body(r))
            if r.status_code != 308:
                _check(r)
            rng = r.headers.get("range")
            off = int(rng.rsplit("-", 1)[1]) + 1 if rng else 0
    raise Transient("YouTube did not confirm the upload yet")


def _done(d):
    if not d.get("id"):
        raise Uncertain("YouTube accepted the file but returned no video id. Check the channel.")
    p = (d.get("status") or {}).get("privacyStatus")
    return {"status": "published", "remote_id": d["id"], "url": f"https://www.youtube.com/shorts/{d['id']}", "privacy": p}


def poll(token, meta, post, state, save):
    return {"status": "published"}


def metrics(token, meta, post):
    s = _get(token, "/youtube/v3/videos", part="statistics", id=post["remote_id"]).get("items")
    if not s:
        raise Rejected("This video is no longer on YouTube")
    s = s[0]["statistics"]
    out = {"views": float(s.get("viewCount", 0)), "likes": float(s.get("likeCount", 0)), "comments": float(s.get("commentCount", 0))}
    try:
        day = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")
        r = _get(token, "/v2/reports", ANALYTICS, ids="channel==MINE", startDate=day(post["published_at"] - 86400), endDate=day(time.time()),
                 metrics="estimatedMinutesWatched,averageViewDuration,averageViewPercentage,shares,subscribersGained", filters=f"video=={post['remote_id']}")
        if r.get("rows"):
            m = r["rows"][0]
            out.update(watch_seconds=m[0] * 60, avg_view_seconds=m[1], retention=min(1.5, m[2] / 100), shares=m[3], followers=m[4])
    except (Rejected, Transient):
        pass        # Analytics lags a day or two behind and may not be enabled
    return out


def followers(token, meta):
    i = _get(token, "/youtube/v3/channels", part="statistics", mine="true").get("items")
    return float(i[0]["statistics"].get("subscriberCount", 0)) if i else None
