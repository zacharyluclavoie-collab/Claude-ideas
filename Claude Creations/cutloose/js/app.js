import { $, h, ic, toast, clock, many, morph, sheet, sw, range, chips, seal, calm, copy } from './ui.js'
import { kv, items, heard, list, put, drop, start, use, save, zip, cloud } from './store.js'
import { STYLES, frame, plan, toSrc, W, H } from './look.js'
import { KINDS } from './brain.js'
import { open, frames } from './media.js'
import { Player } from './player.js'
import { edit } from './edit.js'
import { planner } from './plan.js'
import { site, hello, ask as serverAsk, posts as syncPosts, api } from './site.js'
import { accountsPage, send } from './accounts.js'
import { link, able, watch, rescue, tidy, secs, about } from './watch.js'
import { find } from './find.js'
import { phone, looksRecorded } from './screen.js'

// The free website version. The page inside Claude points here, because Claude's viewer does not let a page watch a video.
export const WEB = 'https://zacharyluclavoie-collab.github.io/'

const main = $('#main'), PENDING = 'job'
export const S = { sample: null, media: new Map(), out: new Map(), queue: [], making: null, job: null }
let view = null, leave = null, claude = null
export const askClaude = () => claude ? (p, signal) => claude.json(p, { signal, cache: false }) : site.in && site.ai ? serverAsk : null, aiName = () => claude ? 'Claude' : 'The AI'
use('sample').then(s => { claude = s; document.dispatchEvent(new Event('claude')) })

// ---------- videos and clips
export const videos = () => { const v = list('video').sort((a, b) => b.made - a.made); return S.sample && !items.get(S.sample.video.id) ? [...v, S.sample.video] : v }
export const clips = () => { const c = list('clip'), seen = new Set([...items.keys()]); return [...c, ...(S.sample && !items.get(S.sample.video.id)?.gone ? S.sample.clips.filter(x => !seen.has(x.id)) : [])] }
export const clip = id => clips().find(c => c.id === id), video = id => videos().find(v => v.id === id)
export const isSample = c => c.pid === 'sample'
export async function project(pid) { return pid === 'sample' ? S.sample.P : await kv.get('proj:' + pid) }
export async function source(pid) {          // the original file, if this device still has it
  if (S.media.has(pid)) return S.media.get(pid)
  const p = (async () => { const f = pid === 'sample' ? await fetch('demo/pancake-stream.mp4').then(r => r.ok ? r.blob() : null, () => null) : await kv.get('file:' + pid); return f ? { file: f, url: URL.createObjectURL(f), media: await open(f, video(pid)?.box) } : null })().catch(() => null)
  S.media.set(pid, p); const r = await p; if (!r) S.media.delete(pid); return r
}
export async function relink(pid, f) { const v = video(pid), m = await open(f, v.box); if (Math.abs(m.dur - v.dur) > .6) throw new Error(`That file is ${clock(m.dur)} long, but this project was made from one that is ${clock(v.dur)}.`); S.media.set(pid, Promise.resolve({ file: f, url: URL.createObjectURL(f), media: m })); kv.set('file:' + pid, f) }
export const fileName = c => (c.title || 'clip').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) + '.mp4'
export async function thumb(m, c, w = 216, at) { const P = plan(c), t = at ?? Math.min(P.dur * .5, 1.4), cv = new OffscreenCanvas(w, w * 16 / 9), x = cv.getContext('2d'); for await (const f of frames(m, [toSrc(P.K, t)])) if (f) { x.scale(w / W, w / W); frame(x, f.canvas, f.canvas.width, f.canvas.height, c, P, t) } const b = await cv.convertToBlob({ type: 'image/jpeg', quality: .72 }); return new Promise(y => { const r = new FileReader(); r.onload = () => y(r.result); r.readAsDataURL(b) }) }

