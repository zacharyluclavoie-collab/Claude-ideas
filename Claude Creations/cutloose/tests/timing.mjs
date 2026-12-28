import assert from 'node:assert'; import { slots, learned, hours } from '../js/timing.js'
const now = +new Date(2026, 5, 1, 13, 5), H = t => new Date(t).getHours(), D = t => new Date(t).getDate()
let s = slots('tiktok', 7, 2, [], now); assert(s.length === 7 && s.every(t => t > now)); assert.deepEqual([H(s[0]), H(s[1])], [18, 21]); for (let d = 1; d < 9; d++) assert(s.filter(t => D(t) === d).length <= 2)
s = slots('youtube', 3, 1, [{ platform: 'youtube', state: 'queued', at: +new Date(2026, 5, 1, 16) / 1000 }], now); assert(D(s[0]) === 2); assert(slots('instagram', 500, 5, [], now).length <= 250)
const five = slots('tiktok', 5, 5, [], +new Date(2026, 5, 2, 1)); for (let i = 1; i < five.length; i++) assert(five[i] - five[i - 1] >= 72e5)
const P = Array.from({ length: 12 }, (_, i) => ({ platform: 'tiktok', state: 'posted', at: +new Date(2026, 4, 1 + i, i % 2 ? 18 : 11) / 1000, done: +new Date(2026, 4, 1 + i, 20) / 1000, views: i % 2 ? 100 : 9000 })); assert(learned('tiktok', P.slice(0, 5), now) === null); assert(hours('tiktok', P, now)[0][0] === 11); assert(hours('youtube', P, now)[0][0] === 16)
console.log('PASS best times: spacing, daily cap, busy days, learning')
