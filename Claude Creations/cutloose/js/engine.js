// Runs the whole job in order and reports progress. Speech and faces run in workers so the page stays smooth.
import { open, hear, skim, frames, trim } from './media.js'
import { find, phone } from './screen.js'
import { signals, pick, direct, plain, around, peek, sentences, join, same } from './brain.js'

class Ear {
  constructor(onLoad) { this.w = new Worker(new URL('./ear.js', import.meta.url), { type: 'module' }); this.n = 0; this.q = new Map(); this.w.onmessage = ({ data: d }) => { if ('load' in d) return onLoad?.(d.load); const p = this.q.get(d.id); this.q.delete(d.id); d.err ? p?.[1](new Error(d.err)) : p?.[0](d.ok) }; this.w.onerror = e => { for (const p of this.q.values()) p[1](new Error('The speech engine stopped: ' + (e.message || 'out of memory'))); this.q.clear() } }
  ask(m, tr) { return new Promise((y, n) => { const id = ++this.n; this.q.set(id, [y, n]); this.w.postMessage({ ...m, id }, tr || []) }) }
  end() { this.w.terminate(); for (const p of this.q.values()) p[1](new DOMException('Stopped', 'AbortError')); this.q.clear() }
}
let eye; const eyes = () => eye ??= new Ear()
const faces = (cv, min) => { const w = cv.width, h = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; return eyes().ask({ do: 'look', rgba: d, w, h, min }, [d.buffer]) }

function pieces(env, dur) {          // cut the sound into chunks of up to 28 s, always inside a quiet spot
  const out = []; let a = 0
  while (a < dur - .2) { let b = Math.min(dur, a + 28); if (b < dur) { let bs = b, bv = 1e9; for (let i = Math.floor((a + 14) * 10); i < b * 10; i++) { const v = Math.max(env[i - 1] ?? -70, env[i], env[i + 1] ?? -70) - (i / 10 - a) * .25; if (v <= bv) { bv = v; bs = i / 10 + .05 } } b = bs } if (env.slice(Math.floor(a * 10), Math.ceil(b * 10)).some(v => v > -52)) out.push([a, b]); a = b }
  return out
}

