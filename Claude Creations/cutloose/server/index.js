// Cutloose's server: sign-in, connected accounts, finished clips waiting to go out, and a timer that posts them.
import { ALL, Fail } from './platforms.js'

const enc = new TextEncoder(), dec = new TextDecoder(), sec = () => Math.floor(Date.now() / 1000), DAY = 86400
const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s) }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const json = (d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })
const bad = (m, s = 400) => json({ error: m }, s), rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('')
const UUID = /^[0-9a-f-]{36}$/, MAX = 45e6, PART = 12 * 1024 * 1024

// ---------- secrets and sign-in
const sha = s => crypto.subtle.digest('SHA-256', enc.encode(s))
const aes = async env => crypto.subtle.importKey('raw', await sha('seal:' + env.SEAL_KEY), 'AES-GCM', false, ['encrypt', 'decrypt'])
const seal = async (env, o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(env), enc.encode(JSON.stringify(o)))) }
const unseal = async (env, s) => { const [iv, d] = s.split('.'); return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(iv) }, await aes(env), un64(d)))) }
const mac = async (env, s) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(env.SEAL_KEY + '|' + await lock(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(s)))
const same = async (a, b) => { const [x, y] = (await Promise.all([sha(a), sha(b)])).map(q => new Uint8Array(q)); let d = 0; for (let i = 0; i < 32; i++) d |= x[i] ^ y[i]; return !d }
// The password is either a server secret, or chosen by the owner on the first visit with a one-time setup link. Only a keyed fingerprint of it is stored.
const print = async (env, salt, p) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode('pass:' + env.SEAL_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(salt + '|' + p)))
const lock = async env => (env.OWNER_PASSWORD || '').length >= 10 ? env.OWNER_PASSWORD : (await one(env, "SELECT v FROM site WHERE k='pass'"))?.v || ''
const ready = async env => (env.SEAL_KEY || '').length >= 24 && !!await lock(env)
const right = async (env, p) => { const L = await lock(env); if (env.OWNER_PASSWORD === L) return same(p, L); const [salt, x] = L.split('~'); return same(await print(env, salt, p), x) }
const enter = async (env, url) => { const until = sec() + 60 * DAY; return json({ ok: true }, 200, { 'set-cookie': `cut=${encodeURIComponent(until + '~' + await mac(env, 'in' + until))}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${60 * DAY}${url.protocol === 'https:' ? '; Secure' : ''}` }) }
async function inside(req, env) { const c = /(?:^|; )cut=([^;]+)/.exec(req.headers.get('cookie') || '')?.[1]; if (!c || !await ready(env)) return false; const [until, m] = decodeURIComponent(c).split('~'); return +until > sec() && !!m && same(m, await mac(env, 'in' + until)) }

// ---------- database
let made
const setup = db => made ??= db.batch([
  'CREATE TABLE IF NOT EXISTS apps(name TEXT PRIMARY KEY, box TEXT)', 'CREATE TABLE IF NOT EXISTS states(id TEXT PRIMARY KEY, name TEXT, ver TEXT, made INT)', 'CREATE TABLE IF NOT EXISTS tries(who TEXT, at INT)',
  'CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, platform TEXT, ext TEXT, name TEXT, box TEXT, until INT, status TEXT, mode TEXT, privacy TEXT, made INT, UNIQUE(platform,ext))',
  'CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, size INT, parts INT, made INT)',
  'CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY, clip TEXT, media TEXT, account TEXT, platform TEXT, title TEXT, text TEXT, tags TEXT, kind TEXT, style TEXT, secs REAL, privacy TEXT, mode TEXT, at INT, state TEXT, step TEXT DEFAULT \'{}\', lease INT DEFAULT 0, tries INT DEFAULT 0, note TEXT DEFAULT \'\', url TEXT, remote TEXT, done INT, views INT, likes INT, comments INT, seen INT DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS site(k TEXT PRIMARY KEY, v TEXT)', 'CREATE INDEX IF NOT EXISTS due ON posts(state,at)'].map(s => db.prepare(s))).catch(e => { made = null; throw e })
const Q = (env, s, ...a) => env.DB.prepare(s).bind(...a), all = async (env, s, ...a) => (await Q(env, s, ...a).all()).results, one = (env, s, ...a) => Q(env, s, ...a).first()
const app = async (env, n) => { const r = await one(env, 'SELECT box FROM apps WHERE name=?', n); return r && unseal(env, r.box) }
const view = p => ({ ...p, step: undefined, lease: undefined, tags: JSON.parse(p.tags || '[]') })

