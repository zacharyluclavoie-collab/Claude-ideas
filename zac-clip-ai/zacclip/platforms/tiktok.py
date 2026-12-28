"""TikTok Login Kit and Content Posting API (direct post and inbox drafts), Display API for statistics."""
import hashlib
import os
import time
from urllib.parse import urlencode

from . import Rejected, Reconnect, Transient, body, request

AUTH = os.environ.get("ZACCLIP_TT_AUTH", "https://www.tiktok.com/v2/auth/authorize/")
API = os.environ.get("ZACCLIP_TT_API", "https://open.tiktokapis.com")
SCOPES = "user.info.basic,user.info.stats,video.publish,video.upload,video.list"
MODES = ("draft", "direct", "manual")
CHUNK = 32 << 20        # allowed range is 5 to 64 MB; the final chunk absorbs the remainder


def auth_url(app, redirect, state, verifier):
    # TikTok's desktop flow wants the PKCE challenge hex-encoded, not base64url
    return AUTH + "?" + urlencode({"client_key": app["client_id"], "redirect_uri": redirect, "response_type": "code", "scope": SCOPES, "state": state,
                                   "code_challenge": hashlib.sha256(verifier.encode()).hexdigest(), "code_challenge_method": "S256"})


def _token(app, **kw):
    r = request("POST", API + "/v2/oauth/token/", data={"client_key": app["client_id"], "client_secret": app["client_secret"], **kw})
    d = body(r)
    if r.status_code >= 500:
        raise Transient("TikTok sign-in is temporarily unavailable")
    if "access_token" not in d:
        raise Reconnect(d.get("error_description") or "TikTok refused the sign-in")
    return d


def _call(token, method, path, **kw):
    r = request(method, API + path, headers={"Authorization": "Bearer " + token["access_token"]}, **kw)
    d = body(r)
    e = d.get("error") or {}
    code = e.get("code", "ok" if r.status_code < 400 else f"http_{r.status_code}")
    if code == "ok":
        return d.get("data") or {}
    msg = f"TikTok: {e.get('message') or code}"
    if code in ("access_token_invalid", "scope_not_authorized") or r.status_code == 401:
        raise Reconnect(msg)
    if code == "rate_limit_exceeded" or r.status_code == 429 or r.status_code >= 500:
        raise Transient(msg)
    if code.startswith("spam_risk"):
        t = Transient(msg + ". TikTok limits posts per day")
        t.retry_after = 12 * 3600
        raise t
    if code == "unaudited_client_can_only_post_to_private_accounts":
        raise Rejected("TikTok only lets apps that have not passed its audit post to private accounts. Use \"Send to TikTok drafts\", or request the audit.")
    raise Rejected(msg)


def exchange(app, code, redirect, verifier):
    d = _token(app, code=code, grant_type="authorization_code", redirect_uri=redirect, code_verifier=verifier)
    tok = {"access_token": d["access_token"], "refresh_token": d["refresh_token"]}
    u = _call(tok, "GET", "/v2/user/info/", params={"fields": "open_id,display_name,avatar_url"}).get("user", {})
    return [{"ext_id": d["open_id"], "name": u.get("display_name") or "TikTok account", "avatar": u.get("avatar_url"), "token": tok,
             "expires_at": time.time() + d.get("expires_in", 86400), "meta": {"scope": d.get("scope", "")}}]


def refresh(app, token):
    d = _token(app, refresh_token=token["refresh_token"], grant_type="refresh_token")
    return {"access_token": d["access_token"], "refresh_token": d.get("refresh_token", token["refresh_token"])}, time.time() + d.get("expires_in", 86400)


def options(token, meta):
    """TikTok requires current creator settings to be shown, and the audience to be picked by the user, before each direct post."""
    c = _call(token, "POST", "/v2/post/publish/creator_info/query/", json={})
    return {"privacy": c.get("privacy_level_options", []), "nickname": c.get("creator_nickname"), "comment_disabled": c.get("comment_disabled"),
            "duet_disabled": c.get("duet_disabled"), "stitch_disabled": c.get("stitch_disabled"), "max_seconds": c.get("max_video_post_duration_sec"),
            "modes": MODES}


