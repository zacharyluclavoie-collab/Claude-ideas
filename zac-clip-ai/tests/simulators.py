"""Strict stand-ins for the YouTube, TikTok and Instagram endpoints, written from the public API documentation.

They check what the real services check (scopes, PKCE, chunk ranges, sizes, privacy choices) and can lose connections on demand.
They prove this app's logic, not that the live services accept it."""
import base64
import hashlib
import json
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse


class Sim:
    def reset(self):
        self.videos, self.sessions, self.tt, self.ig, self.posts, self.calls, self.fail = {}, {}, {}, {}, [], [], []
        self.challenge, self.tokens, self.n = {}, 0, 0
        self.inbox, self.audited, self.privacy_override = [], False, None

    def drop(self, what, times=1):
        """Queue a fault: 'after' processes the request but never answers, 'before' ignores it, a number answers with that status."""
        self.fail += [what] * times


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    log_message = lambda *a: None

    def out(self, d, code=200, **h):
        if self.fault == "after":
            return self.kill()
        b = json.dumps(d).encode()
        self.send_response(code)
        for k, v in h.items():
            self.send_header(k.replace("_", "-"), v)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def kill(self):
        import socket
        self.close_connection = True
        self.connection.shutdown(socket.SHUT_RDWR)

    def handle_any(self):
        S, u = self.server.sim, urlparse(self.path)
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        form = {k: v[0] for k, v in parse_qs(body.decode("latin1")).items()} if "urlencoded" in (self.headers.get("Content-Type") or "") else {}
        js = json.loads(body) if "json" in (self.headers.get("Content-Type") or "") and body else {}
        S.calls.append((self.command, u.path))
        self.fault = None
        for i, (rx, f) in enumerate(S.fail):
            if re.search(rx, self.command + " " + u.path):
                self.fault = f
                S.fail.pop(i)
                break
        if self.fault == "before":
            return self.kill()
        if isinstance(self.fault, int):
            code, self.fault = self.fault, None
            return self.out({"error": {"message": "simulated", "code": code}}, code)
        auth = self.headers.get("Authorization", "")
        for p, fn in (("/yt/", self.yt), ("/yta/", self.yta), ("/tt/", self.ttk), ("/ig/", self.igr), ("/igup/", self.igup)):
            if u.path.startswith(p):
                return fn(S, u.path[len(p) - 1:], q, form, js, body, auth)
        self.out({}, 404)

    do_GET = do_POST = do_PUT = handle_any

    # ---- YouTube
    def yt(self, S, p, q, form, js, body, auth):
        if p == "/token":
            if form["grant_type"] == "authorization_code":
                ch = base64.urlsafe_b64encode(hashlib.sha256(form["code_verifier"].encode()).digest()).rstrip(b"=").decode()
                if ch != S.challenge.get("yt"):
                    return self.out({"error": "invalid_grant"}, 400)
            elif form["refresh_token"] == "revoked":
                return self.out({"error": "invalid_grant", "error_description": "Token has been expired or revoked."}, 400)
            S.tokens += 1
            return self.out({"access_token": f"yt{S.tokens}", "refresh_token": "yr", "expires_in": 3600})
        if p.startswith("/session/"):
            s = S.sessions.get(p)
            if not s:
                return self.out({}, 404)
            rng, size = self.headers["Content-Range"], s["size"]
            if rng.startswith("bytes */"):
                if s.get("id"):
                    return self.out(S.videos[s["id"]])
                return self.out({}, 308, **({"Range": f"bytes=0-{len(s['data']) - 1}"} if s["data"] else {}))
            a, b, n = map(int, re.match(r"bytes (\d+)-(\d+)/(\d+)", rng).groups())
            if a != len(s["data"]) or n != size or b - a + 1 != len(body) or (b + 1 < size and len(body) % 262144):
                return self.out({"error": {"message": "bad range"}}, 400)
            s["data"] += body
            if len(s["data"]) == size:
                S.n += 1
                s["id"] = f"vid{S.n}"
                v = S.videos[s["id"]] = {"id": s["id"], "snippet": s["meta"]["snippet"], "status": {"privacyStatus": S.privacy_override or s["meta"]["status"]["privacyStatus"]},
                                         "sha": hashlib.sha256(s["data"]).hexdigest()}
                return self.out(v)
            return self.out({}, 308, Range=f"bytes=0-{len(s['data']) - 1}")
        if not auth.startswith("Bearer yt"):
            return self.out({"error": {"message": "Invalid Credentials", "errors": [{"reason": "authError"}]}}, 401)
        if p == "/upload/youtube/v3/videos":
            if not js["snippet"]["title"] or "selfDeclaredMadeForKids" not in js["status"]:
                return self.out({"error": {"message": "bad metadata"}}, 400)
            k = f"/session/{len(S.sessions)}"
            S.sessions[k] = {"size": int(self.headers["X-Upload-Content-Length"]), "data": b"", "meta": js}
            return self.out({}, Location=S.url + "/yt" + k)
        if p == "/youtube/v3/channels":
            return self.out({"items": [{"id": "UC1", "snippet": {"title": "Zac Plays", "thumbnails": {}}, "statistics": {"subscriberCount": "1200"}}]})
        if p == "/youtube/v3/videos":
            return self.out({"items": [{"id": q["id"], "statistics": {"viewCount": "5000", "likeCount": "400", "commentCount": "30"}}] if q["id"] in S.videos else []})
        self.out({}, 404)

    def yta(self, S, p, q, *a):
        self.out({"rows": [[900, 14, 82.5, 25, 12]]} if q["filters"].startswith("video==vid") else {})

    # ---- TikTok
    def ttk(self, S, p, q, form, js, body, auth):
        err = lambda c, m="", s=400: self.out({"error": {"code": c, "message": m or c}}, s)
        ok = lambda d: self.out({"data": d, "error": {"code": "ok", "message": ""}})
        if p == "/v2/oauth/token/":
            if form["grant_type"] == "authorization_code" and hashlib.sha256(form["code_verifier"].encode()).hexdigest() != S.challenge.get("tt"):
                return self.out({"error": "invalid_grant", "error_description": "Code verifier is wrong"}, 400)
            S.tokens += 1
            return self.out({"access_token": f"tt{S.tokens}", "refresh_token": f"tr{S.tokens}", "open_id": "OID", "expires_in": 86400, "scope": "video.upload"})
        if p.startswith("/put/"):
            t = S.tt[p.split("/")[-1]]
            a, b, n = map(int, re.match(r"bytes (\d+)-(\d+)/(\d+)", self.headers["Content-Range"]).groups())
            if a != len(t["data"]) or len(body) != b - a + 1 or n != t["src"]["video_size"]:
                return self.out({}, 416)
            t["data"] += body
            if len(t["data"]) == n:
                t["status"] = "SEND_TO_USER_INBOX" if t["kind"] == "inbox" else "PUBLISH_COMPLETE"
                (S.inbox if t["kind"] == "inbox" else S.posts).append(t)
            return self.out({}, 201 if len(t["data"]) == n else 206)
        if not auth.startswith("Bearer tt"):
            return err("access_token_invalid", s=401)
        if p == "/v2/user/info/":
            return ok({"user": {"display_name": "zacplays", "avatar_url": None, "follower_count": 900}})
        if p == "/v2/post/publish/creator_info/query/":
            return ok({"creator_nickname": "Zac", "privacy_level_options": ["PUBLIC_TO_EVERYONE", "SELF_ONLY"], "comment_disabled": False, "duet_disabled": True,
                       "stitch_disabled": False, "max_video_post_duration_sec": 600})
        if p in ("/v2/post/publish/video/init/", "/v2/post/publish/inbox/video/init/"):
            s, kind = js["source_info"], "inbox" if "inbox" in p else "direct"
            c, k, n = s["chunk_size"], s["total_chunk_count"], s["video_size"]
            if not (k == 1 and c == n <= 64 << 20 or 5 << 20 <= c <= 64 << 20 and k == n // c):
                return err("invalid_params", "chunk")
            if kind == "direct":
                i = js["post_info"]
                if i["privacy_level"] not in ("PUBLIC_TO_EVERYONE", "SELF_ONLY") or not i["disable_duet"]:
                    return err("invalid_params", "post_info")
                if i["privacy_level"] != "SELF_ONLY" and not S.audited:
                    return err("unaudited_client_can_only_post_to_private_accounts", s=403)
            pid = f"p{len(S.tt)}"
            S.tt[pid] = {"data": b"", "src": s, "kind": kind, "status": "PROCESSING_UPLOAD", "info": js.get("post_info")}
            return ok({"publish_id": pid, "upload_url": f"{S.url}/tt/put/{pid}"})
        if p == "/v2/post/publish/status/fetch/":
            t = S.tt[js["publish_id"]]
            return ok({"status": t["status"], "uploaded_bytes": len(t["data"]), "publicaly_available_post_id": [77] if t["status"] == "PUBLISH_COMPLETE" else []})
        if p == "/v2/video/query/":
            return ok({"videos": [{"id": "77", "view_count": 9000, "like_count": 700, "comment_count": 40, "share_count": 60, "share_url": "https://www.tiktok.com/@zac/video/77"}]})
        err("not_found", s=404)

    # ---- Instagram
    def igr(self, S, p, q, form, js, body, auth):
        p = re.sub(r"^/v[\d.]+", "", p)
        if p == "/oauth/access_token":
            return self.out({"access_token": "long" if "fb_exchange_token" in q else "short"})
        if not auth.startswith("Bearer "):
            return self.out({"error": {"code": 190, "message": "no token"}}, 401)
        if p == "/me/accounts":
            return self.out({"data": [{"name": "Zac Page", "access_token": "igpagetoken", "instagram_business_account": {"id": "17", "username": "zac.plays"}}, {"name": "Other", "access_token": "x"}]})
        if auth != "Bearer igpagetoken":
            return self.out({"error": {"code": 190, "message": "wrong token"}}, 401)
        if p == "/17/media" and self.command == "POST":
            if form.get("media_type") != "REELS" or form.get("upload_type") != "resumable":
                return self.out({"error": {"code": 100, "message": "bad container"}}, 400)
            cid = f"c{len(S.ig)}"
            S.ig[cid] = {"caption": form["caption"], "status": "IN_PROGRESS", "polls": 0}
            return self.out({"id": cid})
        if p == "/17/media_publish":
            c = S.ig[form["creation_id"]]
            if c["status"] != "FINISHED":
                return self.out({"error": {"code": 9007, "message": "not ready"}}, 400)
            c["status"] = "PUBLISHED"
            S.posts.append(c)
            return self.out({"id": f"m{len(S.posts)}"})
        if p == "/17/media":
            return self.out({"data": [{"id": f"m{len(S.posts)}", "permalink": "https://www.instagram.com/reel/x"}]})
        if p == "/17":
            return self.out({"followers_count": 300})
        if p.endswith("/insights"):
            return self.out({"data": [{"name": k, "values": [{"value": v}]} for k, v in {"views": 2000, "likes": 150, "comments": 9, "shares": 20, "saved": 11,
                                                                                     "ig_reels_avg_watch_time": 9000, "ig_reels_video_view_total_time": 18000000}.items()]})
        if p[1:] in S.ig:
            c = S.ig[p[1:]]
            if c["status"] == "IN_PROGRESS" and c.get("size"):
                c["polls"] += 1
                if c["polls"] > 1:
                    c["status"] = "FINISHED"
            return self.out({"status_code": c["status"]})
        if p.startswith("/m"):
            return self.out({"permalink": "https://www.instagram.com/reel/x"})
        self.out({"error": {"code": 100, "message": "unknown"}}, 400)

    def igup(self, S, p, q, form, js, body, auth):
        c = S.ig[p.split("/")[-1]]
        if auth != "OAuth igpagetoken" or self.headers["offset"] != "0" or int(self.headers["file_size"]) != len(body):
            return self.out({"success": False}, 400)
        c["size"] = len(body)
        self.out({"success": True})


def start():
    sim = Sim()
    sim.reset()
    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    srv.sim, srv.daemon_threads = sim, True
    sim.url = f"http://127.0.0.1:{srv.server_port}"
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return sim
