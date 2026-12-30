// Draws one finished frame: layout, zoom, captions, headline. The live preview and the exported file use this same code.
export const W = 1080, H = 1920
const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => { k = c01(k); return k * k * (3 - 2 * k) }, out3 = k => 1 - (1 - c01(k)) ** 3
export const spring = (t, f = 3.4, d = .42) => t <= 0 ? 0 : 1 - Math.exp(-d * f * 6.283 * t) * Math.cos(f * 6.283 * Math.sqrt(1 - d * d) * t)
export const STYLES = {
  pop: { name: 'Pop', font: '800 {s}px Poppins', size: 88, n: 4, hi: '#ff4d2e' }, stamp: { name: 'Stamp', font: '400 {s}px Anton', size: 124, n: 3, up: 1, hi: '#ffd23f' },
  marker: { name: 'Marker', font: '800 {s}px Poppins', size: 82, n: 5, hi: '#ff4d2e' }, comic: { name: 'Comic', font: '400 {s}px Bangers', size: 124, n: 3, up: 1, hi: '#ffd23f' },
  wipe: { name: 'Wipe', font: '400 {s}px "Archivo Black"', size: 86, n: 4, hi: '#5ad1ff' }, solo: { name: 'One word', font: '400 {s}px Anton', size: 210, n: 1, up: 1, hi: '#ffffff' },
  soft: { name: 'Soft', font: '600 {s}px "Instrument Sans"', size: 74, n: 6, hi: '#ffffff' }, none: { name: 'None', font: '800 {s}px Poppins', size: 80, n: 4, hi: '#fff' } }
export const LAYOUTS = { follow: 'Follow the face', split: 'Webcam and gameplay', inset: 'Webcam on top', full: 'Whole frame', centre: 'Centre crop' }
export const INKS = ['#ff4d2e', '#ffd23f', '#5ad1ff', '#8ee36b', '#ff8fb1', '#ffffff']

// Which parts of the source are kept once pauses are cut.
export function keeps(c) {
  const A = c.s, B = c.e, W = c.words.filter(w => !w.off && w.e > A && w.s < B); let k = [[A, B]]
  if (c.tight && W.length > 1) { k = []; let a = A; const p = .14
    for (let i = 0; i <= W.length; i++) { const x = i ? W[i - 1].e : A, y = i < W.length ? W[i].s : B, last = i === W.length; if (last || y - x < .5) continue
      const q = c.env ? c.env.slice(Math.max(0, Math.round((x - A) * 10)), Math.round((y - A) * 10)) : [], loud = q.length && q.filter(v => v > -30).length > q.length * .45; if (loud) continue
      const e = x + (i ? p : 0), s = y - p; if (s - e > .2) { if (e - a > .08) k.push([a, e]); a = s } }
    if (B - a > .05) k.push([a, B]) }
  for (const w of c.words.filter(w => w.off)) k = k.flatMap(([a, b]) => w.e <= a || w.s >= b ? [[a, b]] : [[a, w.s], [w.e, b]].filter(([x, y]) => y - x > .06))
  const z = c.tease && c.tease[0] >= A && c.tease[1] <= B + .01 && B - A > 8 && k.length ? 1 : 0; if (z) k.unshift(c.tease)      // the best second plays first
  let t = 0; return k.map(([a, b], i) => { const r = { a, b, t }; if (z && !i) r.z = 1; t += b - a; return r })
}
export const span = K => K.length ? K.at(-1).t + K.at(-1).b - K.at(-1).a : 0
export const toSrc = (K, t) => { const k = K.findLast(k => t >= k.t - 1e-6) || K[0]; return Math.min(k.b, k.a + t - k.t) }
export const toOut = (K, s) => { for (const k of K) if (!k.z && s <= k.b) return k.t + Math.max(0, s - k.a); return span(K) }

