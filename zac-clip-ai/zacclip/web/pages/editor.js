import { h, put, api, btn, act, icon, seg, field, toggle, options, chip, postChip, media, mmss, when, toast, debounce, bar, PLAT, confirmBox, big } from "../lib.js";
import { LAYOUTS, layoutIcon, sample } from "../look.js";
import { planPost } from "../post.js";

const NAMES = { hook: "Opening hook", entertainment: "Entertainment", emotion: "Emotional impact", pacing: "Pacing", clarity: "Clear context", retention: "Keeps watching", shareability: "Shareability", visual: "Picture quality" };
const FILL = new Set(["um", "uh", "uhm", "erm", "umm", "uhh", "hmm", "mm", "mhm"]);
const clone = o => JSON.parse(JSON.stringify(o));
const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && o[k] ? deep(o[k], b[k]) : b[k]; return o; };

export default async function (root, ctx) {
  const st = await api("/settings");
  let c = await api("/clips/" + ctx.id), d, base, hist = [], fut = [], view = c.render.file ? "final" : "live", tab = "words", vid, raf;
  const reset = () => { d = { start: c.start, end: c.end, words: clone(c.words), edit: clone(c.edit), sel: clone(c.selected) }; base = JSON.stringify(d); hist = []; fut = []; };
  reset();
  const dirty = () => JSON.stringify(d) !== base, E = () => deep(c.edit_effective, d.edit);
  const phone = h("div", { class: "phone" }), wave = h("div", { class: "wave" }), panel = h("div"), top = h("div", { class: "head" }), under = h("div", { class: "stack tight" }), info = h("p", { class: "small mute", style: { textAlign: "center" } });
  const change = (fn, full = true) => { hist.push(JSON.stringify(d)); if (hist.length > 80) hist.shift(); fut = []; fn(); if (view !== "live") { view = "live"; stage(); } drawTop(); if (full) drawTab(); drawWave(); };
  const setE = (k, v, full) => change(() => { d.edit = deep(d.edit, { [k]: v }); }, full);
  const jump = (from, to) => { if (!from.length) return; to.push(JSON.stringify(d)); d = JSON.parse(from.pop()); drawTop(); drawTab(); drawWave(); };
  const save = render => act(async () => {
    const b = { start: d.start, end: d.end, words: d.words, render, edit: d.edit };
    const sel = Object.fromEntries(Object.entries(d.sel).filter(([k, v]) => k !== "edited" && JSON.stringify(v) !== JSON.stringify(c.selected[k])));
    if (Object.keys(sel).length) b.selected = sel;
    await api("/clips/" + c.id, "PATCH", b);
    c = await api("/clips/" + ctx.id); reset(); drawTop(); drawTab(); drawWave(); drawUnder();
    toast(render ? "Saved. The new version is being edited now." : "Saved");
  });

  function drawTop() {
    const busy = ["queued", "writing"].includes(c.status), dd = dirty();
    put(top, h("a", { class: "btn ghost sm icon", href: "#/project/" + c.project.id, "aria-label": "Back to project", title: c.project.title }, icon("left")), h("h1", { class: "grow", style: { flex: "1 1 260px" } }, d.sel.title || c.title),
      h("div", { class: "acts" }, btn("", () => jump(hist, fut), { icon: "undo", class: "icon", aria: "Undo", title: "Undo", disabled: !hist.length }), btn("", () => jump(fut, hist), { icon: "redo2", class: "icon", aria: "Redo", title: "Redo", disabled: !fut.length }),
        dd ? [btn("Save", save(false)), btn("Save and edit video", save(true), { class: "pri", disabled: c.project.source_removed })] : [!c.render.file && !busy && btn("Edit video", save(true), { class: "pri" }), c.render.file && btn("Plan a post", async () => planPost(await api("/clips/" + c.id), load), { class: "pri", icon: "send", disabled: busy })]));
  }
  function drawUnder() {
    const j = c.job, busy = j && ["queued", "running"].includes(j.status);
    put(under, busy ? h("div", { class: "stack tight" }, h("div", { class: "row small" }, h("strong", {}, j.status === "running" ? "Editing" : "Waiting for a computer"), h("span", { class: "mute push" }, j.status === "running" ? j.message : "")), bar(j.progress)) : null,
      c.status === "failed" && h("p", { class: "note bad small" }, c.error || "The edit failed. Try again."),
      c.render.file && h("div", { class: "row", style: { justifyContent: "center" } }, h("a", { class: "btn sm", href: `/api/clips/${c.id}/video`, download: "" }, icon("down"), "Video"), h("a", { class: "btn sm", href: `/api/clips/${c.id}/package.zip`, download: "" }, icon("down"), "Everything"), h("a", { class: "btn sm ghost", href: `/api/clips/${c.id}/captions.srt`, download: "" }, "Subtitles")),
      h("div", { class: "row", style: { justifyContent: "center" } }, ["approved", "rejected"].map(v => btn({ approved: c.review === v ? "Approved" : "Approve", rejected: c.review === v ? "Rejected" : "Reject" }[v], act(async () => { await api("/clips/" + c.id, "PATCH", { review: c.review === v ? "pending" : v }); c.review = c.review === v ? "pending" : v; drawUnder(); }), { class: "sm", icon: c.review === v ? { approved: "check", rejected: "x" }[v] : null }))));
  }

  // ---------- picture ----------
  const gaps = () => {      // the same cuts the editor will make, close enough to judge pacing
    const e = E(), out = [], ws = d.words.filter(w => !(w.cut || e.remove_fillers && FILL.has(w.w.toLowerCase().replace(/[^\w']/g, ""))));
    let last = d.start;
    for (const w of [...ws, { s: d.end, e: d.end }]) { if (w.s - last > (e.remove_silence ? e.silence_gap : 1e9) || d.words.some(x => !ws.includes(x) && x.s >= last - .01 && x.e <= w.s + .01)) out.push([last + (last > d.start ? .1 : 0), w.s - .08]); last = Math.max(last, w.e); }
    return ws.length ? out.filter(g => g[1] > g[0]) : [];
  };
  function stage() {
    cancelAnimationFrame(raf); vid?.pause();
    if (view === "final" && c.render.file) {
      vid = h("video", { src: media(c.render.file), controls: true, playsInline: true, loop: true, poster: media(c.render.frames?.[0]?.rel) });
      put(phone, vid); info.textContent = `${mmss(c.render.duration)}, ${LAYOUTS[c.render.layout]?.[0].toLowerCase()} layout, ${c.render.removed > .3 ? c.render.removed.toFixed(1) + " s of dead air removed, " : ""}${c.render.loudness != null ? c.render.loudness.toFixed(1) + " LUFS" : "no sound"}`;
      return;
    }
    const cv = h("canvas", { width: 540, height: 960 }), g = cv.getContext("2d");
    vid = h("video", { src: media(c.project.proxy), playsInline: true, preload: "auto" });
    vid.currentTime = d.start;
    const play = h("button", { class: "big", type: "button", "aria-label": "Play preview", onclick: () => tog() }, icon("play"));
    const tog = () => { if (vid.paused) { if (vid.currentTime >= d.end - .05 || vid.currentTime < d.start) vid.currentTime = d.start; vid.play(); } else vid.pause(); };
    cv.onclick = tog; vid.onplay = () => play.hidden = true; vid.onpause = () => play.hidden = false;
    put(phone, cv, play); info.textContent = "Quick preview of your changes. The finished edit adds smooth camera moves and clean sound.";
    let gp = gaps(), key = "", face = [.5, .4];
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = vid.currentTime, k = JSON.stringify([d.words, d.edit, d.start, d.end]);
      if (k !== key) { gp = gaps(); key = k; }
      if (!vid.paused) { if (t >= d.end) { vid.pause(); vid.currentTime = d.start; } const s = gp.find(x => t > x[0] && t < x[1] - .04); if (s) vid.currentTime = s[1]; }
      if (vid.readyState >= 2) paint(g, t, face);
      const ph = wave.querySelector(".ph"); if (ph) ph.style.left = pos(t) + "%";
      if (tab === "words") mark(t);
    };
    loop();
  }
  function paint(g, t, face) {
    const e = E(), W = 540, H = 960, vw = vid.videoWidth, vh = vid.videoHeight, cam = e.facecam || c.project.facecam, near = c.faces.filter(f => f[1].length).reduce((a, f) => !a || Math.abs(f[0] - t) < Math.abs(a[0] - t) ? f : a, null);
    const fs = near ? near[1].slice().sort((a, b) => b[3] - a[3]) : [];
    let L = e.layout; if (["split", "pip"].includes(L) && !cam) L = "auto"; if (L === "auto") L = c.render.layout && !d.edit.layout ? c.render.layout : cam ? "split" : fs.length ? "track" : "fit"; if (L === "duo" && fs.length < 2) L = "track";
    if (fs.length) { const f = fs[0]; face[0] += (f[0] + f[2] / 2 - face[0]) * .08; face[1] += (f[1] + f[3] / 2 - face[1]) * .08; }
    const crop = (cx, cy, ch, x, y, w, hh) => { ch = Math.min(ch, vh, vw * hh / w); const cw = ch * w / hh; g.drawImage(vid, Math.max(0, Math.min(vw - cw, cx - cw / 2)), Math.max(0, Math.min(vh - ch, cy - ch / 2)), cw, ch, x, y, w, hh); };
    const camTo = (x, y, w, hh) => { const [a, b, q, r] = cam, sw = q * vw, sh = r * vh, k = Math.min(sw / w, sh / hh); g.drawImage(vid, a * vw + (sw - w * k) / 2, b * vh + (sh - hh * k) / 2, w * k, hh * k, x, y, w, hh); };
    const mx = e.crop_x ?? .5;
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    if (L === "split") { const q = Math.round(H * e.split_ratio); camTo(0, 0, W, q); crop(mx * vw, vh / 2, vh, 0, q, W, H - q); }
    else if (L === "pip") { crop(mx * vw, vh / 2, vh, 0, 0, W, H); const ph = Math.max(150, Math.min(280, 280 * cam[3] * vh / (cam[2] * vw))); g.save(); g.beginPath(); g.roundRect(130, 95, 280, ph, 18); g.clip(); camTo(130, 95, 280, ph); g.restore(); }
    else if (L === "duo") [...fs.slice(0, 2)].sort((a, b) => a[0] - b[0]).forEach((f, i) => crop((f[0] + f[2] / 2) * vw, (f[1] + f[3] * .65) * vh, Math.max(.3, Math.min(1, f[3] * 2.7)) * vh, 0, i * H / 2, W, H / 2));
    else if (L === "fit") { g.filter = "blur(14px) brightness(.55)"; crop(vw / 2, vh / 2, vh, -20, -20, W + 40, H + 40); g.filter = "none"; const fh = Math.min(H, W * vh / vw * 1.18); crop(vw / 2, vh / 2, vh, 0, Math.max(0, (H - fh) / 2 - 30), W, fh); }
    else crop((e.crop_x ?? (L === "center" ? .5 : face[0])) * vw, vh / 2, vh, 0, 0, W, H);
    // captions
    const cp = e.caption, P = st.presets[cp.preset];
    if (cp.enabled) {
      const n = P.words || cp.words, ws = d.words.filter(w => !w.cut && w.s >= d.start - .05 && w.e <= d.end + .2), gs = []; let cur = [];
      for (const w of ws) { const l = cur.at(-1); if (l && (cur.length >= n || w.s - l.e > .55 || /[.?!]$/.test(l.w) || cur.map(x => x.w).join(" ").length + w.w.length > 22)) { gs.push(cur); cur = []; } cur.push(w); }
      if (cur.length) gs.push(cur);
      const i = gs.findIndex((x, k) => t >= x[0].s && t < Math.min(x.at(-1).e + .25, gs[k + 1]?.[0].s ?? 1e9));
      if (i >= 0) {
        const G = gs[i], on = Math.max(0, G.filter(w => w.s <= t).length - 1); let size = P.size * cp.size / 2;
        const T = G.map(w => (cp.uppercase ? w.w.toUpperCase() : w.w).replace(/[.,;:]+$/, "")); let lines;
        do { g.font = `${size}px "${P.font}"`; const sp = g.measureText(" ").width + P.stroke * .3; lines = [[]]; let x = 0; T.forEach((w, k) => { const wd = g.measureText(w).width; if (lines.at(-1).length && x + wd > 450) { lines.push([]); x = 0; } lines.at(-1).push([k, w, x, wd]); x += wd + sp; }); size *= .92; } while (lines.length > 2 && size > 18);
        const lh = size / .92 * 1.18, y0 = H * cp.y - lh * (lines.length - 1) / 2; g.textBaseline = "middle"; g.lineJoin = "round";
        if (P.panel) { const mw = Math.max(...lines.map(l => l.at(-1)[2] + l.at(-1)[3])); g.fillStyle = P.panel + "E0"; g.beginPath(); g.roundRect((W - mw) / 2 - 18, y0 - lh * .62, mw + 36, lh * lines.length + lh * .24, 13); g.fill(); }
        lines.forEach((l, li) => { const lw = l.at(-1)[2] + l.at(-1)[3]; for (const [k, w, x, wd] of l) { const px = (W - lw) / 2 + x, y = y0 + li * lh, a = k === on; if (a && P.box) { g.fillStyle = cp.highlight || P.box; g.beginPath(); g.roundRect(px - 9, y - lh * .46, wd + 18, lh * .9, 9); g.fill(); } g.shadowBlur = a && P.glow ? 16 : 0; g.shadowColor = P.highlight; if (P.stroke) { g.lineWidth = P.stroke; g.strokeStyle = P.stroke_color; g.strokeText(w, px, y); } g.fillStyle = a ? (P.box ? P.color : cp.highlight || P.highlight) : cp.color || P.color; g.fillText(w, px, y); g.shadowBlur = 0; } });
      }
    }
    const hk = e.hook.text ?? (d.sel.hook || c.content.hooks?.[0]);
    if (e.hook.enabled && hk && t < d.start + e.hook.seconds) {
      g.font = '33px "Poppins-ExtraBold.ttf"'; g.textBaseline = "middle"; g.textAlign = "center"; const L2 = [""]; for (const w of hk.split(" ")) { if (L2.at(-1) && g.measureText(L2.at(-1) + " " + w).width > 410) L2.push(w); else L2[L2.length - 1] = (L2.at(-1) + " " + w).trim(); }
      L2.forEach((l, i) => { const w = g.measureText(l).width, y = H * .17 + (i - (L2.length - 1) / 2) * 47; g.fillStyle = "#fff"; g.beginPath(); g.roundRect(W / 2 - w / 2 - 14, y - 25, w + 28, 50, 9); g.fill(); }); g.fillStyle = "#111214"; L2.forEach((l, i) => g.fillText(l, W / 2, H * .17 + (i - (L2.length - 1) / 2) * 47)); g.textAlign = "left";
    }
    if (e.progress_bar) { g.fillStyle = st.brand.color; g.fillRect(0, H - 6, W * (t - d.start) / (d.end - d.start), 6); }
  }

  // ---------- trim ----------
  const A = c.wave.from, B = A + c.wave.rms.length, pos = t => (t - A) / (B - A) * 100;
  function drawWave() {
    const cv = h("canvas"), sel = h("div", { class: "sel" }), ph = h("div", { class: "ph" });
    const lay = () => { sel.style.left = pos(d.start) + "%"; sel.style.width = pos(d.end) - pos(d.start) + "%"; hs.style.left = pos(d.start) + "%"; he.style.left = pos(d.end) + "%"; len.textContent = `${mmss(d.start)} to ${mmss(d.end)}, ${(d.end - d.start).toFixed(1)} s`; };
    const handle = k => { const b = h("button", { class: "h", type: "button", role: "slider", "aria-label": k === "start" ? "Clip start" : "Clip end", "aria-valuemin": A, "aria-valuemax": B, "aria-valuenow": d[k] });
      const lim = v => Math.max(k === "start" ? Math.max(A, d.end - 180) : d.start + 3, Math.min(k === "start" ? d.end - 3 : Math.min(B, c.project.duration, d.start + 180), v)), words = () => { const have = new Map(d.words.map(w => [w.s.toFixed(2), w])); d.words = c.around.filter(w => w.s >= d.start - .02 && w.e <= d.end + .1).map(w => have.get(w.s.toFixed(2)) || w); };
      b.onpointerdown = e => { e.stopPropagation(); b.setPointerCapture(e.pointerId); const before = JSON.stringify(d), r = wave.getBoundingClientRect(); b.onpointermove = m => { d[k] = +lim(A + (m.clientX - r.left) / r.width * (B - A)).toFixed(2); lay(); vid.currentTime = view === "live" ? d[k] : vid.currentTime; }; b.onpointerup = () => { b.onpointermove = b.onpointerup = null; const now = JSON.stringify(d); if (now === before) return; d = JSON.parse(before); change(() => { d = JSON.parse(now); words(); }); }; };
      b.onkeydown = e => { const s = { ArrowLeft: -.1, ArrowRight: .1 }[e.key]; if (s) { e.preventDefault(); change(() => { d[k] = +lim(d[k] + s * (e.shiftKey ? 10 : 1)).toFixed(2); words(); }); wave.querySelectorAll(".h")[k === "start" ? 0 : 1].focus(); } };
      return b; };
    const hs = handle("start"), he = handle("end");
    put(wave, cv, sel, ph, hs, he); lay();
    wave.onpointerdown = e => { const r = wave.getBoundingClientRect(), t = A + (e.clientX - r.left) / r.width * (B - A); if (view !== "live") { view = "live"; stage(); drawTabs(); } vid.currentTime = Math.max(d.start, Math.min(d.end, t)); };
    const w = cv.width = wave.clientWidth * 2 || 1200, H = cv.height = 164, g = cv.getContext("2d"), v = c.wave.rms, lo = Math.min(-50, ...v), n = v.length; g.fillStyle = getComputedStyle(wave).getPropertyValue("--mute");
    v.forEach((x, i) => { const q = Math.max(4, (x - lo) / (-6 - lo) * (H - 20)); g.globalAlpha = A + i >= d.start - 1 && A + i < d.end ? .9 : .35; g.beginPath(); g.roundRect(i * w / n + 1, (H - q) / 2, Math.max(2, w / n - 3), q, 3); g.fill(); });
  }
  const len = h("span", { class: "small mute push" });

  // ---------- panels ----------
  let spans = [];
  const mark = t => { for (const [w, b] of spans) b.classList.toggle("now", t >= w.s - .02 && t < w.e + .05); };
  const T = {
    words: ["Words", () => {
      const list = h("div", { class: "words" }); let open;
      spans = d.words.map((w, i) => { const b = h("button", { type: "button", class: (w.cut ? "cutw " : "") + (w.p < .45 && !w.cut ? "low" : ""), title: w.p < .45 ? "The speech model was unsure about this word" : null, onclick: () => {
        open?.remove(); if (view === "live") vid.currentTime = w.s;
        const inp = h("input", { value: w.w, "aria-label": "Correct this word", style: { width: "180px" }, onkeydown: e => e.key === "Enter" && ok() }), ok = () => { const v = inp.value.trim(); if (v && v !== w.w) change(() => { d.words[i].w = v; }); else open.remove(); };
        open = h("span", { class: "row", style: { display: "flex", margin: "6px 0", lineHeight: 1.4 } }, inp, btn("Save word", ok, { class: "sm" }), btn(w.cut ? "Put back" : "Cut from video", () => change(() => { w.cut ? delete d.words[i].cut : d.words[i].cut = true; }), { class: "sm" }), btn("Start here", () => change(() => { d.start = Math.max(0, +(w.s - .15).toFixed(2)); d.words = d.words.slice(i); }), { class: "sm ghost" }), btn("End here", () => change(() => { d.end = +(w.e + .3).toFixed(2); d.words = d.words.slice(0, i + 1); }), { class: "sm ghost" }));
        b.after(open); inp.focus(); } }, w.w); return [w, b]; });
      put(list, spans.map(x => [x[1], " "]));
      return h("div", { class: "stack" }, d.words.length ? [h("p", { class: "mute" }, "Click a word to correct it or cut it out of the video."), list] : h("p", { class: "mute" }, "No speech was found in this clip."),
        toggle("Remove silence", E().remove_silence, v => setE("remove_silence", v), "Laughter, cheering and game action between words stay in"), E().remove_silence && field(`Cut pauses longer than ${E().silence_gap.toFixed(2)} s`, h("input", { type: "range", min: .25, max: 1.5, step: .05, value: String(E().silence_gap), onchange: e => setE("silence_gap", +e.target.value) })), toggle("Remove \"um\" and \"uh\"", E().remove_fillers, v => setE("remove_fillers", v)));
    }],
    captions: ["Captions", () => { const q = E().caption, set = (k, v, f) => setE("caption", { [k]: v }, f), P = st.presets[q.preset];
      return h("div", { class: "stack" }, toggle("Show captions", q.enabled, v => set("enabled", v)), q.enabled && [h("div", { class: "presets" }, Object.entries(st.presets).map(([k, p]) => h("button", { type: "button", "aria-pressed": String(k === q.preset), onclick: () => change(() => { d.edit = deep(d.edit, { caption: { preset: k, color: null, highlight: null } }); }) }, sample(p), h("small", {}, p.label)))),
        h("div", { class: "two" }, field("Size", h("input", { type: "range", min: .6, max: 1.5, step: .05, value: String(q.size), oninput: e => set("size", +e.target.value, false) })), field("Height on screen", h("input", { type: "range", min: .15, max: .85, step: .01, value: String(q.y), oninput: e => set("y", +e.target.value, false) }), "Below about 80% can sit under the app's own buttons")),
        h("div", { class: "two" }, !P.words && field("Words at once", h("input", { type: "number", min: 1, max: 6, value: String(q.words), onchange: e => set("words", +e.target.value) })), h("div", { class: "row" }, field("Text", h("input", { type: "color", value: q.color || P.color, onchange: e => set("color", e.target.value) })), field("Highlight", h("input", { type: "color", value: q.highlight || P.box || P.highlight, onchange: e => set("highlight", e.target.value) })))),
        toggle("Capital letters", q.uppercase, v => set("uppercase", v)), toggle("Different colour for each speaker", q.speaker_colors, v => set("speaker_colors", v), "Shows in the finished edit")]); }],
    layout: ["Layout", () => { const e = E(), cam = e.facecam || c.project.facecam, wrap = h("div", { class: "camwrap" }), v = h("video", { src: media(c.project.proxy) + "#t=" + (d.start + 1), muted: true, preload: "metadata", style: { width: "100%" } }), box = h("i"), lay = r => r ? Object.assign(box.style, { left: r[0] * 100 + "%", top: r[1] * 100 + "%", width: r[2] * 100 + "%", height: r[3] * 100 + "%" }) : (box.style.display = "none");
      lay(cam); wrap.onpointerdown = ev => { ev.preventDefault(); wrap.setPointerCapture(ev.pointerId); const r = wrap.getBoundingClientRect(), f = m => [Math.max(0, Math.min(1, (m.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (m.clientY - r.top) / r.height))], a = f(ev); let n; box.style.display = ""; wrap.onpointermove = m => { const b = f(m); n = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]; lay(n); }; wrap.onpointerup = () => { wrap.onpointermove = wrap.onpointerup = null; if (n && n[2] > .04 && n[3] > .04) setE("facecam", n.map(x => +x.toFixed(4))); else lay(cam); }; };
      return h("div", { class: "stack" }, h("div", { class: "lays" }, Object.entries(LAYOUTS).map(([k, t]) => { const no = ["split", "pip"].includes(k) && !cam; return h("button", { type: "button", "aria-pressed": String(e.layout === k), disabled: no, title: no ? "Mark the webcam below first" : null, onclick: () => setE("layout", k) }, layoutIcon(k), t[0]); })),
        ["split", "auto"].includes(e.layout) && cam && field("Webcam share of the screen", h("input", { type: "range", min: .25, max: .55, step: .01, value: String(e.split_ratio), oninput: x => setE("split_ratio", +x.target.value, false) })),
        toggle("Set the crop position myself", e.crop_x != null, on => setE("crop_x", on ? .5 : null)), e.crop_x != null && field("Left to right", h("input", { type: "range", min: 0, max: 1, step: .01, value: String(e.crop_x), oninput: x => setE("crop_x", +x.target.value, false) })),
        c.project.width > c.project.height && [h("h3", {}, "Webcam area"), h("p", { class: "mute small" }, cam ? "Found automatically. Drag over the picture to mark it again." : "No webcam was found. If there is one, drag over it."), put(wrap, v, box)]); }],
    style: ["Style", () => { const e = E(); return h("div", { class: "stack" }, field("Zooms", seg({ off: "Off", subtle: "Subtle", strong: "Strong" }, e.zoom, v => setE("zoom", v))), field("Between cuts", seg({ none: "Plain", punch: "Punch in", flash: "Flash", crossfade: "Fade" }, e.transition, v => setE("transition", v))), toggle("Opening headline", e.hook.enabled, v => setE("hook", { enabled: v }), "Shows your chosen hook for the first few seconds"), toggle("Reduce background noise", e.denoise, v => setE("denoise", v)), toggle("Logo and handle", e.brand.enabled, v => setE("brand", { enabled: v }), "Set these under Settings, Branding"), toggle("Progress bar", e.progress_bar, v => setE("progress_bar", v)), field("Loudness", h("select", { onchange: x => setE("loudness", +x.target.value) }, options({ "-14": "Standard (-14 LUFS)", "-11": "Louder (-11 LUFS)", "-18": "Quieter (-18 LUFS)" }, e.loudness))), field("Frames per second", seg({ 30: "30", 60: "60" }, String(e.fps), v => setE("fps", +v)), "60 looks smoother for fast games and takes about twice as long")); }],
    text: ["Post text", () => { const S = d.sel, k = c.content, txt = (key, v) => change(() => { d.sel = deep(d.sel, { [key]: v }); }, true), quiet = (key, v) => { change(() => { d.sel = deep(d.sel, { [key]: v }); }, false); };
      if (!k.titles) return h("p", { class: "mute" }, "Titles and descriptions are being written.");
      const pickList = (label, key, items) => h("div", { class: "stack tight" }, field(label, h("input", { value: S[key] || "", maxLength: key === "title" ? 100 : 60, onchange: e => quiet(key, e.target.value) })), h("div", { class: "pick" }, items.map(t => h("button", { type: "button", "aria-pressed": String(S[key] === t), onclick: () => txt(key, t) }, t))));
      return h("div", { class: "stack", style: { gap: "24px" } }, pickList("Title", "title", k.titles), pickList("Opening headline", "hook", k.hooks), ["tiktok", "youtube", "instagram"].map(p => h("div", { class: "stack tight" }, field(PLAT[p] + " description", h("textarea", { rows: 3, onchange: e => quiet("descriptions", { [p]: e.target.value }) }, S.descriptions?.[p] || "")), field("Hashtags", h("input", { value: (S.hashtags?.[p] || []).map(x => "#" + x).join(" "), onchange: e => quiet("hashtags", { [p]: e.target.value.split(/[\s,]+/).map(x => x.replace(/^#/, "")).filter(Boolean) }) })))),
        h("div", { class: "row" }, btn("Write new versions", act(async () => { if (dirty()) throw new Error("Save your changes first"); await api(`/clips/${c.id}/rewrite`, "POST"); toast("Writing new copy"); }), { icon: "redo" }), h("span", { class: "small mute" }, k.engine === "transcript" ? "Written from the transcript. Install Ollama for more creative copy." : `Written by ${k.engine} on your computer`))); }],
    cover: ["Cover", () => { const f = c.render.frames || [], S = d.sel; if (!f.length) return h("p", { class: "mute" }, "Cover frames appear after the first edit.");
      return h("div", { class: "stack" }, h("div", { class: "covers" }, f.map((x, i) => h("button", { type: "button", "aria-pressed": String((S.thumb_frame || 0) === i), "aria-label": `Frame at ${mmss(x.t)}`, onclick: () => change(() => { d.sel = { ...S, thumb_frame: i }; }) }, h("img", { src: `/api/clips/${c.id}/cover.jpg?frame=${i}&text=${encodeURIComponent(S.thumb_text || "")}&v=${c.render.revision}`, alt: "" })))), field("Cover text", h("input", { value: S.thumb_text || "", maxLength: 60, onchange: e => change(() => { d.sel = { ...S, thumb_text: e.target.value }; }) })), h("div", { class: "pick" }, (c.content.thumbnails || []).map(t => h("button", { type: "button", "aria-pressed": String(S.thumb_text === t.text), onclick: () => change(() => { d.sel = { ...S, thumb_text: t.text }; }) }, h("span", {}, t.text, h("span", { class: "hint", style: { display: "block" } }, t.why))))),
        h("div", { class: "row" }, h("a", { class: "btn", href: `/api/clips/${c.id}/cover.jpg?frame=${S.thumb_frame || 0}&text=${encodeURIComponent(S.thumb_text || "")}`, download: "cover.jpg" }, icon("down"), "Download cover"))); }],
    score: ["Score", () => h("div", { class: "stack" }, h("div", { class: "row" }, h("span", { style: { fontSize: "54px", fontWeight: 700, lineHeight: 1 } }, Math.round(c.score)), h("div", {}, h("strong", {}, c.category_name), h("p", { class: "small mute", style: { maxWidth: "46ch" } }, "A prediction out of 100 from what was measured in this clip. It does not guarantee views."))), h("div", {}, Object.entries(NAMES).map(([k, n]) => h("div", { class: "scr" }, h("span", {}, n), bar(c.scores[k] / 100), h("strong", {}, c.scores[k])))), h("h3", {}, "Why this score"), h("ul", { class: "why" }, c.reasons.map(r => h("li", {}, h("span", { class: r.good ? "y" : "n" }, icon(r.good ? "check" : "alert")), h("span", {}, r.text)))))],
    posts: ["Posts", () => c.posts.length ? h("ul", { class: "list" }, c.posts.map(p => h("li", {}, h("div", { class: "grow" }, h("strong", {}, `${PLAT[p.platform]}${p.account_name ? ", " + p.account_name : ""}`), h("p", { class: "small mute" }, p.error || when(p.published_at || p.scheduled_at))), postChip(p.status)))) : h("p", { class: "mute" }, "This clip has not been planned or posted yet.")],
  };
  const tabs = h("div");
  function drawTabs() { put(tabs, h("div", { class: "row", style: { justifyContent: "center" } }, c.render.file && seg({ final: "Finished video", live: "Quick preview" }, view, v => { view = v; stage(); }))); }
  function drawTab() { drawTabs(); put(panel, seg(Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])), tab, k => { tab = k; drawTab(); }), h("div", { style: { marginTop: "18px" } }, T[tab][1]())); }
  const load = async () => { const old = c.render.revision, keep = dirty(); const n = await api("/clips/" + ctx.id); if (!ctx.live()) return; c = n; if (!keep) reset(); if (c.render.revision !== old) { if (!keep) view = "final"; stage(); } drawTop(); drawUnder(); if (!keep && !panel.contains(document.activeElement)) drawTab(); };

  put(root, top, h("div", { class: "edit" }, h("div", { class: "stage" }, tabs, phone, info, under), h("div", { class: "stack", style: { gap: "18px" } }, h("section", { class: "panel" }, h("div", { class: "row", style: { marginBottom: "10px" } }, h("h2", {}, "Trim"), len), wave), h("section", { class: "panel" }, panel),
    h("p", {}, btn("Delete this clip", () => confirmBox("Delete this clip?", "The clip and its finished video are removed from your computer.", "Delete clip", async () => { await api("/clips/" + c.id, "DELETE"); base = JSON.stringify(d); location.hash = "#/project/" + c.project.id; }), { class: "ghost sm danger", icon: "trash" })))));
  drawTop(); drawUnder(); drawTab(); stage(); requestAnimationFrame(drawWave);
  document.fonts.load('40px "Poppins-ExtraBold.ttf"'); for (const p of Object.values(st.presets)) document.fonts.load(`40px "${p.font}"`);
  const again = debounce(load, 600);
  ctx.on((k, x) => { if (k === "job" && x.clip_id === ctx.id && x.type === "render") { c.job = x; drawUnder(); if (x.status === "done") again(); } else if (k === "reconnect" || k === "clip" && x.id === ctx.id) again(); });
  const key = e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === " " && e.target === document.body) { e.preventDefault(); vid.paused ? (view === "live" && vid.currentTime >= d.end - .05 && (vid.currentTime = d.start), vid.play()) : vid.pause(); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? jump(fut, hist) : jump(hist, fut); } };
  const warn = e => { if (dirty()) e.preventDefault(); };
  addEventListener("keydown", key); addEventListener("beforeunload", warn);
  ctx.leave(() => { cancelAnimationFrame(raf); vid?.pause(); removeEventListener("keydown", key); removeEventListener("beforeunload", warn); if (dirty()) { const b = { start: d.start, end: d.end, words: d.words, edit: d.edit, selected: d.sel }; api("/clips/" + ctx.id, "PATCH", b).then(() => toast("Your clip changes were saved. Open it to edit the video again."), e => toast("Clip changes were not saved: " + e.message, true)); } });
}
