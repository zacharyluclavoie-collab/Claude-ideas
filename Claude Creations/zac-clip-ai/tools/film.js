// The sample film: an original pancake-stacking stream. Everything is drawn from t, so any frame can be rendered on its own.
const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k
const seg = (t, a, b) => clamp((t - a) / (b - a)), ease = k => k * k * (3 - 2 * k)
const back = k => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2 }
const elastic = k => k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-9 * k) * Math.sin((k * 9 - .75) * TAU / 3) + 1
const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
const N = 50, BASE = 612, TX = 850, PH = 8.4, FALL = 20.25, LAND = 8.85

export function draw(c, t, voice) {
  const mood = voice.cues.findLast(q => t >= q.s - .05) || voice.cues[0], talk = voice.env[Math.floor(t * 30)] || 0
  c.save()
  const shake = t > FALL && t < FALL + 1.6 ? (1 - seg(t, FALL, FALL + 1.6)) * 13 : t > LAND && t < LAND + .35 ? 4 : 0
  c.translate(Math.sin(t * 71) * shake, Math.cos(t * 83) * shake)
  world(c, t); hud(c, t); c.restore(); cam(c, t, mood, talk)
}

function world(c, t) {
  const night = ease(seg(t, 26.5, 30)), L = (a, b) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], night)))})`
  const g = c.createLinearGradient(0, 0, 0, 640)
  g.addColorStop(0, L([72, 176, 214], [38, 34, 92])); g.addColorStop(1, L([255, 226, 178], [240, 122, 112]))
  c.fillStyle = g; c.fillRect(-30, -30, 1340, 780)
  c.fillStyle = L([255, 247, 214], [255, 236, 200]); disc(c, 560, mix(120, 104, night), mix(62, 46, night))
  if (night > .02) { c.fillStyle = `rgba(255,244,220,${night})`; for (let i = 0; i < 44; i++) disc(c, rnd(i) * 1280, rnd(i + 90) * 330, 1 + rnd(i + 7) * 1.6 * (1 + .5 * Math.sin(t * 3 + i))) }
  c.fillStyle = L([255, 251, 240], [122, 84, 132])
  for (const [x, y, s, v] of [[200, 120, 1, 7], [620, 200, .7, 5], [980, 260, 1.15, 9]]) cloud(c, (x + t * v) % 1500 - 100, y, s)
  hill(c, 520, 90, .0042, 1.2, L([126, 196, 178], [92, 66, 124])); hill(c, 572, 60, .006, 3.4, L([74, 160, 140], [70, 50, 104])); 
  c.fillStyle = L([252, 176, 98], [148, 78, 96]); c.fillRect(-30, 628, 1340, 130)
  c.fillStyle = L([255, 200, 124], [178, 96, 104]); c.fillRect(-30, 628, 1340, 9)
  c.fillStyle = L([232, 146, 74], [120, 62, 84]); for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(80 + i * 150, 676 + (i % 3) * 14, 40, 6, 0, 0, TAU); c.fill() }
  // table
  c.fillStyle = L([168, 74, 58], [104, 42, 62]); round(c, TX - 150, 622, 300, 20, 8); c.fill(); c.fillRect(TX - 116, 640, 20, 70); c.fillRect(TX + 96, 640, 20, 70)
  c.fillStyle = L([214, 106, 78], [142, 60, 74]); round(c, TX - 150, 622, 300, 7, 4); c.fill()
  c.fillStyle = '#fdf6ec'; c.beginPath(); c.ellipse(TX, 620, 96, 11, 0, 0, TAU); c.fill(); c.fillStyle = '#d9cfd0'; c.beginPath(); c.ellipse(TX, 624, 80, 6, 0, 0, TAU); c.fill()
  tower(c, t); goats(c, t); syrup(c, t); confetti(c, t)
}
function tower(c, t) {
  if (t < 26.9) {
    const eaten = t > 18.35, wob = t < 14 ? 2 + 3 * seg(t, 0, 8) : t < 18.3 ? 5 : 5 + 46 * ease(seg(t, 18.4, FALL)), hit = t - LAND
    for (let i = eaten ? 1 : 0; i < N; i++) {
      let h = i / N, x = TX + Math.sin(t * 1.9 + h * 1.5) * wob * h * h * 1.4, y = BASE - (i - (eaten ? seg(t, 18.35, 18.55) : 0)) * PH, r = 0, sq = 1
      if (i === N - 1) { if (t < LAND) { const k = ease(seg(t, .5, 8)); y = mix(92, BASE - i * PH - 34, k) + Math.sin(t * 2.3) * 5; if (t > 8.55) y = mix(y, BASE - i * PH, seg(t, 8.55, LAND) ** 2); claw(c, x + Math.sin(t * 1.4) * 10 * (1 - k), t < 8.55 ? y : mix(BASE - i * PH - 34, -60, ease(seg(t, 8.6, 9.6))), t < 8.55); x += Math.sin(t * 1.4) * 10 * (1 - k) } }
      if (hit > 0 && hit < 1.3) { const d = hit * 1.7 - (1 - h); if (d > 0) y += Math.sin(d * 16) * 7 * Math.exp(-d * 4) }
      if (t > FALL) {
        const d = Math.max(0, t - FALL - (1 - h) * .22), vx = (rnd(i) - .36) * 560 * (0.35 + h), vy = -110 - rnd(i + 50) * 260, G = 1050, floor = 650 + rnd(i + 20) * 46
        let py = y, q = d, v = vy, xx = x + vx * Math.min(d, 1.5) * (1 - Math.min(d, 1.5) * .22)
        for (let b = 0; b < 4; b++) { const T = (-v + Math.sqrt(v * v + 2 * G * Math.max(0, floor - py))) / G; if (q < T) { py = py + v * q + G * q * q / 2; q = -1; break } q -= T; py = floor; v = -(v + G * T) * .34; v = Math.min(-20, v * -1 * -1) }
        x = xx; y = q >= 0 ? floor : py; r = q >= 0 ? 0 : Math.sin(d * (5 + rnd(i) * 6)) * .9 * Math.exp(-d * .5); if (d > 1.9) r = 0
      }
      cake(c, x, y, r, i, sq, i === N - 1)
    }
  } else {
    const n = Math.floor((t - 29) / .62)
    for (let i = 0; i <= Math.min(n, 40); i++) { const a = t - 29 - i * .62, y = BASE - i * PH; cake(c, TX + Math.sin(t * 1.7 + i * .05) * i * .12, a < .22 ? mix(y - 190, y, (a / .22) ** 2) : y + Math.sin((a - .22) * 26) * 4 * Math.exp(-(a - .22) * 9), 0, i, 1, i === n) }
  }
}
function cake(c, x, y, r, i, s, butter) {
  const w = 78 + rnd(i + 3) * 9; c.save(); c.translate(x, y); c.rotate(r)
  c.fillStyle = ['#c9722c', '#d17c32', '#bd6625'][i % 3]; round(c, -w, -2, w * 2, PH + 1.5, 5); c.fill()
  c.fillStyle = ['#ffd08a', '#ffc878', '#f9bf70'][i % 3]; round(c, -w, -2, w * 2, 5, 3); c.fill()
  c.fillStyle = '#ffe6b8'; round(c, -w + 8, -2, w * .9, 1.7, 1); c.fill()
  if (butter) { c.fillStyle = '#8d3f13'; c.beginPath(); c.ellipse(0, -2, w * .72, 4.5, 0, 0, TAU); c.fill(); c.fillStyle = '#fff0a8'; round(c, -13, -14, 26, 12, 3); c.fill(); c.fillStyle = '#f5d160'; c.fillRect(-13, -5, 26, 3) }
  c.restore()
}
function claw(c, x, y, shut) {
  c.strokeStyle = '#5b3350'; c.lineWidth = 7; c.beginPath(); c.moveTo(x, -20); c.lineTo(x, y - 52); c.stroke(); c.fillStyle = '#7d4a6b'; round(c, x - 26, y - 64, 52, 24, 9); c.fill()
  c.lineWidth = 8; c.lineCap = 'round'; const o = shut ? 0 : 20
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * 20, y - 44); c.quadraticCurveTo(x + s * (96 + o), y - 40, x + s * (84 + o), y + 1); c.stroke() }
}
function goats(c, t) {
  if (t > 11.6 && t < 27.6) { const k = ease(seg(t, 11.6, 14.2)), out = ease(seg(t, 25.4, 27.6)); goat(c, mix(1400, 1012, k) + out * 420, 676, t, { walk: k < 1 || out > 0, eat: t > 17.2 && t < 19.4, flip: out > 0, look: t > 20.3 && t < 24, full: t > 19 }) }
  if (t > 51.6) { const k = ease(seg(t, 51.6, 54)), j = ease(seg(t, 53.2, 55.2)); goat(c, mix(1400, 1016, k), 676, t, { walk: k < 1, full: 1, look: t > 54.5 }); goat(c, mix(1500, 1176, j), 684, t + .4, { walk: j < 1, tint: 1, look: t > 55 }) }
}
function goat(c, x, y, t, o) {
  c.save(); c.translate(x, y); if (o.flip) c.scale(-1, 1); const w = o.walk ? Math.sin(t * 13) : 0, bob = o.walk ? Math.abs(w) * 5 : Math.sin(t * 2.4) * 1.6
  const A = o.tint ? '#8c6f86' : '#fffaf0', B = o.tint ? '#6c5068' : '#e3d3cf', H = '#5d4150'
  c.fillStyle = 'rgba(70,24,40,.22)'; c.beginPath(); c.ellipse(10, 4, 92, 9, 0, 0, TAU); c.fill()
  c.strokeStyle = B; c.lineWidth = 13; c.lineCap = 'round'
  for (const [lx, p] of [[-32, 1], [48, -1]]) { c.beginPath(); c.moveTo(lx + 8, -44); c.lineTo(lx + 8 - w * p * 13, -4); c.stroke() }
  c.strokeStyle = A; for (const [lx, p] of [[-44, -1], [36, 1]]) { c.beginPath(); c.moveTo(lx, -44); c.lineTo(lx - w * p * 13, -4); c.stroke(); c.fillStyle = H; round(c, lx - w * p * 13 - 8, -8, 16, 10, 3); c.fill() }
  c.translate(0, -bob); c.fillStyle = A; const f = o.full ? 1.13 : 1; c.beginPath(); c.ellipse(0, -72, 66 * f, 39 * f, 0, 0, TAU); c.fill(); c.save(); c.clip(); c.fillStyle = B; c.beginPath(); c.ellipse(8, -44, 74, 26, 0, 0, TAU); c.fill(); c.restore()
  c.fillStyle = A; c.save(); c.translate(64, -96); c.rotate(-.7 + Math.sin(t * 15) * .25); round(c, -4, -24, 13, 28, 6); c.fill(); c.restore()
  // head
  const down = o.eat ? .38 + Math.sin(t * 20) * .07 : 0; c.save(); c.translate(-58, -98); c.rotate(-down); if (o.eat) c.translate(-10, 8)
  c.fillStyle = H; for (const s of [-6, 14]) { c.beginPath(); c.moveTo(s - 6, -34); c.quadraticCurveTo(s + 6, -78, s + 32, -76); c.quadraticCurveTo(s + 16, -62, s + 9, -34); c.fill() }
  c.fillStyle = B; c.beginPath(); c.ellipse(32, -16, 21, 8, .5 + Math.sin(t * 3) * .12, 0, TAU); c.fill()
  c.fillStyle = A; c.beginPath(); c.ellipse(0, -14, 27, 31, .25, 0, TAU); c.fill(); c.beginPath(); c.ellipse(-20, 4, 25, 17, -.1, 0, TAU); c.fill()
  c.fillStyle = '#f3a6a0'; c.beginPath(); c.ellipse(-38, 1, 6, 5, 0, 0, TAU); c.fill()
  const chew = o.eat || (o.full && !o.walk) ? Math.sin(t * 11) * 3 : 0; c.strokeStyle = H; c.lineWidth = 3; c.beginPath(); c.moveTo(-36, 12 + chew); c.quadraticCurveTo(-24, 18 + chew, -12, 11); c.stroke()
  c.fillStyle = A; c.beginPath(); c.moveTo(-26, 18); c.lineTo(-12, 18); c.lineTo(-20, 38); c.fill()
  c.fillStyle = '#ffd76a'; disc(c, -8, -19, 8.5); c.fillStyle = '#2b1420'; if (Math.sin(t * 1.3 + (o.tint || 0)) > .97) { c.fillStyle = A; disc(c, -8, -19, 9) } else { round(c, -14 + (o.look ? -1 : 2), -21.5, 10, 4.5, 2); c.fill() }
  c.restore(); c.restore()
}
function syrup(c, t) {
  const k = ease(seg(t, 43.9, 45.6)) * (1 - ease(seg(t, 47.4, 49.4))); if (k < .01) return
  const y = 740 - k * 250; c.fillStyle = '#8a3a10'; wave(c, y, t, 15, 0); c.fillStyle = '#b4531a'; wave(c, y + 22, t * 1.2, 13, 2); c.fillStyle = 'rgba(255,190,110,.55)'
  for (let i = 0; i < 12; i++) disc(c, (rnd(i) * 1280 + t * 90 * (1 + rnd(i + 4))) % 1300, y + 40 + rnd(i + 9) * 160, 3 + rnd(i + 2) * 7)
}
const wave = (c, y, t, a, p) => { c.beginPath(); c.moveTo(-30, 760); for (let x = -30; x <= 1310; x += 14) c.lineTo(x, y + Math.sin(x * .012 + t * 5 + p) * a + Math.sin(x * .03 - t * 3) * a * .3); c.lineTo(1310, 760); c.fill() }
function confetti(c, t) {
  const d = t - 8.95; if (d < 0 || d > 3.4) return
  for (let i = 0; i < 130; i++) { const s = i % 2 ? 1 : -1, v = 330 + rnd(i) * 520, a = -1.1 - rnd(i + 5) * .7, x = (s > 0 ? 420 : 1290) + s * Math.cos(a) * v * d * Math.exp(-d * .35), y = 660 + Math.sin(a) * v * 1.25 * d + 330 * d * d
    c.save(); c.translate(x, y); c.rotate(d * (4 + rnd(i) * 8)); c.scale(1, Math.cos(d * (7 + rnd(i + 3) * 9))); c.fillStyle = ['#ff4d2e', '#fff3dc', '#48b0d6', '#ffc53d', '#ff8fa6'][i % 5]; c.fillRect(-6, -4, 12, 8); c.restore() }
}
function hud(c, t) {
  const n = t < LAND ? 49 : t < 26.9 ? 50 : clamp(Math.floor((t - 29) / .62) + 1, 0, 41), pop = t > LAND && t < LAND + .8 ? elastic(seg(t, LAND, LAND + .8)) : 1
  c.save(); c.translate(1140, 74); c.scale(.6 + .4 * pop, .6 + .4 * pop); c.fillStyle = 'rgba(66,16,36,.9)'; round(c, -104, -42, 208, 84, 20); c.fill()
  c.fillStyle = '#fff3e2'; c.font = '800 50px Poppins'; c.textAlign = 'center'; c.fillText(n + ' / 50', 0, 18); c.restore()
  if (t > LAND + .1 && t < 12.2) { const k = back(seg(t, LAND + .1, LAND + .6)) * (1 - seg(t, 11.8, 12.2)); c.save(); c.translate(850, 118); c.scale(k, k); c.rotate(-.035); c.fillStyle = '#c22a18'; round(c, -196, -32, 392, 74, 14); c.fill(); c.fillStyle = '#ff4d2e'; round(c, -196, -40, 392, 74, 14); c.fill(); c.fillStyle = '#fff'; c.font = '44px Bangers'; c.textAlign = 'center'; c.fillText('NEW WORLD RECORD!', 0, 13); c.restore() }
}
// The streamer, drawn as a cartoon.
function cam(c, t, q, talk) {
  const X = 28, Y = 396, W = 392, H = 296, m = q.mood, up = { joy: 1, shock: 1.25, fear: .9, odd: .55, tense: -.25, flat: -.5, tell: .25, sly: .1 }[m], big = { shock: 1.3, fear: 1.2, joy: 1.05, tense: 1.08, flat: .82, sly: .72 }[m] || 1
  const a = t - q.s, hop = m === 'joy' ? Math.abs(Math.sin(a * 9)) * 15 : m === 'shock' ? 12 * Math.exp(-a * 2) + Math.sin(t * 34) * 2 : 0
  c.save(); round(c, X - 6, Y - 6, W + 12, H + 12, 28); c.fillStyle = '#fff3e2'; c.fill(); round(c, X, Y, W, H, 22); c.clip()
  c.fillStyle = '#7a1c3c'; c.fillRect(X, Y, W, H); c.fillStyle = '#93274a'; disc(c, X + 300, Y + 70, 120); c.fillStyle = '#5c1430'; c.fillRect(X, Y + 190, W, 120)
  c.fillStyle = '#ffb14a'; round(c, X + 26, Y + 34, 62, 62, 10); c.fill(); c.fillStyle = '#7a1c3c'; c.fillRect(X + 56, Y + 34, 3, 62); c.fillRect(X + 26, Y + 63, 62, 3)
  c.fillStyle = '#48b0d6'; round(c, X + 320, Y + 128, 46, 64, 8); c.fill(); c.fillStyle = '#7ed0ea'; disc(c, X + 343, Y + 122, 26); disc(c, X + 326, Y + 138, 16)
  c.translate(X + 196, Y + 176 - hop); const tilt = Math.sin(t * 1.1) * .035 + ({ odd: .13, sly: -.1, flat: .05 }[m] || 0) * ease(clamp(a * 4)), nod = talk * 26
  // body
  c.fillStyle = '#ff6a3d'; c.beginPath(); c.moveTo(-124, 150); c.quadraticCurveTo(-112, 74, -44, 66); c.lineTo(44, 66); c.quadraticCurveTo(112, 74, 124, 150); c.fill(); c.fillStyle = '#d94a22'; c.beginPath(); c.moveTo(40, 66); c.quadraticCurveTo(112, 74, 124, 150); c.lineTo(60, 150); c.fill()
  c.fillStyle = '#e29a78'; round(c, -21, 34, 42, 46, 14); c.fill()
  c.rotate(tilt); c.translate(0, nod * .5)
  c.fillStyle = '#331420'; c.beginPath(); c.ellipse(0, -30, 86, 90, 0, 0, TAU); c.fill(); disc(c, -54, -104, 31); disc(c, 54, -104, 31); round(c, -86, -30, 40, 96, 20); c.fill(); round(c, 46, -30, 40, 96, 20); c.fill()
  c.fillStyle = '#f6b591'; c.beginPath(); c.moveTo(-62, -44); c.bezierCurveTo(-66, 30, -34, 60, 0, 61); c.bezierCurveTo(34, 60, 66, 30, 62, -44); c.bezierCurveTo(50, -84, -50, -84, -62, -44); c.fill()
  c.fillStyle = '#331420'; c.beginPath(); c.moveTo(-68, -34); c.bezierCurveTo(-60, -110, 60, -110, 68, -34); c.bezierCurveTo(48, -58, 26, -66, 8, -44); c.bezierCurveTo(-16, -66, -50, -58, -68, -34); c.fill()
  c.fillStyle = 'rgba(240,96,80,.42)'; c.beginPath(); c.ellipse(-40, 18, 14, 9, 0, 0, TAU); c.ellipse(40, 18, 14, 9, 0, 0, TAU); c.fill()
  const blink = Math.sin(t * 1.9) > .988 || Math.sin(t * 2.7 + 1) > .994, lx = ['odd', 'fear', 'tense', 'shock', 'flat'].includes(m) ? 4.5 : Math.sin(t * .8) * 2
  for (const s of [-1, 1]) {
    c.save(); c.translate(s * 27, -8); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 0, 15, blink ? 1.4 : 17 * big, 0, 0, TAU); c.fill()
    if (!blink) { c.clip(); c.fillStyle = '#4a1a10'; disc(c, lx, 1, 9.4 / Math.sqrt(big)); c.fillStyle = '#fff'; disc(c, lx - 3, -3, 3); if (m === 'flat' || m === 'sly') { c.fillStyle = '#e9a37f'; c.fillRect(-18, -20, 36, m === 'sly' ? 15 : 13) } }
    c.restore(); c.strokeStyle = '#331420'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); const by = -34 - up * 9 - (m === 'odd' && s > 0 ? 9 : 0), sl = m === 'tense' ? 4 : m === 'fear' || m === 'shock' ? -4 : 0; c.moveTo(s * 41, by + 2 - sl); c.quadraticCurveTo(s * 28, by - 6, s * 14, by + sl); c.stroke()
  }
  c.strokeStyle = '#dc8c68'; c.lineWidth = 4; c.beginPath(); c.moveTo(-3, 8); c.quadraticCurveTo(5, 15, 7, 8); c.stroke()
  const o = clamp(talk * 5.4), wide = m === 'joy' || m === 'shock' || m === 'fear' ? 1.3 : 1
  c.fillStyle = '#5a1020'; if (o > .07) { c.beginPath(); c.ellipse(0, 33, (15 + o * 7) * wide, 2.5 + o * 15 * wide, 0, 0, TAU); c.fill(); c.save(); c.clip(); c.fillStyle = '#ff7a78'; disc(c, 0, 33 + 15 * o + 6, 14); c.fillStyle = '#fff'; c.fillRect(-20, 33 - 18 * o * wide - 2, 40, 6.5); c.restore() }
  else { c.strokeStyle = '#5a1020'; c.lineWidth = 4.5; c.beginPath(); const k = { joy: 9, sly: 7, tell: 4, flat: -3, fear: -6, tense: 0 }[m] ?? 2; c.moveTo(-15, 32 - k * .3); c.quadraticCurveTo(m === 'sly' ? 8 : 0, 32 + k, 15, 32 - k * (m === 'sly' ? .9 : .3)); c.stroke() }
  c.strokeStyle = '#fff3e2'; c.lineWidth = 11; c.beginPath(); c.arc(0, -34, 84, Math.PI * 1.06, Math.PI * 1.94); c.stroke()
  for (const s of [-1, 1]) { c.fillStyle = '#48b0d6'; round(c, s * 82 - 15, -34, 30, 54, 14); c.fill(); c.fillStyle = '#2b86ab'; round(c, s * 82 + (s > 0 ? 3 : -15), -34, 12, 54, 6); c.fill() }
  c.strokeStyle = '#2b86ab'; c.lineWidth = 5; c.beginPath(); c.moveTo(-80, 18); c.quadraticCurveTo(-68, 48, -34, 46); c.stroke(); c.fillStyle = '#331420'; round(c, -40, 39, 18, 13, 6); c.fill()
  c.restore()
}
function disc(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }
function round(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r) }
function cloud(c, x, y, s) { for (const [a, b, r] of [[0, 0, 34], [38, -16, 42], [82, -4, 34], [112, 8, 22], [-30, 10, 22]]) disc(c, x + a * s, y + b * s, r * s); c.fillRect(x - 30 * s, y + 8 * s, 142 * s, 24 * s) }
function hill(c, y, a, f, p, col) { c.fillStyle = col; c.beginPath(); c.moveTo(-30, 760); for (let x = -30; x <= 1310; x += 20) c.lineTo(x, y + Math.sin(x * f + p) * a * .5 + Math.sin(x * f * 2.3 + p) * a * .2); c.lineTo(1310, 760); c.fill() }

// Sound effects, synthesised so nothing is borrowed.
export async function sound(voiceBuf, dur, rate = 48000) {
  const o = new OfflineAudioContext(2, Math.ceil(dur * rate), rate), v = o.createBufferSource(); v.buffer = voiceBuf; v.connect(o.destination); v.start()
  const nb = o.createBuffer(1, rate * 3, rate), d = nb.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1 }
  const tone = (t, f0, f1, len, g, type = 'sine') => { const q = o.createOscillator(), k = o.createGain(); q.type = type; q.frequency.setValueAtTime(f0, t); q.frequency.exponentialRampToValueAtTime(f1, t + len); k.gain.setValueAtTime(g, t); k.gain.exponentialRampToValueAtTime(.0005, t + len); q.connect(k).connect(o.destination); q.start(t); q.stop(t + len) }
  const hiss = (t, f, len, g, q = 1) => { const b = o.createBufferSource(), l = o.createBiquadFilter(), k = o.createGain(); b.buffer = nb; b.loop = true; l.type = 'bandpass'; l.frequency.value = f; l.Q.value = q; k.gain.setValueAtTime(g, t); k.gain.exponentialRampToValueAtTime(.0005, t + len); b.connect(l).connect(k).connect(o.destination); b.start(t); b.stop(t + len) }
  tone(LAND, 200, 70, .25, .5); hiss(LAND, 500, .16, .5); [523, 659, 784, 1046].forEach((f, i) => tone(LAND + .12 + i * .09, f, f, .5, .13, 'triangle')); hiss(LAND + .1, 3800, .6, .3)
  for (let i = 0; i < 9; i++) hiss(17.4 + i * .21, 1500, .09, .32, 2)
  hiss(FALL, 160, 1.9, 2.2, .6); for (let i = 0; i < 26; i++) { const t = FALL + .5 + rnd(i) * 1.3; tone(t, 170 + rnd(i + 3) * 120, 60, .13, .3); hiss(t, 700, .08, .32) }
  tone(23.9, 420, 300, .42, .1, 'sawtooth'); hiss(43.9, 420, 3, .7, .5); tone(52, 440, 310, .4, .1, 'sawtooth'); tone(54.6, 340, 250, .5, .1, 'sawtooth')
  const bass = [98, 98, 130.8, 110], mel = [392, 494, 587, 494, 440, 523, 659, 523]; for (let i = 0; i * .3 < dur - .4; i++) { const t = i * .3, off = t > FALL && t < 28.2; if (off) continue; if (i % 4 === 0) tone(t, bass[(i >> 2) % 4], bass[(i >> 2) % 4], .5, .045, 'triangle'); tone(t, mel[(i * 3 + (i >> 3)) % 8], mel[(i * 3 + (i >> 3)) % 8], .2, .012, 'triangle') }
  return o.startRendering()
}
