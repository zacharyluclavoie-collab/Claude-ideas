// Reads any video the browser can play, straight from the file, a piece at a time. Nothing is uploaded.
import * as M from '../lib/mediabunny.mjs'

const ch = new MessageChannel(), wait = []; ch.port1.onmessage = () => wait.shift()?.()
export const rest = () => new Promise(r => { wait.push(r); ch.port2.postMessage(0) })   // lets the page breathe, and is not slowed down in a background tab

export async function open(file) {
  const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS })
  const v = await input.getPrimaryVideoTrack().catch(() => null)
  if (!v) throw new Error('That file has no video this browser can read. MP4, MOV and WebM work best.')
  if (!await v.canDecode()) throw new Error('This browser cannot play the video format inside that file (' + (v.codec || 'unknown') + '). An H.264 MP4 always works.')
  let a = await input.getPrimaryAudioTrack().catch(() => null)
  if (a && !await a.canDecode()) a = null
  const dur = await input.computeDuration(), st = await v.computePacketStats(120).catch(() => null)
  return { input, v, a, dur, w: v.displayWidth, h: v.displayHeight, fps: st ? Math.round(st.averagePacketRate) : 30 }
}

// 16 kHz mono sound for the speech model, plus loudness ten times a second.
export async function hear(m, onProgress, signal) {
  const n = Math.ceil(m.dur * 16000), pcm = new Int16Array(n + 16000), env = new Float32Array(Math.ceil(m.dur * 10) + 10)
  if (!m.a) return { pcm: pcm.subarray(0, n), env: env.fill(-70), silent: true }
  const sum = new Float64Array(env.length), cnt = new Uint32Array(env.length)
  let last = 0
  for await (const { buffer: b, timestamp: t } of new M.AudioBufferSink(m.a).buffers(0, m.dur)) {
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
  const w = 320, h = Math.round(320 * m.h / m.w / 2) * 2, sink = new M.CanvasSink(m.v, { width: w, height: h, fit: 'fill', poolSize: 2 }); let i = 0
  for await (const f of sink.canvasesAtTimestamps(at)) { signal?.throwIfAborted(); if (f) await onFrame(f.canvas, at[i], i, at.length); i++ }
}

export async function* frames(m, times, w) {
  const sink = new M.CanvasSink(m.v, w ? { width: w, height: Math.round(w * m.h / m.w / 2) * 2, fit: 'fill', poolSize: 2 } : { poolSize: 3 })
  for await (const f of sink.canvasesAtTimestamps(times)) yield f
}

export async function pcm(m, a, b) {
  if (!m.a) return null
  const L = [], sink = new M.AudioBufferSink(m.a); for await (const q of sink.buffers(Math.max(0, a), b)) L.push(q)
  if (!L.length) return null
  const r = L[0].buffer.sampleRate, ch = Math.min(2, L[0].buffer.numberOfChannels), n = Math.ceil((b - a) * r), out = Array.from({ length: ch }, () => new Float32Array(n))
  for (const { buffer, timestamp } of L) { const o = Math.round((timestamp - a) * r); for (let c = 0; c < ch; c++) { const d = buffer.getChannelData(c), s = Math.max(0, -o), e = Math.min(d.length, n - o); if (e > s) out[c].set(d.subarray(s, e), o + s) } }
  return { rate: r, data: out }
}
export { M }
