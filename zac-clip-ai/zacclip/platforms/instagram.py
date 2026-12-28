"""Instagram Reels through the Graph API with Facebook Login, the login type Meta documents for resumable file uploads."""
import os
from urllib.parse import urlencode

from . import Rejected, Reconnect, Transient, Uncertain, body, request

VER = os.environ.get("ZACCLIP_IG_VERSION", "v24.0")
AUTH = os.environ.get("ZACCLIP_IG_AUTH", "https://www.facebook.com")
API = os.environ.get("ZACCLIP_IG_API", "https://graph.facebook.com")
UPLOAD = os.environ.get("ZACCLIP_IG_UPLOAD", "https://rupload.facebook.com")
SCOPES = "instagram_basic,instagram_content_publish,instagram_manage_insights,pages_show_list,pages_read_engagement,business_management"
MODES = ("direct", "manual")


def auth_url(app, redirect, state, verifier):
    return f"{AUTH}/{VER}/dialog/oauth?" + urlencode({"client_id": app["client_id"], "redirect_uri": redirect, "response_type": "code",
                                                       "scope": SCOPES, "state": state})


def _call(method, path, token=None, **q):
    r = request(method, f"{API}/{VER}{path}", params=q if method == "GET" else None, data=q if method != "GET" else None,
                headers={"Authorization": "Bearer " + token} if token else {})
    d = body(r)
    e = d.get("error")
    if not e and r.status_code < 400:
        return d
    e = e or {}
    msg = "Instagram: " + (e.get("error_user_msg") or e.get("message") or f"HTTP {r.status_code}")
    if e.get("code") in (102, 190):
        raise Reconnect(msg)
    if e.get("is_transient") or e.get("code") in (1, 2, 4, 17, 32, 613) or r.status_code >= 500 or r.status_code == 429:
        raise Transient(msg)
    raise Rejected(msg)


def exchange(app, code, redirect, verifier):
    A = {"client_id": app["client_id"], "client_secret": app["client_secret"]}
    try:
        t = _call("GET", "/oauth/access_token", redirect_uri=redirect, code=code, **A)["access_token"]
        t = _call("GET", "/oauth/access_token", grant_type="fb_exchange_token", fb_exchange_token=t, **A)["access_token"]
    except Rejected as e:
        raise Reconnect(str(e))
    out = []
    pages = _call("GET", "/me/accounts", t, fields="name,access_token,instagram_business_account{id,username,profile_picture_url}", limit=100)
    for p in pages.get("data", []):
        ig = p.get("instagram_business_account")
        if ig:      # page tokens issued from a long-lived user token do not expire on a timer
            out.append({"ext_id": ig["id"], "name": ig.get("username") or p["name"], "avatar": ig.get("profile_picture_url"),
                        "token": {"access_token": p["access_token"]}, "expires_at": None, "meta": {"page": p["name"]}})
    if not out:
        raise Rejected("No professional Instagram account linked to a Facebook Page was found. Switch the account to Business or Creator and link it to a Page.")
    return out


def refresh(app, token):
    raise Reconnect("Instagram access has expired")


def options(token, meta):
    return {"privacy": ["public"], "modes": MODES}


def publish(token, meta, post, file, state, save):
    t, ig, size = token["access_token"], post["account_ext"], file.stat().st_size
    if not state.get("container"):
        cap = ((post["description"] or post["title"] or "") + "\n\n" + " ".join("#" + h.lstrip("#") for h in post["hashtags"])).strip()[:2200]
        d = _call("POST", f"/{ig}/media", t, media_type="REELS", upload_type="resumable", caption=cap,
                  share_to_feed="true" if post["options"].get("share_to_feed", True) else "false")
        state.update(container=d["id"], uploaded=False)
        save(state)
    if not state.get("uploaded"):
        with open(file, "rb") as f:
            r = request("POST", f"{UPLOAD}/ig-api-upload/{VER}/{state['container']}", content=f.read(), timeout=900,
                        headers={"Authorization": "OAuth " + t, "offset": "0", "file_size": str(size)})
        if not body(r).get("success"):
            state.clear()       # an unpublished container is invisible and expires by itself
            save(state)
            raise Transient(f"Instagram did not accept the upload (HTTP {r.status_code})")
        state["uploaded"] = True
        save(state)
    return {"status": "processing"}


def poll(token, meta, post, state, save):
    t, ig = token["access_token"], post["account_ext"]
    d = _call("GET", "/" + state["container"], t, fields="status_code,status")
    s = d.get("status_code")
    if s == "PUBLISHED":        # published before a restart could record it
        m = (_call("GET", f"/{ig}/media", t, fields="id,permalink", limit=1).get("data") or [{}])[0]
        return {"status": "published", "remote_id": m.get("id"), "url": m.get("permalink")}
    if s in ("ERROR", "EXPIRED"):
        raise Rejected("Instagram could not process the video: " + str(d.get("status") or s))
    if s != "FINISHED":
        return {"status": "processing"}
    if state.get("publishing"):
        raise Uncertain("Instagram was asked to publish but never confirmed. Check the profile before trying again.")
    state["publishing"] = True
    save(state)
    try:
        mid = _call("POST", f"/{ig}/media_publish", t, creation_id=state["container"])["id"]
    except (Rejected, Reconnect):
        state["publishing"] = False
        save(state)
        raise
    try:
        url = _call("GET", "/" + mid, t, fields="permalink").get("permalink")
    except (Transient, Rejected):
        url = None
    return {"status": "published", "remote_id": mid, "url": url}


def metrics(token, meta, post):
    d = _call("GET", f"/{post['remote_id']}/insights", token["access_token"],
              metric="views,likes,comments,shares,saved,ig_reels_avg_watch_time,ig_reels_video_view_total_time")
    m = {x["name"]: x["values"][0]["value"] for x in d.get("data", [])}
    out = {"views": m.get("views", 0), "likes": m.get("likes", 0), "comments": m.get("comments", 0), "shares": m.get("shares", 0), "saves": m.get("saved", 0)}
    if m.get("ig_reels_avg_watch_time"):        # reported in milliseconds
        out["avg_view_seconds"] = m["ig_reels_avg_watch_time"] / 1000
        out["watch_seconds"] = m.get("ig_reels_video_view_total_time", 0) / 1000
        if post.get("clip_seconds"):
            out["retention"] = min(1.5, out["avg_view_seconds"] / post["clip_seconds"])
    return out


def followers(token, meta):
    n = _call("GET", "/" + meta["ext_id"], token["access_token"], fields="followers_count").get("followers_count")
    return None if n is None else float(n)
