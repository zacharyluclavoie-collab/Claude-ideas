// Makes the finished 1080x1920 MP4 in the browser, using the same drawing code as the preview.
import { M, frames, pcm, rest } from './media.js'
import { cues, sound } from './sfx.js'
import { frame, plan, toSrc, W, H } from './look.js'

async function mix(m, c, P) {
  const src = await pcm(m, c.s, c.e); if (!src) return null; const r = 48000, o = new OfflineAudioContext(2, Math.ceil(P.dur * r), r), b = o.createBuffer(src.data.length, src.data[0].length, src.rate); src.data.forEach((d, i) => b.copyToChannel(d, i)); let out = o.createGain()
  for (const k of P.K) { const s = o.createBufferSource(), g = o.createGain(), L = k.b - k.a, f = Math.min(.012, L / 4); s.buffer = b; g.gain.setValueAtTime(0, k.t); g.gain.linearRampToValueAtTime(1, k.t + f); g.gain.setValueAtTime(1, k.t + L - f); g.gain.linearRampToValueAtTime(0, k.t + L); s.connect(g).connect(out); s.start(k.t, k.a - c.s, L) }
  if (c.voice) { const hp = o.createBiquadFilter(), pr = o.createBiquadFilter(), cp = o.createDynamicsCompressor(); hp.type = 'highpass'; hp.frequency.value = 85; pr.type = 'peaking'; pr.frequency.value = 3200; pr.gain.value = 2.5; pr.Q.value = .8; cp.threshold.value = -24; cp.ratio.value = 3; cp.attack.value = .006; cp.release.value = .18; out = out.connect(hp).connect(pr).connect(cp) }
  out.connect(o.destination); for (const [t, k] of cues(c, P)) sound(o, o.destination, t, k)
  const a = await o.startRendering(), g = 10 ** ((-14 - await loudness(a)) / 20)
  for (let ch = 0; ch < 2; ch++) { const d = a.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= g }
  // limiter: look ahead 4 ms and never go past -1 dB
  const A = a.getChannelData(0), B = a.getChannelData(1), top = .89, n = 192, need = new Float32Array(A.length).fill(1); for (let i = 0; i < A.length; i++) { const p = Math.max(Math.abs(A[i]), Math.abs(B[i])); if (p > top) { const q = top / p; for (let j = Math.max(0, i - n); j <= i; j++) if (need[j] > q) need[j] = q } } let q = 1; for (let i = 0; i < A.length; i++) { q = need[i] < q ? need[i] + (q - need[i]) * .95 : q + (need[i] - q) * .0004; if (q > need[i] && i % 1 === 0) q = Math.min(q, need[i] + (q - need[i]) * .9); A[i] = Math.max(-top, Math.min(top, A[i] * q)); B[i] = Math.max(-top, Math.min(top, B[i] * q)) }
  return a
}
export async function loudness(a) {      // integrated loudness, after ITU-R BS.1770
  const o = new OfflineAudioContext(a.numberOfChannels, a.length, a.sampleRate), s = o.createBufferSource(); s.buffer = a; s.connect(o.createIIRFilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585])).connect(o.createIIRFilter([1, -2, 1], [1, -1.99004745483398, .99007225036621])).connect(o.destination); s.start(); const k = await o.startRendering(), w = Math.round(.4 * k.sampleRate), h = w >> 2, E = []
  const C = Array.from({ length: k.numberOfChannels }, (_, i) => k.getChannelData(i)); for (let i = 0; i + w <= k.length || i === 0; i += h) { let e = 0; for (const c of C) for (let j = i; j < Math.min(k.length, i + w); j++) e += c[j] * c[j]; E.push(e / w) } const L = e => -.691 + 10 * Math.log10(e + 1e-12), avg = q => q.reduce((x, y) => x + y, 0) / (q.length || 1); let q = E.filter(e => L(e) > -70); if (!q.length) return -14; const t = L(avg(q)) - 10; q = q.filter(e => L(e) > t); return L(avg(q))
}
export async function make(m, c, onProgress, signal, fps = 30) {
  const P = plan(c), cv = new OffscreenCanvas(W, H), x = cv.getContext('2d', { alpha: false }), n = Math.max(1, Math.floor(P.dur * fps)), rate = Math.min(9e6, 29e6 * 8 / Math.max(8, P.dur) - 2e5)
  await Promise.all(['800 60px Poppins', '60px Anton', '60px Bangers', '60px "Archivo Black"', '600 60px "Instrument Sans"'].map(f => document.fonts.load(f)))
  const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H, bitrate: rate }); if (!codec) throw new Error('This browser cannot make video files. Try Chrome, Edge or Safari on a newer device.')
  if (m.a && !await M.canEncodeAudio('aac')) try { (await import('../lib/aac.mjs')).registerAacEncoder() } catch { }
  const ac = m.a ? await M.getFirstEncodableAudioCodec(['aac', 'opus']) : null, out = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() }), V = new M.CanvasSource(cv, { codec, bitrate: rate, keyFrameInterval: 2 }), A = ac && new M.AudioBufferSource({ codec: ac, bitrate: 160000 })
  out.addVideoTrack(V, { frameRate: fps }); if (A) out.addAudioTrack(A); await out.start()
  try {
    if (A) { const b = await mix(m, c, P); if (b) await A.add(b); A.close() }
    const ts = Array.from({ length: n }, (_, i) => toSrc(P.K, i / fps)); let i = 0, last = null
    for await (const f of frames(m, ts)) { signal?.throwIfAborted(); if (f) last = f.canvas; if (last) frame(x, last, last.width, last.height, c, P, i / fps); await V.add(i / fps, 1 / fps); i++; if (i % 5 === 0) { onProgress?.(i / n); await rest() } }
    await out.finalize()
  } catch (e) { await out.cancel().catch(() => { }); throw e }
  return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), dur: P.dur, codec, audio: ac }
}
