// Talks to your own Cutloose server. On a page without one, site.on stays false and those features say so.
export const site = { on: false, in: false, ai: false, accounts: [], apps: {}, posts: [], at: 0 }
export async function api(method, path, body) {
  const raw = body instanceof Blob; let r; try { r = await fetch('/api/' + path, { method, credentials: 'same-origin', headers: body && !raw ? { 'content-type': 'application/json' } : {}, body: raw ? body : body && JSON.stringify(body) }) } catch { throw new Error('Your Cutloose server could not be reached. Check your connection.') }
  const d = await r.json().catch(() => ({})); if (r.status === 401 && path !== 'login' && path !== 'claim') { site.in = false; document.dispatchEvent(new Event('locked')) } if (!r.ok) throw Object.assign(new Error(d.error || 'The server did not answer properly.'), { status: r.status }); return d
}
export async function hello() { if (window.claude) return; try { const r = await fetch('/api/me'); const d = r.ok && /json/.test(r.headers.get('content-type') || '') ? await r.json() : null; if (d?.site) Object.assign(site, { on: true, in: d.in, ai: d.ai, ready: d.ready }) } catch { } if (site.in) await Promise.all([accounts(), posts()]).catch(() => { }) }
export async function accounts() { const d = await api('GET', 'accounts'); site.accounts = d.accounts; site.apps = d.apps }
export async function posts() { const d = await api('GET', 'posts'), was = JSON.stringify(site.posts); site.posts = d.posts; return JSON.stringify(d.posts) !== was }
// The free writing model on the server, used like Claude: a prompt goes in, a parsed JSON object comes out.
export async function ask(prompt, signal) { signal?.throwIfAborted(); const { text } = await api('POST', 'ai', { prompt }); signal?.throwIfAborted(); const a = text.indexOf('{'), b = text.lastIndexOf('}'); return JSON.parse(text.slice(a, b + 1)) }
const PART = 12 * 1024 * 1024
export async function upload(blob, onProgress) {
  const id = crypto.randomUUID(); for (let i = 0, k = 0; i < blob.size; i += PART, k++) { for (let n = 0; ; n++) try { await api('PUT', `media/${id}/${k}`, blob.slice(i, i + PART)); break } catch (e) { if (n >= 3 || (e.status >= 400 && e.status < 500)) throw e; await new Promise(r => setTimeout(r, 1500 * 2 ** n)) } onProgress?.(Math.min(1, (i + PART) / blob.size)) }
  await api('POST', 'media/' + id, { size: blob.size }); return id
}