export async function run(file, o, on, signal) {
  const who = o.who || 'Claude', T0 = performance.now(), took = {}, lap = k => { took[k] = +((performance.now() - T0) / 1000).toFixed(1) }
  on('open', 0, 'Opening the video'); const m = await open(file); let A = 0, B = m.dur, box = null; if (o.rec) { on('open', .3, 'Finding the video in your recording'); const q = await find(m, signal); A = q.from; B = q.to; if (q.box[2] * q.box[3] < .97) { box = q.box; trim(m, box) } }
  const P = { box, part: [A, B], title: o.title, dur: m.dur, w: m.w, h: m.h, fps: m.fps, words: [], shots: [], took }
  if (m.dur < 4) throw new Error('That video is under 4 seconds, so there is nothing to clip.')
  if (m.dur > 4 * 3600) throw new Error('That video is over 4 hours. Split it first, because a browser tab runs out of memory.')
  on('open', 1, '', { media: m, P }); let load = 0
  const N = (navigator.hardwareConcurrency || 4) >= 6 && !/Mobi|Android/i.test(navigator.userAgent) && m.dur > 90 ? 2 : 1, ears = Array.from({ length: N }, (_, i) => new Ear(i ? null : v => { load = v; if (load < 1) on('model', v, 'Getting the speech model ready') })), stop = () => ears.forEach(e => e.end())
  signal?.addEventListener('abort', stop, { once: true })
  try {
    // phones close a page that holds too much, so there the models take turns instead of loading together
    const lean = !!phone(), blink = () => { if (lean) { eye?.end(); eye = null } }; if (!lean) for (const e of ears) e.ask({ do: 'warm' }).catch(() => { })
    // look
    const E = new Edges(); let prev = null, pt = 0
    await skim(m, async (cv, t, i, n) => {
      if (t < A || t > B) { prev = null; pt = t; return }
      const w = cv.width, h = cv.height, x = cv.getContext('2d', { willReadFrequently: true }), px = x.getImageData(0, 0, w, h).data, G = new Uint8Array(w * h); let l = 0; for (let k = 0; k < G.length; k++) l += G[k] = (px[k * 4] * 77 + px[k * 4 + 1] * 150 + px[k * 4 + 2] * 29) >> 8
      let d = 0, ed = 0; if (prev) for (let k = 0; k < G.length; k += 3) d += Math.abs(G[k] - prev[k]); for (let k = 0; k < G.length - w - 1; k += 5) ed += Math.abs(G[k] - G[k + 1]) + Math.abs(G[k] - G[k + w])
      const every = Math.max(1, Math.round(n / 90)), f = i % every ? null : await faces(cv, .55); E.add(G, w, h); prev = G
      const th = new OffscreenCanvas(160, Math.round(160 * h / w)); th.getContext('2d').drawImage(cv, 0, 0, th.width, th.height)
      P.shots.push({ t, m: d / (G.length / 3) / Math.sqrt(Math.max(.3, t - pt)), l: l / G.length, d: ed / (G.length / 5), f }); pt = t; on('look', (i + 1) / n, 'Watching the picture', { thumb: th, t })
    }, signal)
    const F = P.shots.filter(s => s.f); P.cam = m.w > m.h ? facecam(F.map(s => s.f), E) : null; const rate = F.length ? F.filter(s => s.f.length).length / F.length : 0
    P.kind = P.cam ? 'gameplay' : rate > .4 ? 'talking' : 'other'; blink(); lap('look')
    // hear
    const snd = await hear(m, p => on('sound', p, 'Listening to the sound'), signal); if (o.rec && snd.env.every(v => v < -60)) throw new Error('That recording has no sound, so there is nothing to listen to. Record it again and check that you can hear the video while it plays.'); P.env = [...snd.env].map((v, i) => i / 10 < A || i / 10 > B ? -70 : +v.toFixed(1)); on('sound', 1, '', { env: P.env }); lap('sound')
    if (!snd.silent) {
      const J = pieces(P.env, m.dur), R = Array(J.length); let at = 0, done = 0
      await Promise.all(ears.map(async e => { while (at < J.length) { const i = at++, [a, b] = J[i], q = snd.pcm.slice(Math.round(a * 16000), Math.round(b * 16000)); signal?.throwIfAborted(); const key = a.toFixed(1); R[i] = o.have?.[key] ?? await e.ask({ do: 'hear', pcm: q, at: a, lang: o.lang || '' }, [q.buffer]); done += b - a; on('words', Math.min(1, done / J.reduce((s, [x, y]) => s + y - x, 0)), 'Writing down every word', { said: R[i], key }) } }))
      P.words = R.flat().filter(w => w && P.env.slice(Math.max(0, Math.floor(w.s * 10) - 1), Math.ceil(w.e * 10) + 2).some(v => v > -47))
    }
    if (lean) stop(); lap('words'); on('pick', 0, 'Picking the moments'); const sg = signals(P); P.interest = sg.interest.map(v => +v.toFixed(2))
    let C = [], by = 'measured', note = ''
    if (o.ask && P.words.length > 12) try { on('pick', .1, who + ' is reading the transcript'); C = await direct(o.ask, P, sg, o, p => on('pick', .1 + p * .8, who + ' is reading the transcript'), signal); if (C.length) by = who } catch (e) { if (signal?.aborted) throw e; note = e?.code === 'rate_limited' ? who + ' is busy, so clips were picked by measurement alone.' : e?.code === 'not_granted' ? who + ' was not allowed on this page, so clips were picked by measurement alone.' : /allowance/.test(e?.message) ? e.message + ' Clips were picked by measurement alone.' : who + ' did not answer, so clips were picked by measurement alone.' }
    // measured picks fill in what Claude skipped, such as moments with no speech
    for (const c of pick(P, sg, o)) if (!C.some(q => Math.min(c.e, q.e) - Math.max(c.s, q.s) > .2 * Math.min(c.e - c.s, q.e - q.s) || (c.text && same(c.text, q.text)))) C.push(c)
    // a moment the person marked while watching always becomes a clip; people press just after it happens
    for (const t of o.marks || []) { const q = Math.max(0, Math.min(m.dur - 1, t - 3)); let c = C.find(c => c.s <= q && c.e >= q); if (!c) { c = around(P, sg, q, q + .5, o.lo, o.hi); C = C.filter(x => x.marked || Math.min(c.e, x.e) - Math.max(c.s, x.s) <= .4 * Math.min(c.e - c.s, x.e - x.s)); C.push(c) } if (!c.marked) { c.marked = true; c.why.unshift({ k: 'entertainment', good: true, text: 'You marked this moment while watching', at: null }) } }
    if (A > 0 || B < m.dur) C = C.map(c => ({ ...c, s: Math.max(c.s, A), e: Math.min(c.e, B) })).filter(c => c.e - c.s >= Math.min(8, o.lo * .6))
    C = C.filter(c => c.marked || c.score >= o.min || c.copy).sort((a, b) => b.score - a.score); if (o.most) { let n = C.filter(c => c.marked).length; C = C.filter(c => c.marked || n++ < o.most) }
    lap('pick'); const clips = C.map((c, i) => build(P, c, o, i))
    for (let i = 0; i < clips.length; i++) { signal?.throwIfAborted(); on('frame', i / clips.length, 'Framing each clip'); await track(m, clips[i], P); on('frame', (i + 1) / clips.length, 'Framing each clip', { clip: clips[i] }) }
    blink(); lap('all'); return { P, clips, by, note, media: m }
  } finally { signal?.removeEventListener('abort', stop); stop() }
}
export function build(P, c, o, i = 0) {
  const words = P.words.filter(w => w.s >= c.s - .02 && w.e <= c.e + .1 && w.s < c.e).map(w => ({ ...w })), env = P.env.slice(Math.round(c.s * 10), Math.round(c.e * 10)), base = plain({ words, kind: c.kind }, P.title), k = c.copy, copy = k ? { ...base, ...Object.fromEntries(Object.entries(k).filter(([, v]) => v?.length)) } : base
  const hits = []; let q = -9; const m = Math.max(-60, ...env); env.forEach((v, j) => { const p = env.slice(Math.max(0, j - 6), j); if (j > 5 && v > m - 5 && v - p.reduce((a, b) => a + b, 0) / p.length > 11 && j - q > 25 && env.length - j > 14) { hits.push(+(c.s + j / 10).toFixed(2)); q = j } })
  const best = o.tease ? peek({ s: c.s, e: c.e, words, env, hits }) : null
  return { id: crypto.randomUUID(), box: P.box || null, sfx: !!o.sfx, marked: !!c.marked, tease: best, s: c.s, e: c.e, score: c.score, parts: c.parts, kind: c.kind, why: c.why.slice(0, 8), words, env, hits: hits.slice(0, 5), copy, title: copy.titles[0] || 'Untitled clip', head: copy.hooks[0] || '', headOn: true, style: o.style || 'pop', layout: P.cam ? 'split' : P.w / P.h < .8 ? 'centre' : 'follow', cam: P.cam, tight: true, zoom: .5, punch: true, voice: true, bar: false, handle: o.handle || '', state: 'draft' }
}

