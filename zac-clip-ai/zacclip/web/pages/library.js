import { h, put, api, btn, act, seg, empty, clipCard, debounce, options, toast } from "../lib.js";
import { planPost } from "../post.js";
const mem = { q: "", review: "pending", category: "", sort: "score", n: 48 };
export default async function (root, ctx) {
  const grid = h("div"), { categories } = await api("/settings");
  const load = async () => {
    const r = await api(`/clips?q=${encodeURIComponent(mem.q)}&review=${mem.review}&category=${mem.category}&sort=${mem.sort}&limit=${mem.n}`);
    const rev = (c, v) => act(async e => { e.preventDefault(); await api("/clips/" + c.id, "PATCH", { review: v }); load(); });
    put(grid, r.items.length ? h("div", { class: "clips" }, r.items.map(c => clipCard(c, c.status !== "ready" ? null : h("div", { class: "row" }, c.review !== "approved" && btn("Approve", rev(c, "approved"), { class: "sm" }), c.review === "approved" && btn("Plan a post", async e => { e.preventDefault(); planPost(await api("/clips/" + c.id)); }, { class: "sm" }), c.review !== "rejected" && btn("Reject", rev(c, "rejected"), { class: "sm ghost" }))))) : h("div", { class: "panel" }, mem.q || mem.category || mem.review !== "pending" ? empty("No clips match", "Try a different search or filter.") : empty("Nothing to review", "New clips land here as soon as they are edited.", h("a", { class: "btn pri", href: "#/new" }, "New project"))),
      r.total > r.items.length && h("p", { style: { textAlign: "center", marginTop: "20px" } }, btn(`Show more (${r.total - r.items.length} left)`, () => { mem.n += 48; load(); })));
  };
  put(root, h("div", { class: "head" }, h("h1", {}, "Clip library")), h("div", { class: "row", style: { marginBottom: "18px" } }, seg({ pending: "To review", approved: "Approved", rejected: "Rejected", "": "All" }, mem.review, v => { mem.review = v; load(); }), h("input", { type: "search", id: "q", placeholder: "Search titles and spoken words", value: mem.q, "aria-label": "Search clips", style: { flex: "1 1 220px", width: "auto" }, oninput: debounce(e => { mem.q = e.target.value; load(); }, 250) }),
    h("select", { "aria-label": "Kind of moment", style: { width: "auto" }, onchange: e => { mem.category = e.target.value; load(); } }, options({ "": "Every kind", ...categories }, mem.category)), h("select", { "aria-label": "Sort by", style: { width: "auto" }, onchange: e => { mem.sort = e.target.value; load(); } }, options({ score: "Best score", new: "Newest", short: "Shortest" }, mem.sort))), grid);
  await load();
  const again = debounce(() => ctx.live() && load(), 1500);
  ctx.on((k, d) => (k === "clip" && d.status === "ready" || k === "reconnect") && again());
}
