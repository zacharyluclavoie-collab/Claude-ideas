// The opening scene: a strip of real film runs through a vertical gate, and each cut leaps out as a clip.
import * as T from '../lib/three.module.js'
const COLS = 6, ROWS = 4, N = COLS * ROWS, CW = 384, CH = 216, FL = 3.05, HW = 1.02
const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, k) => a + (b - a) * k, io = k => { k = c01(k); return k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2 }, spr = (t, f = 1.9, d = .5) => t <= 0 ? 0 : 1 - Math.exp(-d * f * 6.283 * t) * Math.cos(f * 6.283 * Math.sqrt(1 - d * d) * t)
const LIB = `uniform sampler2D map;vec3 cell(float i,vec2 uv){i=mod(mod(i,${N}.)*7.,${N}.);float r=floor(i/${COLS}.);return texture2D(map,vec2((mod(i,${COLS}.)+clamp(uv.x,.004,.996))/${COLS}.,1.-(r+1.-clamp(uv.y,.006,.994))/${ROWS}.)).rgb;}`

export function stage(host, { still = false } = {}) {
  let R; try { if (!document.createElement('canvas').getContext('webgl2')) return null; R = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }) } catch { return null }
  const S = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 80), clk = new T.Timer(); host.append(R.domElement); R.domElement.setAttribute('aria-hidden', 'true'); R.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  const at = document.createElement('canvas'); at.width = COLS * CW; at.height = ROWS * CH; const ax = at.getContext('2d'); ax.fillStyle = '#4b1d31'; ax.fillRect(0, 0, at.width, at.height)
  const tex = new T.CanvasTexture(at); tex.colorSpace = T.NoColorSpace; tex.anisotropy = 8; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter
  const U = { map: { value: tex }, off: { value: 0 }, field: { value: new T.Color().setRGB(.345, .07, .165) }, gate: { value: 0 }, flash: { value: 0 }, foc: { value: .664 } }
  // the film's path: sweeps in from the back left, runs flat through the gate, and curls away to the right
  const path = new T.CatmullRomCurve3([[-17, 5.2, -13], [-11.5, 1.1, -7.5], [-8.6, 2.7, -3.2], [-5.4, .5, -.9], [-2.6, 0, 0], [0, 0, 0], [2.6, 0, 0], [5.6, .75, -1.5], [9.4, -.7, -5], [14, 3.4, -11]].map(p => new T.Vector3(...p)), false, 'centripetal')
  const SEG = 420, len = path.getLength(), pos = [], nor = [], uu = [], ix = []; path.arcLengthDivisions = 600
  let gateU = 0, best = 9; for (let i = 0; i <= SEG; i++) { const p = path.getPointAt(i / SEG), d = Math.hypot(p.x, p.y, p.z); if (d < best) { best = d; gateU = i / SEG * len } }
  for (let i = 0; i <= SEG; i++) { const k = i / SEG, p = path.getPointAt(k), t = path.getTangentAt(k), far = c01((Math.abs(k * len - gateU) - 3.2) / 8), roll = Math.sin(far * 3.1) * .62 * (k * len < gateU ? 1 : -1), up = new T.Vector3(0, 1, 0).applyAxisAngle(t, roll); up.addScaledVector(t, -up.dot(t)).normalize(); const n = new T.Vector3().crossVectors(t, up).normalize()
    for (const s of [-1, 1]) { pos.push(p.x + up.x * HW * s, p.y + up.y * HW * s, p.z + up.z * HW * s); nor.push(n.x, n.y, n.z); uu.push(k * len - gateU, s * .5 + .5) } if (i < SEG) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uu, 2)); g.setIndex(ix)
  const film = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, transparent: true, vertexShader: 'varying vec2 vu;varying vec3 vn,vp;void main(){vu=uv;vn=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);vp=p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: LIB + `uniform float off,flash;uniform vec3 field;varying vec2 vu;varying vec3 vn,vp;float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){float x=vu.x+off,f=x/${FL};float id=floor(f);vec2 q=vec2(fract(f),vu.y);vec2 im=vec2((q.x*${FL}-.07)/${(FL - .14).toFixed(3)},(q.y-.115)/.77);float hole=box(vec2(mod(x,.305)-.1525,(vu.y<.5?vu.y:1.-vu.y)*${(HW * 2).toFixed(2)}-.115),vec2(.07,.052),.025),aa=fwidth(hole)+.002;