// ---------- finished clips, kept in pieces until they are posted
const key = (id, i) => `m:${id}:${i}`
async function piecemeal(env, m) {      // streamed, so a big clip never sits in memory
  const out = new FixedLengthStream(m.size)
  ;(async () => { for (let i = 0; i < m.parts; i++) { const s = await env.CLIPS.get(key(m.id, i), 'stream'); if (!s) throw new Error('part missing'); await s.pipeTo(out.writable, { preventClose: true }) } await out.writable.close() })().catch(e => out.writable.abort(e).catch(() => { }))
  return out.readable
}
async function forget(env, m) { for (let i = 0; i < m.parts; i++) await env.CLIPS.delete(key(m.id, i)); await Q(env, 'DELETE FROM media WHERE id=?', m.id).run() }

// ---------- requests
async function api(req, env, url, path) {
  const m = req.method, body = async () => { const d = await req.json().catch(() => null); if (!d || typeof d !== 'object') throw new Fail('no', 'That request was not understood'); return d }
  if (m !== 'GET' && req.headers.get('origin') !== url.origin) return bad('Wrong site', 403)
  if (path === 'me') return json({ site: true, ready: await ready(env), in: await inside(req, env), ai: !!env.AI })
  if ((path === 'login' || path === 'claim') && m === 'POST') {
    const has = await ready(env); if (path === 'login' && !has) return bad('This site has no password set yet', 503); if (path === 'claim' && (has || (env.SETUP_CODE || '').length < 24 || (env.SEAL_KEY || '').length < 24)) return bad('This site is already set up. Sign in with your password.', 409); const who = req.headers.get('cf-connecting-ip') || 'local', t = sec()
    await Q(env, 'DELETE FROM tries WHERE at<?', t - 900).run(); const n = await one(env, 'SELECT SUM(who=?) a, COUNT(*) b FROM tries', who); if (n.a >= 8 || n.b >= 60) return bad('Too many tries. Wait 15 minutes.', 429)
    const d = await body(), p = String(d.password || '')
    if (path === 'claim') { if (!await same(String(d.code || ''), env.SETUP_CODE)) { await Q(env, 'INSERT INTO tries VALUES(?,?)', who, t).run(); return bad('That setup link is not right', 401) } if (p.length < 10 || p.length > 200) return bad('Use at least 10 characters'); const salt = rnd(16), r = await Q(env, "INSERT OR IGNORE INTO site VALUES('pass',?)", salt + '~' + await print(env, salt, p)).run(); return r.meta.changes ? enter(env, url) : bad('This site is already set up. Sign in with your password.', 409) }
    if (!await right(env, p)) { await Q(env, 'INSERT INTO tries VALUES(?,?)', who, t).run(); return bad('That password is not right', 401) }
    return enter(env, url)
  }
  if (path === 'logout' && m === 'POST') return json({ ok: true }, 200, { 'set-cookie': 'cut=; Path=/; Max-Age=0' })
  if (!await inside(req, env)) return bad('Sign in first', 401)
  const [a, id, sub] = path.split('/')

  if (path === 'accounts' && m === 'GET') { const ready = new Set((await all(env, 'SELECT name FROM apps')).map(r => r.name)); return json({ accounts: await all(env, 'SELECT id,platform,name,status,mode,privacy FROM accounts ORDER BY made'), apps: Object.fromEntries(Object.keys(ALL).map(n => [n, { ready: ready.has(n), back: `${url.origin}/oauth/${n}` }])) }) }
  if (a === 'apps' && ALL[id]) {
    if (m === 'DELETE') { await Q(env, 'DELETE FROM apps WHERE name=?', id).run(); return json({ ok: true }) }
    if (m === 'PUT') { const d = await body(), k = { id: String(d.id || '').trim(), secret: String(d.secret || '').trim(), direct: !!d.direct }; if (k.id.length < 5 || k.secret.length < 8 || k.id.length > 300 || k.secret.length > 300) return bad('Paste both keys in full'); await Q(env, 'INSERT INTO apps VALUES(?,?) ON CONFLICT(name) DO UPDATE SET box=excluded.box', id, await seal(env, k)).run(); return json({ ok: true }) }
  }
  if (a === 'connect' && ALL[id] && m === 'POST') { const k = await app(env, id); if (!k) return bad('Add the app keys first'); const st = rnd(24), ver = rnd(32); await env.DB.batch([Q(env, 'DELETE FROM states WHERE made<?', sec() - 900), Q(env, 'INSERT INTO states VALUES(?,?,?,?)', st, id, ver, sec()), Q(env, "INSERT OR REPLACE INTO site VALUES('url',?)", url.origin)]); return json({ url: await ALL[id].signIn(env, k, `${url.origin}/oauth/${id}`, st, ver) }) }
  if (a === 'accounts' && id) {
    if (m === 'DELETE') { await env.DB.batch([Q(env, "UPDATE posts SET state='failed',note='This account was disconnected' WHERE account=? AND state='queued'", id), Q(env, 'DELETE FROM accounts WHERE id=?', id)]); return json({ ok: true }) }
    if (m === 'PATCH') { const d = await body(), mode = d.mode === 'direct' ? 'direct' : 'inbox', pr = ['public', 'unlisted', 'private'].includes(d.privacy) ? d.privacy : 'public'; await env.DB.batch([Q(env, "UPDATE accounts SET mode=?,privacy=? WHERE id=?", mode, pr, id), Q(env, "UPDATE posts SET mode=?,privacy=? WHERE account=? AND state='queued'", mode, pr, id)]); return json({ ok: true }) }
  }
  if (a === 'media' && UUID.test(id || '')) {
    if (m === 'PUT' && /^[0-3]$/.test(sub || '')) { const n = +req.headers.get('content-length'); if (!n || n > PART) return bad('That piece is too big', 413); await env.CLIPS.put(key(id, sub), req.body, { expirationTtl: 60 * DAY }); return json({ ok: true }) }
    if (m === 'POST') { const d = await body(), size = Math.floor(+d.size), parts = Math.ceil(size / PART); if (!(size > 1000 && size <= MAX)) return bad('That clip is too big'); const used = await one(env, 'SELECT COALESCE(SUM(size),0) n FROM media'); if (used.n + size > 9e8) return bad('The free storage is full. Wait for some posts to go out, or remove a few.', 507); await Q(env, 'INSERT OR REPLACE INTO media VALUES(?,?,?,?)', id, size, parts, sec()).run(); return json({ ok: true }) }
  }
  if (a === 'posts') {
    if (m === 'GET') return json({ now: sec(), posts: (await all(env, 'SELECT * FROM posts ORDER BY at DESC LIMIT 400')).map(view) })
    if (m === 'POST' && !id) {
      const d = await body(), L = Array.isArray(d.posts) ? d.posts.slice(0, 40) : [], made = [], skipped = [], acc = new Map((await all(env, 'SELECT id,platform,mode,privacy FROM accounts')).map(x => [x.id, x])), str = (v, n) => String(v ?? '').slice(0, n), sql = []
      const have = new Set((await all(env, "SELECT clip||':'||account k FROM posts WHERE state!='failed'")).map(r => r.k)), files = new Set((await all(env, 'SELECT id FROM media')).map(r => r.id))
      for (const p of L) { const x = acc.get(p.account); if (!x || !files.has(p.media) || !(p.at > sec() - 600 && p.at < sec() + 55 * DAY)) return bad('One of those posts is not complete'); const k = str(p.clip, 60) + ':' + p.account; if (have.has(k)) { skipped.push(k); continue } have.add(k); const pid = crypto.randomUUID(); made.push(pid)
        sql.push(Q(env, "INSERT INTO posts(id,clip,media,account,platform,title,text,tags,kind,style,secs,privacy,mode,at,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'queued')", pid, str(p.clip, 60), p.media, x.id, x.platform, str(p.title, 100), str(p.text, 4000), JSON.stringify((Array.isArray(p.tags) ? p.tags : []).map(t => String(t).replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 40)).filter(Boolean).slice(0, 12)), str(p.kind, 20), str(p.style, 20), +p.secs || 0, x.privacy, x.mode, Math.floor(p.at))) }
      if (sql.length) await env.DB.batch(sql); return json({ made, skipped })
    }
    const p = id && await one(env, 'SELECT * FROM posts WHERE id=?', id); if (!p) return bad('That post is gone', 404); if (p.lease > sec()) return bad('That post is going out right now', 409)
    if (m === 'DELETE') { if (p.state === 'processing') return bad('The platform already has that video. Wait a moment for the result.', 409); await Q(env, 'DELETE FROM posts WHERE id=? AND lease<?', id, sec()).run(); return json({ ok: true }) }
    if (m === 'PATCH' && ['queued', 'failed', 'check'].includes(p.state)) {
      const d = await body(), when = Math.floor(+d.at) || p.at; if (d.again && !await one(env, 'SELECT id FROM media WHERE id=?', p.media)) return bad('The video was already cleared. Schedule the clip again.'); if (p.state !== 'queued' && !d.again) return bad('That post already finished')
      await Q(env, "UPDATE posts SET title=?,text=?,at=?,state='queued',step=CASE WHEN ? THEN '{}' ELSE step END,tries=0,note='' WHERE id=? AND lease<?", String(d.title ?? p.title).slice(0, 100), String(d.text ?? p.text).slice(0, 4000), when, d.again ? 1 : 0, id, sec()).run(); return json({ ok: true })
    }
  }
  if (path === 'ai' && m === 'POST') {
    const prompt = String((await body()).prompt || '').slice(0, 60000); if (!env.AI || prompt.length < 20) return bad('The writing helper is not set up', 503)
    try { const r = await env.AI.run(env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: [{ role: 'system', content: 'You answer with one JSON object and nothing else.' }, { role: 'user', content: prompt }], max_tokens: 6000, temperature: .6 }); const t = r?.response ?? r; return json({ text: typeof t === 'string' ? t : JSON.stringify(t) }) } catch (e) { return bad(/neuron|limit|quota|4006/i.test(e.message) ? 'Today\'s free AI allowance is used up. It starts again tomorrow.' : 'The writing helper did not answer', 503) }
  }
  return bad('Not found', 404)
}
async function callback(env, url, name) {
  const back = (k, t) => new Response(null, { status: 303, headers: { location: `/#accounts?${k}=${encodeURIComponent(t)}` } }), st = url.searchParams.get('state') || '', code = url.searchParams.get('code')
  const s = await Q(env, 'DELETE FROM states WHERE id=? AND name=? AND made>? RETURNING ver', st, name, sec() - 900).first(); if (!s) return back('bad', 'That sign-in link ran out. Start again.'); if (!code) return back('bad', url.searchParams.get('error_description') || 'The sign-in was cancelled.')
  try { const x = await ALL[name].exchange(env, await app(env, name), code, `${url.origin}/oauth/${name}`, s.ver); await Q(env, "INSERT INTO accounts VALUES(?,?,?,?,?,?,'on','inbox','public',?) ON CONFLICT(platform,ext) DO UPDATE SET name=excluded.name,box=excluded.box,until=excluded.until,status='on'", crypto.randomUUID(), name, x.ext, x.name, await seal(env, x.token), Math.floor(x.until), sec()).run(); return back('ok', `${x.name} is connected`) } catch (e) { return back('bad', e instanceof Fail ? e.message : 'That sign-in did not work.') }
}
async function clip(req, env, id) { const m = UUID.test(id) && await one(env, 'SELECT * FROM media WHERE id=?', id); if (!m) return new Response('Gone', { status: 404 }); const headers = { 'content-type': 'video/mp4', 'content-length': String(m.size), 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }; return new Response(req.method === 'HEAD' ? null : await piecemeal(env, m), { headers }) }

