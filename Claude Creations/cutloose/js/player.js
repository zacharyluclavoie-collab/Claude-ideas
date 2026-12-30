// Plays a clip live, exactly as it will export. Two players take turns so jump cuts have no gap.
import { cues, sound } from './sfx.js'
import { frame, plan, toSrc, W, H } from './look.js'
export class Player {
  constructor(cv, { loop = true, muted = false, onTick } = {}) { this.cv = cv; this.x = cv.getContext('2d', { alpha: false }); this.loop = loop; this.onTick = onTick; this.t = 0; this.k = 0; this.on = false; this.a = 0; this.v = [0, 1].map(() => { const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.muted = muted; v.addEventListener('seeked', () => { if (!this.on && v === this.v[this.a]) this.draw() }); return v }); this.raf = 0; this.step = this.step.bind(this) }
  load(url) { for (const v of this.v) v.src = url; return new Promise((y, n) => { const v = this.v[0]; v.onloadeddata = () => y(); v.onerror = () => n(new Error('This browser can export this video but cannot play it live.')) }) }
  set(c) { this.c = c; this.P = plan(c); this.Q = cues(c, this.P); this.t = Math.min(this.t, Math.max(0, this.P.dur - .05)) }
  seek(t) { this.t = Math.max(0, Math.min(this.P.dur - .03, t)); this.k = Math.max(0, this.P.K.findLastIndex(k => this.t >= k.t - 1e-6)); const v = this.v[this.a]; v.currentTime = toSrc(this.P.K, this.t) + .001; this.cue(); if (!this.on) this.draw(); this.onTick?.(this.t) }
  cue() { const n = this.P.K[this.k + 1] || (this.loop ? this.P.K[0] : null), o = this.v[1 - this.a]; if (!this.on || !n) return; o.pause(); o.currentTime = n.a }
  async play() { if (this.on || !this.P) return; if (this.t >= this.P.dur - .08) this.seek(0); this.on = true; this.cue(); try { await this.v[this.a].play() } catch (e) { if (e.name === 'NotAllowedError') { for (const v of this.v) v.muted = true; await this.v[this.a].play().catch(() => { this.on = false }) } } cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.step); this.onTick?.(this.t) }
  pause() { this.on = false; for (const v of this.v) v.pause(); cancelAnimationFrame(this.raf); this.onTick?.(this.t) }
  toggle() { this.on ? this.pause() : this.play() }
  step() {
    if (!this.on) return; this.raf = requestAnimationFrame(this.step); let v = this.v[this.a], K = this.P.K, k = K[this.k] || K[0]
    if (v.currentTime >= k.b - .012 || v.ended) { let n = this.k + 1; if (n >= K.length) { if (!this.loop) { this.pause(); return } n = 0 } this.k = n; v.pause(); this.a = 1 - this.a; v = this.v[this.a]; k = K[n]; if (Math.abs(v.currentTime - k.a) > .08) v.currentTime = k.a; v.play().catch(() => { }); this.t = k.t; this.cue() }
    this.t = Math.max(k.t, Math.min(k.t + k.b - k.a, k.t + v.currentTime - k.a)); this.noise(); this.draw(); this.onTick?.(this.t)
  }
  noise() { const a = this.was ?? 0, b = this.was = this.t; if (!this.Q.length || this.v[this.a].muted || b <= a && b > .3 || b - a > .5) return; for (const [t, k] of this.Q) if (b < a ? t <= b : t > a && t <= b || !a && t <= b) { this.ctx ??= new AudioContext(); this.ctx.resume().catch(() => { }); sound(this.ctx, this.ctx.destination, this.ctx.currentTime + .005, k) } }
  draw() { const v = this.v[this.a]; if (!this.P || v.readyState < 2 || v.seeking && this.on) return; const x = this.x, s = this.cv.width / W; x.setTransform(s, 0, 0, s, 0, 0); frame(x, v, v.videoWidth, v.videoHeight, this.c, this.P, this.t, this.c.box) }
  end() { this.pause(); this.ctx?.close().catch(() => { }); this.ctx = null; for (const v of this.v) { v.removeAttribute('src'); v.load() } }
}
