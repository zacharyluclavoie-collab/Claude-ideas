// Worker: speech to words, and faces in pictures. Both models run here, inside the browser.
import * as ort from '../lib/ort.mjs'
const base = new URL('../', self.location.href).href
ort.env.wasm.wasmPaths = { wasm: base + 'lib/ort-wasm-simd-threaded.wasm' }; ort.env.wasm.numThreads = 1
let asr, eye
const lean = /iPhone|iPad|Android|Mobi/i.test(navigator.userAgent)
const SIZE = 91e6; let got = 0
// Big files sit next to the page when the host has room for them. On a small host they come from their free public homes, and are kept for next time.
const FAR = { 'model/encoder-0.bin': 'encoder_model', 'model/decoder-0.bin': 'decoder_model_merged' }, HUB = 'https://huggingface.co/onnx-community/whisper-base_timestamped/resolve/608c49e61301901684bc36cac8f74b95ff6b5a8e/onnx/'
const TF = ['https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.web.min.js', 'https://unpkg.com/@huggingface/transformers@4.3.2/dist/transformers.web.min.js'], TFSUM = 'ecaf2c7dce4bcbe882d1ec6e67c2f537720e0e47169e5f7e60f2c019fba91682'
const near = p => fetch(base + p, { method: 'HEAD' }).then(r => r.ok && !/html/.test(r.headers.get('content-type') || ''), () => false)
async function kept(u) { let c = null; try { c = await caches.open('cutloose-models'); const r = await c.match(u); if (r) return r } catch { } const r = await fetch(u); if (!r.ok || !c) return r; c.put(u, r.clone()).catch(() => { }); return r }
async function engine() {
  if (await near('lib/transformers.mjs')) return import('../lib/transformers.mjs'); let last
  for (const u of TF) try { const b = await (await kept(u)).arrayBuffer(), sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join(''); if (sum !== TFSUM) throw new Error('The speech engine file was not the expected one, so it was not used.')
    const s = new TextDecoder().decode(b).replace(/from ?"onnxruntime-(web\/webgpu|web|common)"/g, `from"${base}lib/ort.mjs"`); return await import(URL.createObjectURL(new Blob([s], { type: 'text/javascript' }))) } catch (e) { last = e }
  throw last
}
async function bytes(paths) {
  const out = [], far = FAR[paths[0]] && !await near(paths[0]) ? [HUB + FAR[paths[0]] + '_quantized.onnx'] : null
  for (const p of far || paths) { const r = far ? await kept(p) : await fetch(base + p); if (!r.ok) throw new Error('A part of the speech model did not load (code ' + r.status + '). Check your connection and try again.')
    const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); got += value.length; postMessage({ load: Math.min(1, got / SIZE) }) } }
  return new Blob(out)
}
async function loadAsr() {
  const T = await engine(), { env } = T
  let [enc, dec] = await Promise.all([bytes(['model/encoder-0.bin']), bytes(['model/decoder-0.bin', 'model/decoder-1.bin', 'model/decoder-2.bin'])])
  const real = self.fetch.bind(self), js = async n => (await real(base + 'model/' + n + '.json')).json()
  env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = base + 'model/'; env.useBrowserCache = false
  env.backends.onnx.wasm.wasmPaths = ort.env.wasm.wasmPaths; env.backends.onnx.wasm.numThreads = 1
  env.fetch = self.fetch = async (u, o) => {      // the model is stored in pieces, so hand the joined pieces over when it is asked for
    const s = String(u.url || u); const b = s.includes('encoder_model') ? enc : s.includes('decoder_model') ? dec : null
    if (b) return new Response(o?.method === 'HEAD' ? null : b, { headers: { 'content-length': b.size } })
    return s.includes('/model/w/') ? real(s.replace('/model/w/', '/model/'), o) : real(u, o)
  }
  const p = await T.pipeline('automatic-speech-recognition', 'w', { dtype: 'q8', device: 'wasm', ...(lean ? { session_options: { enableCpuMemArena: false, enableMemPattern: false } } : {}) }); env.fetch = self.fetch = real; enc = dec = null      // the engine has its own copy now
  const fe = new T.WhisperFeatureExtractor(await js('preprocessor_config')), f = a => fe._call(a); f.feature_extractor = fe
  p.processor = f; p.tokenizer = new T.WhisperTokenizer(await js('tokenizer'), await js('tokenizer_config'))
  return p
}
const NOISE = /^[\s.\-–—♪*[\]()]*$/, TAGS = /[[(*♪][^\])*♪]*[\])*♪]/g
async function hear({ pcm, at, lang }) {
  asr ??= loadAsr(); const p = await asr, x = Float32Array.from(pcm, v => v / 32768); let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v))
  if (pk < .004) return []
  if (pk < .5) for (let i = 0; i < x.length; i++) x[i] *= .5 / pk       // quiet recordings are easier to hear when turned up
  const r = await p(x, { return_timestamps: 'word', task: 'transcribe', ...(lang ? { language: lang } : {}), max_new_tokens: 400 })
  const out = []; let end = 0
  for (const c of r.chunks || []) { const w = c.text.replace(TAGS, '').trim(); if (!w || NOISE.test(w)) continue; const s = Math.max(end, c.timestamp[0] ?? end), e = Math.max(s + .04, Math.min(c.timestamp[1] ?? s + .3, s + 1.6)); out.push({ w, s: +(at + s).toFixed(2), e: +(at + e).toFixed(2) }); end = s }
  for (let n = 1; n <= 6; n++) for (let i = 0; i + n * 4 <= out.length; i++) {      // a stuck model repeats itself: keep one copy
    const k = j => out.slice(i + j * n, i + (j + 1) * n).map(q => q.w.toLowerCase()).join(' '); let m = 1; while (i + (m + 1) * n <= out.length && k(m) === k(0)) m++
    if (m >= 4) out.splice(i + n, (m - 1) * n)
  }
  return out
}
async function look({ rgba, w, h, min = .6 }) {
  eye ??= bytes(['model/faces.bin']).then(async b => ort.InferenceSession.create(new Uint8Array(await b.arrayBuffer()), { executionProviders: ['wasm'] }))
  const s = await eye, N = 640, k = Math.min(N / w, N / h), x = new Float32Array(3 * N * N), W = Math.floor(w * k), H = Math.floor(h * k)
  for (let y = 0; y < H; y++) { const sy = Math.min(h - 1, (y / k) | 0) * w; for (let X = 0; X < W; X++) { const q = (sy + Math.min(w - 1, (X / k) | 0)) * 4, o = y * N + X; x[o] = rgba[q + 2]; x[o + N * N] = rgba[q + 1]; x[o + 2 * N * N] = rgba[q] } }
  const r = await s.run({ input: new ort.Tensor('float32', x, [1, 3, N, N]) }), B = []
  for (const st of [8, 16, 32]) { const c = r['cls_' + st].data, o = r['obj_' + st].data, b = r['bbox_' + st].data, n = N / st
    for (let i = 0; i < c.length; i++) { const p = Math.sqrt(Math.max(0, Math.min(1, c[i])) * Math.max(0, Math.min(1, o[i]))); if (p < min) continue
      const bw = Math.exp(b[i * 4 + 2]) * st, bh = Math.exp(b[i * 4 + 3]) * st, cx = (i % n + b[i * 4]) * st, cy = (((i / n) | 0) + b[i * 4 + 1]) * st; B.push([(cx - bw / 2) / k / w, (cy - bh / 2) / k / h, bw / k / w, bh / k / h, p]) } }
  B.sort((a, b) => b[4] - a[4]); const out = []
  for (const a of B) if (!out.some(b => { const i = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])); return i / (a[2] * a[3] + b[2] * b[3] - i) > .3 })) out.push(a.map(v => +v.toFixed(4)))
  return out.slice(0, 8)
}
let q = Promise.resolve()
onmessage = ({ data: d }) => { q = q.then(async () => { try { postMessage({ id: d.id, ok: d.do === 'hear' ? await hear(d) : d.do === 'look' ? await look(d) : await (asr ??= loadAsr()).then(() => 1) }) } catch (e) { if (d.do !== 'look') asr = null; postMessage({ id: d.id, err: String(e?.message || e) }) } }) }
