"""Small, transparent language toolkit: sentences, hook strength, topic words. English cues; other languages fall back
to audio and visual signals plus the local language model when one is installed."""
import math
import re
from collections import Counter

STOP = set("""a about above after again against all also am an and any are aren't as at be because been before being below between both but by
can can't cannot could couldn't did didn't do does doesn't doing don don't down during each even ever few for from further get gets getting go goes
going gonna got had has have haven't having he he's her here hers herself him himself his how i i'd i'll i'm i've if in into is isn't it it's its
itself just kind know let let's like little literally look lot made make many maybe me mean might more most much must my myself no nor not now of off
oh ok okay on once one only or other our out over own people pretty put really right said same say says see she should so some something still stuff
such sure take than that that's the their them then there there's these they they're thing things think this those through to too tried try under
until up us very want wanna was wasn't way we we're we've well went were what what's when where which while who why will with won't would yeah yes
yep you you're you've your yours guys guy actually basically kinda gotta uh um hey back every going first two three new good great time day way
come came need tell told thought today never always every though around feel felt done doing everything nothing anything someone everyone nobody everybody somebody anybody tells told telling secret
moment life happened happens believe actual exact exactly absolutely completely honestly finally probably standing working""".split())
FILLERS = {"um", "uh", "uhm", "erm", "umm", "uhh", "hmm", "mm", "mhm"}
WEAK_START = {"and", "but", "so", "because", "or", "which", "then", "also", "anyway", "like", "um", "uh", "well", "yeah", "that's", "he", "she", "they", "it"}

CUES = {
    "hook": [(r"\b(nobody|no one) (talks|tells|knows|expected)\b", 1, "makes a bold claim"),
             (r"\b(the (biggest|worst|best|craziest|scariest|hardest|weirdest|funniest)|the (first|last) time)\b", .8, "opens on a superlative"),
             (r"\b(i can('t|not) believe|you won't believe|believe it or not)\b", 1, "opens with disbelief"),
             (r"\b(here's (why|how|what|the)|this is (why|how|what)|let me tell you|listen|imagine|watch this|check this out)\b", .8, "promises something specific"),
             (r"\b(secret|mistake|truth|wrong|never|stop|warning|illegal|banned|exposed|insane|crazy)\b", .55, "uses a high-tension word"),
             (r"^(what|why|how|who|did|do|have|would|could|is|are|can)\b.*\?", .75, "opens with a question"),
             (r"\b(\$?\d[\d,.]*( ?(million|thousand|hundred|percent|dollars|years|hours|days|k|%))?)\b", .45, "opens with a number"),
             (r"\b(wait|no way|oh my god|oh my gosh|what the|hold on|dude|bro)\b", .7, "opens mid-reaction")],
    "funny": [(r"\b(haha+|lol|lmao|hilarious|funny|joke|joking|laugh(ing|ed)?|dying|embarrass\w+|awkward|ridiculous|stupid|dumb|clown|roast\w*)\b", .7, "joking language")],
    "surprise": [(r"\b(oh my (god|gosh)|no way|what the|holy|wait what|are you kidding|unbelievable|out of nowhere|suddenly|didn't expect|did not expect|"
                  r"wasn't expecting|insane|shocked|jump ?scare|how did that|what just happened)\b", .9, "surprised reaction")],
    "emotion": [(r"\b(love|hate|cry(ing)?|cried|tears|heartbreak\w*|scared|terrified|afraid|angry|furious|proud|miss (him|her|you|them)|died|death|"
                 r"sorry|thank you so much|grateful|amazing|beautiful|worst day|best day)\b", .7, "emotional language")],
    "achievement": [(r"\b(we did it|i did it|let's go|lets go|won|win(ning)?|victory|champion\w*|world record|new record|finally|first try|beat (it|him|her|them|the)|"
                     r"clutch\w*|ace|unlocked|legendary|perfect|level(led|ed)? up|made it|hit (a|one) (million|thousand|hundred))\b", .8, "achievement language")],
    "story": [(r"\b(so (one|this) (day|time|night|guy|girl)|when i was|years ago|back in|i remember|this one time|last (year|week|night|summer|month)|"
               r"and then|turns out|ended up|all of a sudden|the next (day|morning)|it all started|story)\b", .7, "storytelling language")],
    "insight": [(r"\b(the reason|because|the key|the trick|what i learned|lesson|advice|in my opinion|i think|the problem|the point|most people|"
                 r"the difference|the truth|honestly|important|here's (why|how|the))\b", .5, "makes a point")],
}
CUES = {k: [(re.compile(p, re.I), w, why) for p, w, why in v] for k, v in CUES.items()}


