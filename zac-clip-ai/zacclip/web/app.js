import { h, put, icon, api, btn, live, toast, field, act, dialog, debounce } from "./lib.js";

const NAV = [["", "Overview", "home"], ["new", "New project", "plus"], ["projects", "Projects", "film"], ["library", "Clip library", "grid"], ["creators", "Creators", "eye"],
  ["calendar", "Calendar", "cal"], ["accounts", "Accounts", "link"], ["analytics", "Analytics", "chart"], ["workers", "AI workers", "chip"], ["settings", "Settings", "gear"]];
const FILE = { "": "overview", project: "projects", clip: "editor" };
const app = document.getElementById("app");
let main, badges = {}, off = [], token = 0;

const link = ([p, t, i], cur) => h("a", { href: "#/" + p, "aria-current": cur === p ? "page" : null }, icon(i), t, badges[p] ? h("b", { title: "Needs your attention" }, badges[p]) : null);
function setTheme(t) { document.documentElement.dataset.theme = t; localStorage.setItem("theme", t); }
function drawNav(cur) {
  const top = { project: "projects", clip: "library" }[cur] ?? cur;
  put(document.querySelector(".side nav"), NAV.map(n => link(n, top)));
  put(document.querySelector(".tabbar"), [NAV[0], NAV[1], NAV[3], NAV[5]].map(n => link([n[0], n[1].replace("New project", "New").replace("Clip library", "Clips"), n[2]], top)),
    h("button", { type: "button", onclick: () => { const d = dialog("Menu", h("nav", { class: "pick" }, NAV.map(n => h("a", { class: "btn", href: "#/" + n[0], onclick: () => d.close(), style: { justifyContent: "flex-start" } }, icon(n[2]), n[1])),
      btn("Switch light or dark", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"), { icon: "sun" }))); } }, icon("more"), "More"));
}
const refreshBadges = debounce(async () => {
  try { const o = await api("/overview"); badges = { library: o.counts.review || 0, calendar: o.counts.attention || 0, workers: o.devices.filter(d => d.status === "pending").length }; drawNav(location.hash.slice(2).split(/[/?]/)[0]); } catch {}
}, 800);

async function route() {
  const [path, qs] = (location.hash.slice(2) || "").split("?"), [name, id] = path.split("/"), mine = ++token;
  off.forEach(f => f()); off = [];
  drawNav(name);
  put(main, h("p", { class: "mute" }, "Loading"));
  try {
    const page = await import(`./pages/${FILE[name] ?? (NAV.some(n => n[0] === name) ? name : "overview")}.js`);
    const root = h("div");
    await page.default(root, { id, q: new URLSearchParams(qs), on: f => off.push(live.on(f)), leave: f => off.push(f), live: () => mine === token });
    if (mine === token) { put(main, root); scrollTo(0, 0); }
  } catch (e) { if (mine === token) put(main, h("div", { class: "empty" }, h("h2", {}, "This page could not load"), h("p", {}, e.message), btn("Try again", route))); console.error(e); }
}

function gate(setup) {
  put(app, h("div", { class: "gate" }, h("div", { class: "art" }, h("strong", {}, "ZAC CLIP AI"), h("h1", {}, "Long videos in. Short clips out."), h("p", {}, "Runs on your own computers. No subscriptions.")),
    h("form", { onsubmit: act(async e => { e.preventDefault(); await api(setup ? "/setup" : "/login", "POST", { password: new FormData(e.target).get("password") }); document.getElementById("toasts")?.replaceChildren(); start(); }) },
      h("h2", {}, setup ? "Create your password" : "Welcome back"), setup && h("p", { class: "mute" }, "This protects your dashboard, because other devices on your network can reach it. There is no email reset, so keep it somewhere safe."),
      field("Password", h("input", { type: "password", name: "password", id: "password", required: true, minLength: 8, autocomplete: setup ? "new-password" : "current-password", autofocus: true }), setup && "At least 8 characters"),
      h("button", { class: "pri", type: "submit" }, setup ? "Create and continue" : "Sign in"))));
}
async function start() {
  let ses;
  try { ses = await api("/session"); } catch (e) { put(app, h("p", { class: "boot" }, e.message)); return setTimeout(start, 3000); }
  if (!ses.signed_in) return gate(ses.setup);
  main = h("main", { id: "main", tabIndex: -1 });
  put(app, h("div", { class: "shell" }, h("aside", { class: "side" }, h("a", { class: "brand", href: "#/" }, h("img", { src: "icon.svg", alt: "" }), "ZAC CLIP AI"), h("nav", { "aria-label": "Main" }),
    h("div", { class: "foot" }, h("div", { class: "row nw" }, btn("Light or dark", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"), { icon: "sun", class: "ghost sm" })),
      btn("Sign out", act(async () => { await api("/logout", "POST"); location.reload(); }), { icon: "out", class: "ghost sm" }))), main), h("nav", { class: "tabbar", "aria-label": "Main" }));
  live.start();
  live.on((k, d) => { if (["clip", "post", "worker", "reconnect"].includes(k) && !d.stats) refreshBadges(); if (k === "log" && d.level === "error") toast(d.message, true); });
  addEventListener("hashchange", route);
  route(); refreshBadges();
}
start();