const mc = new OffscreenCanvas(8, 8).getContext('2d'), wid = (f, t) => { mc.font = f; return mc.measureText(t).width }
export function chunks(c, K) {        // words grouped into short caption lines, on the finished clip's clock
  const st = STYLES[c.style] || STYLES.pop, out = []; let cur = []
  const Wd = c.words.filter(w => !w.off && w.s < c.e && w.e > c.s).map(w => ({ w: st.up ? w.w.toUpperCase() : w.w, a: toOut(K, w.s), b: toOut(K, w.e), src: w }))
  if (K[0]?.z) { const [A, B] = c.tease; Wd.unshift(...c.words.filter(w => !w.off && w.s >= A - .05 && w.e <= B + .1).map(w => ({ w: st.up ? w.w.toUpperCase() : w.w, a: Math.max(0, w.s - A), b: Math.min(B, w.e) - A, src: w, z: 1 }))) }
  Wd.forEach((w, i) => { cur.push(w); const n = Wd[i + 1]; if (!n || w.z !== n.z || cur.length >= st.n || /[.?!…]$/.test(w.w) || n.a - w.b > .45 || cur.reduce((s, q) => s + q.w.length + 1, 0) + n.w.length > (st.n > 4 ? 30 : 22)) { out.push(cur); cur = [] } })
  return out.map((q, i) => ({ w: q, a: q[0].a, b: Math.min(q.at(-1).b + .35, out[i + 1] ? out[i + 1][0].a : 1e9) }))
}
export function plan(c) { const K = keeps(c); return { K, dur: span(K), lines: chunks(c, K) } }

let ox = 0, oy = 0
function cover(x, img, sx, sy, sw, sh, dx, dy, dw, dh) { x.drawImage(img, sx + ox, sy + oy, sw, sh, dx, dy, dw, dh) }
const aim = (path, t) => { if (!path?.length) return .5; let i = path.findIndex(p => p[0] > t); if (i < 0) return path.at(-1)[1]; if (!i) return path[0][1]; const [a, x] = path[i - 1], [b, y] = path[i]; return path[i][2] ? x : mix(x, y, (t - a) / (b - a || 1)) }

