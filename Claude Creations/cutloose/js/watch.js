// Watches a video from a link: it plays here, and the page keeps the picture and sound as it goes. Runs at normal speed.
import { h, ic, toast, clock } from './ui.js'
import { kv } from './store.js'

export function link(s) {
  let u; try { u = new URL(/^https?:/i.test(s.trim()) ? s.trim() : 'https://' + s.trim()) } catch { return null }
  const H = u.hostname.replace(/^(www|m|music)\./, ''), P = u.pathname.split('/').filter(Boolean); let id = H === 'youtu.be' ? P[0] : H === 'youtube.com' ? u.searchParams.get('v') || (['live', 'shorts', 'embed'].includes(P[0]) ? P[1] : '') : ''
  if (id && /^[\w-]{11}$/.test(id)) return { on: 'YouTube', id, url: 'https://www.youtube.com/watch?v=' + id }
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
    const id = crypto.randomUUID(), parts = [], type = KINDS.find(t => MediaRecorder.isTypeSupported(t)); let n = 0, dead = false, dur = 0, now = 0, state = null, ran = 0, last = performance.now(), keep = Promise.resolve(), cancel = false
    const frame = h('div.scr', embed ? h('iframe', { allow: 'autoplay; encrypted-media; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin', title: 'The video being watched', src: `https://www.youtube-nocookie.com/embed/${L.id}?autoplay=1&enablejsapi=1&rel=0&playsinline=1&iv_load_policy=3&origin=${encodeURIComponent(location.origin)}` }) : h('div.tabhint', h('h2', 'Watching your other tab'), h('p', `Play the ${L.on} video there from the start. Come back and press “Done, make clips” when it ends.`)))
    const time = h('strong', '0:00'), note = h('small', embed ? 'Waiting for the video to start' : 'Recording'), bar = h('i'), done = h('button.btn.red', { disabled: true, onclick: () => stop() }, 'Done, make clips'), box = h('div.watch', { role: 'dialog', 'aria-label': 'Watching the video' }, frame, h('div.wb', h('span.eye', { 'aria-hidden': 'true' }), h('div.grow', h('div', time, ' ', note), h('div.pg', bar)), h('button.btn', { onclick: () => { cancel = true; stop() } }, 'Cancel'), done))
    document.body.append(box); const lock = navigator.wakeLock?.request('screen').catch(() => null), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6, audioBitsPerSecond: 160000, videoKeyFrameIntervalDuration: 2000 })
    const run = on => { if (dead) return; if (on && rec.state === 'inactive') rec.start(4000); else if (on && rec.state === 'paused') rec.resume(); else if (!on && rec.state === 'recording') rec.pause() }
    const clean = () => { dead = true; removeEventListener('message', hear); removeEventListener('beforeunload', guard); clearInterval(beat); end(); ac.close().catch(() => { }); box.remove(); lock?.then(l => l?.release()) }
    const fail = m => { if (dead) return; if (rec.state !== 'inactive') { cancel = true; rec.stop() } clean(); no(m) }, stop = () => { if (dead) return; if (rec.state === 'inactive') { clean(); yes(null) } else rec.stop() }
    rec.ondataavailable = e => { if (!e.data.size) return; const i = n++; parts.push(e.data); keep = keep.then(async () => { if (!await kv.set(`rec:${id}:${i}`, e.data)) { if (!dead && !box.full) { box.full = 1; toast('This device is short on space, so keep this tab open until the clips are made.', true) } } else await kv.set('rec', { id, n: i + 1, o, L }) }) }
    rec.onstop = async () => { if (dead) return; clean(); await keep; if (cancel || !parts.length) { await tidy(); return yes(null) } yes(new File(parts, 'recording.webm', { type: type.split(';')[0] })) }
    rec.onerror = () => fail(new Error('The browser stopped recording the video.')); v.onended = () => stop(); const guard = e => e.preventDefault(); addEventListener('beforeunload', guard)
    const fr = frame.querySelector('iframe'), say = m => fr?.contentWindow?.postMessage(JSON.stringify(m), '*')
    const hear = e => { if (!fr || e.source !== fr.contentWindow) return; let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
      if (d.event === 'onError') return fail(Object.assign(new Error('The owner does not let this video play on other sites.'), { tab: true })); const q = d.info; if (d.event === 'onStateChange') state = q; if (q && typeof q === 'object') { if (q.playerState != null) state = q.playerState; if (q.duration) dur = q.duration; if (q.currentTime != null) now = q.currentTime }
      if (state === 0 && ran > 1) return stop(); run(state === 1); note.textContent = state === 1 ? (dur ? `of ${clock(dur)}. Keep this tab open and in front.` : 'Watching') : state === 2 ? 'Paused. Press play on the video.' : state === 3 ? 'Loading' : ran ? 'Waiting for the video' : 'Waiting for the video to start' }
    let heard = false, told = false; const ac = new AudioContext(), an = ac.createAnalyser(), wave = new Float32Array(2048); an.fftSize = 2048; ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(an); ac.resume().catch(() => { })
    addEventListener('message', hear); const beat = setInterval(() => { const t = performance.now(); if (rec.state === 'recording') ran += (t - last) / 1000; last = t; if (!heard) { an.getFloatTimeDomainData(wave); heard = wave.some(x => Math.abs(x) > .001); if (!heard && ran > 15 && !told && ac.state === 'running') { told = true; toast('No sound is coming through. Unmute the video, or cancel and share the tab again with its audio on.', true) } } if (fr && (state == null || state === -1)) say({ event: 'listening', id: 1, channel: 'widget' }); time.textContent = clock(embed ? now : ran); if (dur) bar.style.width = now / dur * 100 + '%'; done.disabled = ran < 5; box.classList.toggle('on', rec.state === 'recording') }, 500)
    ;(async () => { if (embed) { try { await v.cropTo(await CropTarget.fromElement(fr)) } catch { return fail(Object.assign(new Error('Choose “This tab” in the share window.'), { again: true })) } } else run(true) })()
  })
}