// ---------- making finished files, one at a time
const ringing = () => document.dispatchEvent(new Event('making'))
export async function finished(c) { const o = S.out.get(c.id) || await kv.get('out:' + c.id); return o && o.rev === (c.rev || 0) ? o.blob : null }
export function make(c) {
  const had = S.queue.find(q => q.id === c.id); if (had) return had.done
  const q = { id: c.id, p: 0, ctl: new AbortController() }; q.done = new Promise((y, n) => { q.y = y; q.n = n }); q.done.catch(() => { }); S.queue.push(q); ringing(); work(); return q.done
}
let working = false
async function work() {
  if (working) return; working = true; const lock = await navigator.wakeLock?.request('screen').catch(() => null)
  while (S.queue.length) { const q = S.queue[0], c = structuredClone(clip(q.id)); try { q.ctl.signal.throwIfAborted(); const had = await finished(c); if (had) q.y(had); else { const src = await source(c.pid); if (!src) throw new Error('The original video is not on this device. Open the clip and choose the file again.'); const { make: go } = await import('./export.js'), r = await go(src.media, c, p => { q.p = p; ringing() }, q.ctl.signal), o = { rev: c.rev || 0, blob: r.blob }; S.out.set(c.id, o); kv.set('out:' + c.id, o); q.y(r.blob) } } catch (e) { q.n(q.ctl.signal.aborted ? new DOMException('Stopped', 'AbortError') : e) } S.queue.shift(); ringing() }
  working = false; lock?.release().catch(() => { })
}
export async function download(c) { try { const b = await make(c); const r = await save(fileName(c), b); if (r === 'saved') { toast('Saved ' + fileName(c)); if (c.state === 'draft') { c.state = 'ready'; put(c) } } else if (r !== 'declined') toast(r, true) } catch (e) { if (e.name !== 'AbortError') toast(e.message, true) } }
async function downloadAll(L) { try { const out = [], used = new Set(); for (const c of L) make(c); for (const c of L) { let n = fileName(c); for (let i = 2; used.has(n); i++) n = fileName(c).replace('.mp4', `-${i}.mp4`); used.add(n); out.push([n, await make(c)]) } const r = await save('cutloose-clips.zip', await zip(out)); if (r === 'saved') toast(`Saved ${many(out.length, 'clip')} as a zip`); else if (r !== 'declined') toast(r, true) } catch (e) { if (e.name !== 'AbortError') toast(e.message, true) } }