// Where to point the vertical crop: the face that is talking, moved like a calm camera operator.
export async function track(m, c, P) {
  if (P.w / P.h < .8) return; const ts = []; for (let t = c.s; t < c.e; t += .25) ts.push(t); const D = []; let i = 0, pm = []
  for await (const f of frames(m, ts, 480)) { const t = ts[i++]; if (!f) continue; const cv = f.canvas, F = (i & 1) || !D.length ? await faces(cv, .6) : D.at(-1).F.map(q => q.b), x = cv.getContext('2d', { willReadFrequently: true })
    const now = F.map(b => { const g = grey(x, cv, b[0] + b[2] * .2, b[1] + b[3] * .6, b[2] * .6, b[3] * .38), o = pm.find(q => Math.abs(q.b[0] - b[0]) < .06), mv = o ? g.reduce((s, v, k) => s + Math.abs(v - o.g[k]), 0) / g.length : 0; return { b, g, mv } }); pm = now; D.push({ t, F: now }) }
  const own = !P.cam ? D : D.map(d => ({ ...d, F: d.F.filter(q => Math.abs(q.b[0] + q.b[2] / 2 - P.cam[0] - P.cam[2] / 2) > P.cam[2] / 2) }))
  if (own.filter(d => d.F.length).length < own.length * .25) { c.path = null; return }
  let cur = null, hold = 0; const path = []; const heat = new Map(), key = b => Math.round((b[0] + b[2] / 2) * 8)
  for (const d of own) { for (const [k, v] of heat) heat.set(k, v * .72); for (const q of d.F) heat.set(key(q.b), (heat.get(key(q.b)) || 0) + q.mv + q.b[2] * 14)
    if (!d.F.length) continue; const best = d.F.reduce((a, b) => (heat.get(key(a.b)) || 0) >= (heat.get(key(b.b)) || 0) ? a : b), here = cur == null ? null : d.F.reduce((a, b) => Math.abs(mid(a) - cur) < Math.abs(mid(b) - cur) ? a : b); let aim = mid(best), jump = false
    if (cur != null) { if (Math.abs(aim - cur) > .14) { if (Math.abs(mid(here) - cur) < .14 && (d.t - hold < 1.2 || (heat.get(key(best.b)) || 0) < 1.35 * (heat.get(key(here.b)) || 0))) aim = mid(here); else jump = true } if (!jump) aim = Math.abs(aim - cur) < .025 ? cur : cur + (aim - cur) * .35 } if (jump) hold = d.t; cur = aim; path.push([+d.t.toFixed(2), +aim.toFixed(4), jump ? 1 : 0]) }
  c.path = path
}
const mid = q => q.b[0] + q.b[2] / 2
function grey(x, cv, a, b, w, h) { const W = cv.width, H = cv.height, q = new OffscreenCanvas(12, 8).getContext('2d', { willReadFrequently: true }); q.drawImage(cv, a * W, b * H, Math.max(1, w * W), Math.max(1, h * H), 0, 0, 12, 8); const d = q.getImageData(0, 0, 12, 8).data, o = new Uint8Array(96); for (let i = 0; i < 96; i++) o[i] = d[i * 4 + 1]; return o }