// ---------- the timer
async function open(env, acc) {
  const P = ALL[acc.platform]; let t = await unseal(env, acc.box); if (acc.until < sec() + P.soon) { const k = await app(env, acc.platform); if (!k) throw new Fail('reconnect', 'The app keys for this platform are missing'); const n = await P.refresh(env, k, t); t = n.token; await Q(env, 'UPDATE accounts SET box=?,until=? WHERE id=?', await seal(env, t), Math.floor(n.until), acc.id).run() } return t
}
async function handle(env, p) {
  p.step = JSON.parse(p.step || '{}'); p.tags = JSON.parse(p.tags || '[]'); const save = () => Q(env, 'UPDATE posts SET step=? WHERE id=?', JSON.stringify(p.step), p.id).run(), acc = await one(env, 'SELECT * FROM accounts WHERE id=?', p.account); let out
  try {
    if (!acc) throw new Fail('no', 'This account is no longer connected'); const P = ALL[p.platform], t = await open(env, acc)
    if (p.state === 'processing') out = await P.poll(env, t, acc, p, save)
    else { const m = await one(env, 'SELECT * FROM media WHERE id=?', p.media); if (!m) throw new Fail('no', 'The video file is gone. Schedule the clip again.'); await Q(env, "UPDATE posts SET state='sending' WHERE id=?", p.id).run(); out = await P.send(env, t, acc, p, { size: m.size, url: `${(await one(env, "SELECT v FROM site WHERE k='url'"))?.v}/m/${m.id}.mp4`, stream: () => piecemeal(env, m) }, save) }
    const slow = out.state === 'processing' && p.state === 'processing' && sec() - p.at > 6 * 3600; if (slow) throw new Fail('check', 'The platform is taking unusually long. Look at your account.')
    await Q(env, 'UPDATE posts SET state=?,note=?,url=COALESCE(?,url),remote=COALESCE(?,remote),done=CASE WHEN ? THEN ? ELSE done END,lease=0,tries=CASE WHEN ? THEN tries ELSE 0 END WHERE id=?', out.state, out.note || '', out.url ?? null, out.remote ?? null, out.state === 'posted' ? 1 : 0, sec(), 0, p.id).run()
  } catch (e) {
    const f = e instanceof Fail ? e : new Fail('later', 'Something went wrong on the way'), n = p.tries + 1, again = f.kind === 'later' && n < 8, wait = f.wait || Math.min(3600, 60 * 2 ** n)
    if (f.kind === 'reconnect' && acc) await Q(env, "UPDATE accounts SET status='reconnect' WHERE id=?", acc.id).run()
    const state = again ? (p.state === 'processing' ? 'processing' : 'queued') : f.kind === 'check' ? 'check' : 'failed'; await Q(env, 'UPDATE posts SET state=?,note=?,tries=?,lease=? WHERE id=?', state, again ? `${f.message}. Trying again soon.` : f.message, n, again ? sec() + wait : 0, p.id).run()
  }
}
export async function tick(env) {
  await setup(env.DB); if (!ready(env)) return; const t = sec()
  // The lease means two overlapping timers can never send the same post twice.
  const L = await all(env, "UPDATE posts SET lease=? WHERE id IN (SELECT id FROM posts WHERE lease<? AND ((state='queued' AND at<=?) OR state IN('sending','processing')) ORDER BY at LIMIT 3) RETURNING *", t + 900, t, t); for (const p of L) await handle(env, p)
  if (!L.length) {       // quiet minute: collect views, keep sign-ins fresh, clear used files
    for (const p of await all(env, "UPDATE posts SET seen=? WHERE id IN (SELECT id FROM posts WHERE (state='inbox' AND at>? OR state='posted' AND remote IS NOT NULL AND done>?) AND seen<CASE state WHEN 'inbox' THEN ? ELSE ? END ORDER BY seen LIMIT 3) RETURNING *", t, t - 3 * DAY, t - 40 * DAY, t - 1800, t - 6 * 3600)) { const acc = await one(env, "SELECT * FROM accounts WHERE id=? AND status='on'", p.account); if (!acc) continue; p.step = JSON.parse(p.step); try { const k = await open(env, acc), P = ALL[p.platform]; if (p.state === 'inbox') { const o = await P.poll(env, k, acc, p); if (o.state === 'posted') await Q(env, "UPDATE posts SET state='posted',done=?,note=?,remote=? WHERE id=?", t, o.note, o.remote, p.id).run() } else { const s = await P.stats(env, k, acc, p); if (s) await Q(env, 'UPDATE posts SET views=?,likes=?,comments=?,note=COALESCE(?,note),url=COALESCE(?,url) WHERE id=?', s.views, s.likes, s.comments, s.note ?? null, s.url ?? null, p.id).run() } } catch (e) { if (e.kind === 'reconnect') await Q(env, "UPDATE accounts SET status='reconnect' WHERE id=?", acc.id).run() } }
    for (const acc of await all(env, "SELECT * FROM accounts WHERE platform='instagram' AND status='on' AND until<? LIMIT 1", t + 9 * DAY)) await open(env, acc).catch(() => { })
    for (const m of await all(env, "SELECT * FROM media m WHERE made<? AND NOT EXISTS(SELECT 1 FROM posts p WHERE p.media=m.id AND (p.state IN('queued','sending','processing') OR (p.state IN('failed','check') AND p.at>?))) LIMIT 2", t - 3600, t - 3 * DAY)) await forget(env, m)
  }
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname; try {
      if (p.startsWith('/api/')) { await setup(env.DB); return await api(req, env, url, p.slice(5)) }
      const o = /^\/oauth\/(\w+)$/.exec(p); if (o && ALL[o[1]]) { await setup(env.DB); return await callback(env, url, o[1]) }
      const m = /^\/m\/([0-9a-f-]+)\.mp4$/.exec(p); if (m) { await setup(env.DB); return await clip(req, env, m[1]) }
    } catch (e) { return e instanceof Fail ? bad(e.message) : (console.error(e), bad('The server hit a problem. Try again.', 500)) }
    return env.ASSETS.fetch(req)
  },
  async scheduled(ev, env) { await tick(env) }
}
