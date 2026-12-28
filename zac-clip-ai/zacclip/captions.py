"""Animated word-by-word captions and text overlays, drawn as cached sprites and blended onto frames."""
import functools
import glob
import os
import re

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from . import config
from .text import FILLERS, clean

W, H = 1080, 1920
# The dashboard reads this table too, so its live preview uses the same looks.
PRESETS = {
    "pop": {"label": "Pop", "font": "Poppins-ExtraBold.ttf", "size": 92, "color": "#FFFFFF", "highlight": "#FFD60A", "stroke": 11, "stroke_color": "#0A0A0A", "pop": 1.12},
    "impact": {"label": "Impact", "font": "Anton-Regular.ttf", "size": 124, "color": "#FFFFFF", "highlight": "#FF5A3C", "stroke": 10, "stroke_color": "#000000", "pop": 1.08},
    "box": {"label": "Highlight box", "font": "Poppins-ExtraBold.ttf", "size": 82, "color": "#FFFFFF", "highlight": "#FFFFFF", "box": "#E5383B", "stroke": 7, "stroke_color": "#111111", "pop": 1.0},
    "panel": {"label": "Clean panel", "font": "Poppins-Bold.ttf", "size": 62, "color": "#C9CBD1", "highlight": "#FFFFFF", "panel": "#101114", "stroke": 0, "stroke_color": "#000000", "pop": 1.0},
    "comic": {"label": "Comic", "font": "Bangers-Regular.ttf", "size": 124, "color": "#FFFFFF", "highlight": "#3DFFA2", "stroke": 13, "stroke_color": "#1B1036", "pop": 1.16},
    "glow": {"label": "Glow", "font": "ArchivoBlack-Regular.ttf", "size": 84, "color": "#FFFFFF", "highlight": "#7CF4FF", "stroke": 4, "stroke_color": "#06262B", "glow": True, "pop": 1.06},
    "single": {"label": "One word", "font": "Poppins-ExtraBold.ttf", "size": 132, "color": "#FFFFFF", "highlight": "#FFFFFF", "stroke": 13, "stroke_color": "#0A0A0A", "words": 1, "pop": 1.15},
}
SPEAKERS = ["#FFD60A", "#4CC9F0", "#80ED99", "#FF85A1"]
FALLBACKS = ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/msyhbd.ttc", "C:/Windows/Fonts/malgunbd.ttf", "C:/Windows/Fonts/YuGothB.ttc",
             "C:/Windows/Fonts/Nirmala.ttf", "/usr/share/fonts/**/NotoSansCJK-Bold.ttc", "/usr/share/fonts/**/DejaVuSans-Bold.ttf",
             "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"]


@functools.lru_cache(256)
def _covers(path, chars):
    """True when a font has real glyphs for these characters."""
    f = ImageFont.truetype(path, 40)
    missing = bytes(f.getmask("\uffff"))
    return all(bytes(f.getmask(c)) != missing for c in chars)


@functools.lru_cache(256)
def font(name, size, chars=""):
    p = str(config.FONTS / name)
    if chars and not _covers(p, chars):
        for pat in FALLBACKS:
            for q in glob.glob(pat, recursive=True):
                if os.path.exists(q) and _covers(q, chars):
                    return ImageFont.truetype(q, size)
    return ImageFont.truetype(p, size)


def _font(name, size, text):
    return font(name, size, "".join(sorted({c for c in text if ord(c) > 0x7E and c.isalnum()})))


class Sprite:
    """Premultiplied BGR + alpha, placed by its centre."""

    def __init__(self, img, cx, cy):
        a = np.asarray(img, np.float32) / 255
        self.a = a[..., 3:4]
        self.bgr = a[..., 2::-1] * self.a * 255
        self.cx, self.cy = cx, cy

    def draw(self, frame, scale=1.0, opacity=1.0, dy=0):
        rgb, al = self.bgr, self.a
        if abs(scale - 1) > .004:
            sz = (max(1, round(al.shape[1] * scale)), max(1, round(al.shape[0] * scale)))
            rgb, al = cv2.resize(rgb, sz), cv2.resize(al, sz)[..., None]
        h, w = al.shape[:2]
        x, y = round(self.cx - w / 2), round(self.cy + dy - h / 2)
        x0, y0, x1, y1 = max(0, x), max(0, y), min(frame.shape[1], x + w), min(frame.shape[0], y + h)
        if x1 <= x0 or y1 <= y0:
            return
        rgb, al = rgb[y0 - y:y1 - y, x0 - x:x1 - x], al[y0 - y:y1 - y, x0 - x:x1 - x]
        roi = frame[y0:y1, x0:x1]
        roi[:] = np.clip(roi * (1 - al * opacity) + rgb * opacity, 0, 255).astype(np.uint8)


