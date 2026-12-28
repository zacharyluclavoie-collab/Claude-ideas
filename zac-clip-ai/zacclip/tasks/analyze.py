"""Whole-video signals: loudness, audio events, motion, scene cuts, faces and facecam layout."""
import numpy as np

from .. import ff, models

GROUPS = {
    "laugh": ("Laughter", "Giggle", "Belly laugh", "Chuckle, chortle", "Snicker", "Baby laughter"),
    "cheer": ("Cheering", "Applause", "Clapping", "Crowd"),
    "scream": ("Screaming", "Shout", "Yell", "Whoop", "Bellow", "Children shouting"),
    "gasp": ("Gasp", "Sigh", "Groan", "Crying, sobbing", "Whimper", "Wail, moan"),
    "action": ("Gunshot, gunfire", "Machine gun", "Explosion", "Boom", "Fireworks", "Artillery fire", "Smash, crash", "Breaking", "Burst, pop"),
    "music": ("Music", "Singing"),
    "speech": ("Speech",),
}
LABEL = {l: g for g, ls in GROUPS.items() for l in ls}
WIN, CHUNK, VFPS = 4, 300, 2


class Borders:
    """Finds lines that stay put and separate two independently moving pictures. Keeps running sums over the video:
    average edge strength in each direction, and how strongly neighbours on both sides of each pixel change together."""

    def __init__(self, h, w, state=None):
        self.m = np.array(state, np.float64) if state else np.zeros((8, h, w))
        self.prev = None

    def add(self, g):
        import cv2
        f = g.astype(np.float32)
        self.m[0] += np.minimum(np.abs(cv2.Sobel(g, cv2.CV_32F, 1, 0)), 200)
        self.m[1] += np.minimum(np.abs(cv2.Sobel(g, cv2.CV_32F, 0, 1)), 200)
        if self.prev is not None:
            d = np.clip(f - self.prev, -40, 40)
            for k, (a, b) in enumerate(((np.roll(d, 2, 1), np.roll(d, -2, 1)), (np.roll(d, 2, 0), np.roll(d, -2, 0)))):
                self.m[2 + 3 * k] += a * b
                self.m[3 + 3 * k] += a * a
                self.m[4 + 3 * k] += b * b
        self.prev = f

    def state(self):
        return np.round(self.m).astype(int).tolist()

    def maps(self, n):
        """(vertical-line map, horizontal-line map): edge strength discounted where both sides move as one."""
        out = []
        for k in (0, 1):
            ab, aa, bb = self.m[2 + 3 * k:5 + 3 * k]
            r = np.clip(ab / np.sqrt((aa + 30 * n) * (bb + 30 * n) + 1e-6), 0, 1)
            out.append(self.m[k] / max(1, n) * (1 - r) ** 2)
        return np.stack(out)


def _audio(ctx, path, dur, ck):
    n = int(np.ceil(dur))
    out = ck.get("audio") or {"rms": [], "peak": [], "tags": {g: [] for g in GROUPS}, "at": 0}
    tag = models.tagger()
    while out["at"] < n:
        ctx.check()
        at = out["at"]
        k = min(CHUNK, n - at)
        x = ff.pcm(path, at, k)
        x = np.pad(x, (0, max(0, k * 16000 - len(x))))[:k * 16000]
        b = x.reshape(k, 16000)
        out["rms"] += np.round(20 * np.log10(np.sqrt((b ** 2).mean(1)) + 1e-6), 1).tolist()
        out["peak"] += np.round(20 * np.log10(np.abs(b).max(1) + 1e-6), 1).tolist()
        for i in range(0, k, WIN):
            seg, best = x[i * 16000:(i + WIN) * 16000], dict.fromkeys(GROUPS, 0.0)
            if len(seg) >= 16000 and np.abs(seg).max() > 0.003:
                s = tag.create_stream()
                s.accept_waveform(16000, seg)
                for e in tag.compute(s):
                    if g := LABEL.get(e.name):
                        best[g] = max(best[g], round(float(e.prob), 3))
            for g in GROUPS:
                out["tags"][g] += [best[g]] * min(WIN, k - i)
        out["at"] = at + k
        ctx.checkpoint({**ck, "audio": out}, 0.35 * out["at"] / n, "Listening for laughter, reactions and action")
    return out


