import { h, put, api, btn, act, chip, empty, mmss, ago, JOB, bar, clipCard, s, dialog, confirmBox, field, debounce, big, toast } from "../lib.js";
import { discoveryFields } from "./new.js";
import { permLabel } from "../perms.js";

const ST = p => p.status === "failed" ? chip("Failed", "bad") : p.status === "ready" ? chip("Ready", "good") : chip(p.stage === "clips" ? "Editing clips" : JOB[p.stage] || p.stage, "live");
async function list(root, ctx) {
  const load = async () => {
    const ps = await api("/projects");
    put(root, h("div", { class: "head" }, h("h1", {}, "Projects"), h("div", { class: "acts" }, h("a", { class: "btn pri", href: "#/new" }, "New project"))), ps.length ? h("div", { class: "panel" }, h("ul", { class: "list" }, ps.map(p => h("li", {}, h("a", { class: "grow", href: "#/project/" + p.id, style: { textDecoration: "none" } }, h("strong", {}, p.title), h("p", { class: "small " + (p.error ? "danger" : "mute") }, p.error || [p.creator_name, p.duration && mmss(p.duration), p.height && p.height + "p", ago(p.created)].filter(Boolean).join(" · "))),
      p.clips ? h("span", { class: "wide-only mute" }, `${p.clips} clip${p.clips > 1 ? "s" : ""}, best ${Math.round(p.best)}`) : null, ST(p))))) : h("div", { class: "panel" }, empty("No projects yet", "Each video you import becomes a project with its own clips.", h("a", { class: "btn pri", href: "#/new" }, "New project"))));
  };
  await load();
  const again = debounce(() => ctx.live() && load(), 700);
  ctx.on(k => ["project", "reconnect"].includes(k) && again());
}
/** The whole video as one curve of measured interest, with every clip marked where it happens. */
function interestMap(p) {
  const v = p.curve.values, D = p.duration, box = h("div", { class: "map" });
  const g = s("svg", { viewBox: `0 0 ${v.length} 100`, preserveAspectRatio: "none", "aria-hidden": "true" }), sm = v.map((x, i) => Math.max(x, .8 * (v[i - 1] || 0), .8 * (v[i + 1] || 0)));
  g.append(s("path", { d: `M0 100L${sm.map((x, i) => `${i + .5} ${(100 - 78 * x).toFixed(1)}`).join("L")}L${v.length} 100z`, fill: "var(--raise)", stroke: "var(--mute)", "stroke-width": 1.5, "vector-effect": "non-scaling-stroke" }));
  box.append(g, ...p.clips.map(c => h("a", { class: "mark", href: "#/clip/" + c.id, title: `${c.title}, ${mmss(c.start)} to ${mmss(c.end)}`, "aria-label": `Clip at ${mmss(c.start)}, score ${Math.round(c.score)}: ${c.title}`, style: { left: c.start / D * 100 + "%", width: Math.max(.6, (c.end - c.start) / D * 100) + "%" } }, (c.end - c.start) / D > .03 && h("span", {}, Math.round(c.score)))));
  return h("section", { class: "panel" }, h("h2", {}, "Where the moments are"), box, h("div", { class: "axis" }, [0, .25, .5, .75, 1].map(q => h("span", {}, mmss(D * q)))), h("p", { class: "small mute", style: { marginTop: "8px" } }, `Height shows how much is going on, measured from sound, speech and picture. ${p.curve.candidates} possible clips were compared${p.curve.reviewed_by ? `, and ${p.curve.reviewed_by} gave a second opinion` : ""}.`));
}
async function detail(root, ctx) {
  let p;
  const jobsEl = h("ul", { class: "list" });
  const row = j => h("li", { "data-job": j.id }, h("div", { class: "grow stack tight" }, h("div", { class: "row nw" }, h("strong", {}, JOB[j.type]), h("span", { class: "small mute grow cut" }, j.error || j.message), j.status === "failed" ? btn("Retry", act(() => api(`/jobs/${j.id}/retry`, "POST")), { class: "sm" }) : h("span", { class: "small" }, j.status === "running" ? Math.round(j.progress * 100) + "%" : "Waiting")), j.status === "running" && bar(j.progress)));
  const load = async () => {
    p = await api("/projects/" + ctx.id);
    const order = ["import", "transcribe", "analyze", "discover", "clips"], done = k => k === "clips" ? p.status === "ready" : p.jobs.some(j => j.type === k && j.status === "done"), run = k => k === "clips" ? p.stage === "clips" && p.status === "processing" : p.jobs.some(j => j.type === k && ["running", "queued"].includes(j.status));
    const act1 = p.jobs.filter(j => ["running", "queued", "failed"].includes(j.status)), m = p.media.meta || {}, ready = p.clips.filter(c => c.status === "ready").length;
    put(jobsEl, act1.slice(0, 8).map(row));
    put(root, h("div", { class: "head" }, h("h1", {}, p.title), ST(p), h("div", { class: "acts" }, p.curve && btn("Search again", () => again2(), { icon: "redo" }), p.analysis && p.transcript && btn("Add a clip by hand", manual, { icon: "plus" }), p.status === "failed" && btn("Retry", act(() => api(`/projects/${p.id}/retry`, "POST").then(load)), { class: "pri" }), p.status === "processing" && btn("Stop", act(() => api(`/projects/${p.id}/cancel`, "POST").then(load))),
      btn("", () => confirmBox("Delete this project?", `This removes "${p.title}", its ${p.clips.length} clips and their files from your computer. Posts that are already live stay online.`, "Delete project", async () => { await api("/projects/" + p.id, "DELETE"); location.hash = "#/projects"; }), { icon: "trash", class: "icon danger", aria: "Delete project", title: "Delete project" }))),
      h("div", { class: "stack", style: { gap: "18px" } }, p.error && h("p", { class: "note " + (p.status === "failed" ? "bad" : "warn") }, p.error), p.status !== "ready" && h("section", { class: "panel stack" }, h("ol", { class: "steps", style: { margin: 0, padding: 0, listStyle: "none" } }, order.map(k => h("li", { class: done(k) ? "done" : run(k) ? "on" : "" }, done(k) ? "✓" : run(k) ? "●" : "○", { clips: "Edit clips", import: "Import", transcribe: "Transcribe", analyze: "Analyze", discover: "Find clips" }[k]))), jobsEl),
        p.curve && p.clips.length ? interestMap(p) : null, p.clips.length ? h("section", {}, h("div", { class: "row", style: { marginBottom: "12px" } }, h("h2", {}, `${p.clips.length} clip${p.clips.length > 1 ? "s" : ""}`), h("span", { class: "mute" }, ready < p.clips.length ? `${ready} edited` : "")), h("div", { class: "clips" }, p.clips.map(c => clipCard(c, c.status === "found" ? btn("Edit this clip", act(async e => { e.preventDefault(); await api("/clips/" + c.id, "PATCH", { render: true }); load(); }), { class: "sm" }) : null)))) : null,
        p.media.info && h("details", { class: "panel" }, h("summary", { style: { cursor: "pointer", fontWeight: 650 } }, "About this video"), h("div", { class: "scroll", style: { marginTop: "10px" } }, h("table", {}, h("tbody", {}, [["Creator", p.creator_name || "Not known"], ["Length", mmss(p.duration)], ["Picture", `${p.width} × ${p.height}, ${Math.round(p.media.info.fps)} frames a second`], ["Link", p.url], ["Permission", permLabel(p.permission)], ["Creator transcripts", (m.transcripts || []).join(", ") || "None supplied"],
          ["Transcript", p.transcript && (p.transcript.words ? `${big(p.transcript.words)} words, ${p.transcript.language || "language not certain"}, ${p.transcript.model}` + (p.transcript.speed_x ? ` at ${p.transcript.speed_x}× real time` : "") : "No speech")], ["Kind", p.analysis && { gameplay: "Gameplay with webcam", talking: "People talking", other: "No regular face on camera" }[p.analysis.kind]]].filter(r => r[1]).map(r => h("tr", {}, h("th", {}, r[0]), h("td", {}, r[1])))))))));
  };
  const again2 = () => { const d = { ...p.effective.discovery }; dialog("Search for clips again", h("div", { class: "stack" }, h("p", { class: "mute" }, "Clips you approved, changed or posted are kept. Untouched suggestions are replaced."), discoveryFields(d)), { submit: "Search again", onsubmit: async () => { await api(`/projects/${p.id}/rediscover`, "POST", { discovery: d }); load(); } }); };
  const manual = () => dialog("Add a clip by hand", h("div", { class: "stack" }, h("video", { src: "/media/" + p.media.proxy, controls: true, preload: "metadata", id: "mv", style: { borderRadius: "10px", maxHeight: "300px", width: "100%" } }), h("div", { class: "two" }, ...[["start", 0], ["end", Math.min(30, p.duration)]].map(([k, v]) => field(k === "start" ? "Start (seconds)" : "End (seconds)", h("div", { class: "row nw" }, h("input", { name: k, type: "number", step: ".1", min: 0, max: p.duration, value: String(v), required: true }), btn("Use current", e => { e.currentTarget.previousSibling.value = document.getElementById("mv").currentTime.toFixed(1); }, { class: "sm" })))))),
    { submit: "Create clip", onsubmit: async f => { const r = await api(`/projects/${p.id}/clip`, "POST", { start: +f.get("start"), end: +f.get("end") }); location.hash = "#/clip/" + r.id; } });
  await load();
  const again = debounce(() => ctx.live() && !document.querySelector("dialog[open]") && load(), 900);
  ctx.on((k, d) => { if (k === "job" && d.project_id === ctx.id && d.status === "running") { const e = jobsEl.querySelector(`[data-job="${d.id}"]`); e ? e.replaceWith(row(d)) : again(); } else if (k === "reconnect" || d.project_id === ctx.id || d.id === ctx.id) again(); });
}
export default (root, ctx) => ctx.id ? detail(root, ctx) : list(root, ctx);
