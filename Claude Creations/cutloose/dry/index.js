var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// server/platforms.js
var Fail = class extends Error {
  static {
    __name(this, "Fail");
  }
  constructor(kind, msg, wait) {
    super(msg);
    this.kind = kind;
    this.wait = wait;
  }
};
var enc = new TextEncoder();
var form = /* @__PURE__ */ __name((o) => new URLSearchParams(o), "form");
var day = 86400;
var b64u = /* @__PURE__ */ __name((b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64u");
var hex = /* @__PURE__ */ __name((b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), "hex");
var sha = /* @__PURE__ */ __name((s) => crypto.subtle.digest("SHA-256", enc.encode(s)), "sha");
var now = /* @__PURE__ */ __name(() => Date.now() / 1e3, "now");
var at = /* @__PURE__ */ __name((env, u) => env.TEST_API ? u.replace(/^https:\/\//, env.TEST_API + "/") : u, "at");
async function call(env, url, o = {}) {
  let r;
  try {
    r = await fetch(at(env, url), o);
  } catch {
    throw new Fail("later", "The platform could not be reached");
  }
  const t = await r.text();
  let d = {};
  try {
    d = JSON.parse(t);
  } catch {
  }
  return { r, d: d && typeof d === "object" ? d : {} };
}
__name(call, "call");
var tagline = /* @__PURE__ */ __name((p) => (p.tags || []).map((t) => "#" + t).join(" "), "tagline");
var caption = /* @__PURE__ */ __name((p) => [p.text, tagline(p)].filter(Boolean).join("\n\n").slice(0, 2200), "caption");
var youtube = {
  name: "YouTube",
  async signIn(env, app2, back, state, ver) {
    return at(env, "https://accounts.google.com/o/oauth2/v2/auth") + "?" + form({ client_id: app2.id, redirect_uri: back, response_type: "code", scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly", state, access_type: "offline", prompt: "consent select_account", code_challenge: b64u(await sha(ver)), code_challenge_method: "S256" });
  },
  async token(env, app2, o) {
    const { r, d } = await call(env, "https://oauth2.googleapis.com/token", { method: "POST", body: form({ client_id: app2.id, client_secret: app2.secret, ...o }) });
    if (r.status >= 500) throw new Fail("later", "Google sign-in is down for a moment");
    if (!d.access_token) throw new Fail("reconnect", "Google refused the sign-in: " + (d.error_description || d.error || r.status));
    return d;
  },
  async exchange(env, app2, code, back, ver) {
    const d = await this.token(env, app2, { code, grant_type: "authorization_code", redirect_uri: back, code_verifier: ver }), t = { access: d.access_token, refresh: d.refresh_token }, c = (await this.api(env, t, "/youtube/v3/channels?part=snippet&mine=true")).items?.[0];
    if (!c) throw new Fail("no", "That Google account has no YouTube channel");
    return { ext: c.id, name: c.snippet.title, token: t, until: now() + (d.expires_in || 3600) };
  },
  async refresh(env, app2, t) {
    if (!t.refresh) throw new Fail("reconnect", "YouTube needs you to connect again");
    const d = await this.token(env, app2, { refresh_token: t.refresh, grant_type: "refresh_token" });
    return { token: { ...t, access: d.access_token }, until: now() + (d.expires_in || 3600) };
  },
  soon: 300,
  check(r, d) {
    if (r.status < 400) return d;
    const e = d.error || {}, why = e.errors?.[0]?.reason || "";
    if (r.status === 401) throw new Fail("reconnect", "YouTube access ended, connect it again");
    if (/quota|rateLimit|uploadLimit/i.test(why) || r.status === 429 || r.status >= 500) throw new Fail("later", "YouTube: " + (e.message || r.status).toString().replace(/<[^>]+>/g, ""), /quota|uploadLimit/i.test(why) ? 6 * 3600 : 0);
    throw new Fail("no", "YouTube: " + (e.message || r.status).toString().replace(/<[^>]+>/g, ""));
  },
  async api(env, t, path) {
    const { r, d } = await call(env, "https://www.googleapis.com" + path, { headers: { authorization: "Bearer " + t.access } });
    return this.check(r, d);
  },
  async send(env, t, acc, p, media, save) {
    const s = p.step;
    if (s.session) {
      const { r: r2, d: d2 } = await call(env, s.session, { method: "PUT", headers: { "content-range": `bytes */${media.size}` } });
      if (r2.status < 300) return this.done(d2, p);
      if (r2.status === 404 || r2.status === 410) {
        if (s.sent) throw new Fail("check", "The upload finished but YouTube never confirmed it. Look at your channel before trying again.");
        s.session = null;
      } else if (r2.status !== 308) this.check(r2, d2);
      else {
        s.session = null;
        s.sent = false;
      }
    }
    const clean = /* @__PURE__ */ __name((x) => String(x || "").replace(/[<>]/g, ""), "clean"), { r, d } = await call(env, "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST", headers: { authorization: "Bearer " + t.access, "content-type": "application/json", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(media.size) }, body: JSON.stringify({ snippet: { title: clean(p.title).slice(0, 100) || "Clip", description: clean([p.text, tagline(p)].filter(Boolean).join("\n\n")).slice(0, 4900), tags: (p.tags || []).slice(0, 15), categoryId: p.kind === "gameplay" ? "20" : "24" }, status: { privacyStatus: p.privacy || "public", selfDeclaredMadeForKids: false } }) });
    this.check(r, d);
    s.session = r.headers.get("location");
    if (!s.session) throw new Fail("later", "YouTube gave no upload address");
    await save();
    const body = await media.stream();
    s.sent = true;
    await save();
    const u = await call(env, s.session, { method: "PUT", headers: { "content-type": "video/mp4" }, body });
    if (u.r.status >= 500 || u.r.status === 308) throw new Fail("later", "YouTube did not finish taking the file");
    this.check(u.r, u.d);
    return this.done(u.d, p);
  },
  done(d, p) {
    if (!d.id) throw new Fail("check", "YouTube took the file but gave no video id. Look at your channel.");
    const v = d.status?.privacyStatus, held = v && v !== (p.privacy || "public");
    return { state: "posted", remote: d.id, url: "https://www.youtube.com/shorts/" + d.id, note: held ? `YouTube set this video to ${v}. It does that until Google approves your app.` : "" };
  },
  async stats(env, t, acc, p) {
    const i = (await this.api(env, t, "/youtube/v3/videos?part=statistics,status&id=" + encodeURIComponent(p.remote))).items?.[0];
    if (!i) return null;
    const s = i.statistics || {};
    return { views: +s.viewCount || 0, likes: +s.likeCount || 0, comments: +s.commentCount || 0, note: i.status?.privacyStatus === "private" && (p.privacy || "public") !== "private" ? "This video is private on YouTube. Google keeps uploads private until it approves your app." : "" };
  }
};
var tiktok = {
  name: "TikTok",
  soon: 300,
  async signIn(env, app2, back, state, ver) {
    return at(env, "https://www.tiktok.com/v2/auth/authorize/") + "?" + form({ client_key: app2.id, redirect_uri: back, response_type: "code", scope: app2.direct ? "user.info.basic,video.upload,video.publish,video.list" : "user.info.basic,video.upload", state, code_challenge: hex(await sha(ver)), code_challenge_method: "S256" });
  },
  async token(env, app2, o) {
    const { r, d } = await call(env, "https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", body: form({ client_key: app2.id, client_secret: app2.secret, ...o }) });
    if (r.status >= 500) throw new Fail("later", "TikTok sign-in is down for a moment");
    if (!d.access_token) throw new Fail("reconnect", "TikTok refused the sign-in: " + (d.error_description || d.error || r.status));
    return d;
  },
  async exchange(env, app2, code, back, ver) {
    const d = await this.token(env, app2, { code, grant_type: "authorization_code", redirect_uri: back, code_verifier: ver }), t = { access: d.access_token, refresh: d.refresh_token }, u = (await this.api(env, t, "/v2/user/info/?fields=open_id,display_name")).user || {};
    return { ext: d.open_id, name: u.display_name || "TikTok account", token: t, until: now() + (d.expires_in || day) };
  },
  async refresh(env, app2, t) {
    const d = await this.token(env, app2, { refresh_token: t.refresh, grant_type: "refresh_token" });
    return { token: { access: d.access_token, refresh: d.refresh_token || t.refresh }, until: now() + (d.expires_in || day) };
  },
  async api(env, t, path, body) {
    const { r, d } = await call(env, "https://open.tiktokapis.com" + path, body ? { method: "POST", headers: { authorization: "Bearer " + t.access, "content-type": "application/json; charset=UTF-8" }, body: JSON.stringify(body) } : { headers: { authorization: "Bearer " + t.access } }), c = d.error?.code || (r.status < 400 ? "ok" : "http_" + r.status);
    if (c === "ok") return d.data || {};
    const m = "TikTok: " + (d.error?.message || c);
    if (c === "access_token_invalid" || c === "scope_not_authorized" || r.status === 401) throw new Fail("reconnect", m);
    if (c.startsWith("spam_risk")) throw new Fail("later", m + ". TikTok limits posts per day.", 12 * 3600);
    if (c === "rate_limit_exceeded" || r.status === 429 || r.status >= 500) throw new Fail("later", m);
    if (c === "unaudited_client_can_only_post_to_private_accounts") throw new Fail("no", 'TikTok has not approved your app for public posts yet. Switch this account to "Send to my TikTok inbox".');
    throw new Fail("no", m);
  },
  async send(env, t, acc, p, media, save) {
    const s = p.step;
    if (s.publish) {
      const d2 = await this.api(env, t, "/v2/post/publish/status/fetch/", { publish_id: s.publish });
      if (d2.status === "FAILED") s.publish = null;
      else if (d2.status !== "PROCESSING_UPLOAD" || (d2.uploaded_bytes || 0) >= media.size) return this.poll(env, t, acc, p);
      else s.publish = null;
    }
    const source_info = { source: "FILE_UPLOAD", video_size: media.size, chunk_size: media.size, total_chunk_count: 1 };
    let d;
    if (p.mode === "direct") {
      const c = await this.api(env, t, "/v2/post/publish/creator_info/query/", {}), ok = c.privacy_level_options || [], want = p.privacy === "private" ? "SELF_ONLY" : "PUBLIC_TO_EVERYONE";
      if (!ok.includes(want)) throw new Fail("no", "TikTok does not allow that audience for this account right now.");
      d = await this.api(env, t, "/v2/post/publish/video/init/", { source_info, post_info: { title: caption(p), privacy_level: want, disable_comment: !!c.comment_disabled, disable_duet: !!c.duet_disabled, disable_stitch: !!c.stitch_disabled, brand_content_toggle: false, brand_organic_toggle: false } });
    } else d = await this.api(env, t, "/v2/post/publish/inbox/video/init/", { source_info });
    s.publish = d.publish_id;
    await save();
    const u = await call(env, d.upload_url, { method: "PUT", headers: { "content-type": "video/mp4", "content-range": `bytes 0-${media.size - 1}/${media.size}` }, body: await media.stream() });
    if (u.r.status >= 300) throw new Fail("later", "TikTok did not take the upload");
    return { state: "processing" };
  },
  async poll(env, t, acc, p) {
    const d = await this.api(env, t, "/v2/post/publish/status/fetch/", { publish_id: p.step.publish });
    if (d.status === "FAILED") throw new Fail("no", "TikTok turned the video down: " + (d.fail_reason || "no reason given"));
    if (d.status === "SEND_TO_USER_INBOX") return { state: "inbox", note: "Waiting in your TikTok inbox. Open TikTok, tap the notification, paste the caption and post." };
    if (d.status === "PUBLISH_COMPLETE") {
      const id = (d.publicaly_available_post_id || [])[0];
      return { state: "posted", remote: id ? String(id) : null, note: p.mode === "direct" ? "" : "You posted this from your TikTok inbox." };
    }
    return { state: "processing" };
  },
  async stats(env, t, acc, p) {
    if (p.mode !== "direct") return null;
    const v = (await this.api(env, t, "/v2/video/query/?fields=id,view_count,like_count,comment_count,share_url", { filters: { video_ids: [p.remote] } })).videos?.[0];
    return v ? { views: v.view_count || 0, likes: v.like_count || 0, comments: v.comment_count || 0, url: v.share_url } : null;
  }
};
var IG = "https://graph.instagram.com/v24.0";
var instagram = {
  name: "Instagram",
  soon: 10 * day,
  async signIn(env, app2, back, state) {
    return at(env, "https://www.instagram.com/oauth/authorize") + "?" + form({ client_id: app2.id, redirect_uri: back, response_type: "code", scope: "instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights", state });
  },
  async api(env, t, url, o) {
    const { r, d } = await call(env, url, { ...o, headers: t ? { authorization: "Bearer " + t.access } : {} }), e = d.error;
    if (!e && r.status < 400) return d;
    const m = "Instagram: " + (e?.error_user_msg || e?.message || d.error_message || r.status);
    if (e?.code === 190 || e?.code === 102 || r.status === 401) throw new Fail("reconnect", m);
    if (e?.is_transient || [1, 2, 4, 17, 32, 613].includes(e?.code) || r.status >= 500 || r.status === 429) throw new Fail("later", m);
    throw new Fail("no", m);
  },
  async exchange(env, app2, code, back) {
    const a = await this.api(env, null, "https://api.instagram.com/oauth/access_token", { method: "POST", body: form({ client_id: app2.id, client_secret: app2.secret, grant_type: "authorization_code", redirect_uri: back, code: code.replace(/#_$/, "") }) }), s = a.data?.[0] || a, l = await this.api(env, null, "https://graph.instagram.com/access_token?" + form({ grant_type: "ig_exchange_token", client_secret: app2.secret, access_token: s.access_token })), t = { access: l.access_token }, me = await this.api(env, t, IG + "/me?fields=user_id,username");
    return { ext: String(me.user_id), name: "@" + me.username, token: t, until: now() + (l.expires_in || 60 * day) };
  },
  async refresh(env, app2, t) {
    const d = await this.api(env, null, "https://graph.instagram.com/refresh_access_token?" + form({ grant_type: "ig_refresh_token", access_token: t.access }));
    return { token: { access: d.access_token }, until: now() + (d.expires_in || 60 * day) };
  },
  async send(env, t, acc, p, media, save) {
    if (!p.step.box) {
      p.step.box = (await this.api(env, t, `${IG}/${acc.ext}/media`, { method: "POST", body: form({ media_type: "REELS", video_url: media.url, caption: caption(p), share_to_feed: "true" }) })).id;
      await save();
    }
    return { state: "processing" };
  },
  async poll(env, t, acc, p, save) {
    const s = p.step, c = await this.api(env, t, `${IG}/${s.box}?fields=status_code,status`);
    if (c.status_code === "ERROR" || c.status_code === "EXPIRED") throw new Fail("no", "Instagram could not use the video: " + (c.status || c.status_code));
    if (c.status_code === "PUBLISHED") {
      const m = (await this.api(env, t, `${IG}/${acc.ext}/media?fields=id,permalink&limit=1`)).data?.[0] || {};
      return { state: "posted", remote: m.id, url: m.permalink };
    }
    if (c.status_code !== "FINISHED") return { state: "processing" };
    if (s.asked) throw new Fail("check", "Instagram was told to post but never confirmed. Look at your profile before trying again.");
    s.asked = true;
    await save();
    let id;
    try {
      id = (await this.api(env, t, `${IG}/${acc.ext}/media_publish`, { method: "POST", body: form({ creation_id: s.box }) })).id;
    } catch (e) {
      if (e.kind !== "later") {
        s.asked = false;
        await save();
      }
      throw e;
    }
    const l = await this.api(env, t, `${IG}/${id}?fields=permalink`).catch(() => ({}));
    return { state: "posted", remote: id, url: l.permalink };
  },
  async stats(env, t, acc, p) {
    const d = await this.api(env, t, `${IG}/${p.remote}/insights?metric=views,likes,comments`), m = Object.fromEntries((d.data || []).map((x) => [x.name, x.values?.[0]?.value || 0]));
    return { views: m.views || 0, likes: m.likes || 0, comments: m.comments || 0 };
  }
};
var ALL = { youtube, tiktok, instagram };

// server/index.js
var enc2 = new TextEncoder();
var dec = new TextDecoder();
var sec = /* @__PURE__ */ __name(() => Math.floor(Date.now() / 1e3), "sec");
var DAY = 86400;
var b64 = /* @__PURE__ */ __name((b) => {
  let s = "";
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s);
}, "b64");
var un64 = /* @__PURE__ */ __name((s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), "un64");
var json = /* @__PURE__ */ __name((d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } }), "json");
var bad = /* @__PURE__ */ __name((m, s = 400) => json({ error: m }, s), "bad");
var rnd = /* @__PURE__ */ __name((n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join(""), "rnd");
var UUID = /^[0-9a-f-]{36}$/;
var MAX = 45e6;
var PART = 12 * 1024 * 1024;
var sha2 = /* @__PURE__ */ __name((s) => crypto.subtle.digest("SHA-256", enc2.encode(s)), "sha");
var aes = /* @__PURE__ */ __name(async (env) => crypto.subtle.importKey("raw", await sha2("seal:" + env.SEAL_KEY), "AES-GCM", false, ["encrypt", "decrypt"]), "aes");
var seal = /* @__PURE__ */ __name(async (env, o) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + "." + b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(env), enc2.encode(JSON.stringify(o))));
}, "seal");
var unseal = /* @__PURE__ */ __name(async (env, s) => {
  const [iv, d] = s.split(".");
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(iv) }, await aes(env), un64(d))));
}, "unseal");
var mac = /* @__PURE__ */ __name(async (env, s) => b64(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", enc2.encode(env.SEAL_KEY + "|" + env.OWNER_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc2.encode(s))), "mac");
var same = /* @__PURE__ */ __name(async (a, b) => {
  const [x, y] = (await Promise.all([sha2(a), sha2(b)])).map((q) => new Uint8Array(q));
  let d = 0;
  for (let i = 0; i < 32; i++) d |= x[i] ^ y[i];
  return !d;
}, "same");
var ready = /* @__PURE__ */ __name((env) => (env.SEAL_KEY || "").length >= 24 && (env.OWNER_PASSWORD || "").length >= 10, "ready");
async function inside(req, env) {
  const c = /(?:^|; )cut=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1];
  if (!c || !ready(env)) return false;
  const [until, m] = decodeURIComponent(c).split("~");
  return +until > sec() && !!m && same(m, await mac(env, "in" + until));
}
__name(inside, "inside");
var made;
var setup = /* @__PURE__ */ __name((db) => made ??= db.batch([
  "CREATE TABLE IF NOT EXISTS apps(name TEXT PRIMARY KEY, box TEXT)",
  "CREATE TABLE IF NOT EXISTS states(id TEXT PRIMARY KEY, name TEXT, ver TEXT, made INT)",
  "CREATE TABLE IF NOT EXISTS tries(who TEXT, at INT)",
  "CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, platform TEXT, ext TEXT, name TEXT, box TEXT, until INT, status TEXT, mode TEXT, privacy TEXT, made INT, UNIQUE(platform,ext))",
  "CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, size INT, parts INT, made INT)",
  "CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY, clip TEXT, media TEXT, account TEXT, platform TEXT, title TEXT, text TEXT, tags TEXT, kind TEXT, style TEXT, secs REAL, privacy TEXT, mode TEXT, at INT, state TEXT, step TEXT DEFAULT '{}', lease INT DEFAULT 0, tries INT DEFAULT 0, note TEXT DEFAULT '', url TEXT, remote TEXT, done INT, views INT, likes INT, comments INT, seen INT DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS site(k TEXT PRIMARY KEY, v TEXT)",
  "CREATE INDEX IF NOT EXISTS due ON posts(state,at)"
].map((s) => db.prepare(s))).catch((e) => {
  made = null;
  throw e;
}), "setup");
var Q = /* @__PURE__ */ __name((env, s, ...a) => env.DB.prepare(s).bind(...a), "Q");
var all = /* @__PURE__ */ __name(async (env, s, ...a) => (await Q(env, s, ...a).all()).results, "all");
var one = /* @__PURE__ */ __name((env, s, ...a) => Q(env, s, ...a).first(), "one");
var app = /* @__PURE__ */ __name(async (env, n) => {
  const r = await one(env, "SELECT box FROM apps WHERE name=?", n);
  return r && unseal(env, r.box);
}, "app");
var view = /* @__PURE__ */ __name((p) => ({ ...p, step: void 0, lease: void 0, tags: JSON.parse(p.tags || "[]") }), "view");
var key = /* @__PURE__ */ __name((id, i) => `m:${id}:${i}`, "key");
async function piecemeal(env, m) {
  const out = new FixedLengthStream(m.size);
  (async () => {
    for (let i = 0; i < m.parts; i++) {
      const s = await env.CLIPS.get(key(m.id, i), "stream");
      if (!s) throw new Error("part missing");
      await s.pipeTo(out.writable, { preventClose: true });
    }
    await out.writable.close();
  })().catch((e) => out.writable.abort(e).catch(() => {
  }));
  return out.readable;
}
__name(piecemeal, "piecemeal");
async function forget(env, m) {
  for (let i = 0; i < m.parts; i++) await env.CLIPS.delete(key(m.id, i));
  await Q(env, "DELETE FROM media WHERE id=?", m.id).run();
}
__name(forget, "forget");
async function api(req, env, url, path) {
  const m = req.method, body = /* @__PURE__ */ __name(async () => {
    const d = await req.json().catch(() => null);
    if (!d || typeof d !== "object") throw new Fail("no", "That request was not understood");
    return d;
  }, "body");
  if (m !== "GET" && req.headers.get("origin") !== url.origin) return bad("Wrong site", 403);
  if (path === "me") return json({ site: true, ready: ready(env), in: await inside(req, env), ai: !!env.AI });
  if (path === "login" && m === "POST") {
    if (!ready(env)) return bad("This site has no password set yet", 503);
    const who = req.headers.get("cf-connecting-ip") || "local", t = sec();
    await Q(env, "DELETE FROM tries WHERE at<?", t - 900).run();
    const n = await one(env, "SELECT SUM(who=?) a, COUNT(*) b FROM tries", who);
    if (n.a >= 8 || n.b >= 60) return bad("Too many tries. Wait 15 minutes.", 429);
    if (!await same(String((await body()).password || ""), env.OWNER_PASSWORD)) {
      await Q(env, "INSERT INTO tries VALUES(?,?)", who, t).run();
      return bad("That password is not right", 401);
    }
    const until = t + 60 * DAY;
    return json({ ok: true }, 200, { "set-cookie": `cut=${encodeURIComponent(until + "~" + await mac(env, "in" + until))}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${60 * DAY}${url.protocol === "https:" ? "; Secure" : ""}` });
  }
  if (path === "logout" && m === "POST") return json({ ok: true }, 200, { "set-cookie": "cut=; Path=/; Max-Age=0" });
  if (!await inside(req, env)) return bad("Sign in first", 401);
  const [a, id, sub] = path.split("/");
  if (path === "accounts" && m === "GET") {
    const ready2 = new Set((await all(env, "SELECT name FROM apps")).map((r) => r.name));
    return json({ accounts: await all(env, "SELECT id,platform,name,status,mode,privacy FROM accounts ORDER BY made"), apps: Object.fromEntries(Object.keys(ALL).map((n) => [n, { ready: ready2.has(n), back: `${url.origin}/oauth/${n}` }])) });
  }
  if (a === "apps" && ALL[id]) {
    if (m === "DELETE") {
      await Q(env, "DELETE FROM apps WHERE name=?", id).run();
      return json({ ok: true });
    }
    if (m === "PUT") {
      const d = await body(), k = { id: String(d.id || "").trim(), secret: String(d.secret || "").trim(), direct: !!d.direct };
      if (k.id.length < 5 || k.secret.length < 8 || k.id.length > 300 || k.secret.length > 300) return bad("Paste both keys in full");
      await Q(env, "INSERT INTO apps VALUES(?,?) ON CONFLICT(name) DO UPDATE SET box=excluded.box", id, await seal(env, k)).run();
      return json({ ok: true });
    }
  }
  if (a === "connect" && ALL[id] && m === "POST") {
    const k = await app(env, id);
    if (!k) return bad("Add the app keys first");
    const st = rnd(24), ver = rnd(32);
    await env.DB.batch([Q(env, "DELETE FROM states WHERE made<?", sec() - 900), Q(env, "INSERT INTO states VALUES(?,?,?,?)", st, id, ver, sec()), Q(env, "INSERT OR REPLACE INTO site VALUES('url',?)", url.origin)]);
    return json({ url: await ALL[id].signIn(env, k, `${url.origin}/oauth/${id}`, st, ver) });
  }
  if (a === "accounts" && id) {
    if (m === "DELETE") {
      await env.DB.batch([Q(env, "UPDATE posts SET state='failed',note='This account was disconnected' WHERE account=? AND state='queued'", id), Q(env, "DELETE FROM accounts WHERE id=?", id)]);
      return json({ ok: true });
    }
    if (m === "PATCH") {
      const d = await body(), mode = d.mode === "direct" ? "direct" : "inbox", pr = ["public", "unlisted", "private"].includes(d.privacy) ? d.privacy : "public";
      await env.DB.batch([Q(env, "UPDATE accounts SET mode=?,privacy=? WHERE id=?", mode, pr, id), Q(env, "UPDATE posts SET mode=?,privacy=? WHERE account=? AND state='queued'", mode, pr, id)]);
      return json({ ok: true });
    }
  }
  if (a === "media" && UUID.test(id || "")) {
    if (m === "PUT" && /^[0-3]$/.test(sub || "")) {
      const n = +req.headers.get("content-length");
      if (!n || n > PART) return bad("That piece is too big", 413);
      await env.CLIPS.put(key(id, sub), req.body, { expirationTtl: 60 * DAY });
      return json({ ok: true });
    }
    if (m === "POST") {
      const d = await body(), size = Math.floor(+d.size), parts = Math.ceil(size / PART);
      if (!(size > 1e3 && size <= MAX)) return bad("That clip is too big");
      const used = await one(env, "SELECT COALESCE(SUM(size),0) n FROM media");
      if (used.n + size > 9e8) return bad("The free storage is full. Wait for some posts to go out, or remove a few.", 507);
      await Q(env, "INSERT OR REPLACE INTO media VALUES(?,?,?,?)", id, size, parts, sec()).run();
      return json({ ok: true });
    }
  }
  if (a === "posts") {
    if (m === "GET") return json({ now: sec(), posts: (await all(env, "SELECT * FROM posts ORDER BY at DESC LIMIT 400")).map(view) });
    if (m === "POST" && !id) {
      const d = await body(), L = Array.isArray(d.posts) ? d.posts.slice(0, 40) : [], made2 = [], skipped = [], acc = new Map((await all(env, "SELECT id,platform,mode,privacy FROM accounts")).map((x) => [x.id, x])), str = /* @__PURE__ */ __name((v, n) => String(v ?? "").slice(0, n), "str"), sql = [];
      const have = new Set((await all(env, "SELECT clip||':'||account k FROM posts WHERE state!='failed'")).map((r) => r.k)), files = new Set((await all(env, "SELECT id FROM media")).map((r) => r.id));
      for (const p2 of L) {
        const x = acc.get(p2.account);
        if (!x || !files.has(p2.media) || !(p2.at > sec() - 600 && p2.at < sec() + 55 * DAY)) return bad("One of those posts is not complete");
        const k = str(p2.clip, 60) + ":" + p2.account;
        if (have.has(k)) {
          skipped.push(k);
          continue;
        }
        have.add(k);
        const pid = crypto.randomUUID();
        made2.push(pid);
        sql.push(Q(env, "INSERT INTO posts(id,clip,media,account,platform,title,text,tags,kind,style,secs,privacy,mode,at,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'queued')", pid, str(p2.clip, 60), p2.media, x.id, x.platform, str(p2.title, 100), str(p2.text, 4e3), JSON.stringify((Array.isArray(p2.tags) ? p2.tags : []).map((t) => String(t).replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 40)).filter(Boolean).slice(0, 12)), str(p2.kind, 20), str(p2.style, 20), +p2.secs || 0, x.privacy, x.mode, Math.floor(p2.at)));
      }
      if (sql.length) await env.DB.batch(sql);
      return json({ made: made2, skipped });
    }
    const p = id && await one(env, "SELECT * FROM posts WHERE id=?", id);
    if (!p) return bad("That post is gone", 404);
    if (p.lease > sec()) return bad("That post is going out right now", 409);
    if (m === "DELETE") {
      if (p.state === "processing") return bad("The platform already has that video. Wait a moment for the result.", 409);
      await Q(env, "DELETE FROM posts WHERE id=? AND lease<?", id, sec()).run();
      return json({ ok: true });
    }
    if (m === "PATCH" && ["queued", "failed", "check"].includes(p.state)) {
      const d = await body(), when = Math.floor(+d.at) || p.at;
      if (d.again && !await one(env, "SELECT id FROM media WHERE id=?", p.media)) return bad("The video was already cleared. Schedule the clip again.");
      if (p.state !== "queued" && !d.again) return bad("That post already finished");
      await Q(env, "UPDATE posts SET title=?,text=?,at=?,state='queued',step=CASE WHEN ? THEN '{}' ELSE step END,tries=0,note='' WHERE id=? AND lease<?", String(d.title ?? p.title).slice(0, 100), String(d.text ?? p.text).slice(0, 4e3), when, d.again ? 1 : 0, id, sec()).run();
      return json({ ok: true });
    }
  }
  if (path === "ai" && m === "POST") {
    const prompt = String((await body()).prompt || "").slice(0, 6e4);
    if (!env.AI || prompt.length < 20) return bad("The writing helper is not set up", 503);
    try {
      const r = await env.AI.run(env.AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "system", content: "You answer with one JSON object and nothing else." }, { role: "user", content: prompt }], max_tokens: 6e3, temperature: 0.6 });
      const t = r?.response ?? r;
      return json({ text: typeof t === "string" ? t : JSON.stringify(t) });
    } catch (e) {
      return bad(/neuron|limit|quota|4006/i.test(e.message) ? "Today's free AI allowance is used up. It starts again tomorrow." : "The writing helper did not answer", 503);
    }
  }
  return bad("Not found", 404);
}
__name(api, "api");
async function callback(env, url, name) {
  const back = /* @__PURE__ */ __name((k, t) => new Response(null, { status: 303, headers: { location: `/#accounts?${k}=${encodeURIComponent(t)}` } }), "back"), st = url.searchParams.get("state") || "", code = url.searchParams.get("code");
  const s = await Q(env, "DELETE FROM states WHERE id=? AND name=? AND made>? RETURNING ver", st, name, sec() - 900).first();
  if (!s) return back("bad", "That sign-in link ran out. Start again.");
  if (!code) return back("bad", url.searchParams.get("error_description") || "The sign-in was cancelled.");
  try {
    const x = await ALL[name].exchange(env, await app(env, name), code, `${url.origin}/oauth/${name}`, s.ver);
    await Q(env, "INSERT INTO accounts VALUES(?,?,?,?,?,?,'on','inbox','public',?) ON CONFLICT(platform,ext) DO UPDATE SET name=excluded.name,box=excluded.box,until=excluded.until,status='on'", crypto.randomUUID(), name, x.ext, x.name, await seal(env, x.token), Math.floor(x.until), sec()).run();
    return back("ok", `${x.name} is connected`);
  } catch (e) {
    return back("bad", e instanceof Fail ? e.message : "That sign-in did not work.");
  }
}
__name(callback, "callback");
async function clip(req, env, id) {
  const m = UUID.test(id) && await one(env, "SELECT * FROM media WHERE id=?", id);
  if (!m) return new Response("Gone", { status: 404 });
  const headers = { "content-type": "video/mp4", "content-length": String(m.size), "cache-control": "no-store", "x-robots-tag": "noindex" };
  return new Response(req.method === "HEAD" ? null : await piecemeal(env, m), { headers });
}
__name(clip, "clip");
async function open(env, acc) {
  const P = ALL[acc.platform];
  let t = await unseal(env, acc.box);
  if (acc.until < sec() + P.soon) {
    const k = await app(env, acc.platform);
    if (!k) throw new Fail("reconnect", "The app keys for this platform are missing");
    const n = await P.refresh(env, k, t);
    t = n.token;
    await Q(env, "UPDATE accounts SET box=?,until=? WHERE id=?", await seal(env, t), Math.floor(n.until), acc.id).run();
  }
  return t;
}
__name(open, "open");
async function handle(env, p) {
  p.step = JSON.parse(p.step || "{}");
  p.tags = JSON.parse(p.tags || "[]");
  const save = /* @__PURE__ */ __name(() => Q(env, "UPDATE posts SET step=? WHERE id=?", JSON.stringify(p.step), p.id).run(), "save"), acc = await one(env, "SELECT * FROM accounts WHERE id=?", p.account);
  let out;
  try {
    if (!acc) throw new Fail("no", "This account is no longer connected");
    const P = ALL[p.platform], t = await open(env, acc);
    if (p.state === "processing") out = await P.poll(env, t, acc, p, save);
    else {
      const m = await one(env, "SELECT * FROM media WHERE id=?", p.media);
      if (!m) throw new Fail("no", "The video file is gone. Schedule the clip again.");
      await Q(env, "UPDATE posts SET state='sending' WHERE id=?", p.id).run();
      out = await P.send(env, t, acc, p, { size: m.size, url: `${(await one(env, "SELECT v FROM site WHERE k='url'"))?.v}/m/${m.id}.mp4`, stream: /* @__PURE__ */ __name(() => piecemeal(env, m), "stream") }, save);
    }
    const slow = out.state === "processing" && p.state === "processing" && sec() - p.at > 6 * 3600;
    if (slow) throw new Fail("check", "The platform is taking unusually long. Look at your account.");
    await Q(env, "UPDATE posts SET state=?,note=?,url=COALESCE(?,url),remote=COALESCE(?,remote),done=CASE WHEN ? THEN ? ELSE done END,lease=0,tries=CASE WHEN ? THEN tries ELSE 0 END WHERE id=?", out.state, out.note || "", out.url ?? null, out.remote ?? null, out.state === "posted" ? 1 : 0, sec(), 0, p.id).run();
  } catch (e) {
    const f = e instanceof Fail ? e : new Fail("later", "Something went wrong on the way"), n = p.tries + 1, again = f.kind === "later" && n < 8, wait = f.wait || Math.min(3600, 60 * 2 ** n);
    if (f.kind === "reconnect" && acc) await Q(env, "UPDATE accounts SET status='reconnect' WHERE id=?", acc.id).run();
    const state = again ? p.state === "processing" ? "processing" : "queued" : f.kind === "check" ? "check" : "failed";
    await Q(env, "UPDATE posts SET state=?,note=?,tries=?,lease=? WHERE id=?", state, again ? `${f.message}. Trying again soon.` : f.message, n, again ? sec() + wait : 0, p.id).run();
  }
}
__name(handle, "handle");
async function tick(env) {
  await setup(env.DB);
  if (!ready(env)) return;
  const t = sec();
  const L = await all(env, "UPDATE posts SET lease=? WHERE id IN (SELECT id FROM posts WHERE lease<? AND ((state='queued' AND at<=?) OR state IN('sending','processing')) ORDER BY at LIMIT 3) RETURNING *", t + 900, t, t);
  for (const p of L) await handle(env, p);
  if (!L.length) {
    for (const p of await all(env, "UPDATE posts SET seen=? WHERE id IN (SELECT id FROM posts WHERE (state='inbox' AND at>? OR state='posted' AND remote IS NOT NULL AND done>?) AND seen<CASE state WHEN 'inbox' THEN ? ELSE ? END ORDER BY seen LIMIT 3) RETURNING *", t, t - 3 * DAY, t - 40 * DAY, t - 1800, t - 6 * 3600)) {
      const acc = await one(env, "SELECT * FROM accounts WHERE id=? AND status='on'", p.account);
      if (!acc) continue;
      p.step = JSON.parse(p.step);
      try {
        const k = await open(env, acc), P = ALL[p.platform];
        if (p.state === "inbox") {
          const o = await P.poll(env, k, acc, p);
          if (o.state === "posted") await Q(env, "UPDATE posts SET state='posted',done=?,note=?,remote=? WHERE id=?", t, o.note, o.remote, p.id).run();
        } else {
          const s = await P.stats(env, k, acc, p);
          if (s) await Q(env, "UPDATE posts SET views=?,likes=?,comments=?,note=COALESCE(?,note),url=COALESCE(?,url) WHERE id=?", s.views, s.likes, s.comments, s.note ?? null, s.url ?? null, p.id).run();
        }
      } catch (e) {
        if (e.kind === "reconnect") await Q(env, "UPDATE accounts SET status='reconnect' WHERE id=?", acc.id).run();
      }
    }
    for (const acc of await all(env, "SELECT * FROM accounts WHERE platform='instagram' AND status='on' AND until<? LIMIT 1", t + 9 * DAY)) await open(env, acc).catch(() => {
    });
    for (const m of await all(env, "SELECT * FROM media m WHERE made<? AND NOT EXISTS(SELECT 1 FROM posts p WHERE p.media=m.id AND (p.state IN('queued','sending','processing') OR (p.state IN('failed','check') AND p.at>?))) LIMIT 2", t - 3600, t - 3 * DAY)) await forget(env, m);
  }
}
__name(tick, "tick");
var index_default = {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    try {
      if (p.startsWith("/api/")) {
        await setup(env.DB);
        return await api(req, env, url, p.slice(5));
      }
      const o = /^\/oauth\/(\w+)$/.exec(p);
      if (o && ALL[o[1]]) {
        await setup(env.DB);
        return await callback(env, url, o[1]);
      }
      const m = /^\/m\/([0-9a-f-]+)\.mp4$/.exec(p);
      if (m) {
        await setup(env.DB);
        return await clip(req, env, m[1]);
      }
    } catch (e) {
      return e instanceof Fail ? bad(e.message) : (console.error(e), bad("The server hit a problem. Try again.", 500));
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(ev, env) {
    await tick(env);
  }
};
export {
  index_default as default,
  tick
};
//# sourceMappingURL=index.js.map
