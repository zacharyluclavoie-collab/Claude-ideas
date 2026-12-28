import { h, put, api, btn, act, field, seg, toggle, options, dialog, toast, when, localInput, PLAT, media } from "./lib.js";
const MODE = { direct: "Post automatically", draft: "Send to TikTok drafts", manual: "I'll post it by hand" };
const PRIV = { PUBLIC_TO_EVERYONE: "Everyone", MUTUAL_FOLLOW_FRIENDS: "Friends", FOLLOWER_OF_CREATOR: "Followers", SELF_ONLY: "Only me", public: "Public", unlisted: "Unlisted", private: "Private" };

/** Plan one clip for one account. */
export async function planPost(c, done) {
  const { accounts, platforms } = await api("/accounts"), S = c.selected, box = h("div", { class: "stack" });
  const opts = [...accounts.filter(a => a.status === "connected").map(a => [a.id, `${PLAT[a.platform]}: ${a.name}`, a.platform]), ...Object.keys(PLAT).map(p => ["hand:" + p, `${PLAT[p]}, by hand`, p])];
  let pick = opts[0][0], mode, chk, info, force = false, my = 0;
  const v = { time: "auto", at: null, privacy: "", title: S.title || c.title, o: {}, approve: true };
  const load = async () => {
    const n = ++my, plat = opts.find(o => o[0] === pick)[2], hand = pick.startsWith("hand:");
    put(box, sel(), h("p", { class: "mute" }, "Checking the account"));
    let err; info = { privacy: [], modes: ["manual"] };
    chk = await api(`/posts/check?clip_id=${c.id}&platform=${plat}&account_id=${hand ? "" : pick}`);
    if (!hand) try { info = await api(`/accounts/${pick}/options`); } catch (e) { err = e.message; }
    if (n !== my) return;
    mode = info.modes[0]; v.at ??= chk.next_slot; v.privacy = plat === "tiktok" ? "" : info.privacy[0]; v.desc = S.descriptions?.[plat] || ""; v.tags = (S.hashtags?.[plat] || []).map(t => "#" + t).join(" "); v.o = {}; force = false;
    draw(plat, err);
  };
  const sel = () => field("Where", h("select", { onchange: e => { pick = e.target.value; load(); } }, options(Object.fromEntries(opts), pick)));
  const draw = (plat, err) => put(box, sel(), err && h("p", { class: "note bad" }, err), chk.duplicates.length ? h("div", { class: "note warn" }, h("p", {}, chk.duplicates[0].why + `: "${chk.duplicates[0].title}".`), toggle("Post it anyway", force, x => force = x)) : null,
    info.modes.length > 1 && field("How", seg(Object.fromEntries(info.modes.map(m => [m, MODE[m]])), mode, m => { mode = m; draw(plat, err); }), { draft: "TikTok sends it to your app inbox. You add the finishing touches and post it there.", manual: "When it is due, download the clip and copy the text from the calendar." }[mode]),
    field("When", seg({ auto: "Best free slot", pick: "Pick a time", now: "Now" }, v.time, x => { v.time = x; draw(plat, err); }), v.time === "auto" ? when(chk.next_slot) : null), v.time === "pick" && h("input", { type: "datetime-local", "aria-label": "Date and time", value: localInput(v.at), onchange: e => v.at = new Date(e.target.value).getTime() / 1000 }),
    plat !== "tiktok" && field("Title", h("input", { value: v.title, maxLength: 100, oninput: e => v.title = e.target.value })), !(plat === "tiktok" && mode === "draft") && [field(plat === "tiktok" ? "Caption" : "Description", h("textarea", { rows: 3, oninput: e => v.desc = e.target.value }, v.desc)), field("Hashtags", h("input", { value: v.tags, oninput: e => v.tags = e.target.value }))],
    mode === "direct" && field("Who can see it", h("select", { required: true, onchange: e => v.privacy = e.target.value }, plat === "tiktok" && h("option", { value: "" }, "Choose"), info.privacy.map(p => h("option", { value: p, selected: p === v.privacy }, PRIV[p] || p)))),
    mode === "direct" && plat === "youtube" && toggle("Made for kids", v.o.made_for_kids, x => v.o.made_for_kids = x, "YouTube requires an honest answer"),
    mode === "direct" && plat === "tiktok" && [h("p", { class: "small mute" }, `Posting as ${info.nickname}`), ...[["disable_comment", "Turn off comments", info.comment_disabled], ["disable_duet", "Turn off Duet", info.duet_disabled], ["disable_stitch", "Turn off Stitch", info.stitch_disabled]].filter(x => !x[2]).map(([k, t]) => toggle(t, v.o[k], x => v.o[k] = x)), toggle("Promotes my own brand", v.o.own_brand, x => v.o.own_brand = x), toggle("Paid partnership", v.o.paid_partnership, x => v.o.paid_partnership = x), h("p", { class: "small mute" }, "By posting, you agree to TikTok's Music Usage Confirmation.")],
    toggle("Approved to go out", v.approve, x => v.approve = x, "Turn off to keep it as a draft in the calendar"));
  dialog("Plan a post", box, { submit: "Add to calendar", onsubmit: async () => {
    const hand = pick.startsWith("hand:"), plat = opts.find(o => o[0] === pick)[2];
    if (mode === "direct" && !v.privacy) throw new Error("Choose who can see it");
    await api("/posts", "POST", { clip_id: c.id, platform: plat, account_id: hand ? null : pick, mode, auto_time: v.time === "auto", scheduled_at: v.time === "pick" ? v.at : null, title: v.title, description: v.desc, hashtags: v.tags.split(/[\s,]+/).filter(Boolean), privacy: v.privacy || null, options: v.o, approve: v.approve, force });
    toast("Added to your calendar"); done?.();
  } });
  load();
}