def _video(ctx, path, info, dur, ck):
    """Two frames a second at low resolution: motion, cuts, faces, sharpness."""
    import cv2
    W = 480
    H = max(2, round(W * info["height"] / info["width"] / 2) * 2)
    if H > 480:
        H, W = 480, max(2, round(480 * info["width"] / info["height"] / 2) * 2)
    v = ck.get("video") or {"at": 0, "motion": [], "cuts": [], "faces": [], "sharp": [], "luma": [], "edges": None, "edge_n": 0}
    det = models.faces(W, H)
    edges = Borders(H // 4, W // 4, v["edges"])
    while v["at"] < dur:
        prev = ph = None
        last, k = v["at"], min(CHUNK, dur - v["at"])
        for i, f in enumerate(ff.frames(path, max(0, v["at"] - 0.5), k + (0.5 if v["at"] else 0), W, H, VFPS)):
            ctx.check()
            t = max(0, v["at"] - 0.5) + i / VFPS
            g = cv2.cvtColor(cv2.resize(f, (W // 4, H // 4), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
            h = cv2.calcHist([f], [0, 1, 2], None, [8, 8, 8], [0, 256] * 3).ravel()
            h /= h.sum()
            if v["at"] and i == 0:
                prev, ph = g, h             # overlap frame, so chunk borders are not seen as cuts
                continue
            m = 0.0 if prev is None else float(np.abs(g.astype(np.int16) - prev).mean())
            v["motion"].append(round(m, 2))
            if ph is not None and np.minimum(h, ph).sum() < 0.55 and m > 12:
                v["cuts"].append(round(t, 2))
            prev, ph = g, h
            if i % VFPS == 0:
                v["luma"].append(round(float(g.mean()), 1))
                v["sharp"].append(round(float(cv2.Laplacian(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), cv2.CV_32F).var()), 1))
            if i % (2 * VFPS) == 0:
                r = det.detect(f)[1]
                v["faces"].append([round(t, 1), [[round(float(q[0]) / W, 3), round(float(q[1]) / H, 3), round(float(q[2]) / W, 3),
                                                  round(float(q[3]) / H, 3)] for q in (r if r is not None else [])[:8]]])
                edges.add(g)
                v["edge_n"] += 1
            if i % 40 == 0:
                ctx.progress(0.35 + 0.65 * min(1, t / dur), "Watching for motion, scenes and faces")
        v["at"] = last + k
        v["edges"] = edges.state()
        ctx.checkpoint({**ck, "video": v}, 0.35 + 0.65 * v["at"] / dur)
    v["cuts"] = [c for i, c in enumerate(v["cuts"]) if not i or c - v["cuts"][i - 1] > 0.9]
    return v, edges.maps(v["edge_n"])


def find_facecam(faces, edges):
    """A streamer camera is a face that stays small and in one place for most of the video.
    Its border shows up as straight edges that survive averaging. Returns a normalized [x, y, w, h] or None."""
    boxes = [(i, b) for i, (_, bs) in enumerate(faces) for b in bs]
    if len(faces) < 4 or not boxes:
        return None
    c = np.array([[b[0] + b[2] / 2, b[1] + b[3] / 2] for _, b in boxes])
    near = [(np.abs(c - q).max(1) < 0.09) for q in c]
    best = max(near, key=lambda m: len({boxes[i][0] for i in np.flatnonzero(m)}))
    ids = np.flatnonzero(best)
    if len({boxes[i][0] for i in ids}) < 0.5 * len(faces):
        return None
    x, y, w, h = np.median([boxes[i][1] for i in ids], 0)
    cx, cy = x + w / 2, y + h / 2
    if h > 0.3 or w > 0.2 or (0.3 < cx < 0.7 and 0.3 < cy < 0.7):
        return None
    V, Z = edges
    H, W = V.shape

    def peaks(prof, a, b):
        """Positions of the strongest local maxima between a and b."""
        a, b = max(1, int(a)), min(len(prof) - 1, int(np.ceil(b)))
        c = [i for i in range(a, b) if prof[i] >= prof[i - 1] and prof[i] >= prof[i + 1]]
        return sorted(c, key=lambda i: -prof[i])[:7]
    rows = np.percentile(V[int(y * H):max(int((y + h) * H), int(y * H) + 2)], 25, axis=0)
    cols = np.percentile(Z[:, int(x * W):max(int((x + w) * W), int(x * W) + 2)], 25, axis=1)
    # The frame edge itself (None) is a candidate side, because most webcams sit in a corner.
    near = lambda v, lim: [None] if v < lim else []
    Ls = peaks(rows, (x - 4.5 * w) * W, (x - .05 * w) * W) + near(x, 4.5 * w)
    Rs = peaks(rows, (x + 1.05 * w) * W, (x + 5.5 * w) * W) + near(1 - x - w, 4.5 * w)
    Ts = peaks(cols, (y - 1.3 * h) * H, (y - .02 * h) * H) + near(y, 1.3 * h)
    Bs = peaks(cols, (y + 1.02 * h) * H, (y + 3 * h) * H) + near(1 - y - h, 2 * h)
    top, bg = (0, None), float(np.median(edges))
    for l in Ls:
        for r in Rs:
            for t in Ts:
                for b in Bs:
                    x0, x1, y0, y1 = l or 0, W if r is None else r, t or 0, H if b is None else b
                    aw, ah = x1 - x0, y1 - y0
                    # a webcam shows more than a face: room at the sides, head and shoulders below
                    if aw * ah > .22 * W * H or aw < 1.9 * w * W or ah < 1.45 * h * H or not .75 < aw / max(1, ah) < 2.2:
                        continue
                    side = [np.percentile(V[y0:y1, max(0, c - 1):c + 1].max(1), 20) for c in (l, r) if c is not None]
                    side += [np.percentile(Z[max(0, c - 1):c + 1, x0:x1].max(0), 20) for c in (t, b) if c is not None]
                    if side:
                        v = (.5 * min(side) + .5 * float(np.mean(side))) * (aw * ah / (W * H)) ** .2     # hair and collars make small false boxes
                        if v > top[0]:
                            top = (v, (x0 / W, y0 / H, x1 / W, y1 / H))
    if top[1] and top[0] > max(12, .9 * bg):
        L, T, R, B = top[1]
    else:           # borderless camera: frame head and shoulders
        L, T, R, B = max(0, cx - 1.3 * w), max(0, y - .45 * h), min(1, cx + 1.3 * w), min(1, y + 1.9 * h)
    return [round(float(q), 4) for q in (L, T, R - L, B - T)]


def run(ctx, p):
    dur, info, ck = p["duration"], p["info"], dict(ctx.ckpt or {})
    n = int(np.ceil(dur))
    if p.get("audio"):
        a = ck["audio"] = _audio(ctx, ctx.fetch(p["audio"]), dur, ck)
    else:
        a = {"rms": [-60.0] * n, "peak": [-60.0] * n, "tags": {g: [0.0] * n for g in GROUPS}}
    v, edges = _video(ctx, ctx.fetch(p["proxy"]), info, dur, ck)
    m = np.array((v["motion"] + [0] * (n * VFPS))[:n * VFPS]).reshape(n, VFPS).mean(1)
    counts = [len(b) for _, b in v["faces"]]
    cam = find_facecam(v["faces"], edges) if info["width"] > info["height"] else None
    return {"rms": a["rms"][:n], "peak": a["peak"][:n], "tags": {g: t[:n] for g, t in a["tags"].items()}, "motion": np.round(m, 2).tolist(),
            "cuts": v["cuts"], "faces": v["faces"], "luma": (v["luma"] + [0] * n)[:n], "sharp": (v["sharp"] + [0] * n)[:n],
            "facecam": cam, "face_rate": round(sum(c > 0 for c in counts) / max(1, len(counts)), 3),
            "kind": "gameplay" if cam else "talking" if counts and np.mean([c > 0 for c in counts]) > 0.4 else "other"}
