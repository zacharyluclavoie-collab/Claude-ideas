import { h, api, field, options, dialog, toggle } from "./lib.js";
export const KIND = { own: "I made it, or I own the rights", written: "The creator gave me written permission", license: "It is licensed for reuse", public_domain: "It is in the public domain" };
export const permLabel = p => `${p.holder} (${{ own: "own content", written: "written permission", license: "license", public_domain: "public domain" }[p.kind]})`;
/** Dialog that records a permission and resolves with its id. */
export const addPermission = () => new Promise(res => {
  const d = dialog("Record permission", h("div", { class: "stack" }, h("p", { class: "mute" }, "Every video needs a permission record. Posting stops by itself if a permission expires or you revoke it."),
    field("Who owns the content?", h("input", { name: "holder", required: true, maxLength: 200, placeholder: "Your name, or the creator's" })), field("What allows you to use it?", h("select", { name: "kind" }, options(KIND, "own"))),
    field("Proof", h("textarea", { name: "notes", placeholder: "Where and when permission was given, or a link to the license" }), "Needed for written permission and licenses"), field("Expires on", h("input", { type: "date", name: "until" }), "Leave empty if it does not expire"),
    toggle("I confirm this is true", false, null, "Only clip content you own or are allowed to repurpose", "confirm")), { submit: "Save permission", onsubmit: async f => {
      const u = f.get("until");
      const r = await api("/permissions", "POST", { holder: f.get("holder"), kind: f.get("kind"), notes: f.get("notes"), valid_until: u ? new Date(u + "T23:59:59").getTime() / 1000 : null, confirm: f.get("confirm") === "on" });
      res(r.id);
    } });
  d.addEventListener("close", () => setTimeout(() => res(null)));
});
export async function permSelect(value, name = "permission_id") {
  const sel = h("select", { name, required: true });
  const fill = async v => { const ps = (await api("/permissions")).filter(p => !p.problem); sel.replaceChildren(...(ps.length ? [] : [h("option", { value: "" }, "None recorded yet")]), ...ps.map(p => h("option", { value: p.id, selected: p.id === v }, permLabel(p)))); };
  await fill(value);
  return { el: h("div", { class: "row nw" }, sel, h("button", { type: "button", onclick: async () => { const id = await addPermission(); if (id) fill(id); } }, "Add new")), get value() { return sel.value; } };
}