// ---------- home
let stageBox, typed = '', landed = false
function outside(L) { const to = WEB + '#go=' + encodeURIComponent(L.url); sheet('Links open on your Cutloose website', h('p', 'Claude does not let pages inside it watch other videos. Your free Cutloose website can, and it is the same studio.'), h('p', 'Your link goes along with you, on a computer or a phone.'), h('div.bar', h('button.btn', { onclick: () => copy(to, 'Address copied. Paste it in a new tab.') }, ic('copy'), 'Copy the address'), h('a.btn.red', { href: to, target: '_blank', rel: 'noopener' }, ic('out'), 'Open the website'))) }
function hero(...say) { const box = h('div.stage'), el = h('section.hero', box, h('div.say', say)); let st = null, dead = false; import('./stage.js').then(m => { if (dead) return; st = m.stage(box, { still: calm() }); if (!st) { box.classList.add('flat'); return } st.strip('demo/strip.jpg'); stageBox = st; el.dispatchEvent(new Event('stage')) }).catch(() => box.classList.add('flat')); return [el, () => { dead = true; st?.stop(); stageBox = null }] }
function home() {
  if (S.job) return running()
  const url = h('input', { type: 'text', inputMode: 'url', id: 'url', value: typed, oninput: e => { typed = e.target.value }, placeholder: phone() ? 'Paste a video link' : 'Paste a YouTube, Twitch or Kick link', 'aria-label': 'Link to a video', autocomplete: 'off', spellcheck: false }), byLink = e => { e.preventDefault(); if (!url.value.trim()) return url.focus(); const L = link(url.value); if (!L || L.error) return toast(L?.error || 'That does not look like a link.', true); if (window.claude) return outside(L); if (!able() && !phone()) return toast('Watching a link needs Chrome or Edge. In this browser, choose a video file instead.', true); take(L) }
  if (waiting()) return back()
  const [el, stop] = hero(h('div', h('h1', 'Paste one long video. Post clips all week.'), h('p', 'Cutloose watches the whole thing, listens to every word and cuts out the best moments, captioned, scored and ready to post.')), h('div.cta', h('form.paste', { onsubmit: byLink }, h('label.vh', { htmlFor: 'url' }, 'Video link'), h('div.pbox', url, phone() && navigator.clipboard?.readText && h('button.btn.sm', { type: 'button', onclick: async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (!t) return toast('Nothing is copied yet. In YouTube tap Share, then Copy link.', true); url.value = typed = t; byLink({ preventDefault() { } }) } catch { url.focus() } } }, 'Paste')), h('button.btn.red.big', { type: 'submit' }, 'Get clips')), h('button.btn.big.file', { onclick: choose }, ic('film'), 'Choose a video file')))
  const L = videos(), rows = h('div.rows', L.map(v => { const c = clips().filter(q => q.pid === v.id).sort((a, b) => b.score - a.score); return h('div.row', h('img', { src: c[0]?.thumb || 'demo/strip.jpg', alt: '' }), h('div.grow', h('strong', v.title), h('small', v.id === 'sample' ? 'Sample video, already clipped so you can try everything. ' : '', `${clock(v.dur)} long, ${many(c.length, 'clip')}${c.length ? ', best score ' + c[0].score : ''}`)), h('a.btn.sm', { href: '#clips', onclick: () => { pick = v.id } }, 'Open'), h('button.btn.sm.ico', { 'aria-label': 'Delete ' + v.title, onclick: () => removeVideo(v) }, ic('bin'))) }))
  main.replaceChildren(el, h('section.band', h('div.bar', h('h2', 'Your videos')), L.length ? rows : h('p', 'Nothing here yet. Choose a video to begin.')), !window.claude && able() && h('section.band.tip', h('div', h('h2', 'Clip straight from YouTube'), h('p', 'Drag this button to your bookmarks bar. On any YouTube, Twitch or Kick video, click it and the link lands here.')), h('a.btn.red.big', { href: `javascript:void(open(${JSON.stringify(location.href.split('#')[0])}+'#go='+encodeURIComponent(location.href)))`, onclick: e => { e.preventDefault(); toast('Drag it to your bookmarks bar instead of clicking it.') } }, 'Clip this')), !window.claude && phone() === 'iPhone' && h('section.band.tip', h('div', h('h2', 'Send videos here from the YouTube app'), h('p', 'Set this up once and Cutloose appears when you tap Share in YouTube.')), h('button.btn.red.big', { onclick: shortcut }, 'Show me how')))
  if (landed) { const L = link(typed); landed = false; if (L && !L.error && (able() || phone())) setTimeout(() => { if (!document.querySelector('dialog[open]')) take(L) }, 50) }
  return stop
}
// ---------- a link on a phone: phones do not let a page watch a video, so the phone's own screen recorder does
const WAIT = 'wait', waiting = () => { try { return JSON.parse(localGet(WAIT) || 'null') } catch { return null } }
const take = L => able() ? setup(L) : guide(L)
const STEP = () => phone() === 'iPhone' ? ['Let any ads finish, turn your phone sideways and make the video full screen. Pause it where you want to begin.', 'Swipe down from the top right corner and tap the record button, a dot inside a circle. Close that screen and press play.', 'When you have enough, tap the red mark at the top of the screen and stop the recording. It saves to Photos.'] : ['Let any ads finish, turn your phone sideways and make the video full screen. Pause it where you want to begin.', 'Swipe down twice from the top and tap Screen record. Choose to record the device sound, then press play.', 'When you have enough, swipe down and stop the recording.']
function guide(L, w = {}) {
  const w0 = { L, own: false, title: '', who: '', ...w }, name = h('strong', w0.title || L.on + ' video'), at = L.url + (L.from && L.on === 'YouTube' ? `&t=${L.from}s` : '')
  if (!w0.title) about(L).then(q => { if (!q) return; w0.title = q.title; w0.who = q.who; name.textContent = q.title; if (waiting()?.L.url === L.url) localSet(WAIT, JSON.stringify(w0)) })
  const go = h('a.btn.red.big', { href: at, target: '_blank', rel: 'noopener', 'aria-disabled': String(!w0.own), onclick: e => { if (!w0.own) { e.preventDefault(); return toast('First turn on the switch that says you are allowed to clip this video.', true) } localSet(WAIT, JSON.stringify(w0)); typed = ''; setTimeout(() => { d.close(); route() }, 400) } }, ic('out'), `Open in ${L.on}`)
  const d = sheet('Record it, then come back', h('p', name), h('p', `Phones do not let a website watch a video, so your screen recorder does it. Cutloose cuts away everything around the video.`), h('ol.how', STEP().map(s => h('li', s)), h('li', 'Come back to this page and tap “Choose the recording”.')),
    phone() === 'iPhone' && h('details', h('summary', 'I do not see a record button'), h('p', 'Swipe down from the top right corner, tap the plus at the top left, then Add a Control. Search for Screen Recording and add it. You only do this once.')),
    h('small', 'A 10 minute part takes 10 minutes to record. Turn on Do Not Disturb so messages do not show up in it. If this is your own video, skip all this and choose the original file.'), sw('I made this video, or its creator allows clips', w0.own, v => { w0.own = v; go.setAttribute('aria-disabled', String(!v)) }, 'Many streamers allow it. Posting without permission can get your account a copyright strike.'), go)
}
function back() {
  const w = waiting(), [el, stop] = hero(h('div', h('h1', 'Got your recording?'), h('p', `Pick it from Photos and Cutloose will clip “${w.title || w.L.on + ' video'}”. Your phone may take a moment to get a long one ready.`)), h('div.cta.wait', h('button.btn.red.big', { onclick: () => askFile(f => setup(f, w)) }, ic('film'), 'Choose the recording'), h('button.btn.big', { onclick: () => guide(w.L, w) }, 'Show the steps'), h('button.btn.big', { onclick: () => { localSet(WAIT, ''); route() } }, 'Use another video')))
  main.replaceChildren(el); return stop
}
function shortcut() {
  const to = (window.claude ? WEB : location.href.split('#')[0]) + '#go='
  sheet('Add Cutloose to the Share button', h('ol.how', h('li', 'Open the Shortcuts app, tap the plus, then Add Action. Search for “Open URLs” and tap it.'), h('li', 'Tap the button below, then paste into the URL box of that action.'), h('li', 'Straight after the last character, insert “Shortcut Input” from the bar above the keyboard.'), h('li', 'Tap the i at the bottom, turn on Show in Share Sheet, and name it Cutloose.')), h('p', 'From then on, in YouTube tap Share, then More, then Cutloose.'), h('button.btn.red.big', { onclick: () => copy(to, 'Copied. Paste it into the shortcut.') }, ic('copy'), 'Copy the address'))
}
function removeVideo(v) { const n = clips().filter(c => c.pid === v.id); const d = sheet('Delete this video?', h('p', `This removes “${v.title}” and ${many(n.length, 'clip')} from this page. Files you already downloaded are not touched.`), h('div.bar', h('button.btn', { onclick: () => d.close() }, 'Keep it'), h('button.btn.red', { onclick: () => { for (const c of n) { put({ ...c }); drop(c.id) } put({ ...v }); drop(v.id); for (const p of list('post')) if (n.some(c => c.id === p.clip)) drop(p.id); S.media.delete(v.id); d.close(); route() } }, 'Delete video and clips'))) }
const inp = $('#file'); let onFile = null
export const askFile = f => { onFile = f; inp.value = ''; inp.click() }; inp.onchange = () => { const f = inp.files[0]; if (f) onFile?.(f) }
const choose = () => askFile(f => setup(f))
const LEN = { '15-35': 'Short, 15 to 35 seconds', '15-60': 'Up to 1 minute', '30-90': '30 to 90 seconds', '60-180': '1 to 3 minutes' }, LANG = { english: 'English', spanish: 'Spanish', french: 'French', german: 'German', portuguese: 'Portuguese', italian: 'Italian', dutch: 'Dutch', polish: 'Polish', turkish: 'Turkish', russian: 'Russian', hindi: 'Hindi', japanese: 'Japanese', korean: 'Korean', chinese: 'Chinese', arabic: 'Arabic' }
function setup(from, w) {
  const L = from instanceof Blob ? null : from, file = L ? null : from
  if (S.job) return toast('One video is already being worked on. Let it finish or stop it first.', true)
  const p = { len: '15-60', lang: 'english', min: 45, most: 40, style: 'pop', handle: '', ai: true, auto: false, tease: false, sfx: false, ...JSON.parse(localGet('prefs2') || '{}') }; let own = !!w?.own, rec = !!w || looksRecorded(file?.name)
  const go = h('button.btn.red.big', { type: 'button', disabled: !own, onclick: () => { if (L && a0) { const f = a0.value.trim() ? secs(a0.value) : 0, t = z0.value.trim() ? secs(z0.value) : 0; if (Number.isNaN(f) || Number.isNaN(t)) return toast('Write the times like 12:30 or 1:05:00.', true); if (t && t - f < 10) return toast('The part to watch has to be at least 10 seconds long.', true); L.from = f; L.to = t } const [lo, hi] = p.len.split('-').map(Number); localSet('prefs2', JSON.stringify(p)); d.close(); const o = { rec: !L && rec, title: title.value.trim() || 'Untitled video', lo, hi, min: p.min, most: p.most, lang: p.lang, style: p.style, handle: p.handle.trim().slice(0, 40), ai: p.ai, tease: p.tease, sfx: p.sfx, auto: !!(p.auto && site.accounts.length), credit: credit.value.trim().slice(0, 60) }; if (w) localSet(WAIT, ''); L ? fromLink(L, o) : begin({ id: crypto.randomUUID(), file, tries: 0, have: {}, o }) } }, L ? 'Watch it and find the clips' : 'Find the clips')
  const title = h('input', { type: 'text', id: 'ttl', value: w?.title || (L ? '' : file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 90)), placeholder: L ? 'What is it called?' : '', maxLength: 90 }), credit = h('input', { type: 'text', id: 'crd', value: w?.who || '', placeholder: '@streamer (optional)', maxLength: 60 }), sel = (id, o, k) => h('select', { id, onchange: e => { p[k] = e.target.value } }, Object.entries(o).map(([v, n]) => h('option', { value: v, selected: String(p[k]) === v }, n)))
  const tm = (id, v, ph) => h('input', { type: 'text', id, value: v, placeholder: ph, autocomplete: 'off' }), a0 = L?.on === 'YouTube' && tm('frm', L.from ? clock(L.from) : '', '0:00'), z0 = a0 && tm('til', '', 'The end')
  if (L) about(L).then(q => { if (!q) return; if (!title.value) title.value = q.title; if (!credit.value) credit.value = q.who })
  const d = sheet('Before it starts', h('div.f', h('label', { htmlFor: 'ttl' }, 'Name of the video'), title),
    h('div.duo', h('div.f', h('label', { htmlFor: 'len' }, 'Clip length'), sel('len', LEN, 'len')), h('div.f', h('label', { htmlFor: 'lang' }, 'Language spoken'), sel('lang', LANG, 'lang')), h('div.f', h('label', { htmlFor: 'sty' }, 'Caption style'), sel('sty', Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.name])), 'style')), h('div.f', h('label', { htmlFor: 'hnd' }, 'Your handle on the clips'), h('input', { type: 'text', id: 'hnd', value: p.handle, placeholder: '@yourname (optional)', oninput: e => { p.handle = e.target.value } })), h('div.f', h('label', { htmlFor: 'crd' }, 'Credit the creator in the post'), credit)),
    a0 && h('div.duo', h('div.f', h('label', { htmlFor: 'frm' }, 'Start watching at'), a0), h('div.f', h('label', { htmlFor: 'til' }, 'Stop at'), z0)),
    h('div.duo', range('Lowest score to keep', p.min, 0, 90, 5, v => v ? v + ' of 100' : 'Keep all', v => { p.min = v }), range('Most clips to make', p.most, 1, 80, 1, String, v => { p.most = v })),
    h('div.duo', sw('Open with the best second', p.tease, v => { p.tease = v }, 'A flash of the payoff first, then the clip from the start.'), sw('Sound effects', p.sfx, v => { p.sfx = v }, 'A soft hit on big moments.')),
    askClaude() && sw(`Let ${claude ? 'Claude' : 'the AI'} pick and title the clips`, p.ai, v => { p.ai = v }, claude ? 'Sends the transcript, not the video, to Claude on your own account.' : 'Sends the transcript, not the video, to the free model on your own server.'),
    site.accounts.length > 0 && sw('Post them for me when they are done', p.auto, v => { p.auto = v }, 'Schedules the clips on your connected accounts at the best times.'),
    !L && sw('This is a screen recording', rec, v => { rec = v }, 'Finds the video inside it and cuts away the buttons, comments and bars.'),
    L && h('small', 'The video plays here at normal speed while Cutloose watches, so a 30 minute video takes 30 minutes. In the next window choose this tab and leave the sound on. A bigger window gives sharper clips.'),
    h('div', sw('I made this video, or its creator allows clips', own, v => { own = v; go.disabled = !own }, 'Many streamers allow it. Posting without permission can get your account a copyright strike.')), go)
}
export const localGet = k => { try { return localStorage.getItem('zac-' + k) } catch { return null } }, localSet = (k, v) => { try { localStorage.setItem('zac-' + k, v) } catch { } }

