// Keeps work between visits: on this device first, then in the person's own private space on the page.
const open = new Promise((y, n) => { try { const r = indexedDB.open('zac-clip', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error) } catch (e) { n(e) } }); open.catch(() => { })
const tx = async (mode, f) => { const d = await open; return new Promise((y, n) => { const t = d.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => y(r?.result); t.onabort = t.onerror = () => n(t.error || new Error('Storage is full')) }) }
export const kv = { get: k => tx('readonly', s => s.get(k)).catch(() => undefined), set: (k, v) => tx('readwrite', s => s.put(v, k)).then(() => true, () => false), del: k => tx('readwrite', s => s.delete(k)).catch(() => { }) }

export const items = new Map(), heard = new Set()          // every video, clip and planned post, by id
export const list = t => [...items.values()].filter(x => x.type === t && !x.gone)
let col = null, timer; const dirty = new Set(), busy = new Set()
const tell = () => heard.forEach(f => f())
export const cloud = { on: false, note: '' }
export async function start() {
  for (const x of (await kv.get('items')) || []) items.set(x.id, x)
  use('db').then(async db => { const user = await use('user'), id = await user?.id(); if (!db || !id) return; col = db.collection('data/users/' + id)
    col.onSnapshot(q => { let ch = false; for (const d of q.docs) { const v = d.data(), m = items.get(v.id); if (!m || (v.at || 0) > (m.at || 0)) { items.set(v.id, structuredClone(v)); ch = true } }
      if (!q.metadata.fromCache && !cloud.on) { cloud.on = true; const have = new Map(q.docs.map(d => [d.id, d.data().at || 0])); for (const x of items.values()) if ((x.at || 0) > (have.get(x.id) || 0)) dirty.add(x.id); flush() }
      if (ch) { local(); tell() } }, e => { cloud.on = false; col = null }) }).catch(() => { })
}
export const use = async n => { try { return await window.claude?.use(n) ?? null } catch { return null } }
let lt; const local = () => { clearTimeout(lt); lt = setTimeout(() => kv.set('items', [...items.values()]), 150) }
export function put(x) { x.at = Date.now(); items.set(x.id, x); dirty.add(x.id); local(); clearTimeout(timer); timer = setTimeout(flush, 1200); return x }
export function drop(id) { const x = items.get(id); if (!x) return; put({ id, type: x.type, gone: true }); kv.del('out:' + id); kv.del('file:' + id); kv.del('proj:' + id) }
async function flush() {
  if (!col || !cloud.on) return
  for (const id of [...dirty]) { if (busy.has(id)) continue; dirty.delete(id); busy.add(id); const at = items.get(id).at
    try { await col.doc(id).set(JSON.parse(JSON.stringify(items.get(id)))); cloud.note = '' } catch (e) { if (e?.code === 'unavailable') { dirty.add(id); clearTimeout(timer); timer = setTimeout(flush, 6000) } else if (e?.code === 'quota_exceeded') cloud.note = 'Your online space is full, so new changes stay on this device. Delete old clips to free some.'; else if (e?.code === 'revoked' || e?.code === 'not_granted') { col = null; return } } finally { busy.delete(id) }
    if (items.get(id)?.at !== at) { dirty.add(id); clearTimeout(timer); timer = setTimeout(flush, 800) } }
}
addEventListener('pagehide', () => { kv.set('items', [...items.values()]) })

// Files go out through the viewer's own save window.
export async function save(filename, data) {
  const d = await use('downloads')
  if (d) { try { await d.save({ filename, data }); return 'saved' } catch (e) { return e?.code === 'declined' ? 'declined' : e?.code === 'host_unavailable' ? 'This app cannot save files. Open the page in a browser to download.' : e?.code === 'rate_limited' ? 'A save window is already open. Finish that one first.' : 'The file could not be saved here. Try again in a browser.' } }
  if (window.claude) return 'Downloads are not available in this view. Sign in to Claude and open the page there.'
  const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return 'saved'
}
// A plain zip, stored without compression, because video does not shrink.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n })
export async function zip(files) {
  const out = [], dir = []; let at = 0, size = 0
  for (const [name, blob] of files) { const b = new Uint8Array(await blob.arrayBuffer()), n = new TextEncoder().encode(name); let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); c = ~c >>> 0
    const h = [20, 0x800, 0, 0, 0x5c21], H = new DataView(new ArrayBuffer(30)); H.setUint32(0, 0x04034b50, true); h.forEach((v, i) => H.setUint16(4 + i * 2, v, true)); H.setUint32(14, c, true); H.setUint32(18, b.length, true); H.setUint32(22, b.length, true); H.setUint16(26, n.length, true); out.push(H, n, blob)
    const D = new DataView(new ArrayBuffer(46)); D.setUint32(0, 0x02014b50, true); D.setUint16(4, 20, true); h.forEach((v, i) => D.setUint16(6 + i * 2, v, true)); D.setUint32(16, c, true); D.setUint32(20, b.length, true); D.setUint32(24, b.length, true); D.setUint16(28, n.length, true); D.setUint32(42, at, true); dir.push(D, n); at += 30 + n.length + b.length; size += 46 + n.length }
  const E = new DataView(new ArrayBuffer(22)); E.setUint32(0, 0x06054b50, true); E.setUint16(8, files.length, true); E.setUint16(10, files.length, true); E.setUint32(12, size, true); E.setUint32(16, at, true)
  return new Blob([...out, ...dir, E], { type: 'application/zip' })
}
