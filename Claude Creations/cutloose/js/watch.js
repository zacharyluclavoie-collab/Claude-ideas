// Watches a video from a link: it plays here, and the page keeps the picture and sound as it goes. Runs at normal speed.
import { h, ic, toast, clock } from './ui.js'
import { kv } from './store.js'

// Reads 90, 1:30, 1:02:03 or 1h2m3s.
export const secs = t => { t = String(t || '').trim().toLowerCase(); const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t); if (m) return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); return /^\d+(:\d{1,2}){1,2}$/.test(t) ? t.split(':').reduce((a, b) => a * 60 + +b, 0) : NaN }
// YouTube tells anyone a video's name and channel.
export async function about(L) { if (L.on !== 'YouTube' || window.claude) return null; try { const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(L.url)); if (!r.ok) return null; const d = await r.json(); return { title: String(d.title || '').slice(0, 90), who: String(d.author_url || '').match(/@[\w.-]+/)?.[0] || String(d.author_name || '').slice(0, 60) } } catch { return null } }
export function link(s) {
  let u; try { u = new URL(/^https?:/i.test(s.trim()) ? s.trim() : 'https://' + s.trim()) } catch { return null }
  const H = u.hostname.replace(/^(www|m|music)\./, ''), P = u.pathname.split('/').filter(Boolean); let id = H === 'youtu.be' ? P[0] : H === 'youtube.com' ? u.searchParams.get('v') || (['live', 'shorts', 'embed'].includes(P[0]) ? P[1] : '') : ''
  if (id && /^[\w-]{11}$/.test(id)) return { on: 'YouTube', id, url: 'https://www.youtube.com/watch?v=' + id, from: secs(u.searchParams.get('t') || u.searchParams.get('start')) }
  if (H === 'youtube.com' || H === 'youtu.be') return { error: 'That is a YouTube channel or playlist. Paste the link of one video.' }
  if (H === 'twitch.tv' && /^\/videos\/\d+/.test(u.pathname)) return { on: 'Twitch', url: 'https://www.twitch.tv' + u.pathname }
  if (H === 'kick.com' && /\/videos\//.test(u.pathname)) return { on: 'Kick', url: 'https://kick.com' + u.pathname }
  return { error: 'Paste a link to one YouTube, Twitch or Kick video.' }
}
export const able = () => !!navigator.mediaDevices?.getDisplayMedia && !!window.MediaRecorder && !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)
const KINDS = ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4;codecs=avc1.640028,mp4a.40.2']
export async function rescue() { const r = await kv.get('rec'); if (!r) return null; const L = []; for (let i = 0; i < r.n; i++) { const b = await kv.get(`rec:${r.id}:${i}`); if (!b) break; L.push(b) } return L.length ? { ...r, file: new File(L, 'recording.webm', { type: L[0].type }) } : (await tidy(r), null) }
export async function tidy(r) { r ??= await kv.get('rec'); if (!r) return; for (let i = 0; i < r.n; i++) await kv.del(`rec:${r.id}:${i}`); await kv.del('rec') }