def group(words, n, max_chars=22):
    """Split words into on-screen phrases at pauses, sentence ends and speaker changes."""
    out, cur = [], []
    for w in words:
        if cur and (len(cur) >= n or w["s"] - cur[-1]["e"] > .7 or w.get("brk") or re.search(r"[.?!]$", cur[-1]["w"]) or w.get("sp") != cur[-1].get("sp")
                    or len(" ".join(x["w"] for x in cur)) + len(w["w"]) > max_chars):
            out.append(cur)
            cur = []
        cur.append(w)
    return out + [cur] if cur else out


class Captions:
    """words: [{w, s, e, sp?}] in output time."""

    def __init__(self, words, opt):
        self.p = p = PRESETS.get(opt.get("preset"), PRESETS["pop"])
        self.opt = opt
        self.size = round(p["size"] * float(opt.get("size") or 1))
        self.groups = group([w for w in words if clean(w["w"])], p.get("words") or int(opt.get("words") or 3))
        self.starts = [g[0]["s"] for g in self.groups]
        self.ends = [min(g[-1]["e"] + .25, self.starts[i + 1] if i + 1 < len(self.groups) else 1e9) for i, g in enumerate(self.groups)]
        self.cache = {}

    def _text(self, w):
        t = w["w"].strip()
        if self.opt.get("uppercase", True):
            t = t.upper()
        return re.sub(r"[.,;:]+$", "", t) or t

    def _sprite(self, gi, active):
        if (gi, active) in self.cache:
            return self.cache[gi, active]
        p, g = self.p, self.groups[gi]
        toks = [self._text(w) for w in g]
        size, st = self.size, p["stroke"]
        while True:                                     # wrap to at most two lines, shrinking long words until they fit
            f = _font(p["font"], size, "".join(toks))
            sp, lines, x = f.getlength(" ") + st * .6, [[]], 0
            for i, t in enumerate(toks):
                wd = f.getlength(t)
                if lines[-1] and x + wd > 900:
                    lines.append([])
                    x = 0
                lines[-1].append((i, t, x, wd))
                x += wd + sp
            if (len(lines) <= 2 and all(l[-1][2] + l[-1][3] <= 920 for l in lines)) or size < 34:
                break
            size = int(size * .92)
        asc, desc = f.getmetrics()
        lh, pad = int((asc + desc) * (.92 if p["font"].startswith(("Anton", "Bangers")) else .86)), 60
        cw, ch = int(max(l[-1][2] + l[-1][3] for l in lines)) + 2 * pad, lh * len(lines) + 2 * pad
        img = Image.new("RGBA", (cw, ch))
        d = ImageDraw.Draw(img)
        if p.get("panel"):
            d.rounded_rectangle((pad - 34, pad - 14, cw - pad + 34, ch - pad + 18), 26, fill=p["panel"] + "E0")
        hl = self.opt.get("highlight") or p["highlight"]
        col = self.opt.get("color") or p["color"]
        if self.opt.get("speaker_colors") and g[0].get("sp") is not None:
            hl = SPEAKERS[g[0]["sp"] % len(SPEAKERS)]
        glow = Image.new("RGBA", img.size) if p.get("glow") else None
        for li, l in enumerate(lines):
            lw = l[-1][2] + l[-1][3]
            for i, t, x, wd in l:
                px, py, on = (cw - lw) / 2 + x, pad + li * lh, i == active
                if on and p.get("box"):
                    b = f.getbbox(t, anchor="ls")
                    base = py + asc
                    d.rounded_rectangle((px - 18, base + b[1] - 16, px + wd + 18, base + b[3] + 16), 18, fill=self.opt.get("highlight") or p["box"])
                fill = (p["color"] if p.get("box") else hl) if on else col
                if on and glow:
                    ImageDraw.Draw(glow).text((px, py), t, font=f, fill=hl)
                d.text((px, py), t, font=f, fill=fill, stroke_width=st, stroke_fill=p["stroke_color"])
        if glow:
            g2 = glow.filter(ImageFilter.GaussianBlur(16))
            img = Image.alpha_composite(Image.alpha_composite(g2, g2), img)
        s = self.cache[gi, active] = Sprite(img, W / 2, H * float(self.opt.get("y") or .7))
        if len(self.cache) > 24:
            self.cache.pop(next(iter(self.cache)))
        return s

    def draw(self, frame, t):
        i = int(np.searchsorted(self.starts, t + 1e-6, "right")) - 1
        if i < 0 or t >= self.ends[i]:
            return
        g = self.groups[i]
        k = max(0, sum(w["s"] <= t + 1e-6 for w in g) - 1)
        dt = t - g[k]["s"]
        pop = self.p["pop"]
        # settle quickly from a small overshoot when a phrase appears; a gentler nudge on each later word
        amt = (pop - 1) * (1 if k == 0 else .35)
        s = 1 + amt * max(0, 1 - dt / .13) if pop > 1 else 1
        self._sprite(i, k).draw(frame, s, min(1, .55 + (t - g[0]["s"]) / .07) if k == 0 else 1)


