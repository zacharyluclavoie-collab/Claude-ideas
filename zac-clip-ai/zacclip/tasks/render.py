"""Automatic editor: cuts, camera, layouts, captions, branding, audio clean-up and a verified 1080x1920 export."""
import json
import queue
import re
import threading
import time
import wave

import cv2
import numpy as np

from .. import captions as C
from .. import ff, models
from ..text import FILLERS, clean
from . import Permanent

W, H, TFPS = C.W, C.H, 6


# ---------- what to keep ----------
def keep_ranges(words, start, end, audio, rate, edit):
    """Source ranges that survive silence, filler and manual word cuts."""
    n = int((end - start) * 50)
    x = np.abs(audio).mean(1) if audio is not None and len(audio) else np.zeros(1)
    k = rate // 50
    e = x[:len(x) // k * k].reshape(-1, k).mean(1) if len(x) >= k else np.zeros(1)
    e = np.pad(e, (0, max(0, n - len(e))))[:n]
    floor = max(.004, .12 * np.percentile(e, 90))
    cut = np.zeros(n, bool)
    ix = lambda t: int(np.clip(round((t - start) * 50), 0, n))
    drop = [w for w in words if w.get("cut") or edit["remove_fillers"] and clean(w["w"]) in FILLERS]
    for w in drop:
        cut[ix(w["s"] - .02):ix(w["e"] + .03)] = True
    if edit["remove_silence"] and words:
        kept = [w for w in words if w not in drop]
        gap = max(.25, float(edit["silence_gap"]))
        for a, b in zip([start] + [w["e"] for w in kept], [w["s"] for w in kept] + [end]):
            if b - a <= gap:
                continue
            i, j = ix(a + (.1 if a > start else 0)), ix(b - .1)
            loud = np.convolve(e[i:j] > floor * 2.2, np.ones(15) / 15, "same") > .5 if j - i > 15 else np.zeros(max(0, j - i), bool)
            cut[i:j] |= ~loud              # laughter, cheering and game action between words stay in
    keep = ~cut
    out, i = [], 0
    while i < n:
        if keep[i]:
            j = i
            while j < n and keep[j]:
                j += 1
            out.append([i / 50, j / 50])
            i = j
        else:
            i += 1
    merged = []
    for a, b in out:
        if merged and a - merged[-1][1] < .12:
            merged[-1][1] = b
        elif b - a >= .16:
            merged.append([a, b])
    return merged or [[0, end - start]]


class Timeline:
    """Frame-exact mapping between source and output, shared by picture, sound and captions."""

    def __init__(self, ranges, start, fps, total):
        self.fps, self.start = fps, start
        self.seg = []
        out = 0
        for a, b in ranges:
            i, j = round(a * fps), min(total, round(b * fps))
            if j > i:
                self.seg.append((i, j, out))
                out += j - i
        self.frames = out

    def to_out(self, t):
        """Output seconds for a source time; times inside a cut snap to the join."""
        f = (t - self.start) * self.fps
        for i, j, o in self.seg:
            if f < i:
                return o / self.fps
            if f <= j:
                return (o + f - i) / self.fps
        return self.frames / self.fps

    def words(self, ws):
        out, last = [], None
        for w in ws:
            s, e = self.to_out(w["s"]), self.to_out(w["e"])
            if e - s > .02:         # "brk" remembers a spoken pause that was cut, so captions still break there
                out.append({**w, "s": round(s, 3), "e": round(e, 3), **({"brk": 1} if last is not None and w["s"] - last > .55 else {})})
                last = w["e"]
        return out

    def src_index(self):
        return np.concatenate([np.arange(i, j) for i, j, _ in self.seg])


# ---------- who to look at ----------
def track_faces(ctx, path, start, dur, info):
    """Face tracks with mouth movement, plus scene cuts, sampled six times a second."""
    w = min(960, info["width"])
    h = round(w * info["height"] / info["width"] / 2) * 2
    w = w // 2 * 2
    det, tracks, cuts, ph, pg = models.faces(w, h, .65), [], [], None, None
    motion = np.zeros((9, 16), np.float64)
    for i, f in enumerate(ff.frames(path, start, dur, w, h, TFPS)):
        ctx.check()
        t = i / TFPS
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        hist = cv2.calcHist([f], [0, 1, 2], None, [8] * 3, [0, 256] * 3).ravel()
        hist /= hist.sum()
        sg = cv2.resize(g, (64, 36), interpolation=cv2.INTER_AREA).astype(np.int16)
        cut = ph is not None and np.minimum(hist, ph).sum() < .55 and np.abs(sg - pg).mean() > 12
        if cut:
            cuts.append(t)
        elif pg is not None:
            motion += np.abs(sg - pg).reshape(9, 4, 16, 4).mean((1, 3))
        ph, pg = hist, sg
        r = det.detect(f)[1]
        used = set()
        for q in r if r is not None else []:
            x, y, bw, bh = q[:4]
            if bh < h * .035:
                continue
            c = np.array([x + bw / 2, y + bh / 2])
            best = min((k for k, tr in enumerate(tracks) if k not in used and not cut and t - tr["t"][-1] < 1.2),
                       key=lambda k: np.abs(tracks[k]["c"][-1] * [w, h] - c).max(), default=None)
            if best is None or np.abs(tracks[best]["c"][-1] * [w, h] - c).max() > 1.1 * bw:
                tracks.append({"t": [], "c": [], "h": [], "mouth": [], "patch": None})
                best = len(tracks) - 1
            used.add(best)
            tr = tracks[best]
            mx, my = (q[10] + q[12]) / 2, (q[11] + q[13]) / 2
            patch = cv2.getRectSubPix(g, (max(4, int(bw * .5)), max(4, int(bh * .28))), (float(mx), float(my)))
            patch = cv2.resize(patch, (24, 14)).astype(np.float32)
            patch = (patch - patch.mean()) / (patch.std() + 8)
            tr["mouth"].append(0.0 if tr["patch"] is None else float(np.abs(patch - tr["patch"]).mean()))
            tr["patch"] = patch
            tr["t"].append(t)
            tr["c"].append(c / [w, h])
            tr["h"].append(float(bh / h))
    # stitch tracks of the same person across cuts or detector gaps when they reappear in the same place
    n = max(1, int(dur * TFPS))
    tracks = [t for t in tracks if len(t["t"]) >= max(3, .02 * n)]
    for t in tracks:
        t.pop("patch")
    return tracks, cuts, motion


def diarize(ctx, audio16):
    """Speaker turns for the clip: [(start, end, speaker)]. Empty if there is nothing to separate."""
    try:
        r = models.diarizer().process(audio16).sort_by_start_time()
        turns = [(q.start, q.end, q.speaker) for q in r]
    except Exception as e:
        ctx.progress(message=f"Speaker detection skipped: {str(e)[:80]}")
        return []
    total = {}
    for a, b, s in turns:
        total[s] = total.get(s, 0) + b - a
    real = sorted((s for s in total if total[s] > max(1.0, .06 * sum(total.values()))), key=lambda s: next(a for a, _, q in turns if q == s))
    ids = {s: i for i, s in enumerate(real)}
    return [(a, b, ids[s]) for a, b, s in turns if s in ids]


def _at(turns, t):
    return next((s for a, b, s in turns if a - .15 <= t <= b + .15), None)


def choose_target(tracks, turns, n):
    """Track index to follow at each sample. Speakers are matched to faces by mouth movement during their turns."""
    if not tracks:
        return np.full(n, -1)
    present = np.zeros((len(tracks), n), bool)
    mouth = np.zeros((len(tracks), n))
    size = np.zeros((len(tracks), n))
    for k, tr in enumerate(tracks):
        i = np.minimum(n - 1, (np.array(tr["t"]) * TFPS).round().astype(int))
        present[k, i], mouth[k, i], size[k, i] = True, tr["mouth"], tr["h"]
        for a, b in zip(i, i[1:]):              # bridge short detector gaps
            if b - a <= 2 * TFPS:
                present[k, a:b], size[k, a:b] = True, tr["h"][0]
    win = np.ones(2 * TFPS + 1)
    act = np.array([np.convolve(m, win, "same") / np.maximum(1, np.convolve(p, win, "same")) for m, p in zip(mouth, present)])
    speaker = np.array([-1 if (s := _at(turns, i / TFPS)) is None else s for i in range(n)])
    match = {}
    for s in set(speaker) - {-1}:
        on, off = speaker == s, (speaker != s) & (speaker >= 0)
        gain = [(m[on & p].mean() if (on & p).sum() > 3 else 0) - .6 * (m[off & p].mean() if (off & p).sum() > 3 else 0) for m, p in zip(mouth, present)]
        match[s] = np.array(gain)
    out, cur, hold = np.full(n, -1), -1, 0
    for i in range(n):
        live = np.flatnonzero(present[:, i])
        if not len(live):
            out[i] = cur if hold else -1        # keep framing steady through brief misses
            hold = max(0, hold - 1)
            continue
        sc = act[live, i] * .8 + size[live, i] * 1.2
        if speaker[i] >= 0 and len(set(speaker) - {-1}) > 1:
            g = match[speaker[i]][live]
            sc = sc + 1.5 * (g - g.min()) / (np.ptp(g) + .05)
        b = live[int(np.argmax(sc))]
        if cur in live and b != cur and sc.max() < 1.25 * sc[list(live).index(cur)] + .04:
            b = cur                              # hysteresis: do not flicker between people
        cur, hold = b, 2 * TFPS
        out[i] = b
    # enforce a minimum shot length
    i = 0
    while i < n:
        j = i
        while j < n and out[j] == out[i]:
            j += 1
        if j - i < 1.2 * TFPS and i > 0:
            out[i:j] = out[i - 1]
        i = j
    return out


def _smooth(v, sigma):
    r = max(1, int(3 * sigma))
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    return np.convolve(np.pad(v, r, mode="edge"), k / k.sum(), "valid")


def camera(tracks, target, cuts, n, fps, half):
    """Smooth subject path per output-rate frame, with clean cuts for scene changes and speaker switches."""
    m = len(target)
    path = np.full((m, 3), np.nan)
    for i, k in enumerate(target):
        if k >= 0:
            tr = tracks[k]
            tt = np.array(tr["t"])
            path[i] = [np.interp(i / TFPS, tt, [c[0] for c in tr["c"]]), np.interp(i / TFPS, tt, [c[1] for c in tr["c"]]),
                       np.interp(i / TFPS, tt, tr["h"])]
    good = ~np.isnan(path[:, 0])
    if not good.any():
        return None, []
    for d in range(3):
        path[:, d] = np.interp(np.arange(m), np.flatnonzero(good), path[good, d])
    brk = {round(c * TFPS) for c in cuts}
    brk |= {i for i in range(1, m) if target[i] != target[i - 1] and abs(path[i, 0] - path[i - 1, 0]) > half * .5}
    brk = sorted(b for b in brk if 0 < b < m)
    out = np.zeros((n, 3))
    for a, b in zip([0] + brk, brk + [m]):
        seg = path[a:b].copy()
        for d, dead in ((0, half * .16), (1, .05), (2, .02)):     # ignore small sways so the frame stays calm
            c = np.median(seg[:max(1, TFPS), d])
            for i in range(len(seg)):
                c += np.clip(seg[i, d] - c, -1e9, -dead) + dead if seg[i, d] < c - dead else max(0, seg[i, d] - c - dead)
                seg[i, d] = c
        i, j = round(a / TFPS * fps), n if b == m else min(n, round(b / TFPS * fps))
        if j > i:
            x = np.clip(np.arange(i, j) / fps * TFPS - a, 0, len(seg) - 1)
            for d in range(3):
                out[i:j, d] = _smooth(np.interp(x, np.arange(len(seg)), seg[:, d]), .33 * fps)
    return out, [b / TFPS for b in brk]


# ---------- composing ----------
def _crop(img, cx, cy, ch, w, h, interp=cv2.INTER_CUBIC):
    """Sub-pixel crop of height ch (source px) centred at (cx, cy), scaled to w x h and clamped inside the source."""
    sh, sw = img.shape[:2]
    ch = min(ch, sh, sw * h / w)
    cw = ch * w / h
    x = np.clip(cx - cw / 2, 0, sw - cw)
    y = np.clip(cy - ch / 2, 0, sh - ch)
    s = h / ch
    if s < .6:
        interp = cv2.INTER_AREA
        return cv2.resize(img[int(y):int(np.ceil(y + ch)), int(x):int(np.ceil(x + cw))], (w, h), interpolation=interp)
    # pixel centres line up, so slow moves do not shimmer
    M = np.array([[s, 0, -x * s + (s - 1) / 2], [0, s, -y * s + (s - 1) / 2]], np.float32)
    return cv2.warpAffine(img, M, (w, h), flags=interp, borderMode=cv2.BORDER_REPLICATE)


class Composer:
    def __init__(self, layout, info, cam, path, other, zoom, edit, motion):
        self.layout, self.cam, self.path, self.other, self.zoom = layout, cam, path, other, zoom
        self.sw, self.sh = info["width"], info["height"]
        self.ratio = float(np.clip(edit["split_ratio"], .25, .55))
        self.manual_x = edit.get("crop_x")
        col = motion.sum(0) + 1e-6
        if cam:                                    # do not centre gameplay on the facecam
            a, b = int(cam[0] * 16), int(np.ceil((cam[0] + cam[2]) * 16))
            col[a:b] *= .25
        self.focus = float((col * (np.arange(16) + .5)).sum() / col.sum() / 16)
        self.focus = .5 + (self.focus - .5) * .8

    def _full(self, f, i):
        z = self.zoom[i]
        if self.manual_x is not None:
            cx, cy = self.manual_x * self.sw, .5 * self.sh
        elif self.path is not None:
            cx, cy, fh = self.path[i]
            ch = self.sh / z
            cx, cy = cx * self.sw, cy * self.sh + .1 * ch
        else:
            cx, cy = self.focus * self.sw, .5 * self.sh
        return _crop(f, cx, cy, self.sh / z, W, H)

    def _cam(self, f, w, h, i, pad=1.0):
        x, y, cw, ch = self.cam
        x, y, cw, ch = x * self.sw, y * self.sh, cw * self.sw, ch * self.sh
        q = max(3, round(self.sh * .005))         # step inside any drawn border
        sub = f[int(y) + q:max(int(y) + 3 * q, int(y + ch) - q), int(x) + q:max(int(x) + 3 * q, int(x + cw) - q)]
        cx, cy = sub.shape[1] / 2, sub.shape[0] / 2
        if self.path is not None:
            cx, cy = self.path[i, 0] * self.sw - x, self.path[i, 1] * self.sh - y
        return _crop(sub, cx, cy, sub.shape[0] / (1 + (self.zoom[i] - 1) * .6), w, h)

    def __call__(self, f, i):
        L = self.layout
        if L == "split":
            top = round(H * self.ratio / 2) * 2
            out = np.empty((H, W, 3), np.uint8)
            out[:top] = self._cam(f, W, top, i)
            fx = self.manual_x if self.manual_x is not None else self.focus
            out[top:] = _crop(f, fx * self.sw, self.sh / 2, self.sh / (1 + (self.zoom[i] - 1) * .35), W, H - top)
            out[top - 3:top + 3] = (18, 18, 18)
            return out
        if L == "pip":
            fx = self.manual_x if self.manual_x is not None else self.focus
            out = _crop(f, fx * self.sw, self.sh / 2, self.sh, W, H)
            pw = 560
            ph = int(np.clip(pw * self.cam[3] * self.sh / (self.cam[2] * self.sw), 300, 560))
            c = self._cam(f, pw, ph, i)
            x, y = (W - pw) // 2, 190
            if not hasattr(self, "mask"):
                m = np.zeros((ph, pw), np.uint8)
                r = 36
                cv2.rectangle(m, (r, 0), (pw - r, ph), 255, -1)
                cv2.rectangle(m, (0, r), (pw, ph - r), 255, -1)
                for q in ((r, r), (pw - r - 1, r), (r, ph - r - 1), (pw - r - 1, ph - r - 1)):
                    cv2.circle(m, q, r, 255, -1, cv2.LINE_AA)
                self.mask = m[..., None] / 255.0
            out[y:y + ph, x:x + pw] = (out[y:y + ph, x:x + pw] * (1 - self.mask) + c * self.mask).astype(np.uint8)
            return out
        if L == "duo":
            half = H // 2
            out = np.empty((H, W, 3), np.uint8)
            for k, p in enumerate(self.other):
                cx, cy, fh = p[i]
                out[k * half:(k + 1) * half] = _crop(f, cx * self.sw, (cy + fh * .15) * self.sh, np.clip(fh * 2.7, .3, 1) * self.sh, W, half)
            out[half - 3:half + 3] = (18, 18, 18)
            return out
        if L == "fit":
            small = cv2.resize(f, (96, 54), interpolation=cv2.INTER_AREA)
            bg = cv2.GaussianBlur(_crop(small, 48, 27, 54, 135, 240, cv2.INTER_LINEAR), (0, 0), 9)
            out = cv2.resize((bg * .55).astype(np.uint8), (W, H), interpolation=cv2.INTER_LINEAR)
            fh = min(round(W * self.sh / self.sw * 1.18 / 2) * 2, H)      # slightly larger than full width, losing 8% per side
            y = max(0, (H - fh) // 2 - 60)
            out[y:y + fh] = _crop(f, self.sw / 2, self.sh / 2, self.sh / (1 + (self.zoom[i] - 1) * .5), W, fh)
            return out
        return self._full(f, i)


def pick_layout(edit, info, cam, tracks, motion, n):
    L = edit["layout"]
    if L in ("split", "pip") and not cam:
        L = "auto"
    if L == "duo" and len(tracks) < 2:
        L = "auto"
    if L != "auto":
        return L
    if info["width"] <= info["height"] * .7:
        return "track" if tracks else "center"
    if cam:
        return "split"
    seen = np.zeros(n, bool)
    for t in tracks:
        seen[np.minimum(n - 1, (np.array(t["t"]) * TFPS).astype(int))] = True
    if seen.mean() > .3:
        return "track"
    # nobody on camera: crop in only when the action fits a vertical window, otherwise show the whole picture
    col = motion.sum(0) + 1e-9
    w = max(1, round(16 * info["height"] * 9 / 16 / info["width"]))
    return "center" if max(col[i:i + w].sum() for i in range(17 - w)) / col.sum() > .62 else "fit"


def _prefetch(gen, n=12):
    """Decode in a thread so reading and composing overlap."""
    q, stop, END = queue.Queue(n), threading.Event(), object()

    def go():
        try:
            for x in gen:
                while not stop.is_set():
                    try:
                        q.put(x, timeout=.5)
                        break
                    except queue.Full:
                        continue
                if stop.is_set():
                    gen.close()
                    return
            item = END
        except BaseException as e:
            item = e
        while not stop.is_set():
            try:
                q.put(item, timeout=.5)
                return
            except queue.Full:
                continue
    threading.Thread(target=go, daemon=True).start()
    try:
        while (x := q.get()) is not END:
            if isinstance(x, BaseException):
                raise x
            yield x
    finally:
        stop.set()


def phash(frames):
    """Difference hash of eight evenly spaced frames; survives re-encoding and light edits."""
    out = []
    for f in frames:
        g = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (9, 8), interpolation=cv2.INTER_AREA).astype(int)
        out.append(f"{int(''.join('1' if b else '0' for b in (g[:, 1:] > g[:, :-1]).ravel()), 2):016x}")
    return "".join(out)


def _loudness(path, chain, target):
    err = ff.run(["-i", path, "-af", chain + f"loudnorm=I={target}:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"])
    return json.loads(re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", err)[0])


def run(ctx, p):
    import subprocess
    t0 = time.time()
    edit, info, start, end, words = p["edit"], p["info"], p["start"], p["end"], p["words"]
    dur, fps = end - start, 60 if edit["fps"] == 60 else 30
    src = ctx.fetch(p["source"])
    base, work = p["dir"], ctx.tmp()
    ctx.progress(.02, "Reading clip")
    audio = ff.pcm(src, start, dur, 48000, 2) if info["has_audio"] else None
    a16 = ff.pcm(src, start, dur, 16000) if info["has_audio"] else None
    turns = []
    if words and a16 is not None and len(a16) > 32000:
        ctx.progress(.05, "Detecting speakers")
        turns = diarize(ctx, np.ascontiguousarray(a16))
        words = [{**w, "sp": s} if (s := _at(turns, (w["s"] + w["e"]) / 2 - start)) is not None else w for w in words]
    speakers = len({s for *_, s in turns})
    ctx.progress(.1, "Tracking faces")
    tracks, cuts, motion = track_faces(ctx, src, start, dur, info)
    m = max(1, int(np.ceil(dur * TFPS)))
    cam = edit.get("facecam") or p.get("facecam")
    layout = pick_layout(edit, info, cam, tracks, motion, m)
    if layout in ("split", "pip"):                       # only the streamer's own face steers the camera panel
        tracks = [t for t in tracks if cam[0] - .02 <= np.median([c[0] for c in t["c"]]) <= cam[0] + cam[2] + .02
                  and cam[1] - .02 <= np.median([c[1] for c in t["c"]]) <= cam[1] + cam[3] + .02]
    total = int(dur * fps)
    half = info["height"] * 9 / 16 / info["width"] / 2
    path, others, switches = None, [], []
    if layout in ("track", "split", "pip") and tracks:
        path, switches = camera(tracks, choose_target(tracks, turns, m), cuts, total, fps, half)
    if layout == "duo":
        # merge tracks into two people by horizontal position, longest first
        big = sorted(tracks, key=lambda t: -len(t["t"]))
        a = big[0]
        b = next((t for t in big[1:] if abs(np.median([c[0] for c in t["c"]]) - np.median([c[0] for c in a["c"]])) > 2 * half * .5), big[1])
        for t in sorted((a, b), key=lambda t: np.median([c[0] for c in t["c"]])):
            others.append(camera([t], np.zeros(m, int), [], total, fps, half)[0])
    tl = Timeline(keep_ranges(words, start, end, audio, 48000, edit), start, fps, total)
    if tl.frames < fps:
        raise Permanent("Nothing is left of this clip after the cuts. Turn off silence removal or restore some words.")
    idx = tl.src_index()
    n = tl.frames

    # zoom: alternate framing across jump cuts, plus a push-in on the strongest moments
    amp = {"off": 0, "subtle": .07, "strong": .15}[edit["zoom"]]
    zoom = np.ones(n)
    if amp:
        big = 0
        for k, (i, j, o) in enumerate(tl.seg):
            if k and i - tl.seg[k - 1][1] > .25 * fps and edit["transition"] == "punch":
                big ^= 1
            q = j - i
            zoom[o:o + q] += amp * big + .35 * amp * np.linspace(0, 1, q) * min(1, q / (3 * fps))
        for t in sorted({r["at"] for r in p.get("reasons", []) if r.get("at") and r["good"]})[:6]:
            o = int(tl.to_out(t) * fps)
            r, h_, d = int(.18 * fps), int(1.5 * fps), int(.4 * fps)
            env = np.concatenate([np.sin(np.linspace(0, np.pi / 2, r)) ** 2, np.ones(h_), np.cos(np.linspace(0, np.pi / 2, d)) ** 2])
            env = env[:max(0, n - o)]
            zoom[o:o + len(env)] = np.maximum(zoom[o:o + len(env)], 1 + 1.7 * amp * env)
    zsrc = np.ones(total + 1)
    zsrc[idx] = zoom

    # transitions sit on real scene changes and long cuts
    joins = [o for k, (i, j, o) in enumerate(tl.seg) if k and i - tl.seg[k - 1][1] > 1.0 * fps]
    marks = sorted(set(joins) | {int(tl.to_out(start + c) * fps) for c in cuts}) if edit["transition"] in ("flash", "crossfade") else []

    ctx.progress(.25, "Cleaning up audio")
    acmd, loud, have_audio = [], None, audio is not None and np.abs(audio).max(initial=0) > 1e-4
    if have_audio:
        spf = 48000 // fps
        audio = np.pad(audio, ((0, max(0, total * spf - len(audio))), (0, 0)))
        fade = np.linspace(0, 1, 288, dtype=np.float32)[:, None]
        parts = []
        for i, j, _ in tl.seg:
            x = audio[i * spf:j * spf].copy()
            x[:288] *= fade
            x[-288:] *= fade[::-1]
            parts.append(x)
        x = np.concatenate(parts)
        with wave.open(str(work / "a.wav"), "wb") as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(48000)
            f.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
        chain = "highpass=f=70,afftdn=nr=10:nf=-38:tn=1," if edit["denoise"] else ""
        L = _loudness(work / "a.wav", chain, edit["loudness"])
        if L["input_i"] not in ("-inf", "inf") and float(L["input_i"]) > -65:
            chain += (f"loudnorm=I={edit['loudness']}:TP=-1.5:LRA=11:measured_I={L['input_i']}:measured_TP={L['input_tp']}:"
                      f"measured_LRA={L['input_lra']}:measured_thresh={L['input_thresh']}:offset={L['target_offset']}:linear=true,")
        acmd = ["-i", str(work / "a.wav"), "-map", "0:v", "-map", "1:a", "-af", chain + "aresample=48000", "-c:a", "aac", "-b:a", "192k"]

    cap_words = tl.words(C.visible_words(words, edit["remove_fillers"]))
    caps = C.Captions(cap_words, edit["caption"]) if edit["caption"]["enabled"] and cap_words else None
    brand, over = p.get("brand") or {}, []
    hook_text = (edit["hook"].get("text") or p.get("hook_text") or "").strip()
    hook = C.hook_sprite(hook_text) if edit["hook"]["enabled"] and hook_text else None
    hook_end = float(edit["hook"].get("seconds") or 3)
    if edit["brand"]["enabled"]:
        if brand.get("logo"):
            over.append(C.logo_sprite(ctx.fetch(brand["logo"]), brand["logo_pos"], brand["logo_scale"], brand["logo_opacity"]))
        if brand.get("handle"):
            over.append(C.label_sprite(brand["handle"], W / 2, H * .815))
    bar = tuple(int((brand.get("color") or "#FF5A3C")[i:i + 2], 16) for i in (5, 3, 1))

    rel = f"{base}/{p['name']}.mp4"
    out, tmp = ctx.out(rel), work / "out.mp4"
    sh = min(1440, info["height"])
    sw = round(info["width"] * sh / info["height"] / 2) * 2
    comp = Composer(layout, {**info, "width": sw, "height": sh}, cam, path, others, zsrc, edit, motion)
    wanted = np.zeros(total + 1, bool)
    wanted[idx] = True

    def encode(encoder):
        cmd = [ff.exe(), "-hide_banner", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(fps),
               "-i", "pipe:0", *acmd, *ff.encoder_args(encoder), "-g", str(fps * 2), "-bf", "2", "-colorspace", "bt709", "-color_primaries", "bt709",
               "-color_trc", "bt709", "-movflags", "+faststart", str(tmp)]
        with open(work / "enc.log", "wb") as elog:
            enc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=elog, **ff.NOWIN)
            k, prev_scene, picks, hashes = 0, None, [], []
            step, hstep = max(1, n // 24), max(1, n // 8)
            last = None
            try:
                for i, f in enumerate(_prefetch(ff.frames(src, start, dur, sw, sh, fps))):
                    if i > total or k >= n:
                        break
                    last = f
                    if not wanted[i]:
                        continue
                    o = comp(f, i)
                    t = k / fps
                    if marks:
                        d = min((k - q for q in marks if 0 <= k - q < 7), default=None)
                        if d is None:
                            prev_scene = o.copy() if any(0 < q - k <= 1 for q in marks) else prev_scene
                        elif edit["transition"] == "crossfade" and prev_scene is not None:
                            o = cv2.addWeighted(o, (d + 1) / 8, prev_scene, 1 - (d + 1) / 8, 0)
                        elif edit["transition"] == "flash":
                            o = cv2.addWeighted(o, 1 - .75 * (1 - d / 7) ** 2, np.full_like(o, 255), .75 * (1 - d / 7) ** 2, 0)
                    if k % step == step // 2:
                        g = cv2.cvtColor(cv2.resize(o, (270, 480)), cv2.COLOR_BGR2GRAY)
                        q = float(np.log10(cv2.Laplacian(g, cv2.CV_32F).var() + 1)) + (zoom[k] - 1) * 4 - abs(g.mean() - 120) / 120
                        picks.append((q, k, o.copy()))
                        if len(picks) > 9:
                            picks.remove(min(picks, key=lambda z: z[0]))
                    if k % hstep == hstep // 2 and len(hashes) < 8:
                        hashes.append(cv2.resize(o, (90, 160), interpolation=cv2.INTER_AREA))
                    for s in over:
                        s.draw(o)
                    if hook and t < hook_end:
                        a = min(1, t / .16, (hook_end - t) / .2)
                        hook.draw(o, .92 + .08 * min(1, t / .16), a)
                    if caps:
                        caps.draw(o, t)
                    if edit["progress_bar"]:
                        o[H - 12:, :int(W * (k + 1) / n)] = bar
                    enc.stdin.write(o.tobytes())
                    k += 1
                    if k % 15 == 0:
                        ctx.check()
                        ctx.progress(.3 + .65 * k / n, f"Rendering {k * 100 // n}%")
                while last is not None and k < n:       # the last source frame can be one short after rate conversion
                    enc.stdin.write((o if k else comp(last, 0)).tobytes())
                    k += 1
                enc.stdin.close()
                enc.wait(120)
            except (BrokenPipeError, OSError):
                enc.kill()
                enc.wait()
                raise ff.MediaError("encoder stopped: " + (work / "enc.log").read_text(errors="replace")[-400:])
            finally:
                if enc.poll() is None:
                    enc.kill()
                    enc.wait()
        if enc.returncode or not k:
            raise ff.MediaError("encoder failed: " + (work / "enc.log").read_text(errors="replace")[-400:])
        return picks, hashes

    used = ctx.encoder
    t1 = time.time()
    try:
        picks, hashes = encode(used)
    except ff.MediaError as e:
        if used == "libx264":
            raise
        ctx.progress(message=f"{used} failed, switching to the processor: {str(e)[:80]}")
        used = "libx264"
        picks, hashes = encode(used)
    fps_render = n / (time.time() - t1)

    ctx.progress(.96, "Checking the export")
    got = ff.probe(tmp)
    if (got["width"], got["height"]) != (W, H) or abs(got["duration"] - n / fps) > .25 or have_audio != got["has_audio"]:
        raise RuntimeError(f"Export check failed: {got['width']}x{got['height']}, {got['duration']:.2f}s, expected {n / fps:.2f}s")
    if have_audio:
        loud = float(_loudness(tmp, "", edit["loudness"])["input_i"])
    tmp.replace(out)
    ctx.commit(rel)
    frames = []
    for q, k, img in sorted(picks, key=lambda z: -z[0]):
        if all(abs(k - g["k"]) > n / 6 for g in frames) and len(frames) < 3:
            r = f"{base}/{p['name']}-frame{len(frames) + 1}.jpg"
            cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tofile(ctx.out(r))
            ctx.commit(r)
            frames.append({"rel": r, "k": k, "t": round(k / fps, 2)})
    return {"file": rel, "frames": frames, "duration": round(n / fps, 2), "size": got["size"], "layout": layout, "speakers": speakers, "faces": len(tracks),
            "cuts": len(tl.seg) - 1, "removed": round(dur - n / fps, 2), "loudness": loud, "encoder": used, "fps_render": round(fps_render, 1),
            "seconds": round(time.time() - t0, 1), "phash": phash(hashes), "words": cap_words, "revision": p["name"],
            "caption_preset": edit["caption"]["preset"] if caps else "none", "switches": len(switches)}
