// Shared helpers. All values reach the page as text nodes or attributes, never as markup.
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "style" && typeof v === "object") for (const [a, b] of Object.entries(v)) a.startsWith("--") ? e.style.setProperty(a, b) : (e.style[a] = b);
    else if (k in e && !["list", "form", "role"].includes(k) && typeof v !== "string") e[k] = v;
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  add(e, kids);
  if (tag === "select" && props && props.value != null) e.value = props.value;
  return e;
}
function add(e, kids) { for (const k of kids.flat(9)) if (k != null && k !== false) e.append(k.nodeType ? k : String(k)); }
export const put = (el, ...kids) => { el.replaceChildren(); add(el, kids); return el; };
export function s(tag, props, ...kids) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props || {})) if (v != null) e.setAttribute(k, v);
  add(e, kids);
  return e;
}
const P = {
  home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z", plus: "M12 5v14M5 12h14", film: "M4 5h16v14H4zM8 5v14M16 5v14M4 9.7h4M4 14.3h4M16 9.7h4M16 14.3h4",
  grid: "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM10.5 9v6l4.5-3z", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1", chart: "M4 20V4M4 20h16M8 16v-4M12.500 16V8M17 16v-6",
  chip: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4", gear: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4", play: "M8 5v14l11-7z", pause: "M8 5v14M16 5v14",
  check: "M5 12.500l4.500 4.500L19 7.500", x: "M6 6l12 12M18 6L6 18", alert: "M12 4l9 16H3zM12 10v4M12 17v.1", down: "M12 4v11M7 11l5 5 5-5M5 20h14", redo: "M20 11a8 8 0 1 0-2 6M20 5v6h-6", undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  redo2: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", send: "M4 12l16-8-6 16-3-7z", more: "M5 12h.1M12 12h.1M19 12h.1", left: "M14 6l-6 6 6 6", right: "M10 6l6 6-6 6", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19",
  up: "M12 16V5M7 9l5-5 5 5M5 20h14", copy: "M8 8h11v12H8zM5 16V4h11", out: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
};
export const icon = n => { const e = s("svg", { viewBox: "0 0 24 24", class: "i", "aria-hidden": "true" }, s("path", { d: P[n] })); if (n === "play") e.firstChild.setAttribute("fill", "currentColor"); return e; };
export const btn = (label, on, o = {}) => h("button", { type: "button", class: o.class, title: o.title, disabled: o.disabled, onclick: on, "aria-label": o.aria }, o.icon && icon(o.icon), label);

