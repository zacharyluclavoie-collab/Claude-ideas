// Posting by hand, made quick: the phone's own share menu, or the caption and the upload page side by side. Also subtitles.
import { h, ic, toast, sheet, copy } from './ui.js'
import { save } from './store.js'
import { S, make, download, fileName } from './app.js'
import { plan } from './look.js'
const TO = { tiktok: ['TikTok', 'https://www.tiktok.com/tiktokstudio/upload'], youtube: ['YouTube Shorts', 'https://studio.youtube.com/'], instagram: ['Instagram Reels', 'https://www.instagram.com/'] }
export const caption = (c, n) => [n === 'youtube' ? c.title : '', c.copy[n], c.copy.tags.map(t => '#' + t).join(' ')].filter(Boolean).join('\n\n')
export function share(c) {
  const box = h('div.f'), d = sheet('Share this clip', box, Object.entries(TO).map(([n, [name, url]]) => h('div.row.to', h('strong.grow', name), h('button.btn.sm', { onclick: () => copy(caption(c, n), name + ' caption copied') }, ic('copy'), 'Copy caption'), h('a.btn.sm', { href: url, target: '_blank', rel: 'noopener' }, ic('out'), 'Open upload page')))), test = new File([new Uint8Array(1)], 'a.mp4', { type: 'video/mp4' }); let can = false; try { can = !!navigator.canShare?.({ files: [test] }) } catch { }
  const get = h('button.btn', { onclick: () => download(c) }, ic('down'), 'Get the video'); if (!can) { box.append(h('p', 'Get the video, copy the caption, then drop both on the upload page.'), h('div', get)); return }
  const b = h('button.btn.red.big', { disabled: true }, 'Making the video, 0%'), paint = () => { const q = S.queue.find(q => q.id === c.id); if (q && b.disabled) b.textContent = `Making the video, ${Math.round(q.p * 100)}%` }; box.append(h('p', 'Pick TikTok, Instagram or YouTube from your device’s share menu. The TikTok caption is copied for you to paste.'), b, h('div', get)); document.addEventListener('making', paint); d.addEventListener('close', () => document.removeEventListener('making', paint))
  make(c).then(blob => { b.disabled = false; b.textContent = 'Share to an app'; b.onclick = async () => { navigator.clipboard?.writeText(caption(c, 'tiktok')).catch(() => { }); try { await navigator.share({ files: [new File([blob], fileName(c), { type: 'video/mp4' })], title: c.title }); d.close() } catch (e) { if (e.name !== 'AbortError') toast('Sharing did not open here. Use “Get the video” instead.', true) } } }, e => { b.textContent = 'Could not make the video'; if (e.name !== 'AbortError') toast(e.message, true) })
}
const at = t => { const m = Math.max(0, Math.round(t * 1000)), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(m / 36e5 | 0)}:${p(m / 6e4 % 60 | 0)}:${p(m / 1000 % 60 | 0)},${p(m % 1000, 3)}` }
export const srt = c => { const P = plan(c); return P.lines.map((l, i) => `${i + 1}\n${at(l.a)} --> ${at(Math.min(P.dur, l.b))}\n${l.w.map(w => w.src.w).join(' ')}\n`).join('\n') }
export async function subtitles(c) { const r = await save(fileName(c).replace('.mp4', '.srt'), new Blob([srt(c)], { type: 'text/plain' })); if (r === 'saved') toast('Subtitles saved'); else if (r !== 'declined') toast(r, true) }