def _send(url, file, size, chunk, count):
    with open(file, "rb") as f:
        for i in range(count):
            a = i * chunk
            f.seek(a)
            b = f.read(size - a if i == count - 1 else chunk)
            for attempt in range(4):
                try:
                    r = request("PUT", url, content=b, timeout=600, headers={"Content-Type": "video/mp4", "Content-Range": f"bytes {a}-{a + len(b) - 1}/{size}"})
                    if r.status_code in (200, 201, 206):
                        break
                    if r.status_code in (403, 404):
                        raise Transient("The TikTok upload link expired")
                except Transient:
                    if attempt == 3:
                        raise
                time.sleep(2 ** attempt)
            else:
                raise Transient("TikTok did not accept the upload")


def publish(token, meta, post, file, state, save):
    if state.get("publish_id") and state.get("uploaded"):
        return {"status": "processing"}
    size = file.stat().st_size
    if state.get("publish_id"):
        # Interrupted earlier. TikTok creates the post once every byte has arrived, so ask before sending anything again.
        d = _call(token, "POST", "/v2/post/publish/status/fetch/", json={"publish_id": state["publish_id"]})
        if d.get("status") not in ("PROCESSING_UPLOAD", "FAILED") or d.get("uploaded_bytes", 0) >= size:
            state["uploaded"] = True
            save(state)
            return {"status": "processing"}
    one = size <= 64 << 20
    chunk, count = (size, 1) if one else (CHUNK, size // CHUNK)
    src = {"source": "FILE_UPLOAD", "video_size": size, "chunk_size": chunk, "total_chunk_count": count}
    o = post["options"]
    if post["mode"] == "draft":
        d = _call(token, "POST", "/v2/post/publish/inbox/video/init/", json={"source_info": src})
    else:
        c = options(token, meta)
        if post["privacy"] not in c["privacy"]:
            raise Rejected("Choose who can see this TikTok before posting (allowed now: " + ", ".join(c["privacy"]) + ")")
        cap = ((post["description"] or post["title"] or "") + " " + " ".join("#" + t.lstrip("#") for t in post["hashtags"])).strip()[:2200]
        d = _call(token, "POST", "/v2/post/publish/video/init/", json={"source_info": src, "post_info": {
            "title": cap, "privacy_level": post["privacy"], "disable_comment": bool(o.get("disable_comment") or c["comment_disabled"]),
            "disable_duet": bool(o.get("disable_duet") or c["duet_disabled"]), "disable_stitch": bool(o.get("disable_stitch") or c["stitch_disabled"]),
            "brand_content_toggle": bool(o.get("paid_partnership")), "brand_organic_toggle": bool(o.get("own_brand"))}})
    state.clear()
    state.update(publish_id=d["publish_id"], uploaded=False)
    save(state)
    _send(d["upload_url"], file, size, chunk, count)
    state["uploaded"] = True
    save(state)
    return {"status": "processing"}


def poll(token, meta, post, state, save):
    d = _call(token, "POST", "/v2/post/publish/status/fetch/", json={"publish_id": state["publish_id"]})
    s = d.get("status")
    if s == "FAILED":
        raise Rejected("TikTok rejected the video: " + str(d.get("fail_reason", "unknown reason")))
    if s == "SEND_TO_USER_INBOX":
        return {"status": "inbox"}
    if s == "PUBLISH_COMPLETE":
        ids = d.get("publicaly_available_post_id") or d.get("publicly_available_post_id") or []      # TikTok's own spelling
        vid = str(ids[0]) if ids else None
        return {"status": "published", "remote_id": vid, "url": None}
    return {"status": "processing"}


def metrics(token, meta, post):
    if not post["remote_id"]:
        raise Rejected("TikTok gives statistics only for public posts")
    v = _call(token, "POST", "/v2/video/query/", params={"fields": "id,view_count,like_count,comment_count,share_count,share_url"},
              json={"filters": {"video_ids": [post["remote_id"]]}}).get("videos")
    if not v:
        raise Rejected("This video is no longer public on TikTok")
    v = v[0]
    return {"views": v.get("view_count", 0), "likes": v.get("like_count", 0), "comments": v.get("comment_count", 0), "shares": v.get("share_count", 0),
            "url": v.get("share_url")}


def followers(token, meta):
    n = _call(token, "GET", "/v2/user/info/", params={"fields": "follower_count"}).get("user", {}).get("follower_count")
    return None if n is None else float(n)
