// Short sounds made from scratch, so there is nothing to license. The preview and the finished file use the same ones.
import { toOut } from './look.js'
export function cues(c, P) {
  if (!c.sfx) return []; const L = []; if (c.headOn && c.head) L.push([.04, 'pop']); if (P.K[0]?.z && P.K[1]) L.push([P.K[1].t, 'whoosh'])
  for (const x of c.hits || []) if (P.K.some(k => !k.z && x >= k.a && x <= k.b)) L.push([toOut(P.K, x), 'boom']); return L.sort((a, b) => a[0] - b[0])
}
const noise = ctx => { const b = ctx.createBuffer(1, ctx.sampleRate * .6, ctx.sampleRate), d = b.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = s * 16807 % 2147483647; d[i] = s / 1073741823 - 1 } return b }
export function sound(ctx, out, at, kind) {
  const g = ctx.createGain(); g.connect(out); g.gain.setValueAtTime(.0001, at)
  if (kind === 'whoosh') { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise(ctx); f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(500, at); f.frequency.exponentialRampToValueAtTime(4200, at + .3); g.gain.exponentialRampToValueAtTime(.3, at + .07); g.gain.exponentialRampToValueAtTime(.0001, at + .42); s.connect(f).connect(g); s.start(at); s.stop(at + .5); return }
  const o = ctx.createOscillator(), [a, b, len, v] = kind === 'boom' ? [120, 40, .5, .55] : [430, 900, .09, .13]; o.frequency.setValueAtTime(a, at); o.frequency.exponentialRampToValueAtTime(b, at + len * .7); g.gain.exponentialRampToValueAtTime(v, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g); o.start(at); o.stop(at + len + .05)
}
