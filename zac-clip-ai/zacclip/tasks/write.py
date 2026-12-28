"""Titles, descriptions, hashtags, hooks and thumbnail text: local language model when present, transcript-based otherwise."""
import json
import re

from .. import llm, text
from .discover import NAMES

LIMITS = {"tiktok": 5, "youtube": 4, "instagram": 6}
TAGS = {"funny": ["funny", "comedy", "funnymoments"], "reaction": ["reaction", "reactions"], "surprise": ["unexpected", "omg"],
        "gameplay": ["gaming", "gameplay", "gamingclips"], "achievement": ["win", "clutch", "gaming"], "story": ["storytime", "story"],
        "conversation": ["podcast", "podcastclips", "advice"], "energy": ["highlights", "clips"]}


def tag(s):
    return re.sub(r"[^\w]", "", s.lower())[:30]


def _sent(s, cap=70, dots=True):
    """Trim to a natural stopping point: a clause break if there is one, never a dangling small word."""
    s = re.sub(r"\s+", " ", s).strip(" ,;:-")
    if len(s) > cap:
        cut = s[:cap + 1].rsplit(" ", 1)[0]
        clause = max(cut.rfind(c) for c in ",;:.?!")
        if clause > cap * .4:
            s = cut[:clause]
        else:
            w = cut.split()
            while len(w) > 3 and text.clean(w[-1]) in text.STOP:
                w.pop()
            s = " ".join(w) + ("..." if dots else "")
    return s[:1].upper() + s[1:]


def _lines(words):
    """Clip sentences ranked by how well they work as a line on their own."""
    out = []
    for a, b in text.sentences(words):
        s = text.join(words[a:b])
        n = b - a
        if n < 3:
            continue
        v = text.hook(s)[0] + .35 * max(text.cue(k, s)[0] for k in ("surprise", "funny", "emotion", "achievement", "story")) - .03 * max(0, n - 13) - (.15 if n < 5 else 0)
        out.append((v, s))
    return [s for _, s in sorted(out, key=lambda x: -x[0])]


def _phrase(t, kws):
    """The best keyword, joined with a neighbour when the two are said together more than once."""
    toks = [text.clean(x) for x in t.split()]
    pairs = text.Counter(zip(toks, toks[1:]))
    for a, b in zip(toks, toks[1:]):
        if pairs[a, b] > 1 and a in kws[:6] and b in kws[:6] and a != b:
            return f"{a} {b}"
    return kws[0] if kws else ""


def compose(p):
    words, t = p["words"], text.join(p["words"])
    bg = text.Counter({k: v for k, v in (p.get("background") or {}).items()})
    kws, cat, who = text.keywords(t, 10, bg), p["category"], (p.get("creator") or "").strip()
    lines, topic = _lines(words), _phrase(t, text.keywords(t, 10, bg))
    source = _sent(p.get("source_title") or "this video", 60)
    T = topic.title()
    titles = [_sent(l).rstrip(".") for l in lines[:3]]
    named = {"funny": "The {} bit that broke everyone", "reaction": "This reaction to {} says it all", "surprise": "Nobody was ready for the {} moment",
             "gameplay": "The {} play worth rewatching", "achievement": "{}: the moment it finally happened", "story": "The {} story, told properly",
             "conversation": "An honest take on {}", "energy": "{} at full volume"}[cat]
    if topic:
        titles += [_sent(named.format(topic if not named.startswith("{") else T)), f"{who} on {topic}" if who else f"{T}, in under a minute"]
    titles.append(f"{NAMES[cat]} from {source}")
    titles = list(dict.fromkeys(x for x in titles if x))[:6]
    lead = titles[0]
    credit = f"Clip from \"{source}\"" + (f" by {who}." if who else ".")
    tags = list(dict.fromkeys([tag(k) for k in kws[:4]] + TAGS[cat] + ([tag(who)] if who else [])))
    tags = [x for x in tags if len(x) > 2]
    second = _sent(lines[1], 110) if len(lines) > 1 else ""
    hooks = list(dict.fromkeys(_sent(l, 52, False).rstrip(".") for l in lines[:3]))
    hooks += {"funny": ["Watch their face at the end"], "reaction": ["Wait for the reaction"], "surprise": ["Wait for it"], "gameplay": ["Watch this play"],
              "achievement": ["Watch until the end"], "story": ["Here is what happened"], "conversation": [f"The truth about {topic}" if topic else "Worth hearing"],
              "energy": ["Turn the sound on"]}[cat]
    short = [" ".join(l.split()[:5]).strip(".,!? ") for l in lines[:2]] or [NAMES[cat]]
    return {"titles": titles, "hooks": hooks[:5], "tiktok": f"{lead}{'' if lead[-1] in '?!.' else '.'} {second}".strip(), "youtube": f"{second or lead}\n\n{credit}",
            "instagram": f"{lead}\n\n{second}\n\n{credit}".replace("\n\n\n\n", "\n\n"), "tags": tags,
            "thumbnails": [{"text": s, "why": w} for s, w in zip(short + ([T] if topic else []), ("Strongest spoken line", "Second strongest line", "Main topic"))]}


