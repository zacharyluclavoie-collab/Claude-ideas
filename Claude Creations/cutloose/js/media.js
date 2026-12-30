// Reads any video the browser can play, straight from the file, a piece at a time. Nothing is uploaded.
import * as M from '../lib/mediabunny.mjs'

const ch = new MessageChannel(), wait = []; ch.port1.onmessage = () => wait.shift()?.()
export const rest = () => new Promise(r => { wait.push(r); ch.port2.postMessage(0) })   // lets the page breathe, and is not slowed down in a background tab

// Keeps one part of the picture and treats it as the whole video from then on.
export function trim(m, box) { if (!box || m.box) return m; const [x, y, w, h] = box, W = m.w, H = m.h; m.full = [W, H]; m.box = { left: Math.round(x * W), top: Math.round(y * H), width: Math.floor(w * W / 2) * 2, height: Math.floor(h * H / 2) * 2 }; m.w = m.box.width; m.h = m.box.height; return m }
// Safari ignores a crop asked for while decoding, so the whole picture is drawn first and the part is cut from that.
async function* pictures(m, times, w = m.w, h = m.h, poolSize = 3) {
  if (!m.box) { yield* new M.CanvasSink(m.v, { width: w, height: h, fit: 'fill', poolSize }).canvasesAtTimestamps(times); return }
  const kx = w / m.w, ky = h / m.h, b = m.box, sink = new M.CanvasSink(m.v, { width: Math.round(m.full[0] * kx), height: Math.round(m.full[1] * ky), fit: 'fill', poolSize: 2 }), pool = Array.from({ length: poolSize }, () => new OffscreenCanvas(w, h)); let i = 0
  for await (const f of sink.canvasesAtTimestamps(times)) { if (!f) { yield f; continue } const c = pool[i++ % poolSize]; c.getContext('2d', { willReadFrequently: w < 600 }).drawImage(f.canvas, b.left * kx, b.top * ky, w, h, 0, 0, w, h); yield { ...f, canvas: c } }
}

export async function open(file, box) {
  const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS })
  const v = await input.getPrimaryVideoTrack().catch(() => null)
  if (!v) throw new Error('That file has no video this browser can read. MP4, MOV and WebM work best.')
  if (!await v.canDecode()) throw new Error('This browser cannot play the video format inside that file (' + (v.codec || 'unknown') + '). An H.264 MP4 always works.')
  let a = await input.getPrimaryAudioTrack().catch(() => null)
  let slow = false; if (a && !await a.canDecode()) { slow = a.codec === 'aac'; if (!slow) a = null }      // older iPhones have no direct sound decoder
  const dur = await input.computeDuration(), st = await v.computePacketStats(120).catch(() => null)
  return trim({ input, v, a, slow, dur, w: v.displayWidth, h: v.displayHeight, fps: st ? Math.round(st.averagePacketRate) : 30 }, box)
}