export class ApiError extends Error { constructor(m, status, data) { super(m); this.status = status; this.data = data; } }
export async function api(path, method = "GET", body, raw) {
  let r;
  try { r = await fetch("/api" + path, { method, headers: body !== undefined && !raw ? { "Content-Type": "application/json" } : {}, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError("The server is not answering. It restarts by itself, so try again in a moment.", 0); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith("/login")) { location.reload(); throw new ApiError("Signed out", 401); }
  if (!r.ok) {
    const m = Array.isArray(d.detail) ? d.detail.map(x => `${x.loc.at(-1)}: ${x.msg}`).join(". ") : d.detail || `Request failed (${r.status})`;
    throw new ApiError(m, r.status, d);
  }
  return d;
}
export function toast(m, bad) {
  const e = h("div", { class: "toast" + (bad ? " bad" : "") }, m);
  document.getElementById("toasts").append(e);
  setTimeout(() => e.remove(), bad ? 7000 : 3500);
}
/** Runs an action with a disabled button and a clear error. */
export const act = (fn, ok) => async ev => {
  const b = ev?.currentTarget;
  if (b?.disabled) return;
  if (b) b.disabled = true;
  try { const r = await fn(ev); if (ok) toast(ok); return r; }
  catch (e) { toast(e.message, true); }
  finally { if (b) b.disabled = false; }
};
export function dialog(title, body, { submit = "Save", onsubmit, danger, cancel = "Cancel" } = {}) {
  const err = h("p", { class: "note bad", hidden: true });
  const go = onsubmit && h("button", { class: "pri" + (danger ? " danger-b" : ""), type: "submit" }, submit);
  const d = h("dialog", {}, h("form", { method: "dialog", onsubmit: async e => {
    e.preventDefault();
    if (!onsubmit) return d.close();
    go.disabled = true; err.hidden = true;
    try { if (await onsubmit(new FormData(e.target), d) !== false) d.close(); } catch (x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: "nearest" }); } finally { go.disabled = false; }
  } }, h("h2", {}, title), body, err, h("div", { class: "acts" }, btn(onsubmit ? cancel : "Close", () => d.close(), { class: "ghost" }), go)));
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
export const confirmBox = (title, text, submit, fn) => dialog(title, h("p", {}, text), { submit, onsubmit: fn });

export const mmss = t => { t = Math.max(0, Math.round(t || 0)); const q = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = String(t % 60).padStart(2, "0"); return q ? `${q}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
export const big = n => n == null ? "–" : new Intl.NumberFormat(undefined, { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: n >= 10000 ? 1 : 0 }).format(n);
export const when = t => new Date(t * 1000).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const ago = t => { if (!t) return "never"; const d = Date.now() / 1000 - t; return d < 60 ? "just now" : d < 3600 ? `${Math.floor(d / 60)} min ago` : d < 86400 ? `${Math.floor(d / 3600)} h ago` : `${Math.floor(d / 86400)} d ago`; };
export const localInput = t => { const d = new Date(t * 1000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
export const media = rel => rel ? "/media/" + rel.split("/").map(encodeURIComponent).join("/") : null;
export const PLAT = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" };
export const JOB = { import: "Importing", transcribe: "Transcribing", analyze: "Analyzing", discover: "Finding clips", write: "Writing copy", render: "Editing" };
export const POST = { draft: ["Needs approval", "warn"], scheduled: ["Scheduled", "live"], publishing: ["Uploading", "live"], processing: ["Platform processing", "live"], published: ["Published", "good"], failed: ["Failed", "bad"], manual: ["Ready to post by hand", "warn"], inbox: ["In TikTok inbox", "warn"], check: ["Check before retrying", "bad"], cancelled: ["Cancelled", ""] };
export const chip = (t, c = "") => h("span", { class: "chip " + c }, t);
export const postChip = st => chip(...(POST[st] || [st]));
export const empty = (title, text, ...a) => h("div", { class: "empty" }, h("h2", {}, title), h("p", {}, text), a.length ? h("div", { class: "row" }, a) : null);
export const bar = p => h("div", { class: "bar", role: "progressbar", "aria-valuenow": Math.round(p * 100), "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: { width: `${Math.round(p * 100)}%` } }));
export const field = (label, el, hint) => h("label", { class: "f" }, label, el, hint && h("span", { class: "hint" }, hint));
export const toggle = (label, checked, on, hint, name) => h("label", { class: "t" }, h("span", {}, label, hint && h("span", { class: "hint" }, hint)), h("input", { type: "checkbox", checked: !!checked, name, onchange: e => on && on(e.target.checked) }));
export const options = (o, v) => Object.entries(o).map(([k, t]) => h("option", { value: k, selected: k === String(v) }, t));
export const seg = (items, val, on) => { const w = h("div", { class: "seg", role: "group" }, Object.entries(items).map(([k, t]) => h("button", { type: "button", "aria-pressed": String(k === val), onclick: e => { for (const b of w.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); on(k); } }, t))); return w; };
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export function clipCard(c, extra) {
  const busy = { writing: "Writing copy", queued: "Waiting to edit", found: "Not edited yet", failed: "Edit failed" }[c.status];
  const p = h("div", { class: "poster" }, h("span", { class: "score", title: "Predicted score, not a guarantee" }, Math.round(c.score)), c.poster && h("img", { src: media(c.poster), alt: "", loading: "lazy" }), !c.poster && h("div", { class: "state", "data-clip": c.id }, busy), h("span", { class: "dur" }, mmss(c.duration)));
  let v;
  if (c.file) {
    p.addEventListener("pointerenter", e => { if (e.pointerType !== "mouse") return; v = h("video", { src: media(c.file), muted: true, loop: true, playsInline: true }); v.muted = true; p.append(v); v.play().catch(() => {}); });
    p.addEventListener("pointerleave", () => { v?.remove(); v = null; });
  }
  return h("a", { class: "clip", href: "#/clip/" + c.id }, p, h("div", {}, h("h3", {}, c.title), h("p", { class: "small mute" }, c.category_name, c.review !== "pending" && ` · ${c.review}`, c.posts ? ` · ${c.posts} post${c.posts > 1 ? "s" : ""}` : "")), extra);
}

/** One-series bar chart with hover values. */
export function bars(data, { height = 200, fmt = big, label = "Views" } = {}) {
  const box = h("div", { class: "chart" }), tip = h("div", { class: "tip", hidden: true });
  const draw = () => {
    const W = box.clientWidth || 600, H = height, B = 24, L = 44, max = Math.max(1, ...data.map(d => d.y));
    const step = 10 ** Math.floor(Math.log10(max)), top = Math.ceil(max / step) * step, bw = (W - L) / data.length, y = v => 8 + (H - B - 8) * (1 - v / top);
    const g = s("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": `${label} per day, highest ${fmt(max)}` });
    for (const v of [0, top / 2, top]) g.append(s("line", { x1: L, x2: W, y1: y(v), y2: y(v), stroke: "var(--line)" }), s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, fmt(v)));
    const every = Math.ceil(data.length / Math.max(2, Math.floor((W - L) / 70)));
    data.forEach((d, i) => {
      const w = Math.min(28, Math.max(2, bw - 2)), x = L + i * bw + (bw - w) / 2, yy = y(d.y), hh = H - B - yy;
      if (hh > .5) g.append(s("path", { d: `M${x} ${H - B}V${yy + Math.min(4, hh)}q0-${Math.min(4, hh)} ${Math.min(4, w / 2)}-${Math.min(4, hh)}H${x + w - Math.min(4, w / 2)}q${Math.min(4, w / 2)} 0 ${Math.min(4, w / 2)} ${Math.min(4, hh)}V${H - B}z`, fill: "var(--plot)" }));
      if (i % every === 0) g.append(s("text", { x: L + i * bw + bw / 2, y: H - 6, "text-anchor": "middle" }, d.x));
      const hit = s("rect", { x: L + i * bw, y: 0, width: bw, height: H - B, fill: "transparent" });
      hit.addEventListener("pointerenter", () => { tip.textContent = `${d.x}: ${fmt(d.y)} ${label.toLowerCase()}`; tip.hidden = false; tip.style.left = Math.min(W - 150, Math.max(0, x - 40)) + "px"; tip.style.top = Math.max(0, yy - 38) + "px"; });
      hit.addEventListener("pointerleave", () => tip.hidden = true);
      g.append(hit);
    });
    put(box, g, tip);
  };
  new ResizeObserver(draw).observe(box);
  return box;
}
export function line(points, { height = 110, fmt = big } = {}) {
  const box = h("div", { class: "chart" }), tip = h("div", { class: "tip", hidden: true });
  const draw = () => {
    const W = box.clientWidth || 300, H = height, xs = points.map(p => p[0]), ys = points.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys);
    const X = v => 6 + (W - 12) * (b > a ? (v - a) / (b - a) : 1), Y = v => 10 + (H - 20) * (hi > lo ? 1 - (v - lo) / (hi - lo) : .5);
    const dot = s("circle", { r: 4.5, fill: "var(--plot)", stroke: "var(--panel)", "stroke-width": 2, cx: X(b), cy: Y(ys.at(-1)) });
    const g = s("svg", { viewBox: `0 0 ${W} ${H}`, height: H }, s("path", { d: "M" + points.map(p => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("L"), fill: "none", stroke: "var(--plot)", "stroke-width": 2, "stroke-linejoin": "round" }), dot);
    g.addEventListener("pointermove", e => { const r = g.getBoundingClientRect(), i = points.reduce((m, p, k) => Math.abs(X(p[0]) - (e.clientX - r.left)) < Math.abs(X(points[m][0]) - (e.clientX - r.left)) ? k : m, 0), p = points[i]; dot.setAttribute("cx", X(p[0])); dot.setAttribute("cy", Y(p[1])); tip.hidden = false; tip.textContent = `${new Date(p[0] * 1000).toLocaleDateString()}: ${fmt(p[1])}`; tip.style.left = Math.min(W - 140, Math.max(0, X(p[0]) - 60)) + "px"; tip.style.top = "0px"; });
    g.addEventListener("pointerleave", () => tip.hidden = true);
    put(box, g, tip);
  };
  new ResizeObserver(draw).observe(box);
  return box;
}

/** Live event stream, shared by all pages. */
const subs = new Set();
export const live = { on(fn) { subs.add(fn); return () => subs.delete(fn); }, start() {
  const es = new EventSource("/api/events");
  for (const k of ["job", "project", "clip", "post", "worker", "metrics", "log"]) es.addEventListener(k, e => { const d = JSON.parse(e.data); for (const f of [...subs]) f(k, d); });
  let down = false;
  es.onerror = () => { down = true; };
  es.onopen = () => { if (down) { down = false; for (const f of [...subs]) f("reconnect", {}); } };
} };