// Resolves with the recorded file, or null if the person cancelled.
export async function watch(L, o) {
  await tidy(); const embed = L.on === 'YouTube' && !L.tab && 'CropTarget' in window; let stream
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: { max: 1920 }, height: { max: 1080 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, preferCurrentTab: embed, selfBrowserSurface: embed ? 'include' : 'exclude', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude' }) } catch (e) { if (e.name === 'NotAllowedError') { toast('Sharing was not allowed, so nothing was watched.', true); return null } throw e }
  const v = stream.getVideoTracks()[0], end = () => stream.getTracks().forEach(t => t.stop()); if (!stream.getAudioTracks().length) { end(); throw new Error('The sound was not shared. Try again and turn on “Also share tab audio”, because the clips are found by listening.') }
  return new Promise((yes, no) => {
    const from = L.from || 0, id = crypto.randomUUID(), parts = [], type = KINDS.find(t => MediaRecorder.isTypeSupported(t)); let n = 0, dead = false, dur = 0, now = 0, state = null, ran = 0, last = performance.now(), keep = Promise.resolve(), cancel = false
    const frame = h('div.scr', embed ? h('iframe', { allow: 'autoplay; encrypted-media; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin', title: 'The video being watched', src: `https://www.youtube-nocookie.com/embed/${L.id}?autoplay=1&enablejsapi=1&rel=0&playsinline=1&iv_load_policy=3&start=${from}&origin=${encodeURIComponent(location.origin)}` }) : h('div.tabhint', h('h2', 'Watching your other tab'), h('p', `Play the ${L.on} video there from the start. Come back and press “Done, make clips” when it ends.`)))
    o.marks = []; const wave2 = h('canvas.lv', { width: 420, height: 72, 'aria-hidden': 'true' }), lv = []; let loud = 0, calmdown = 0
    const mark = h('button.btn', { disabled: true, title: 'Makes sure this moment becomes a clip', onclick: () => { o.marks.push(+ran.toFixed(1)); mark.replaceChildren(ic('yes'), `${o.marks.length} marked`); mark.classList.remove('hit'); void mark.offsetWidth; mark.classList.add('hit') } }, 'Mark this moment')
    const time = h('strong', '0:00'), note = h('small', embed ? 'Waiting for the video to start' : 'Recording'), bar = h('i'), done = h('button.btn.red', { disabled: true, onclick: () => stop() }, 'Done, make clips'), box = h('div.watch', { role: 'dialog', 'aria-label': 'Watching the video' }, frame, h('div.wb', h('span.eye', { 'aria-hidden': 'true' }), h('div.grow', h('div', time, ' ', note), h('div.pg', bar)), wave2, mark, h('button.btn', { onclick: () => { cancel = true; stop() } }, 'Cancel'), done))
    document.body.append(box); const lock = navigator.wakeLock?.request('screen').catch(() => null), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6, audioBitsPerSecond: 160000, videoKeyFrameIntervalDuration: 2000 })
    const run = on => { if (dead) return; if (on && rec.state === 'inactive') rec.start(4000); else if (on && rec.state === 'paused') rec.resume(); else if (!on && rec.state === 'recording') rec.pause() }
    const clean = () => { dead = true; removeEventListener('message', hear); removeEventListener('beforeunload', guard); clearInterval(beat); clearInterval(meter); end(); ac.close().catch(() => { }); box.remove(); lock?.then(l => l?.release()) }
    const fail = m => { if (dead) return; if (rec.state !== 'inactive') { cancel = true; rec.stop() } clean(); no(m) }, stop = () => { if (dead) return; if (rec.state === 'inactive') { clean(); yes(null) } else rec.stop() }
    rec.ondataavailable = e => { if (!e.data.size) return; const i = n++; parts.push(e.data); keep = keep.then(async () => { if (!await kv.set(`rec:${id}:${i}`, e.data)) { if (!dead && !box.full) { box.full = 1; toast('This device is short on space, so keep this tab open until the clips are made.', true) } } else await kv.set('rec', { id, n: i + 1, o, L }) }) }
    rec.onstop = async () => { if (dead) return; clean(); await keep; if (cancel || !parts.length) { await tidy(); return yes(null) } yes(new File(parts, 'recording.webm', { type: type.split(';')[0] })) }
    rec.onerror = () => fail(new Error('The browser stopped recording the video.')); v.onended = () => stop(); const guard = e => e.preventDefault(); addEventListener('beforeunload', guard)
    const fr = frame.querySelector('iframe'), say = m => fr?.contentWindow?.postMessage(JSON.stringify(m), '*')
    const hear = e => { if (!fr || e.source !== fr.contentWindow) return; let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
      if (d.event === 'onError') return fail(Object.assign(new Error('The owner does not let this video play on other sites.'), { tab: true })); const q = d.info; if (d.event === 'onStateChange') state = q; if (q && typeof q === 'object') { if (q.playerState != null) state = q.playerState; if (q.duration) dur = q.duration; if (q.currentTime != null) now = q.currentTime }
      if ((state === 0 || (L.to && now >= L.to)) && ran > 1) return stop(); run(state === 1); note.textContent = state === 1 ? (dur ? `of ${clock(L.to || dur)}. Keep this tab open and in front.` : 'Watching') : state === 2 ? 'Paused. Press play on the video.' : state === 3 ? 'Loading' : ran ? 'Waiting for the video' : 'Waiting for the video to start' }
    let heard = false, told = false; const ac = new AudioContext(), an = ac.createAnalyser(), wave = new Float32Array(2048); an.fftSize = 2048; ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(an); ac.resume().catch(() => { })
    addEventListener('message', hear); const beat = setInterval(() => { const t = performance.now(); if (rec.state === 'recording') ran += (t - last) / 1000; last = t; if (!heard) { an.getFloatTimeDomainData(wave); heard = wave.some(x => Math.abs(x) > .001); if (!heard && ran > 15 && !told && ac.state === 'running') { told = true; toast('No sound is coming through. Unmute the video, or cancel and share the tab again with its audio on.', true) } } if (fr && (state == null || state === -1)) say({ event: 'listening', id: 1, channel: 'widget' }); time.textContent = clock(embed ? now : ran); if (dur) bar.style.width = Math.max(0, now - from) / Math.max(1, (L.to || dur) - from) * 100 + '%'; done.disabled = ran < 5; mark.disabled = ran < 3; box.classList.toggle('on', rec.state === 'recording') }, 500)
    // the sound as it is heard, with sudden jumps picked out
    const meter = setInterval(() => { if (rec.state !== 'recording') return; an.getFloatTimeDomainData(wave); let s = 0; for (const v of wave) s += v * v; const db = Math.max(-60, 10 * Math.log10(s / wave.length + 1e-9)), past = lv.slice(-40), avg = past.reduce((a, b) => a + b.db, 0) / (past.length || 1), jump = past.length > 20 && db > -30 && db - avg > 9 && !calmdown; if (jump) { loud++; calmdown = 25 } else if (calmdown) calmdown--
      lv.push({ db, jump }); if (lv.length > 60) lv.shift(); const x = wave2.getContext('2d'); x.clearRect(0, 0, 420, 72); lv.forEach((q, i) => { const H = Math.max(4, (q.db + 60) / 60 * 68); x.fillStyle = q.jump ? '#ff4d2e' : '#ff9fb2'; x.beginPath(); x.roundRect(i * 7, 36 - H / 2, 4.5, H, 2); x.fill() }); wave2.title = loud + ' sudden loud moments so far' }, 100)
    ;(async () => { if (embed) { try { await v.cropTo(await CropTarget.fromElement(fr)) } catch { return fail(Object.assign(new Error('Choose “This tab” in the share window.'), { again: true })) } } else run(true) })()
  })
}
