import { h, put, api, btn, live, mmss, big, when, ago, JOB, bar, chip, postChip, empty, clipCard, media, debounce, PLAT } from "../lib.js";

export function jobRow(j) {
  return h("li", { "data-job": j.id }, h("div", { class: "grow stack tight" }, h("div", { class: "row nw" }, h("strong", {}, JOB[j.type] || j.type), h("span", { class: "mute cut grow" }, j.project_title || ""),
    j.status === "running" ? h("span", { class: "small" }, Math.round(j.progress * 100) + "%") : chip("Waiting")), j.status === "running" && bar(j.progress), h("span", { class: "small mute" }, j.status === "running" ? j.message : j.error ? `Retrying after: ${j.error}` : "")));
}
export default async function (root, ctx) {
  const work = h("ul", { class: "list" }), slots = {};
  const load = async () => {
    const o = await api("/overview"), c = o.counts, up = o.devices.filter(d => d.online && d.status === "approved");
    const alerts = [];
    if (!up.length) alerts.push(h("p", { class: "note warn" }, "No AI worker is running, so nothing will be processed. Start one with ", h("code", {}, "python -m zacclip start"), "."));
    for (const d of o.devices.filter(d => d.status === "pending")) alerts.push(h("p", { class: "note warn" }, `${d.name} wants to join as a worker. `, h("a", { href: "#/workers" }, "Review it")));
    if (o.disk_free_gb < 15) alerts.push(h("p", { class: "note bad" }, `Only ${o.disk_free_gb} GB of disk space is left.`));
    if (c.attention) alerts.push(h("p", { class: "note warn" }, `${c.attention} post${c.attention > 1 ? "s need" : " needs"} your attention. `, h("a", { href: "#/calendar" }, "Open the calendar")));
    put(work, o.active.slice(0, 7).map(jobRow));
    if (o.active.length > 7) work.append(h("li", { class: "mute small" }, `${o.active.length - 7} more in the queue`));
    if (!o.active.length) work.append(h("li", { class: "mute" }, "Nothing is processing right now."));
    if (!c.projects) return put(root, h("div", { class: "head" }, h("h1", {}, "Overview")), alerts, h("div", { class: "panel" }, empty("Add your first video", "Upload a recording or paste a link to a video you own or have permission to clip. Finding, editing and captioning the clips happens on your own computers.",
      h("a", { class: "btn pri", href: "#/new" }, "New project"))));
    put(root, h("div", { class: "head" }, h("h1", {}, c.review ? `${c.review} clip${c.review > 1 ? "s" : ""} to review` : "You're all caught up"), h("div", { class: "acts" }, h("a", { class: "btn pri", href: "#/new" }, "New project"))), h("div", { class: "stack", style: { gap: "18px" } }, alerts,
      o.best.length ? h("section", { "aria-label": "Best clips to review" }, h("div", { class: "strip" }, o.best.map(x => clipCard(x)))) : null,
      h("div", { class: "cols" }, h("div", {}, h("section", { class: "panel" }, h("h2", {}, "Processing now"), work),
        h("section", { class: "panel" }, h("h2", {}, "Coming up"), o.next.length ? h("ul", { class: "list" }, o.next.map(p => h("li", {}, p.poster ? h("img", { class: "thumb", src: media(p.poster), alt: "" }) : h("span", { class: "thumb" }), h("div", { class: "grow" }, h("p", { class: "cut" }, h("strong", {}, p.title)), h("p", { class: "small mute" }, `${PLAT[p.platform]} · ${when(p.scheduled_at)}`)), postChip(p.status)))) : h("p", { class: "mute" }, "No posts are planned. Open a clip and choose Plan a post."))),
      h("div", {}, h("section", { class: "panel" }, h("h2", {}, "Totals"), h("dl", { class: "stats" }, [["Finished clips", c.clips], ["Scheduled", c.scheduled], ["Published", c.published], ["Views", c.views]].map(([a, b]) => h("div", {}, h("dt", {}, a), h("dd", { class: "num" }, big(b)))))),
        h("section", { class: "panel" }, h("h2", {}, "Computers"), h("ul", { class: "list" }, o.devices.map(d => h("li", {}, h("div", { class: "grow" }, h("strong", {}, d.name), h("p", { class: "small mute" }, d.online ? `Processor ${Math.round(d.stats.cpu ?? 0)}%, memory ${Math.round(d.stats.ram ?? 0)}%` + (d.stats.gpu ? `, graphics ${d.stats.gpu.util}%` : "") : `Last seen ${ago(d.last_seen)}`)), chip(d.status !== "approved" ? d.status : d.online ? d.jobs.length ? "Working" : "Idle" : "Offline", d.online ? "good" : "bad")))), h("p", { class: "small mute", style: { marginTop: "10px" } }, `${o.disk_free_gb} GB free on the server`)),
        h("section", { class: "panel" }, h("h2", {}, "Activity"), h("ul", { class: "list small" }, o.events.slice(0, 9).map(e => h("li", {}, h("span", { class: "grow" + (e.level === "error" ? " danger" : "") }, e.message), h("span", { class: "mute" }, ago(e.ts))))))))));
  };
  await load();
  const again = debounce(() => ctx.live() && load(), 1200);
  ctx.on((k, d) => {
    if (k === "job" && d.status === "running") { const li = work.querySelector(`[data-job="${d.id}"]`); if (li && li.querySelector(".bar")) return li.replaceWith(jobRow({ ...d, project_title: li.querySelector(".cut").textContent })); }
    if (k !== "worker" || !d.stats) again();
  });
}