def wrap(text, f, width):
    lines = [""]
    for w in text.split():
        if lines[-1] and f.getlength(lines[-1] + " " + w) > width:
            lines.append(w)
        else:
            lines[-1] = (lines[-1] + " " + w).strip()
    return lines


def hook_sprite(text, color="#FFFFFF", y=.17):
    """Opening headline: white cards with dark text, kept clear of platform buttons."""
    size = 66
    while True:
        f = _font("Poppins-ExtraBold.ttf", size, text)
        lines = wrap(text, f, 820)
        if len(lines) <= 3 or size < 40:
            break
        size -= 4
    lh = int(size * 1.42)
    img = Image.new("RGBA", (W, lh * len(lines) + 40))
    d = ImageDraw.Draw(img)
    for i, l in enumerate(lines):
        w = f.getlength(l)
        d.rounded_rectangle((W / 2 - w / 2 - 28, 14 + i * lh - 4, W / 2 + w / 2 + 28, 14 + (i + 1) * lh + 6), 18, fill=color)
    for i, l in enumerate(lines):
        d.text((W / 2, 14 + i * lh + lh / 2), l, font=f, fill="#111214", anchor="mm")
    return Sprite(img, W / 2, H * y)


def label_sprite(text, cx, cy, size=34, opacity=.85):
    f = _font("Poppins-Bold.ttf", size, text)
    img = Image.new("RGBA", (int(f.getlength(text)) + 40, size * 2))
    ImageDraw.Draw(img).text((20, size), text, font=f, fill=(255, 255, 255, int(255 * opacity)), anchor="lm", stroke_width=3, stroke_fill=(0, 0, 0, 150))
    return Sprite(img, cx, cy)


def logo_sprite(path, pos, scale, opacity):
    im = Image.open(path).convert("RGBA")
    w = max(24, int(W * scale))
    im = im.resize((w, max(1, round(im.height * w / im.width))), Image.LANCZOS)
    im.putalpha(im.getchannel("A").point(lambda v: int(v * opacity)))
    x = {"l": 50 + w / 2, "c": W / 2, "r": W - 50 - w / 2}[pos[1]]
    y = 110 + im.height / 2 if pos[0] == "t" else H * .8 - im.height / 2
    return Sprite(im, x, y)


def visible_words(words, remove_fillers):
    return [w for w in words if not w.get("cut") and not (remove_fillers and clean(w["w"]) in FILLERS)]


def cover(frame_path, text, out, color="#FF5A3C"):
    """Thumbnail: a strong frame with a short headline."""
    im = Image.open(frame_path).convert("RGB").resize((W, H), Image.LANCZOS)
    if text:
        shade = Image.new("L", (1, H), 0)
        for y in range(H):
            shade.putpixel((0, y), int(190 * max(0, 1 - abs(y / H - .74) / .3)))
        im.paste("#000000", (0, 0), shade.resize((W, H)))
        size = 150
        while True:
            f = _font("Anton-Regular.ttf", size, text)
            lines = wrap(text.upper(), f, 920)
            if len(lines) <= 3 or size < 70:
                break
            size -= 8
        d, lh = ImageDraw.Draw(im), int(size * 1.16)
        y0 = H * .74 - lh * len(lines) / 2
        for i, l in enumerate(lines):
            d.text((W / 2, y0 + i * lh + lh / 2), l, font=f, fill=color if i == len(lines) - 1 and len(lines) > 1 else "#FFFFFF", anchor="mm",
                   stroke_width=8, stroke_fill="#0A0A0A")
    im.save(out, quality=90)


def srt(words, n=6):
    ts = lambda t: f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{int(t % 60):02d},{int(t % 1 * 1000):03d}"
    return "\n".join(f"{i}\n{ts(g[0]['s'])} --> {ts(g[-1]['e'])}\n{' '.join(w['w'] for w in g)}\n" for i, g in enumerate(group(words, n, 42), 1))