export function frame(x, img, iw, ih, c, P, t, from) {
  if (from) { ox = from[0] * iw; oy = from[1] * ih; iw *= from[2]; ih *= from[3] } else ox = oy = 0      // the part of the picture to use
  const src = toSrc(P.K, t), ki = P.K.findLastIndex(k => t >= k.t - 1e-6), k = P.K[ki] || P.K[0], z0 = c.zoom ?? .5
  const alt = c.punch !== false && ki % 2 ? .1 * z0 * 2 : 0, into = c.punch !== false ? out3((t - (k?.t || 0)) / .18) : 1, hit = (c.hits || []).findLast(h => toOut(P.K, h) <= t + .02 && t - toOut(P.K, h) < 1.1), hp = hit == null ? 9 : t - toOut(P.K, hit)
  const boom = hp < 1.1 ? Math.exp(-hp * 4.2) * .16 * z0 * 2 : 0, drift = .035 * z0 * ease((t - (k?.t || 0)) / 6), zoom = 1 + alt * into + boom + drift, sh = hp < .5 ? Math.exp(-hp * 7) * 26 * z0 : 0
  x.save(); x.imageSmoothingQuality = 'high'; x.fillStyle = '#14060c'; x.fillRect(0, 0, W, H); x.translate(Math.sin(t * 93) * sh, Math.cos(t * 81) * sh)
  const lay = c.cam || !['split', 'inset'].includes(c.layout) ? c.layout : 'follow', crop = (cx, cy, z, dx, dy, dw, dh, [bx, by, bw, bh] = [0, 0, 1, 1]) => { const BW = bw * iw, BH = bh * ih, r = dw / dh; let w = Math.min(BW, BH * r) / z, h = w / r; const X = Math.min(bx * iw + BW - w, Math.max(bx * iw, cx * iw - w / 2)), Y = Math.min(by * ih + BH - h, Math.max(by * ih, cy * ih - h / 2)); cover(x, img, X, Y, w, h, dx, dy, dw, dh) }
  const ax = c.aimX ?? aim(c.path, src), cam = c.cam && [c.cam[0] + c.cam[2] * .08, c.cam[1] + c.cam[3] * .05, c.cam[2] * .84, c.cam[3] * .9]
  if (lay === 'split') { const top = Math.round(H * .4), [a, b, w, h] = cam; x.save(); x.beginPath(); x.rect(-40, -40, W + 80, top + 40); x.clip(); crop(a + w / 2, b + h * .47, 1 + (zoom - 1) * .7, -30, -30, W + 60, top + 60, cam); x.restore(); x.save(); x.beginPath(); x.rect(-40, top, W + 80, H); x.clip(); const gx = c.aimX ?? (a + w / 2 < .5 ? .5 + w * .42 : .5 - w * .42); crop(gx, .5, zoom, -30, top, W + 60, H - top + 30); x.restore(); x.fillStyle = '#14060c'; x.fillRect(-40, top - 5, W + 80, 10) }
  else if (lay === 'inset') { const [a, b, w, h] = cam; crop(c.aimX ?? (a + w / 2 < .5 ? .62 : .38), .5, zoom, -30, -30, W + 60, H + 60); const cw = 620, ch = Math.min(620, cw * (h * ih) / (w * iw)), X = (W - cw) / 2, Y = 210; x.save(); x.shadowColor = 'rgba(20,6,12,.5)'; x.shadowBlur = 40; x.shadowOffsetY = 18; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(X - 8, Y - 8, cw + 16, ch + 16, 52); x.fill(); x.restore(); x.save(); x.beginPath(); x.roundRect(X, Y, cw, ch, 44); x.clip(); crop(a + w / 2, b + h / 2, 1, X, Y, cw, ch, cam); x.restore() }
  else if (lay === 'full') { x.save(); x.filter = 'blur(38px) brightness(.55) saturate(1.2)'; crop(.5, .5, 1.05, -60, -60, W + 120, H + 120); x.restore(); const w = W * zoom, h = w * ih / iw; cover(x, img, 0, 0, iw, ih, (W - w) / 2, (H - h) / 2, w, h) }
  else crop(lay === 'centre' ? c.aimX ?? .5 : ax, .46, zoom, -30, -30, W + 60, H + 60)
  x.restore()
  if (c.shade !== false && c.style !== 'none') { const g = x.createLinearGradient(0, H * .55, 0, H); g.addColorStop(0, 'rgba(20,6,12,0)'); g.addColorStop(1, 'rgba(20,6,12,.5)'); x.fillStyle = g; x.fillRect(0, H * .55, W, H * .45) }
  const fl = P.K[0]?.z ? t - P.K[1].t : 9; if (fl >= 0 && fl < .18) { x.fillStyle = `rgba(255,241,228,${(1 - fl / .18) * .9})`; x.fillRect(0, 0, W, H) }
  captions(x, c, P, t); if (c.headOn && c.head) headline(x, c, t, P.dur)
  if (c.handle) { x.save(); x.font = '600 34px "Instrument Sans"'; x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.82)'; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 10; x.fillText(c.handle, W / 2, H - 300); x.restore() }
  if (c.bar) { x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(0, H - 14, W, 14); x.fillStyle = c.ink || '#ff4d2e'; x.fillRect(0, H - 14, W * c01(t / P.dur), 14) }
}
function headline(x, c, t, dur) {
  const T = 3.2; if (t > T + .4) return; const f = '800 66px Poppins', wrap = m => { const o = []; let cur = ''; for (const w of c.head.split(/\s+/)) { if (cur && wid(f, cur + ' ' + w) > m) { o.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w } o.push(cur); return o }
  let lines = wrap(800); for (let m = 760; m > 260; m -= 40) { const q = wrap(m); if (q.length > lines.length || q.some(l => wid(f, l) > 860)) break; lines = q }
  const Y = c.layout === 'split' ? H * .4 - 30 - (lines.length - 1) * 92 : 250
  lines.slice(0, 3).forEach((l, i) => { const k = t < .02 ? 1 : spring(t + .16 - i * .07, 2.3, .5), o = ease((t - T - i * .04) / .3), w = wid(f, l) + 72; x.save(); x.globalAlpha = 1 - o; x.translate(W / 2, Y + i * 96 - o * 60); x.scale(mix(.6, 1, k), mix(.6, 1, k)); x.rotate((1 - k) * -.12); x.fillStyle = 'rgba(20,6,12,.28)'; x.beginPath(); x.roundRect(-w / 2, -46, w, 104, 24); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-w / 2, -54, w, 104, 24); x.fill(); x.fillStyle = '#1c0a12'; x.font = f; x.textAlign = 'center'; x.fillText(l, 0, 22); x.restore() })
}
function captions(x, c, P, t) {
  if (c.style === 'none') return; const st = STYLES[c.style] || STYLES.pop, L = P.lines.find(l => t >= l.a - .04 && t < l.b); if (!L) return
  let s = st.size * (c.size ?? 1); const F = z => st.font.replace('{s}', Math.round(z)), ink = c.ink || st.hi, max = 930; const gap = ['pop', 'marker'].includes(c.style) ? .37 : .27; let f = F(s), sp = s * gap
  const widest = Math.max(...L.w.map(w => wid(f, w.w))); if (widest > max) { s *= max / widest; f = F(s); sp = s * gap }
  const rows = [[]]; let rw = 0; for (const w of L.w) { const q = wid(f, w.w); if (rows.at(-1).length && rw + sp + q > max) { rows.push([]); rw = 0 } rows.at(-1).push({ ...w, x: rw ? rw + sp : 0, q }); rw = rw ? rw + sp + q : q }
  const lh = s * (st.up ? 1.14 : 1.24), cy = H * (c.capY ?? (c.layout === 'split' ? .53 : .7)) - (rows.length - 1) * lh / 2, now = L.w.findLastIndex(w => t >= w.a - .03), age = t - L.a + .04; let gi = 0
  x.save(); x.font = f; x.textBaseline = 'middle'; x.lineJoin = 'round'; const O = [], put = (w, X, Y, col, line) => { if (line) { x.lineWidth = line; x.strokeStyle = '#14060c'; x.strokeText(w, X, Y) } x.fillStyle = col; x.fillText(w, X, Y) }
  rows.forEach((r, ri) => { const w = r.at(-1).x + r.at(-1).q, x0 = (W - w) / 2; for (const q of r) O.push({ ...q, X: x0 + q.x, Y: cy + ri * lh, i: gi++ }) })
  if (c.style === 'marker') { const A = O[Math.max(0, now)], B = O[Math.max(0, now - 1)], k = now <= 0 ? spring(age, 3, .6) : spring(t - A.a + .03, 3.2, .62), jump = A.Y !== B.Y, p = jump ? 1 : k, X = mix(B.X, A.X, p), q = mix(B.q, A.q, p), wob = Math.sin(c01((t - A.a) / .3) * Math.PI) * 10; x.fillStyle = ink; x.beginPath(); x.roundRect(X - 20 - wob, A.Y - s * .62 + wob * .3, q + 40 + wob * 2, s * 1.2 - wob * .6, s * .24); x.fill() }
  for (const w of O) { const a = t - w.a + .03, on = w.i === now, said = w.i <= now, mx = w.X + w.q / 2; x.save(); x.textAlign = 'center'; x.translate(mx, w.Y)
    if (c.style === 'pop') { const k = spring(age - w.i * .025, 2.6, .55), b = on ? 1 + (.15 * Math.sin(c01(a / .26) * Math.PI) + .05 * c01(a / .1)) * Math.min(1, s * 2.6 / w.q) : 1; x.translate(0, (1 - k) * 46); x.scale(b * mix(.7, 1, k), b * mix(.7, 1, k)); x.globalAlpha = c01(age * 9); x.shadowColor = 'rgba(20,6,12,.45)'; x.shadowOffsetY = 7; x.shadowBlur = 0; put(w.w, 0, 0, on ? ink : '#fff', s * .2) }
    else if (c.style === 'stamp') { if (!said) { x.restore(); continue } const k = c01(a / .11), z = mix(1.9, 1, out3(k)), q = k >= 1 ? Math.exp(-(a - .11) * 16) * .1 : 0; x.scale(z * (1 + q), z * (1 - q)); x.globalAlpha = c01(k * 2); put(w.w, 0, 0, on ? ink : '#fff', s * .16) }
    else if (c.style === 'marker') { const k = spring(age - w.i * .02, 2.6, .6); x.translate(0, (1 - k) * 30); x.globalAlpha = c01(age * 9); put(w.w, 0, 0, '#fff', on ? 0 : s * .18) }
    else if (c.style === 'comic') { if (!said) { x.restore(); continue } const k = spring(a, 3.4, .36), r = ((w.i * 37 + L.a * 13) % 7 - 3) * .022; x.rotate(r + (1 - k) * .25); x.scale(k, mix(1.5, 1, k)); x.shadowColor = '#14060c'; x.shadowOffsetX = 9; x.shadowOffsetY = 11; put(w.w, 0, 0, on ? ink : '#fff', s * .17) }
    else if (c.style === 'wipe') { const k = said ? c01(a / Math.max(.12, w.b - w.a)) : 0; x.globalAlpha = c01(age * 7); put(w.w, 0, 0, '#fff', s * .17); if (k) { x.beginPath(); x.rect(-w.q / 2 - 6, -s, (w.q + 12) * k, s * 2); x.clip(); x.fillStyle = ink; x.fillText(w.w, 0, 0) } }
    else if (c.style === 'solo') { const k = spring(a, 3.1, .4), q = Math.exp(-a * 11) * .32; x.scale(mix(.55, 1, k) * (1 - q), mix(.55, 1, k) * (1 + q)); x.globalAlpha = c01(a * 22 + .2); put(w.w, 0, 0, ink, s * .11) }
    else { const k = out3((age - w.i * .04) / .4); x.translate(0, (1 - k) * 22); x.globalAlpha = k * (said ? 1 : .6); x.shadowColor = 'rgba(20,6,12,.75)'; x.shadowBlur = 22; x.shadowOffsetY = 3; x.fillStyle = said ? ink : '#fff'; x.fillText(w.w, 0, 0) }
    x.restore() }
  x.restore()
}
