// Search everything that was said, and turn any line into a clip.
import { h, toast, clock, sheet } from './ui.js'
import { put } from './store.js'
import { sentences, join, signals, around, clean } from './brain.js'
import { videos, project, source, thumb, go, localGet } from './app.js'
export async function find(pid) {
  const list = h('div.rows'), say = h('small', 'Loading what was said'), q = h('input', { type: 'search', id: 'fnd', placeholder: 'A word or phrase someone said', 'aria-label': 'Search the words' }), d = sheet('Find a moment', q, say, list), L = []
  for (const v of videos().filter(v => !pid || v.id === pid)) { const P = await project(v.id); if (P?.words?.length) for (const [a, b] of sentences(P.words)) { const t = join(P.words.slice(a, b)); L.push({ v, P, s: P.words[a].s, e: P.words[b - 1].e, t, k: ' ' + t.split(/\s+/).map(clean).join(' ') }) } }
  let busy = false; const make = async (x, b) => { if (busy) return; busy = true; b.disabled = true; b.textContent = 'Making it'
    try { const src = await source(x.v.id); if (!src) throw new Error('The original video is not on this device any more, so a new clip cannot be cut from it.'); const { build, track } = await import('./engine.js'), S = signals(x.P), prefs = JSON.parse(localGet('prefs2') || '{}'), c = build(x.P, around(x.P, S, x.s, x.e, 15, 60), { style: prefs.style, handle: prefs.handle }); await track(src.media, c, x.P); Object.assign(c, { type: 'clip', pid: x.v.id, rev: 0, made: Date.now() }); c.thumb = await thumb(src.media, c).catch(() => ''); put(c); d.close(); go('clip-' + c.id); toast('New clip made. Drag its ends to change where it starts and stops.') } catch (e) { toast(e.message, true); b.disabled = false; b.textContent = 'Make a clip' } busy = false }
  const draw = () => { const w = q.value.split(/\s+/).map(clean).filter(Boolean).join(' '), R = w ? L.filter(x => x.k.includes(' ' + w)) : []; say.textContent = !L.length ? 'No speech has been found in your videos yet.' : !w ? 'Type a word. Every line that has it shows up here.' : R.length ? `${R.length} found` + (R.length > 40 ? ', showing the first 40' : '') : 'Nobody said that. Try another word.'; list.replaceChildren(...R.slice(0, 40).map(x => { const b = h('button.btn.sm.red', { onclick: () => make(x, b) }, 'Make a clip'); return h('div.row', h('div.grow', h('strong', x.t), h('small', `${clock(x.s)} in ${x.v.title}`)), b) })) }
  q.oninput = draw; draw(); q.focus()
}