async function fromLink(L, o) {
  try { const file = await watch(L, o); if (!file) return; typed = ''; toast('Watched it all. Now finding the clips.'); await begin({ id: crypto.randomUUID(), file, tries: 0, have: {}, o }); tidy() } catch (e) {
    if (e.tab) { const d = sheet('Play it in its own tab', h('p', e.message + ' Cutloose can still watch it in a separate tab.'), h('p', 'Open the video, come back here, press the red button and choose the tab with the video. Leave the sound on.'), h('div.bar', h('a.btn', { href: L.url, target: '_blank', rel: 'noopener' }, ic('out'), 'Open the video'), h('button.btn.red', { onclick: () => { d.close(); fromLink({ ...L, tab: true }, o) } }, 'Watch that tab'))) } else toast(e.message, true) }
}

// ---------- working on a video
const STEPS = [['look', 'Watch', .16], ['sound', 'Listen', .06], ['words', 'Transcribe', .5], ['pick', 'Pick', .12], ['frame', 'Frame', .14]]
async function begin(job, quiet) {
  S.job = job; job.ctl = new AbortController(); job.step = 'open'; job.p = {}; job.t0 = performance.now(); job.label = 'Opening the video'
  job.tries++; await kv.set(PENDING, { id: job.id, file: job.file, tries: job.tries, have: job.have, o: job.o }); if (location.hash && location.hash !== '#home') location.hash = '#home'; else route()
  const lock = await navigator.wakeLock?.request('screen').catch(() => null), up = () => job.paint?.()
  try {
    const { run } = await import('./engine.js'), r = await run(job.file, { ...job.o, have: job.have, ask: job.o.ai ? askClaude() : null, who: aiName() }, (step, p, label, x) => {
      job.step = step; job.p[step] = p; if (label) job.label = label; if (step === 'model') { job.label = label; job.load = p } if (x?.thumb) stageBox?.frame(x.thumb, p)
      if (x?.said) { if (x.key) { job.have[x.key] = x.said; kv.set(PENDING, { id: job.id, file: job.file, tries: job.tries, have: job.have, o: job.o }) } job.said?.(x.said) } if (x?.clip) stageBox?.pop(); up() }, job.ctl.signal)
    if (!r.clips.length) throw new Error(`Nothing scored ${job.o.min} or more. Try again with a lower score or a different length.`)
    const v = { id: job.id, type: 'video', title: job.o.title, made: Date.now(), dur: r.P.dur, w: r.P.w, h: r.P.h, kind: r.P.kind, cam: r.P.cam, by: r.by, box: r.P.box, credit: job.o.credit || '' }
    S.media.set(v.id, Promise.resolve({ file: job.file, url: URL.createObjectURL(job.file), media: r.media })); await kv.set('proj:' + v.id, r.P); const kept = await kv.set('file:' + v.id, job.file)
    for (const c of r.clips) { c.type = 'clip'; c.pid = v.id; c.rev = 0; c.made = v.made; c.thumb = await thumb(r.media, c).catch(() => ''); put(c) } put(v)
    S.job = null; await kv.del(PENDING); pick = v.id; toast(`${many(r.clips.length, 'clip')} found in ${clock((performance.now() - job.t0) / 1000)}`); if (r.note) toast(r.note, true); if (!kept) toast('This browser could not keep a copy of the video, so download your clips before closing the page.', true); location.hash = '#clips'; if (job.o.auto) send(clips().filter(c => c.pid === v.id), { auto: true })
  } catch (e) { S.job = null; await kv.del(PENDING); if (!job.ctl.signal.aborted) { console.error(e); toast(e.message || 'Something went wrong with that video.', true) } route() } finally { lock?.release().catch(() => { }) }
}
function running() {
  const j = S.job, pc = h('span.pc', '0%'), what = h('span.what', ''), eta = h('small'), said = h('div.said', { 'aria-hidden': 'true' }), li = STEPS.map(([, n]) => h('li', h('i'), h('span', n))), box = h('div.stage')
  let st = null, dead = false; import('./stage.js').then(m => { if (dead) return; st = m.stage(box, { still: calm() }); if (!st) return box.classList.add('flat'); st.strip('demo/strip.jpg'); st.run(); stageBox = st }).catch(() => box.classList.add('flat'))
  j.said = w => { for (const q of w) said.append(h('span', q.w)); while (said.childElementCount > 60) said.firstChild.remove() }; for (const k of Object.keys(j.have).sort((a, b) => a - b).slice(-2)) j.said(j.have[k])
  j.paint = () => { let t = .02; const at = STEPS.findIndex(s => s[0] === j.step); STEPS.forEach(([k, , w], i) => { const p = i < at ? 1 : j.p[k] || 0; t += p * w; li[i].style.setProperty('--p', p * 100); li[i].className = i === at ? 'on' : i < at ? 'ok' : '' }); j.max = Math.max(j.max || 0, Math.min(.99, t)); pc.textContent = Math.round(j.max * 100) + '%'; what.textContent = j.step === 'model' || (j.step === 'words' && (j.load || 0) < 1 && !j.p.words) ? `Loading the speech model, ${Math.round((j.load || 0) * 100)}%` : j.label; const s = (performance.now() - j.t0) / 1000, left = j.p.words > .08 && j.step === 'words' ? (s - (j.w0 ??= s)) / Math.max(.01, j.p.words - (j.p0 ??= j.p.words)) * (1 - j.p.words) : 0; eta.textContent = left > 5 && isFinite(left) && j.p.words - j.p0 > .05 ? `About ${left < 90 ? Math.round(left / 5) * 5 + ' seconds' : Math.round(left / 60) + ' minutes'} of transcribing left` : 'Keep this tab open while it works' }
  main.replaceChildren(h('section.hero', box, h('div.live', h('div.big', pc, h('div', what, h('div', eta))), h('ol.steps', li), said, h('div', h('button.btn.sm', { onclick: () => { j.ctl.abort() } }, 'Stop'))))); j.paint()
  return () => { dead = true; st?.stop(); stageBox = null; j.paint = j.said = null }
}