def clean(w):
    return re.sub(r"[^\w']", "", w.lower()).strip("'")


STARTERS = {"i", "so", "and", "but", "she", "he", "they", "we", "you", "it", "that", "this", "then", "when", "what", "why", "how", "there", "honestly", "because", "if", "now", "well"}


def sentences(words):
    """Group words into sentences on punctuation, long pauses, or excessive length. Returns index ranges."""
    out, a = [], 0
    for i, w in enumerate(words):
        nxt = words[i + 1] if i + 1 < len(words) else None
        n = i - a + 1
        if nxt is not None and nxt["w"][:1].islower() and re.search(r"[.?!…]['\")]?$", w["w"]) and nxt["s"] - w["e"] < 1.0:
            continue        # a lower-case word after a full stop means the speech model lost a word, not a new sentence
        if nxt is None or re.search(r"[.?!…]['\")]?$", w["w"]) and n >= 2 or nxt["s"] - w["e"] > 1.0 \
                or n >= 7 and w["w"].isalpha() and nxt["w"][:1].isupper() and nxt["w"] != "I" and clean(nxt["w"]) in STARTERS \
                or n >= 28 and (w["w"].endswith(",") or nxt["s"] - w["e"] > 0.3) or n >= 45:
            out.append((a, i + 1))
            a = i + 1
    return out


def join(words):
    return " ".join(w["w"] for w in words)


def cue(kind, s):
    """Strongest matching cue: (strength, explanation, matched text)."""
    best = (0, "", "")
    for rx, w, why in CUES[kind]:
        m = rx.search(s)
        if m and w > best[0]:
            best = (w, why, m[0])
    return best


def hook(first):
    """0..1 strength of an opening line, with a plain reason."""
    w, why, _ = cue("hook", first)
    toks = [clean(t) for t in first.split()]
    s = 0.35 + 0.5 * w
    if toks and toks[0] in WEAK_START and w < .7:
        s -= 0.2
        why = why or f"opens on \"{toks[0]}\", which feels mid-thought"
    if len(toks) > 22:
        s -= 0.08
    return max(0, min(1, s)), why


def keywords(t, n=8, background=None):
    """Topic words, weighted up when they are rarer in the rest of the video."""
    toks = [clean(x) for x in t.split()]
    c = Counter(x for x in toks if len(x) > 2 and x not in STOP and not x.isdigit() and "'" not in x)
    total = sum(background.values()) if background else 0
    score = {w: k * (math.log(1 + total / (1 + background[w])) if background else 1) for w, k in c.items()}
    return sorted(score, key=lambda w: (-score[w], toks.index(w)))[:n]


def repeats(a, b):
    """True when the shorter text is mostly inside the longer one: the same moment told or cut twice."""
    a, b = ({clean(x) for x in t.split()} - STOP - {""} for t in (a, b))
    n = min(len(a), len(b))
    return n >= 4 and len(a & b) / n > .7


def similarity(a, b):
    """Content-word Jaccard, used to reject repeated clips and reposts."""
    a, b = ({clean(x) for x in t.split()} - STOP - {""} for t in (a, b))
    return len(a & b) / len(a | b) if a and b else 0.0
