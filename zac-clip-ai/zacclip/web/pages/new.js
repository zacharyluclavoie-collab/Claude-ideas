import { h, put, api, btn, act, field, seg, toggle, toast, mmss, icon, options } from "../lib.js";
import { permSelect } from "../perms.js";
import { LAYOUTS } from "../look.js";

export function discoveryFields(d) {
  const lo = h("output", {}, d.min_len + " s"), hi = h("output", {}, d.max_len + " s"), sc = h("output", {}, d.min_score);
  const r = (k, out, min, max, suf) => h("input", { type: "range", min, max, value: String(d[k]), "aria-label": k, oninput: e => { d[k] = +e.target.value; if (k === "min_len" && d.max_len < d.min_len) { d.max_len = d.min_len; } if (k === "max_len" && d.max_len < d.min_len) d.min_len = d.max_len; out.textContent = d[k] + suf; } });
  return h("div", { class: "stack" }, h("div", { class: "two" }, h("label", { class: "f" }, h("span", { class: "row" }, "Shortest clip", h("span", { class: "push" }, lo)), r("min_len", lo, 15, 180, " s")), h("label", { class: "f" }, h("span", { class: "row" }, "Longest clip", h("span", { class: "push" }, hi)), r("max_len", hi, 15, 180, " s"))),
    h("label", { class: "f" }, h("span", { class: "row" }, "Minimum score", h("span", { class: "push" }, sc)), r("min_score", sc, 0, 90, ""), h("span", { class: "hint" }, "Higher gives fewer, stronger clips. Lower gives more to choose from.")),
    field("Most clips to keep", h("input", { type: "number", min: 0, max: 200, value: String(d.max_clips), oninput: e => d.max_clips = +e.target.value || 0 }), "0 keeps every clip that passes the score"),
    toggle("Edit every clip automatically", d.auto_render, v => d.auto_render = v, "Turn off to pick which ones get edited"));
}
export default async function (root) {
  const st = await api("/settings"), perm = await permSelect(), d = { ...st.discovery }, edit = { layout: st.edit.layout, caption: { preset: st.edit.caption.preset } };
  let file = null, mode = "file";
  const pick = h("input", { type: "file", accept: "video/*,.mkv,.ts,.flv", hidden: true, onchange: e => choose(e.target.files[0]) });
  const drop = h("div", { class: "drop", role: "button", tabIndex: 0, onclick: () => pick.click(), onkeydown: e => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick.click()), ondragover: e => { e.preventDefault(); drop.classList.add("over"); }, ondragleave: () => drop.classList.remove("over"), ondrop: e => { e.preventDefault(); drop.classList.remove("over"); choose(e.dataTransfer.files[0]); } });
  const url = h("input", { type: "url", id: "url", placeholder: "https://www.youtube.com/watch?v=...", autocomplete: "off" }), src = h("div"), prog = h("div");
  function choose(f) { if (!f) return; file = f; draw(); }
  function draw() {
    put(drop, icon("up"), file ? h("strong", {}, file.name) : h("strong", {}, "Drop a video here, or choose a file"), h("span", { class: "mute small" }, file ? `${(file.size / 2 ** 30).toFixed(2)} GB. Click to change.` : "MP4, MOV, MKV, WebM and more, any length"));
    put(src, mode === "file" ? [drop, pick] : field("Video link", url, "YouTube, Twitch VOD, Kick VOD, or a direct link to a video file. Downloading may be limited by each site's terms, so the original file is the safest choice for your own videos."));
  }
  const go = act(async () => {
    if (!perm.value) throw new Error("Record your permission first, using Add new");
    const o = { discovery: d, edit };
    if (mode === "url") { if (!url.value.trim()) throw new Error("Paste a video link"); location.hash = "#/project/" + (await api("/projects", "POST", { url: url.value.trim(), permission_id: perm.value, options: o })).id; return; }
    if (!file) throw new Error("Choose a video file");
    const r = await new Promise((ok, no) => {
      const x = new XMLHttpRequest(), b = h("i"), t = h("p", { class: "small mute" }, "Starting upload");
      put(prog, h("div", { class: "bar" }, b), h("div", { class: "row" }, t, btn("Stop upload", () => x.abort(), { class: "sm ghost push" })));
      const t0 = Date.now();
      x.upload.onprogress = e => { const p = e.loaded / e.total; b.style.width = p * 100 + "%"; t.textContent = `Uploading ${Math.round(p * 100)}%, about ${mmss((Date.now() - t0) / 1000 * (1 - p) / p)} left`; };
      x.onload = () => { const j = JSON.parse(x.responseText || "{}"); x.status < 300 ? ok(j) : no(new Error(j.detail || "Upload failed")); };
      x.onerror = () => no(new Error("The connection dropped during the upload")); x.onabort = () => { put(prog); no(new Error("Upload stopped")); };
      x.open("PUT", `/api/uploads?name=${encodeURIComponent(file.name)}&permission_id=${perm.value}&options=${encodeURIComponent(JSON.stringify(o))}`); x.send(file);
    });
    location.hash = "#/project/" + r.id;
  });
  draw();
  put(root, h("div", { class: "head" }, h("h1", {}, "New project")), h("div", { class: "cols" }, h("div", {}, h("section", { class: "panel stack" }, seg({ file: "Upload a file", url: "Paste a link" }, mode, v => { mode = v; draw(); }), src, field("Permission", perm.el), prog, h("div", { class: "row" }, btn("Find clips", go, { class: "pri" })))),
    h("div", {}, h("section", { class: "panel" }, h("h2", {}, "Clip settings"), discoveryFields(d)), h("section", { class: "panel stack" }, h("h2", {}, "Look"), field("Layout", h("select", { onchange: e => edit.layout = e.target.value }, options(Object.fromEntries(Object.entries(LAYOUTS).map(([k, v]) => [k, v[0]])), edit.layout))),
      field("Captions", h("select", { onchange: e => edit.caption.preset = e.target.value }, options(Object.fromEntries(Object.entries(st.presets).map(([k, v]) => [k, v.label])), edit.caption.preset)), "You can change both for any single clip later.")))));
}
