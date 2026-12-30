// A phone's screen recording: finds the video inside it, and when it starts and stops, so buttons and comments never reach a clip.
import { frames } from './media.js'

export const phone = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iPhone' : /Android/i.test(navigator.userAgent) ? 'Android' : ''
export const looksRecorded = n => /^(RPReplay|Screen[ _-]?Record)/i.test(n || '')

// Returns { box: [x, y, w, h] as shares of the picture, from, to } in seconds. The box is the whole picture when nothing can be cut away.
export async function find(m, signal) {
  const W = 160, D = m.dur, at = new Set(), step = Math.max(1, D / 70); for (let t = .3; t < D - .2; t += step) at.add(t); for (let t = .3; t < Math.min(20, D - .2); t++) at.add(t); for (let t = Math.max(.3, D - 12); t < D - .2; t++) at.add(t)
  const T = [...at].sort((a, b) => a - b), G = [], H = Math.round(W * m.h / m.w), all = { box: [0, 0, 1, 1], from: 0, to: D }; let i = 0
  for await (const f of frames(m, T, W)) { signal?.throwIfAborted(); const t = T[i++]; if (!f) continue; const c = f.canvas, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (Math.min(c.height - 1, y) * c.width + x) * 4; g[y * W + x] = (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8 } G.push({ t, g }) }
  if (G.length < 6) return all
  // how often each spot changes, leaving out the start and end where the phone's own screens show
  const n = W * H, act = new Float32Array(n), top = new Uint8Array(n), mid = G.filter(q => q.t > D * .1 && q.t < D * .95), L = mid.length > 5 ? mid : G
  for (let k = 1; k < L.length; k++) { const a = L[k - 1].g, b = L[k].g; for (let p = 0; p < n; p++) { if (Math.abs(a[p] - b[p]) > 7) act[p]++; if (b[p] > top[p]) top[p] = b[p] } }
  const lively = [...act].map(v => v / (L.length - 1)).sort((a, b) => a - b), high = lively[Math.floor(n * .92)]; if (high < .08) return all
  const I = new Float32Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { const p = y * W + x; r += top[p] < 22 ? -high * .5 : act[p] / (L.length - 1) - high * .4; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + r } }
  const sum = (x, y, w, h) => I[(y + h) * (W + 1) + x + w] - I[y * (W + 1) + x + w] - I[(y + h) * (W + 1) + x] + I[y * (W + 1) + x]
  let best = [0, 0, W, H], most = sum(0, 0, W, H) * 1.03
  for (const r of [16 / 9, 9 / 16, 4 / 3, 1, 21 / 9]) { const h = Math.round(W / r), w = Math.round(H * r), tie = r === 16 / 9 ? 1.03 : 1
    if (h < H) for (let y = 0; y + h <= H; y++) { const s = sum(0, y, W, h) * tie; if (s > most) { most = s; best = [0, y, W, h] } }
    if (w < W) for (let x = 0; x + w <= W; x++) { const s = sum(x, 0, w, H) * tie; if (s > most) { most = s; best = [x, 0, w, H] } } }
  let [x, y, w, h] = best; if (most <= 0 || w * h > .97 * n) return all
  // what surrounds the video stays the same while it plays: anything else at the start or end is the phone's own screen
  const out = []; for (let p = 0; p < n; p++) { const X = p % W, Y = (p / W) | 0; if (X < x - 1 || X > x + w || Y < y - 1 || Y > y + h) out.push(p) }
  const usual = out.map(p => { const v = L.map(q => q.g[p]).sort((a, b) => a - b); return v[v.length >> 1] }), off = G.map(q => out.reduce((s, p, k) => s + Math.abs(q.g[p] - usual[k]), 0) / (out.length || 1)), same = off.map(v => v < 14)
  let a = same.indexOf(true), b = same.lastIndexOf(true); if (a < 0 || b - a < 3) { a = 0; b = G.length - 1 }
  // a hair inside the edge, so no line of the app is left
  const px = v => v / W, py = v => v / H, ix = w < W ? .8 : 0, iy = h < H ? .8 : 0
  return { box: [px(x + ix), py(y + iy), px(w - 2 * ix), py(h - 2 * iy)].map(v => +v.toFixed(4)), from: a ? Math.min(D, G[a].t + .5) : 0, to: b < G.length - 1 ? Math.max(0, G[b].t - .3) : D }
}
