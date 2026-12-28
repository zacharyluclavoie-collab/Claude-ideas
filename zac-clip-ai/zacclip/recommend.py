"""Learns, per account, which content performs best from real statistics only.

Each post is compared with its own account's typical result, then every trait (moment type, caption look, layout, length,
hour, weekday) gets an average lift that is shrunk toward zero until enough posts back it up. Small samples therefore
produce small, clearly labelled opinions instead of confident noise."""
import math
import statistics
import time

from . import db

MIN_POSTS = 6
SHRINK = 4
TRAITS = ("category", "caption", "layout", "length", "hour", "weekday")
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def bucket(s):
    return None if not s else "under 20 s" if s < 20 else "20-35 s" if s < 35 else "35-60 s" if s < 60 else "over 60 s"


def outcomes(account_id=None):
    """Latest numbers for every post at least a day old, with performance as a log-ratio to the account's median."""
    rows = db.rows("""SELECT p.id,p.account_id,p.platform,p.title,p.features,p.published_at,m.* FROM posts p JOIN metrics m ON m.post_id=p.id
        WHERE m.ts=(SELECT MAX(ts) FROM metrics x WHERE x.post_id=p.id) AND p.published_at IS NOT NULL""")
    now, by = time.time(), {}
    for r in rows:
        if r["views"] is None or now - r["published_at"] < 86400 * .9:
            continue
        by.setdefault(r["account_id"] or r["platform"], []).append(r)
    out = []
    for acc, rs in by.items():
        if account_id and acc != account_id:
            continue
        rate = lambda r: math.log1p(r["views"]) - .25 * math.log(max(1, min(30, (now - r["published_at"]) / 86400)))   # older posts had longer to gather views
        med = statistics.median(rate(r) for r in rs)
        eng = [((r["likes"] or 0) + 2 * (r["comments"] or 0) + 3 * (r["shares"] or 0)) / max(30, r["views"]) for r in rs]
        emed = statistics.median(eng)
        for r, e in zip(rs, eng):
            f = r["features"]
            y = max(-2, min(2, rate(r) - med)) + max(-.5, min(.5, 3 * (e - emed)))
            if r["retention"] is not None:
                y += max(-.5, min(.5, r["retention"] - .6))
            out.append({"id": r["id"], "account": acc, "title": r["title"], "y": y, "views": r["views"], "scores": f.get("scores") or {},
                        "traits": {"category": f.get("category"), "caption": f.get("caption"), "layout": f.get("layout"), "length": bucket(f.get("seconds")),
                                   "hour": f.get("hour"), "weekday": f.get("weekday")}})
    return out


def lifts(data):
    """trait -> value -> {lift, n}. Lift is on the log scale; exp(lift)-1 is the percentage shown to people."""
    if not data:
        return {}
    mean = statistics.fmean(d["y"] for d in data)
    out = {}
    for t in TRAITS:
        g = {}
        for d in data:
            if d["traits"].get(t) is not None:
                g.setdefault(d["traits"][t], []).append(d["y"] - mean)
        out[t] = {str(v): {"lift": round(sum(ys) / (len(ys) + SHRINK), 3), "n": len(ys)} for v, ys in g.items()}
    return out


def _corr(xs, ys):
    if len(xs) < 3 or statistics.pstdev(xs) < 1e-6 or statistics.pstdev(ys) < 1e-6:
        return 0.0
    return statistics.correlation(xs, ys)


def learned(account_ids=None):
    """What clip discovery and editing should do differently. Empty until there is enough evidence."""
    data = [d for d in outcomes() if not account_ids or d["account"] in account_ids]
    if len(data) < MIN_POSTS or not db.setting("publishing")["learn"]:
        return {}
    L, n = lifts(data), len(data)
    conf = n / (n + 20)
    weights = {}
    for k in ("hook", "entertainment", "emotion", "pacing", "clarity", "retention", "shareability", "visual"):
        p = [(d["scores"][k], d["y"]) for d in data if k in d["scores"]]
        weights[k] = round(1 + .8 * conf * _corr([a for a, _ in p], [b for _, b in p]), 3)
    best = lambda t, m=3, lo=.1: max(((v, s["lift"]) for v, s in L[t].items() if s["n"] >= m and s["lift"] > lo), key=lambda x: x[1], default=(None, 0))[0]
    return {"posts": n, "weights": weights, "categories": {k: round(.25 * v["lift"], 3) for k, v in L["category"].items() if v["n"] >= 2},
            "caption": best("caption"), "length": best("length")}


def best_slots(account_id):
    data = outcomes(account_id)
    if len(data) < MIN_POSTS:
        return None
    h = sorted(((int(k), v["lift"]) for k, v in lifts(data)["hour"].items() if v["n"] >= 2 and v["lift"] > 0), key=lambda x: -x[1])[:3]
    return [f"{k:02d}:00" for k, _ in h] or None


def advice(account_id=None):
    """Plain-language recommendations with their evidence."""
    data = outcomes(account_id)
    n = len(data)
    if n < MIN_POSTS:
        return {"ready": False, "posts": n, "need": MIN_POSTS, "items": [], "lifts": lifts(data)}
    L, items = lifts(data), []
    name = {"category": "Make more {} clips", "caption": "Use the {} caption look", "layout": "Prefer the {} layout", "length": "Aim for {}",
            "hour": "Post around {}", "weekday": "Post on {}"}
    from .tasks.discover import NAMES
    say = lambda t, v: {"category": lambda: NAMES.get(v, v).lower(), "hour": lambda: f"{int(v):02d}:00", "weekday": lambda: DAYS[int(v)]}.get(t, lambda: v)()
    for t in TRAITS:
        opts = [(v, s) for v, s in L[t].items() if s["n"] >= 2]
        if len(L[t]) < 2 or not opts:
            continue
        v, s = max(opts, key=lambda x: x[1]["lift"])
        pct = math.exp(s["lift"]) - 1
        if pct >= .08:
            items.append({"trait": t, "value": v, "text": name[t].format(say(t, v)), "lift": round(pct, 2), "n": s["n"],
                          "confidence": "strong" if s["n"] >= 12 else "moderate" if s["n"] >= 6 else "early"})
    return {"ready": True, "posts": n, "need": MIN_POSTS, "items": sorted(items, key=lambda i: -i["lift"] * min(1, i["n"] / 8)), "lifts": L}