class Edges { add(G, w, h) { if (!this.V) { this.w = w; this.h = h; this.V = new Float32Array(w * h); this.Z = new Float32Array(w * h); this.n = 0 } this.n++; for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) { const i = y * w + x; this.V[i] += G[i] - G[i - 1]; this.Z[i] += G[i] - G[i - w] } } }
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0 }
export function facecam(F, E) {       // a webcam is a small face that stays put, inside a border that never moves
  if (F.length < 4) return null; const B = F.flatMap((q, i) => q.map(b => [i, b])); let best = []
  for (const [, p] of B) { const x = p[0] + p[2] / 2, y = p[1] + p[3] / 2, n = B.filter(([, b]) => Math.abs(b[0] + b[2] / 2 - x) < .09 && Math.abs(b[1] + b[3] / 2 - y) < .09); if (new Set(n.map(q => q[0])).size > new Set(best.map(q => q[0])).size) best = n }
  if (new Set(best.map(q => q[0])).size < .5 * F.length) return null; const [x, y, w, h] = [0, 1, 2, 3].map(i => pct(best.map(q => q[1][i]), .5)), cx = x + w / 2, cy = y + h / 2
  const other = B.filter(([, b]) => Math.abs(b[0] + b[2] / 2 - cx) > .2 && b[3] > h * .6); if (new Set(other.map(q => q[0])).size > .4 * F.length) return null      // two steady people is a conversation, not a webcam
  if (h > .34 || w > .22 || (cx > .3 && cx < .7 && cy > .3 && cy < .7)) return null
  const { w: W, h: H, n } = E, V = E.V.map(v => Math.abs(v) / n), Z = E.Z.map(v => Math.abs(v) / n), at = (A, X, Y) => A[Math.min(H - 1, Y) * W + Math.min(W - 1, X)], rng = (a, b) => Array.from({ length: Math.max(1, Math.round(b) - Math.round(a)) }, (_, i) => Math.round(a) + i)
  const rows = Array.from({ length: W }, (_, X) => pct(rng(y * H, (y + h) * H).map(Y => at(V, X, Y)), .25)), cols = Array.from({ length: H }, (_, Y) => pct(rng(x * W, (x + w) * W).map(X => at(Z, X, Y)), .25))
  const pk = (p, a, b) => { const c = []; for (let i = Math.max(1, a | 0); i < Math.min(p.length - 1, Math.ceil(b)); i++) if (p[i] >= p[i - 1] && p[i] >= p[i + 1]) c.push(i); return c.sort((a, b) => p[b] - p[a]).slice(0, 7) }, near = (v, l) => v < l ? [null] : []
  const L = [...pk(rows, (x - 4.5 * w) * W, (x - .05 * w) * W), ...near(x, 4.5 * w)], R = [...pk(rows, (x + 1.05 * w) * W, (x + 5.5 * w) * W), ...near(1 - x - w, 4.5 * w)], T = [...pk(cols, (y - 1.3 * h) * H, (y - .02 * h) * H), ...near(y, 1.3 * h)], Q = [...pk(cols, (y + 1.02 * h) * H, (y + 3 * h) * H), ...near(1 - y - h, 2 * h)]
  let top = 0, box; const bg = pct(V.filter((_, i) => i % 7 === 0), .5)
  for (const l of L) for (const r of R) for (const t of T) for (const b of Q) { const x0 = l ?? 0, x1 = r ?? W, y0 = t ?? 0, y1 = b ?? H, a = x1 - x0, c = y1 - y0; if (a * c > .24 * W * H || a < 1.7 * w * W || c < 1.4 * h * H || a / c < .75 || a / c > 2.2) continue
    const sd = []; for (const q of [l, r]) if (q != null) sd.push(pct(rng(y0, y1).map(Y => Math.max(at(V, q, Y), at(V, q - 1, Y))), .2)); for (const q of [t, b]) if (q != null) sd.push(pct(rng(x0, x1).map(X => Math.max(at(Z, X, q), at(Z, X, q - 1))), .2)); if (!sd.length) continue
    const v = (.5 * Math.min(...sd) + .5 * sd.reduce((p, q) => p + q, 0) / sd.length) * (a * c / W / H) ** .2; if (v > top) { top = v; box = [x0 / W, y0 / H, x1 / W, y1 / H] } }
  const [l, t, r, b] = top > Math.max(6, .9 * bg) ? box : [Math.max(0, cx - 1.3 * w), Math.max(0, y - .45 * h), Math.min(1, cx + 1.3 * w), Math.min(1, y + 1.9 * h)]
  return [l, t, r - l, b - t].map(v => +v.toFixed(4))
}