SYSTEM = """You write post copy for short vertical videos. Reply with one JSON object only:
{"titles":[5 strings, max 70 chars],"hooks":[4 on-screen opening lines, max 8 words],"tiktok":"caption under 150 chars, no hashtags",
"youtube":"description, 1-3 sentences, no hashtags","instagram":"caption, 1-3 sentences, no hashtags","tags":[8 single words, no #],
"thumbnails":[3 objects {"text":"2-5 words","why":"short reason"}]}
Rules: use only facts in the transcript. Never invent events, names or numbers. Plain, natural language. No ALL CAPS, no "you won't believe"."""


SMALL = dict(zip("one two three four five six seven eight nine ten eleven twelve".split(), range(1, 13)))


def numbers(t):
    """Every figure in a text, so 10k, 10,000 and 10000 compare equal and a garbled 10,00 does not."""
    out = {str(n) for w, n in SMALL.items() if re.search(rf"\b{w}\b", t, re.I)}
    for n, unit in re.findall(r"(\d[\d,.]*)\s*(k|m|thousand|million)?\b", t, re.I):
        n = n.rstrip(",.")
        if "," in n and not re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", n):
            out.add(n)
            continue
        try:
            v = float(n.replace(",", "")) * {"k": 1e3, "t": 1e3, "m": 1e6}.get(unit[:1].lower(), 1)
        except ValueError:
            out.add(n)
            continue
        out.add(f"{v:g}" if v < 1e5 else str(int(v)))
    return out


def _ask(ctx, p):
    u = (f"Video title: {p.get('source_title')}\nCreator: {p.get('creator') or 'unknown'}\nMoment type: {NAMES[p['category']]}\n"
         f"Transcript: {text.join(p['words'])[:4000] or '(no speech)'}")
    if p.get("winners"):
        u += "\nTitles that performed well on this account (match their style, not their content):\n" + "\n".join(p["winners"][:5])
    r = ctx.llm.json(SYSTEM, u)
    S = lambda v, n: re.sub(r"\s*#\w+", "", str(v)).strip()[:n]
    out = {"titles": [S(x, 100) for x in r["titles"] if str(x).strip()][:6], "hooks": [S(x, 60) for x in r["hooks"] if str(x).strip()][:5],
           "tiktok": S(r["tiktok"], 300), "youtube": S(r["youtube"], 1500), "instagram": S(r["instagram"], 1500),
           "tags": [tag(str(x)) for x in r["tags"] if tag(str(x))][:10],
           "thumbnails": [{"text": S(x["text"], 40), "why": S(x.get("why", ""), 120)} for x in r["thumbnails"]][:3]}
    known = numbers(text.join(p["words"]) + " " + str(p.get("source_title") or ""))     # a small model can invent or garble figures
    true = lambda x: not {n for n in re.findall(r"\d[\d,.]*\s*(?:k|m|thousand|million)?\b", x, re.I) if not numbers(n) <= known}
    out["titles"], out["hooks"] = [x for x in out["titles"] if true(x)], [x for x in out["hooks"] if true(x)]
    out["thumbnails"] = [x for x in out["thumbnails"] if true(x["text"])]
    for k in ("tiktok", "youtube", "instagram", "thumbnails"):
        if not out[k] or (k != "thumbnails" and not true(out[k])):
            del out[k]          # the transcript-based version is used instead
    if not out["titles"] or not out["hooks"]:
        raise ValueError("empty reply")
    return out


def run(ctx, p):
    ctx.progress(.1, "Writing titles and descriptions")
    base, engine = compose(p), "transcript"
    if ctx.llm:
        for _ in range(2):
            try:
                base, engine = {**base, **_ask(ctx, p)}, ctx.llm.model
                break
            except llm.Unavailable:
                break
            except (KeyError, TypeError, ValueError, json.JSONDecodeError):
                continue        # malformed reply: ask once more, then keep the transcript-based copy
    t = base["tags"]
    pick = lambda extra, n: list(dict.fromkeys(t[:n - len(extra)] + extra))[:n]
    return {"titles": base["titles"], "hooks": base["hooks"], "descriptions": {k: base[k] for k in ("tiktok", "youtube", "instagram")},
            "hashtags": {"tiktok": pick(["fyp"], LIMITS["tiktok"]), "youtube": pick(["shorts"], LIMITS["youtube"]), "instagram": pick(["reels"], LIMITS["instagram"])},
            "tag_ideas": t, "thumbnails": base["thumbnails"], "engine": engine}