// ---------- the shelf of clips
let pick = '', sort = 'score'
function shelf() {
  const V = videos(), all = clips(); if (pick && !V.some(v => v.id === pick)) pick = ''
  const show = all.filter(c => !pick || c.pid === pick).sort((a, b) => sort === 'score' ? b.score - a.score : sort === 'new' ? b.made - a.made || b.score - a.score : a.s - b.s)
  if (!all.length) { main.replaceChildren(h('section.band', h('div.empty', h('h2', 'No clips yet'), h('p', 'Choose a long video and the best moments will show up here.'), h('button.btn.red', { onclick: choose }, ic('film'), 'Choose a video')))); return }
  let live = null; const player = h('canvas', { width: 540, height: 960 }), offs = [], hush = () => { if (!live) return; live.pic.classList.remove('play'); live.p?.end(); live = null; player.remove() }
  const preview = async (c, pic) => { if (live?.pic === pic) return; hush(); const me = live = { pic, p: null }, src = await source(c.pid); if (live !== me || !src) return; const p = me.p = new Player(player, { muted: true }); p.set(c); try { await p.load(src.url); if (live !== me) return p.end(); pic.append(player); p.seek(0); pic.classList.add('play'); p.play() } catch { hush() } }
  const cards = show.map((c, i) => { const ring = h('span.ring', { hidden: true }, h('i'), h('b')), pic = h('button.pic', { 'aria-label': 'Edit ' + c.title, onclick: () => { hush(); morph(pic, () => { go('clip-' + c.id) }) }, onpointerenter: e => { if (e.pointerType === 'mouse') preview(c, pic) }, onpointerleave: hush, onfocus: () => { if (pic.matches(':focus-visible')) preview(c, pic) }, onblur: hush }, c.thumb && h('img', { src: c.thumb, alt: '', loading: 'lazy' }), seal(c.score), h('span.tag.t', clock(plan(c).dur)), h('span.tag.k', KINDS[c.kind]), ring)
    const btn = h('button.btn.sm.red', { onclick: () => { const q = S.queue.find(q => q.id === c.id); q ? q.ctl.abort() : download(c) } }), paint = () => { const q = S.queue.find(q => q.id === c.id), k = q ? 'q' + (q === S.queue[0]) : '-'; ring.hidden = !q; if (q) { ring.style.setProperty('--p', q.p * 100); ring.lastChild.textContent = q === S.queue[0] ? Math.round(q.p * 100) + '%' : 'Next' } if (btn.dataset.k !== k) { btn.dataset.k = k; btn.replaceChildren(ic(q ? 'x' : 'down'), h('span.lbl', q ? 'Stop' : 'Download')); btn.setAttribute('aria-label', (q ? 'Stop making ' : 'Download ') + c.title) } }; paint(); document.addEventListener('making', paint); offs.push(() => document.removeEventListener('making', paint))
    return h('article.card', { style: { '--i': Math.min(i, 12) } }, pic, h('h3', c.title), h('div.acts', btn, h('a.btn.sm.ico', { href: '#clip-' + c.id, 'aria-label': 'Edit ' + c.title }, ic('edit')))) })
  const best = Math.max(...show.map(c => c.score))
  main.replaceChildren(h('section.band', h('div.bar', h('div', h('h1', many(show.length, 'clip')), h('small', V.some(v => v.id === 'sample') && show.some(isSample) ? 'The pancake clips are samples from an original film made for this page. ' : '', `Best score ${best}`)), h('button.btn', { onclick: () => find(pick) }, ic('find'), 'Find a moment'), h('button.btn', { onclick: () => downloadAll(show) }, ic('down'), 'Download all'), site.on && h('button.btn', { onclick: () => send(show) }, ic('cal'), 'Post these'), h('button.btn.red', { onclick: choose }, ic('film'), 'New video')),
    h('div.bar', V.length > 1 ? chips('Video', { '': 'All videos', ...Object.fromEntries(V.map(v => [v.id, v.title.slice(0, 28)])) }, pick, k => { pick = k; route() }) : h('span'), show.length > 1 && chips('Sort', { score: 'Best score', time: 'Order in video', new: 'Newest' }, sort, k => { sort = k; route() })), h('div.shelf' + (show.length < 5 ? '.few' : ''), cards, h('button.more', { onclick: choose, style: { '--i': cards.length } }, ic('film'), h('strong', 'Clip another video'), h('small', 'Or drop a file anywhere on this page')))))
  return () => { hush(); offs.forEach(f => f()) }
}