float a=smoothstep(-aa,aa,hole);vec3 base=vec3(.1,.022,.055);vec3 c=base;float e=box((im-.5)*vec2(${FL},${(HW * 1.54).toFixed(2)}),vec2(${(FL / 2 - .06).toFixed(2)},${(HW * .77).toFixed(2)}),.06);if(im.x>0.&&im.x<1.&&im.y>0.&&im.y<1.)c=mix(cell(id,im),base,smoothstep(-.012,.012,e));
vec3 n=normalize(vn);if(n.z<0.)n=-n;float d=.5+.5*max(0.,dot(n,normalize(vec3(-.35,.5,.8))));float sp=pow(max(0.,dot(reflect(normalize(vp),n),normalize(vec3(-.3,.45,.84)))),26.)*.35;float in_=1.-smoothstep(.62,.7,abs(vu.x));c*=mix(d*.86,1.04,in_);c+=sp*(1.-in_)*vec3(1.,.8,.75);c+=flash*in_*.5;
float fog=smoothstep(11.,31.,-vp.z);c=mix(c,field,fog);gl_FragColor=vec4(c,a*(1.-smoothstep(24.,33.,-vp.z)));}` })); S.add(film)
  // the gate
  const rr = (w, h, r, P) => { P.moveTo(-w + r, -h); P.lineTo(w - r, -h); P.quadraticCurveTo(w, -h, w, -h + r); P.lineTo(w, h - r); P.quadraticCurveTo(w, h, w - r, h); P.lineTo(-w + r, h); P.quadraticCurveTo(-w, h, -w, h - r); P.lineTo(-w, -h + r); P.quadraticCurveTo(-w, -h, -w + r, -h); return P }
  const GW = .665, GH = 1.18, sh = rr(GW + .17, GH + .17, .25, new T.Shape()); sh.holes.push(rr(GW, GH, .11, new T.Path())); const gate = new T.Group(), gg = new T.ExtrudeGeometry(sh, { depth: .34, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 5, curveSegments: 14 }); gg.translate(0, 0, -.17)
  const red = new T.MeshStandardMaterial({ color: 0xff4d2e, roughness: .34, metalness: .05 }); gate.add(new T.Mesh(gg, red)); S.add(gate)
  const cream = new T.MeshStandardMaterial({ color: 0xfff1e4, roughness: .5 }); for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const m = new T.Mesh(new T.CylinderGeometry(.05, .05, .05, 20), cream); m.rotation.x = Math.PI / 2; m.position.set(x * (GW + .085), y * (GH + .085), .21); gate.add(m) }
  S.add(new T.HemisphereLight(0xffe2d6, 0x5a1230, 2.1)); const L = new T.DirectionalLight(0xffffff, 2.6); L.position.set(-3, 5, 7); S.add(L); const L2 = new T.PointLight(0xff9fb2, 26, 20); L2.position.set(4, -3, 4); S.add(L2)
  // clips
  const cg = new T.PlaneGeometry(1, 1), bg = new T.PlaneGeometry(1, 1), shadow = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: {}, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){vec2 q=abs(u-.5)*2.;float d=max(q.x,q.y);float a=(1.-smoothstep(.35,1.,length(max(q-.3,0.))/.7))*.42;gl_FragColor=vec4(.07,.0,.03,a);}' })
  const mkCard = () => { const u = { map: U.map, id: { value: 0 }, foc: U.foc, a: { value: 1 }, glow: { value: 0 } }, G = new T.Group(), m = new T.Mesh(cg, new T.ShaderMaterial({ uniforms: u, transparent: true, side: T.DoubleSide, vertexShader: 'varying vec2 u;varying vec3 n;void main(){u=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: LIB + `uniform float id,foc,a,glow;varying vec2 u;varying vec3 n;void main(){vec2 p=(u-.5)*vec2(1.33,2.36);vec2 q=abs(p)-vec2(.665,1.18)+.12;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.12;float w=fwidth(d);if(d>w)discard;vec3 c;if(gl_FrontFacing){float k=.5625*.5625;c=cell(id,vec2(clamp(foc,k*.5,1.-k*.5)+(u.x-.5)*k,u.y));}else c=vec3(1.,.3,.18);c=mix(c,vec3(1.,.945,.894),smoothstep(-.05,-.05+w,d));vec3 N=normalize(n);c*=.74+.3*abs(N.z);c+=glow;gl_FragColor=vec4(c,a*(1.-smoothstep(0.,w,d)));}` })), s = new T.Mesh(bg, shadow); m.scale.set(1.33, 2.36, 1); s.scale.set(1.9, 2.9, 1); s.position.set(.16, -.2, -.12); G.add(s, m); G.visible = false; S.add(G); return { G, u, born: -99, id: 0 } }
  const cards = Array.from({ length: 7 }, mkCard); let turn = 0
  const slots = [[2.35, .42, 2.1, -.2, -.05, .94], [3.75, .02, 1.25, -.34, .05, .9], [4.95, .5, .35, -.46, -.04, .86], [6.05, -.05, -.7, -.58, .06, .82], [7.4, .5, -2, -.7, 0, .78], [10.5, 1.4, -4.4, -.9, .2, .7]]
  // state
  let cut = 0, last = -9, from = .664 * FL, to = .664 * FL, mode = 'idle', pg = 0, want = null, t = 0, raf = 0, seen = true, mx = 0, my = 0, ex = 0, ey = 0, filled = 0, tall = false
  const PERIOD = { idle: 3, run: 1.15 }
  function snap() { const k = cards[turn++ % cards.length]; k.born = t; k.u.id.value = Math.floor(U.off.value / FL); k.G.visible = true; cut = turn; last = t }
  let phase = 0, did = false, lastPaint = 0
  function step(dt) {
    t += dt; const P = PERIOD[mode]; phase += dt / P; if (phase >= 1) { phase -= Math.floor(phase); did = false; from = to; to = from + FL }
    const k = phase; U.off.value = mix(from, to, k < .5 ? io(k / .5) : 1) + (mode === 'run' ? 0 : 0); const hitAt = .58
    if (!did && k > hitAt) { did = true; snap() }
    const a = t - last, pre = did ? 0 : c01((k - .42) / (hitAt - .42)); U.flash.value = Math.exp(-a * 9)
    const sq = Math.exp(-a * 7) * Math.sin(a * 34) * .12; gate.scale.set(1 + pre * .07 + sq, 1 - pre * .06 - sq, 1); gate.position.z = -pre * .1; gate.rotation.z = Math.exp(-a * 6) * Math.sin(a * 21) * .03
    cards.forEach((c, i) => { const age = t - c.born; if (age > 60 || c.born < 0) { c.G.visible = false; return } const n = cards.filter(q => q.born > c.born).length, since = n ? t - cards.filter(q => q.born > c.born).reduce((m, q) => Math.min(m, q.born), 1e9) - (n - 1) * 0 : 0, s1 = slots[Math.min(n, slots.length - 1)], s0 = n ? slots[Math.min(n - 1, slots.length - 1)] : null
      const recent = t - last - n * .05, p = [0, 0, 0, 0, 0, 1]
      if (!n) { const j = spr(age * .82, 1.15, .62), up = Math.sin(c01(age / .62) * Math.PI); for (let q = 0; q < 6; q++) p[q] = mix([0, 0, .3, 0, 0, 1][q], s1[q], j); p[1] += up * .3; p[2] += up * .9; c.G.rotation.set(up * -.35, p[3] + (1 - io(age / .85)) * -Math.PI * 2 * (age < .85 ? 1 : 0), p[4] + up * .2) }
      else { const j = spr(recent, 1.35, .58); for (let q = 0; q < 6; q++) p[q] = mix(s0[q], s1[q], j); c.G.rotation.set(0, p[3], p[4]) }
      const bob = Math.sin(t * 1.3 + i * 1.7) * .05 * c01(age - 1); c.G.position.set(p[0], p[1] + bob, p[2]); const st = !n ? 1 + Math.exp(-age * 8) * .18 : 1; c.G.scale.set(p[5] / st, p[5] * st, 1); c.u.glow.value = !n ? Math.exp(-age * 6) * .55 : 0; c.u.a.value = 1 - c01(n - 4 + (n >= 4 ? c01(recent) - 0 : 0)); if (n > 5) c.G.visible = false })
    ex += (mx - ex) * Math.min(1, dt * 3); ey += (my - ey) * Math.min(1, dt * 3)
    const z = tall ? 11.8 : 11.2; cam.position.set((tall ? 1.05 : -.2) + ex * .7, .25 + ey * -.35, z); cam.lookAt(tall ? 1.05 : -.2, tall ? .02 : 0, 0)
  }
  function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; tall = w / h < 1.15; cam.fov = tall ? 27 : w / h > 2.6 ? 21 : 24.5; cam.updateProjectionMatrix(); if (still) paint() }
  const paint = () => R.render(S, cam)
  function loop(now) { raf = requestAnimationFrame(loop); if (!seen || document.hidden) { clk.update(now); return } if (mode === 'run' && now - lastPaint < 31) return; lastPaint = now; clk.update(now); step(Math.min(.05, clk.getDelta())); paint() }
  const ro = new ResizeObserver(size); ro.observe(host); const io2 = new IntersectionObserver(e => { seen = e[0].isIntersecting }); io2.observe(host)
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5 }, { passive: true })
  size(); for (let i = 0; i < (still ? 340 : 330); i++) step(1 / 30)
  if (still) paint(); else raf = requestAnimationFrame(loop)
  const put = (img, q) => { const w = img.width, h = img.height, r = Math.max(CW / w, CH / h), X = (q % COLS) * CW, Y = (q / COLS | 0) * CH; ax.save(); ax.beginPath(); ax.rect(X, Y, CW, CH); ax.clip(); ax.drawImage(img, X + (CW - w * r) / 2, Y + (CH - h * r) / 2, w * r, h * r); ax.restore() }
  const refresh = () => { tex.needsUpdate = true; if (still) paint() }
  return {
    strip(src) { const im = new Image(); im.onload = () => { ax.drawImage(im, 0, 0, at.width, at.height); refresh() }; im.src = src; U.foc.value = .664 },
    run() { mode = 'run'; filled = 0; U.foc.value = .5; from = Math.floor(from / FL) * FL + .5 * FL; to = from; phase = 0; did = false }, idle() { mode = 'idle' },
    frame(img, k) { const i = Math.min(N - 1, Math.floor(k * N)); if (!filled) for (let q = 0; q < N; q++) put(img, q); if (i < filled) return; for (; filled <= i; filled++) put(img, filled); refresh() },
    pop() { phase = .57; did = false }, tick(dt) { step(dt); paint() }, stop() { cancelAnimationFrame(raf); ro.disconnect(); io2.disconnect(); R.dispose(); R.domElement.remove() } }
}
