"""Find every clip worth making, score each out of 100 and say why in terms of measured evidence."""
import json

import numpy as np

from .. import llm, text

WEIGHTS = {"hook": .20, "entertainment": .18, "emotion": .11, "pacing": .12, "clarity": .12, "retention": .13, "shareability": .08, "visual": .06}
NAMES = {"funny": "Funny moment", "reaction": "Emotional reaction", "surprise": "Unexpected event", "gameplay": "Exciting gameplay",
         "achievement": "Achievement", "story": "Story", "conversation": "Interesting conversation", "energy": "High energy"}


def _smooth(x, k=3):
    return np.convolve(np.pad(x, k // 2, mode="edge"), np.ones(k) / k, "valid")[:len(x)]


def _rel(x, win=120, scale=3.0):
    """How far each second stands out from its surroundings, 0..1 (robust z-score over a rolling window)."""
    n, out = len(x), np.zeros(len(x))
    for a in range(0, n, win // 4):
        seg = x[max(0, a - win // 2):a + win // 2]
        med = np.median(seg)
        mad = np.median(np.abs(seg - med)) * 1.48 + 0.08 * (np.abs(med) + 1e-6) + 0.3
        out[a:a + win // 4] = (x[a:a + win // 4] - med) / mad
    return np.clip(out / scale, 0, 1)


def signals(sig, words, sents, dur, heat):
    n = int(np.ceil(dur))
    fit = lambda x: np.pad(np.array(x, float)[:n], (0, max(0, n - len(x))))
    rms, motion, tags = fit(sig["rms"]), fit(sig["motion"]), {k: fit(v) for k, v in sig["tags"].items()}
    loud, mot = _rel(np.maximum(rms, -55)), _rel(motion)
    prior = np.array([rms[max(0, i - 4):i].mean() if i else rms[0] for i in range(n)])
    sudden = np.clip((rms - prior - 6) / 14, 0, 1) * (rms > -35)
    txt = {k: np.zeros(n + 1) for k in text.CUES}
    dens = np.zeros(n + 1)
    for a, b in sents:
        s = text.join(words[a:b])
        i, j = int(words[a]["s"]), min(n, int(words[b - 1]["e"]) + 1)
        for k in txt:
            txt[k][i:j] = np.maximum(txt[k][i:j], text.cue(k, s)[0])
    for w in words:
        dens[min(n, int(w["s"]))] += 1
    txt, dens = {k: v[:n] for k, v in txt.items()}, dens[:n]
    h = np.zeros(n)
    for s, e, v in heat or []:
        h[int(s):int(e) + 1] = v
    game = 1.0 if sig["kind"] == "gameplay" else .55 if sig["kind"] == "other" else .15
    rate = np.clip(_smooth(dens, 5) / 3.5, 0, 1)
    cats = {
        "funny": 1.1 * tags["laugh"] + .35 * txt["funny"] + .15 * loud,
        "reaction": .9 * tags["scream"] + .6 * tags["gasp"] + .45 * loud * rate + .45 * txt["emotion"],
        "surprise": .75 * txt["surprise"] + .45 * sudden + .4 * tags["gasp"] + .2 * loud,
        "gameplay": game * (.6 * tags["action"] + .5 * mot + .3 * loud + .3 * tags["cheer"]),
        "achievement": .7 * txt["achievement"] + .55 * tags["cheer"] + .3 * loud,
        "story": .6 * txt["story"] + .15 * txt["emotion"] + .15 * rate,
        "conversation": .4 * txt["insight"] + .3 * txt["hook"] + .2 * rate,
        "energy": .45 * loud + .3 * mot + .2 * rate,
    }
    cats = {k: np.clip(_smooth(v), 0, 1) for k, v in cats.items()}
    interest = np.clip(np.max(list(cats.values()), 0) + .35 * np.clip((h - .4) / .6, 0, 1), 0, 1)
    return {"n": n, "cats": cats, "interest": interest, "loud": loud, "motion": mot, "sudden": sudden, "tags": tags, "txt": txt, "rate": rate,
            "heat": h, "luma": fit(sig["luma"]), "sharp": fit(sig["sharp"]), "rms": rms, "has_heat": bool(heat)}


def _windows(S, words, sents, sig, lo, hi, dur):
    """Every sentence-aligned window, reduced to the best ending for each start."""
    n, I = S["n"], np.concatenate([[0], np.cumsum(S["interest"])])
    out = []
    starts = [(words[a]["s"], words[b - 1]["e"], text.hook(text.join(words[a:min(b, a + 16)]))[0]) for a, b in sents]
    if starts:
        ends = np.array([e for _, e, _ in starts])
        nxt = np.array([s for s, _, _ in starts[1:]] + [dur])
        for i, (s, _, hk) in enumerate(starts):
            j = np.arange(i, min(len(ends), i + 200))
            j = j[(ends[j] - s >= lo * .97) & (ends[j] - s <= hi)]
            if not len(j):
                continue
            L = ends[j] - s
            a = int(s)
            b = np.minimum(n, ends[j].astype(int) + 1)
            mean = (I[b] - I[a]) / np.maximum(1, b - a)
            peak = np.array([S["interest"][a:q].max(initial=0) for q in b])
            late = np.array([S["interest"][max(a, q - 8):q].max(initial=0) for q in b])    # ends on or just after the payoff
            q = .30 * hk + .27 * peak + .23 * mean + .14 * late + .06 * np.clip((nxt[j] - ends[j]) / .8, 0, 1) - .05 * np.clip((L - 45) / 90, 0, 1)
            k = int(np.argmax(q))
            out.append((float(q[k]), s, float(ends[j[k]])))
    # Moments without speech: build around peaks, snapped to scene cuts or quiet seconds.
    speech = np.zeros(n + 1, bool)
    for w in words:
        speech[int(w["s"]):int(w["e"]) + 1] = True
    cuts = np.array(sig["cuts"] or [-999.0])
    x, order = S["interest"], np.argsort(-S["interest"])
    for p in order[:max(5, n // 20)]:
        if x[p] < .4 or speech[max(0, p - 6):p + 6].mean() > .3:
            continue
        L = max(lo, min(hi, 24))
        s = max(0, p - L * .6)
        c = cuts[np.argmin(np.abs(cuts - s))]
        s = float(c) if abs(c - s) < 3 else s
        e = min(dur, s + L)
        if e - s >= lo * .97:
            out.append((float(.2 + .3 * x[p] + .25 * x[int(s):int(e)].mean()), s, e))
    return sorted(out, reverse=True)


def _mmss(t):
    return f"{int(t) // 60}:{int(t) % 60:02d}"


def score(S, words, sents, sig, info, s, e, learned=None):
    """Eight sub-scores, a total, a category and the evidence behind them."""
    a, b = int(s), max(int(s) + 1, min(S["n"], int(np.ceil(e))))
    ws = [w for w in words if w["s"] >= s - .05 and w["e"] <= e + .3]
    L, x = e - s, S["interest"][a:b]
    first = text.join([w for w in ws if w["s"] < s + 5][:16])
    full = text.join(ws)
    R = []

    def why(k, good, msg, at=None):
        R.append({"k": k, "good": good, "text": msg + (f" at {_mmss(at - s)}" if at is not None else ""), "at": at})
    g = lambda v: float(np.clip(v, 0, 1))
    peak_at = lambda arr: a + int(np.argmax(arr[a:b]))
    # category: strongest signal, judged by both its peak and how much of the clip it fills
    cs = {k: .65 * v[a:b].max() + .35 * np.sort(v[a:b])[-max(3, len(x) // 3):].mean() for k, v in S["cats"].items()}
    if not ws:
        cs = {k: v for k, v in cs.items() if k not in ("story", "conversation")}
    cs["energy"] *= .85
    cat = max(cs, key=cs.get)
    # hook
    hk, reason = text.hook(first) if first else (.3, "")
    lead = (ws[0]["s"] - s) if ws else 9
    e0 = float(max(S["loud"][a:a + 3].max(initial=0), S["motion"][a:a + 3].max(initial=0), x[:3].max(initial=0)))
    hook = g(.66 * hk + .34 * e0 + (.05 if lead < .5 else 0)) if ws else g(.2 + .6 * e0)
    if reason:
        why("hook", hk >= .5, f"Opening line {reason}" if not reason.startswith("opens") else f"Clip {reason}")
    elif hook < .45:
        why("hook", False, "Opening line is plain, so consider one of the alternative hooks")
    if e0 > .6:
        why("hook", True, "Energy is already high in the first 3 seconds")
    # entertainment
    top = np.sort(x)[-max(3, len(x) // 4):].mean()
    ent = g(.25 + .75 * (.6 * top + .4 * cs[cat]))
    for k, name in (("laugh", "Laughter"), ("cheer", "Cheering or applause"), ("scream", "Shouting"), ("action", "Action sounds")):
        v = S["tags"][k][a:b].max()
        if v > .3:
            why("entertainment", True, f"{name} detected ({v:.0%} confidence)", peak_at(S["tags"][k]))
    if x.max() < .35:
        why("entertainment", False, "No standout moment was detected in the audio or picture")
    # emotion
    em = max(S["tags"]["scream"][a:b].max(), S["tags"]["gasp"][a:b].max(), S["tags"]["laugh"][a:b].max(),
             .85 * S["txt"]["emotion"][a:b].max(), .85 * S["txt"]["surprise"][a:b].max(), .55 * S["loud"][a:b].max())
    emo = g(.25 + .75 * em)
    for k in ("surprise", "emotion", "achievement", "story"):
        w, _, m = text.cue(k, full)
        if w:
            why("emotion" if k != "story" else "retention", True, {"surprise": "Surprised reaction", "emotion": "Emotional language",
                "achievement": "Achievement language", "story": "Storytelling language"}[k] + f" (\"{m.lower()}\")")
    if S["loud"][a:b].max() > .8:
        why("emotion", True, "Voice or game volume jumps well above normal", peak_at(S["loud"]))
    # pacing
    if ws:
        gaps = [q["s"] - p["e"] for p, q in zip(ws, ws[1:])]
        dead = sum(d for d in gaps if d > .6) / L
        wps = len(ws) / max(1, L - sum(d for d in gaps if d > .6))
        pace = g(1 - abs(wps - 3.0) / 3.2) * (1 - .5 * g(dead / .5)) + .12 * S["motion"][a:b].mean()
        why("pacing", 2 <= wps <= 4.3, f"Speaks at {wps * 60:.0f} words a minute")
        if dead > .15:
            why("pacing", False, f"{dead:.0%} of the clip is dead air, which silence removal will cut")
    else:
        pace, dead = g(.3 + .6 * S["motion"][a:b].mean()), 1
    # clarity
    conf = np.mean([w["p"] for w in ws]) if ws else .5
    starts_clean = not ws or any(abs(words[i]["s"] - ws[0]["s"]) < .01 for i, _ in sents)
    ends_clean = not ws or any(abs(words[j - 1]["e"] - ws[-1]["e"]) < .01 for _, j in sents)
    weak = bool(ws) and text.clean(ws[0]["w"]) in text.WEAK_START
    clar = g(.38 + .22 * starts_clean + .2 * ends_clean + .2 * conf - .18 * weak - (.25 if not ws else 0))
    if weak:
        why("clarity", False, f"Starts on \"{ws[0]['w'].strip(',.')}\", so new viewers may miss context")
    elif starts_clean and ends_clean and ws:
        why("clarity", True, "Starts and ends on complete sentences")
    # retention
    pk = float(np.argmax(_smooth(S["interest"][a:b], 3))) / max(1, len(x))
    dull = max((len(r) for r in "".join("1" if v < .15 else "0" for v in x).split("0")), default=0)
    ln = g(1 - abs(np.log(L / 32)) / 1.9)
    ret = g(.3 * hook + .25 * ln + .2 * (pk > .4) + .25 * (1 - g((dull - 4) / 15)) + .05)
    if pk > .45 and x.max() > .4:
        why("retention", True, "The payoff lands late, which rewards watching to the end", a + int(pk * len(x)))
    if dull > 9:
        why("retention", False, f"A {dull}-second stretch has little happening")
    # shareability
    base = {"funny": .8, "surprise": .78, "achievement": .7, "reaction": .72, "gameplay": .62, "story": .66, "conversation": .55, "energy": .5}[cat]
    heat = float(S["heat"][a:b].max()) if S["has_heat"] else 0
    share = g(.45 * base + .35 * cs[cat] + .1 * hook + .25 * max(0, heat - .4) + .08)
    if S["has_heat"] and heat > .6:
        why("shareability", True, f"Viewers replayed this part more than most of the video ({heat:.0%} of peak)", peak_at(S["heat"]))
    # visual
    luma, sharp = np.median(S["luma"][a:b]), np.median(S["sharp"][a:b])
    fr = [len(q) > 0 for t, q in sig["faces"] if s <= t <= e]
    vis = g(.25 * g((info["height"] or 0) / 1080) + .25 * g(1 - abs(luma - 115) / 115) + .25 * g(np.log10(sharp + 1) / 2.8)
            + .15 * (np.mean(fr) if fr else 0) + .1 + .1 * S["motion"][a:b].max())
    if luma < 40:
        why("visual", False, "Picture is quite dark")
    if info["height"] < 720:
        why("visual", False, f"Source is only {info['height']}p, so the vertical crop will look soft")
    if fr and np.mean(fr) > .6:
        why("visual", True, "A face is on screen for most of the clip")
    sub = {"hook": hook, "entertainment": ent, "emotion": emo, "pacing": g(pace), "clarity": clar, "retention": ret, "shareability": share, "visual": vis}
    W = dict(WEIGHTS)
    for k, m in ((learned or {}).get("weights") or {}).items():
        if k in W:
            W[k] *= float(np.clip(m, .6, 1.6))
    total = sum(sub[k] * W[k] for k in W) / sum(W.values())
    lift = float(np.clip(((learned or {}).get("categories") or {}).get(cat, 0), -.12, .12))
    if abs(lift) > .02:
        why("shareability", lift > 0, f"{NAMES[cat]} clips have done {'better' if lift > 0 else 'worse'} than average on your accounts")
    total = g(total * (1 + lift))
    return {"score": round(100 * total, 1), "scores": {k: round(100 * v) for k, v in sub.items()}, "category": cat, "reasons": R,
            "features": {"len": round(L, 1), "wpm": round(len(ws) / L * 60), "dead_air": round(dead, 2), "peak": round(float(x.max()), 2),
                         "peak_at": round(pk, 2)}, "text": full, "first": first}


def _llm_review(ctx, c):
    """Optional second opinion from the local language model. Bounded so it can only nudge the measured score."""
    try:
        r = ctx.llm.json("You judge short vertical video clips. Reply with JSON only: {\"hook\":0-100,\"entertainment\":0-100,\"clarity\":0-100,"
                         "\"shareability\":0-100,\"standalone\":true|false,\"why\":\"one plain sentence under 20 words\"}. Judge only the text given.",
                         "Transcript of the clip:\n" + c["text"][:3000])
        got = {k: float(np.clip(float(r[k]), 0, 100)) for k in ("hook", "entertainment", "clarity", "shareability")}
    except (llm.Unavailable, KeyError, TypeError, ValueError, json.JSONDecodeError):
        return
    old = dict(c["scores"])
    for k, v in got.items():
        c["scores"][k] = round(.7 * c["scores"][k] + .3 * v)
    c["score"] = round(float(np.clip(c["score"] + sum((c["scores"][k] - old[k]) * WEIGHTS[k] for k in got), 0, 100)), 1)
    if r.get("standalone") is False:
        c["reasons"].append({"k": "clarity", "good": False, "text": "The language model thinks this needs outside context", "at": None})
    if isinstance(r.get("why"), str) and r["why"].strip():
        c["reasons"].append({"k": "clarity", "good": c["score"] >= 60, "text": "Language model: " + r["why"].strip()[:200], "at": None})


def run(ctx, p):
    sig, words, dur, info, o = p["signals"], p["words"], p["duration"], p["info"], p["options"]
    lo, hi = o["min_len"], max(o["max_len"], o["min_len"] + 1)
    sents = text.sentences(words)
    ctx.progress(.1, "Combining audio, speech and picture signals")
    S = signals(sig, words, sents, dur, p.get("heatmap"))
    if dur < lo:
        cand = [(1, 0.0, dur)]
    else:
        cand = _windows(S, words, sents, sig, lo, hi, dur)
    picked, seen = [], 0
    for _, s, e in cand:
        ctx.check()
        if any(min(e, q["end"]) - max(s, q["start"]) > .2 * min(e - s, q["end"] - q["start"]) for q in picked):
            continue
        c = score(S, words, sents, sig, info, s, e, p.get("learned"))
        seen += 1
        if c["score"] < o["min_score"] - 6:
            continue
        if c["text"] and any(text.similarity(c["text"], q["text"]) > .55 or text.repeats(c["text"], q["text"]) for q in picked):
            continue        # same story told twice
        # keep the reaction that follows the last word, and a breath before the first
        end = e + .35
        for t in range(int(e), min(S["n"], int(e) + 3)):
            if max(S["tags"]["laugh"][t], S["tags"]["cheer"][t]) > .35 and not any(e + .3 < w["s"] < t + 1 for w in words):
                end = t + 1
        end = min([end] + [w["s"] - .02 for w in words if w["s"] >= e - .01])       # never clip into the next sentence
        prev = max((w["e"] for w in words if w["e"] <= s + .01), default=0)
        c["start"], c["end"] = round(max(prev, s - .2, 0), 2), round(min(end, dur, s + hi + 1), 2)
        picked.append(c)
        ctx.progress(.1 + .3 * min(1, len(picked) / 40), f"Found {len(picked)} candidates")
    if ctx.llm:
        for i, c in enumerate(sorted(picked, key=lambda c: -c["score"])[:40]):
            ctx.check()
            ctx.progress(.4 + .55 * i / max(1, min(40, len(picked))), f"Language model reviewing clip {i + 1}")
            if c["text"]:
                _llm_review(ctx, c)
    keep = sorted((c for c in picked if c["score"] >= o["min_score"]), key=lambda c: -c["score"])
    if o.get("max_clips"):
        keep = keep[:o["max_clips"]]
    for c in keep:
        c["words"] = [w for w in words if w["s"] >= c["start"] - .02 and w["e"] <= c["end"] + .1 and w["s"] < c["end"]]
    step = max(1, S["n"] // 1200)
    curve = [round(float(S["interest"][i:i + step].max()), 2) for i in range(0, S["n"], step)]
    return {"clips": keep, "curve": curve, "curve_step": step, "considered": seen, "candidates": len(cand),
            "reviewed_by": ctx.llm.model if ctx.llm else None}