function locked() {
  if (!site.ready && code) return claim()
  const pw = h('input', { type: 'password', id: 'pw', autocomplete: 'current-password', 'aria-label': 'Password', placeholder: 'Your password' }), b = h('button.btn.red.big', { type: 'submit' }, 'Open Cutloose')
  const [el, stop] = hero(h('div', h('h1', 'Your clip studio is locked'), h('p', site.ready ? 'Type your password to get in.' : 'This site is not set up yet. Open the setup link you were given.')), h('div.cta', site.ready && h('form.paste', { onsubmit: async e => { e.preventDefault(); b.disabled = true; try { await api('POST', 'login', { password: pw.value }); await hello(); route(); resume() } catch (x) { toast(x.message, true); b.disabled = false; pw.select() } } }, pw, b))); main.replaceChildren(el); return stop
}
function claim() {
  const pw = h('input', { type: 'password', id: 'pw', autocomplete: 'new-password', 'aria-label': 'New password', placeholder: 'At least 10 characters' }), b = h('button.btn.red.big', { type: 'submit' }, 'Save and open')
  const [el, stop] = hero(h('div', h('h1', 'Choose your password'), h('p', 'This studio is only for you. Pick a password you will remember. It opens the site on any device.')), h('div.cta', h('form.paste', { onsubmit: async e => { e.preventDefault(); if (pw.value.length < 10) return toast('Use at least 10 characters.', true); b.disabled = true; try { await api('POST', 'claim', { code, password: pw.value }); code = ''; await hello(); route(); resume(); toast('You are in. Next, connect your accounts.') } catch (x) { toast(x.message, true); b.disabled = false; if (x.status === 409) { await hello(); route() } } } }, pw, b))); main.replaceChildren(el); return stop
}
document.addEventListener('locked', () => { if (!S.job) route() })