// The sound, a stretch at a time. Without a direct decoder, stretches go through the browser's own file decoder instead.
async function* sound(m, a, b) {
  if (!m.slow) { yield* new M.AudioBufferSink(m.a).buffers(a, b); return }
  const cx = new OfflineAudioContext(1, 1, m.a.sampleRate), ps = new M.EncodedPacketSink(m.a), rate = Math.max(0, [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(m.a.sampleRate)), ch = m.a.numberOfChannels
  let L = [], tail = [], from = null
  const flush = async () => { const all = [...tail, ...L], n = all.reduce((s, p) => s + p.data.length + 7, 0), u = new Uint8Array(n), end = L.at(-1).timestamp + L.at(-1).duration, start = from; let o = 0
    for (const p of all) { const z = p.data.length + 7; u.set([0xff, 0xf1, 0x40 | rate << 2 | ch >> 2, (ch & 3) << 6 | z >> 11, z >> 3 & 255, (z & 7) << 5 | 31, 0xfc], o); u.set(p.data, o + 7); o += z } tail = L.slice(-3); L = []; from = null
    const q = await cx.decodeAudioData(u.buffer), k = Math.min(q.length, Math.round((end - start) * q.sampleRate)), r = new AudioBuffer({ length: Math.max(1, k), numberOfChannels: q.numberOfChannels, sampleRate: q.sampleRate }); for (let c = 0; c < q.numberOfChannels; c++) r.copyToChannel(q.getChannelData(c).subarray(q.length - k), c); return { buffer: r, timestamp: end - k / q.sampleRate, duration: k / q.sampleRate } }
  const first = await ps.getPacket(Math.max(a, await m.a.getFirstTimestamp())); if (!first) return
  for await (const p of ps.packets(first)) { if (p.timestamp >= b) break; from ??= p.timestamp; L.push(p); if (p.timestamp - from > 12) yield await flush() } if (L.length) yield await flush()
}

// 16 kHz mono sound for the speech model, plus loudness ten times a second.
export async function hear(m, onProgress, signal) {
  const n = Math.ceil(m.dur * 16000), pcm = new Int16Array(n + 16000), env = new Float32Array(Math.ceil(m.dur * 10) + 10)
  if (!m.a) return { pcm: pcm.subarray(0, n), env: env.fill(-70), silent: true }
  const sum = new Float64Array(env.length), cnt = new Uint32Array(env.length)
  let last = 0
  for await (const { buffer: b, timestamp: t } of sound(m, 0, m.dur)) {
    signal?.throwIfAborted()
    const C = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i)), r = b.sampleRate / 16000, o = Math.round(t * 16000), N = Math.floor(b.length / r)
    for (let i = 0; i < N; i++) {
      const p = o + i; if (p < 0 || p >= pcm.length) continue
      const x0 = Math.floor(i * r), x1 = Math.max(x0 + 1, Math.floor((i + 1) * r)); let s = 0
      for (const c of C) for (let x = x0; x < x1; x++) s += c[x] || 0
      s /= C.length * (x1 - x0); pcm[p] = Math.max(-32768, Math.min(32767, s * 32767)); const k = Math.floor(p / 1600); sum[k] += s * s; cnt[k]++
    }
    if (t - last > 4) { last = t; onProgress?.(t / m.dur); await rest() }
  }
  for (let i = 0; i < env.length; i++) env[i] = Math.max(-70, 10 * Math.log10(sum[i] / (cnt[i] || 1) + 1e-9))
  return { pcm: pcm.subarray(0, n), env }
}

// A few hundred small frames spread over the video. Only key frames are decoded, so an hour takes seconds, not minutes.
export async function skim(m, onFrame, signal) {
  const step = Math.max(.5, m.dur / 420), ps = new M.EncodedPacketSink(m.v), at = []
  for (let t = 0; t < m.dur; t += step) { signal?.throwIfAborted(); const k = await ps.getKeyPacket(t, { metadataOnly: true }); if (k && k.timestamp !== at.at(-1)) at.push(k.timestamp) }
  if (at.length < 24 && m.dur < 400) { at.length = 0; for (let t = 0; t < m.dur; t += Math.max(.5, m.dur / 60)) at.push(t) }
  const w = 320, h = Math.round(320 * m.h / m.w / 2) * 2; let i = 0
  for await (const f of pictures(m, at, w, h, 2)) { signal?.throwIfAborted(); if (f) await onFrame(f.canvas, at[i], i, at.length); i++ }
}

export async function* frames(m, times, w) {
  yield* w ? pictures(m, times, w, Math.round(w * m.h / m.w / 2) * 2, 2) : pictures(m, times)
}

export async function pcm(m, a, b) {
  if (!m.a) return null
  const L = []; for await (const q of sound(m, Math.max(0, a), b)) L.push(q)
  if (!L.length) return null
  const r = L[0].buffer.sampleRate, ch = Math.min(2, L[0].buffer.numberOfChannels), n = Math.ceil((b - a) * r), out = Array.from({ length: ch }, () => new Float32Array(n))
  for (const { buffer, timestamp } of L) { const o = Math.round((timestamp - a) * r); for (let c = 0; c < ch; c++) { const d = buffer.getChannelData(c), s = Math.max(0, -o), e = Math.min(d.length, n - o); if (e > s) out[c].set(d.subarray(s, e), o + s) } }
  return { rate: r, data: out }
}
export { M }
