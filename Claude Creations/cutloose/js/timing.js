// When to post. It starts from the best hour per platform in Buffer's 2026 study of 52 million posts, then leans on your own results.
const START = { tiktok: { 18: 1, 21: .7, 12: .55, 9: .5, 15: .4 }, youtube: { 16: 1, 19: .75, 12: .6, 21: .5, 9: .35 }, instagram: { 9: 1, 18: .75, 12: .65, 21: .5, 15: .4 } }
export const ENOUGH = 8, HOUR = 36e5
export const label = h => new Date(2026, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })
// How much better or worse each hour did than your usual, pulled toward zero while there are only a few posts.
export function learned(platform, posts, now = Date.now()) {
  const P = posts.filter(p => p.platform === platform && p.state === 'posted' && p.views != null && now - p.done * 1000 > 864e5); if (P.length < ENOUGH) return null
  const v = P.map(p => Math.log1p(p.views)), m = v.reduce((a, b) => a + b, 0) / v.length, g = {}; P.forEach((p, i) => { const h = new Date(p.at * 1000).getHours(); (g[h] ??= []).push(v[i] - m) })
  return Object.fromEntries(Object.entries(g).map(([h, a]) => [h, a.reduce((x, y) => x + y, 0) / (a.length + 3)]))
}
export function hours(platform, posts, now) { const L = learned(platform, posts, now), s = { ...START[platform] }; if (L) for (const [h, d] of Object.entries(L)) if (+h >= 7 && +h <= 23) s[h] = (s[h] ?? .3) + d * 1.5; return Object.entries(s).map(([h, w]) => [+h, w]).sort((a, b) => b[1] - a[1]) }
// The next n free slots: at most perDay each day, at least two hours apart.
export function slots(platform, n, perDay, posts, now = Date.now()) {
  const busy = posts.filter(p => p.platform === platform && p.state !== 'failed').map(p => p.at * 1000), H = hours(platform, posts, now), out = []
  for (let d = 0; out.length < n && d < 50; d++) { const day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + d); const end = new Date(day); end.setDate(end.getDate() + 1); let left = perDay - busy.filter(t => t >= +day && t < +end).length; const got = []
    for (const [h] of H) { if (left <= 0) break; const t = new Date(day); t.setHours(h, 0, 0, 0); const x = +t; if (x < now + 6e5 || [...busy, ...got].some(b => Math.abs(b - x) < 2 * HOUR)) continue; got.push(x); left-- } out.push(...got.sort((a, b) => a - b)); busy.push(...got) }
  return out.slice(0, n)
}