// ---------- moving between screens
export const go = r => { history.pushState(null, '', '#' + r); route() }
let code = ''
export function route() {
  if (location.hash.startsWith('#setup=')) { code = location.hash.slice(7); history.replaceState(null, '', '#home') }
  if (location.hash.startsWith('#go=')) { try { typed = decodeURIComponent(location.hash.slice(4)).slice(0, 500); landed = true } catch { } history.replaceState(null, '', '#home') }
  const r = location.hash.slice(1) || 'home', name = r.startsWith('clip-') ? 'clip' : ['clips', 'planner'].includes(r) ? r : r.split('?')[0] === 'accounts' ? 'accounts' : 'home', same = view === r; view = r; leave?.(); leave = null; if (site.on && !site.in) { document.documentElement.dataset.view = 'home'; leave = locked(); return }
  document.documentElement.dataset.view = name === 'home' && S.job ? 'run' : name; const tab = name === 'clip' ? 'clips' : name
  for (const a of document.querySelectorAll('nav a')) a.getAttribute('href') === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')
  puck(); badges(); const c = name === 'clip' && clip(r.slice(5)); leave = (name === 'home' ? home() : name === 'planner' ? planner(main) : name === 'accounts' ? accountsPage(main) : c ? edit(main, c) : shelf()) || null; if (!same) scrollTo(0, 0)
}
const puck = () => { const a = $('nav a[aria-current]'), p = $('#puck'); if (a) { p.style.width = a.offsetWidth + 'px'; p.style.transform = `translateX(${a.offsetLeft}px)` } }
export function badges() { const n = clips().length, m = list('post').filter(p => p.state === 'planned').length + site.posts.filter(p => p.state === 'queued').length, a = $('#n-clips'), b = $('#n-plan'); a.textContent = n; a.hidden = !n; b.textContent = m; b.hidden = !m; puck() }
addEventListener('hashchange', route); addEventListener('popstate', () => { if (view !== (location.hash.slice(1) || 'home')) route() }); addEventListener('resize', puck); document.fonts.ready.then(puck)
let over = 0; const film = e => [...(e.dataTransfer?.types || [])].includes('Files')
addEventListener('dragenter', e => { if (film(e)) { over++; $('#drop').classList.add('on') } }); addEventListener('dragleave', e => { if (film(e) && --over <= 0) { over = 0; $('#drop').classList.remove('on') } }); addEventListener('dragover', e => { if (film(e)) e.preventDefault() })
addEventListener('drop', e => { if (!film(e)) return; e.preventDefault(); over = 0; $('#drop').classList.remove('on'); const f = e.dataTransfer.files[0]; if (!f) return; if (!/^video\//.test(f.type) && !/\.(mkv|mov|mp4|webm|m4v|ts)$/i.test(f.name)) return toast('That is not a video file.', true); setup(f) })
addEventListener('beforeunload', e => { if (S.job || S.queue.length || S.sending) e.preventDefault() })
heard.add(() => { badges(); if (view === 'clips' || view === 'planner' || (view === 'home' && !S.job)) if (!document.querySelector('dialog[open]')) route() })

const boot = async () => {
  const faces = Promise.all(['800 60px Poppins', '60px Anton', '60px Bangers', '60px "Archivo Black"', '600 60px "Instrument Sans"', '800 60px Anybody'].map(f => document.fonts.load(f).catch(() => { })))
  const [d] = await Promise.all([Promise.race([faces, new Promise(r => setTimeout(r, 2500))]).then(() => fetch('demo/sample.json')).then(r => r.json()).catch(() => null), start(), hello()]); S.sample = d; route(); if (cloud.note) toast(cloud.note, true)
  if (!site.on || site.in) resume(); setInterval(async () => { if (!site.in || document.hidden) return; try { if (await syncPosts()) { badges(); if (view === 'planner' && !document.querySelector('dialog[open]')) route() } } catch { } }, 30000)
}
async function resume() {
  const j = await kv.get(PENDING); if (j && !S.job) { if (j.tries >= 4) { await kv.del(PENDING); toast(`“${j.o.title}” stopped the page several times, so it was set aside. A shorter file may work.`, true) } else { toast(`Picking up “${j.o.title}” where it stopped`); begin(j) } return }
  const r = !S.job && await rescue(); if (r) { const d = sheet('A recording was cut short', h('p', `Cutloose was watching “${r.o.title}” when the page closed. The part it saw is safe.`), h('div.bar', h('button.btn', { onclick: () => { tidy(r); d.close() } }, 'Throw it away'), h('button.btn.red', { onclick: async () => { d.close(); await begin({ id: crypto.randomUUID(), file: r.file, tries: 0, have: {}, o: r.o }); tidy(r) } }, 'Make clips from it'))) }
}
boot()
