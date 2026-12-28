"""Import: fetch authorized media, identify it, and prepare analysis audio plus a browser-friendly proxy."""
import hashlib
import pathlib
import re

import httpx

from .. import ff, netguard, sources
from . import Permanent


def fingerprint(path):
    """Content id from size plus three samples, so a 40 GB VOD hashes in milliseconds."""
    size, h = path.stat().st_size, hashlib.sha256()
    h.update(str(size).encode())
    with open(path, "rb") as f:
        for at in (0, size // 2, max(0, size - (1 << 20))):
            f.seek(at)
            h.update(f.read(1 << 20))
    return h.hexdigest()


def _direct(ctx, url, rel):
    netguard.check(url)
    dest = ctx.out(rel)
    part = dest.with_suffix(dest.suffix + ".part")

    def guard(req):         # re-check every redirect hop
        try:
            netguard.check(str(req.url))
        except ValueError as e:
            raise Permanent(str(e))
    have = part.stat().st_size if part.exists() else 0
    with httpx.Client(follow_redirects=True, timeout=60, event_hooks={"request": [guard]}) as c:
        with c.stream("GET", url, headers={"Range": f"bytes={have}-"} if have else {}) as r:
            if r.status_code in (401, 403, 404, 410):
                raise Permanent(f"The site answered {r.status_code} for that file")
            if r.status_code != 416:
                r.raise_for_status()
                if "text/html" in r.headers.get("content-type", ""):
                    raise Permanent("That link opens a web page, not a video file")
                resumed = r.status_code == 206
                done = have if resumed else 0
                total = done + int(r.headers.get("content-length") or 0)
                with open(part, "ab" if resumed else "wb") as f:
                    for b in r.iter_bytes(1 << 20):
                        ctx.check()
                        f.write(b)
                        done += len(b)
                        if total:
                            ctx.progress(0.5 * done / total, f"Downloading {done >> 20} of {total >> 20} MB")
    part.replace(dest)
    return {"title": sources.filename_title(url)}


def _ytdlp(ctx, url, base, max_height):
    import yt_dlp

    def hook(d):
        ctx.check()
        if d["status"] == "downloading":
            t = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            if t:
                ctx.progress(0.5 * d["downloaded_bytes"] / t, f"Downloading {d['downloaded_bytes'] >> 20} of {int(t) >> 20} MB")
    out = ctx.out(base + "/source.%(ext)s")
    fmt = f"bv*[height<={max_height}]+ba/b[height<={max_height}]/bv*+ba/b"
    try:
        with yt_dlp.YoutubeDL(sources.ydl_opts(format=fmt, outtmpl=str(out), merge_output_format="mkv", progress_hooks=[hook])) as y:
            info = y.extract_info(url)
            file = pathlib.Path(info["requested_downloads"][0]["filepath"])
    except yt_dlp.utils.DownloadError as e:
        msg = re.sub(r"\x1b\[[0-9;]*m", "", str(e)).removeprefix("ERROR: ")
        if re.search(r"private|members.only|removed|not available|unsupported url|does not exist|drm", msg, re.I):
            raise Permanent(msg[:500])
        raise RuntimeError(msg[:500])
    return file, {
        "title": info.get("title"), "creator": info.get("uploader") or info.get("channel"), "creator_url": info.get("uploader_url"),
        "published": info.get("timestamp"), "views": info.get("view_count"),
        "transcripts": sorted(info.get("subtitles") or {}), "auto_transcripts": sorted(info.get("automatic_captions") or {})[:40],
        "heatmap": [[h["start_time"], h["end_time"], h["value"]] for h in info.get("heatmap") or []],
        "chapters": [[c["start_time"], c.get("title")] for c in info.get("chapters") or []]}


def _find_subs(ctx, url, base, langs):
    """Download a creator-provided transcript when one exists. Optional, so failure is not fatal."""
    import yt_dlp
    try:
        with yt_dlp.YoutubeDL(sources.ydl_opts(skip_download=True, writesubtitles=True, subtitleslangs=langs[:1], subtitlesformat="vtt",
                                               outtmpl=str(ctx.out(base + "/subs.%(ext)s")))) as y:
            y.extract_info(url)
        f = next(ctx.out(base + "/subs").parent.glob("subs*.vtt"), None)
        return parse_subs(f.read_text("utf-8", "replace")) if f else None
    except Exception:
        return None


def parse_subs(text):
    """SRT/VTT cues -> words, with times spread over each cue by word length."""
    words = []
    ts = r"(?:(\d+):)?(\d+):(\d+)[.,](\d+)"
    for block in re.split(r"\r?\n\r?\n", text):
        m = re.search(ts + r"\s*-->\s*" + ts, block)
        if not m:
            continue
        g = [int(x or 0) for x in m.groups()]
        s, e = (g[i] * 3600 + g[i + 1] * 60 + g[i + 2] + float(f"0.{m.groups()[i + 3]}") for i in (0, 4))
        toks = re.sub(r"<[^>]+>|\{[^}]+\}", "", block[m.end():]).split("\n", 1)[-1].split()
        n = sum(len(t) + 1 for t in toks)
        for t in toks:
            d = (e - s) * (len(t) + 1) / n
            words.append({"w": t, "s": round(s, 3), "e": round(s + d, 3), "p": 0.9})
            s += d
    return words


def run(ctx, p):
    base, ck, src = p["dir"], ctx.ckpt or {}, p["source"]
    meta = ck.get("meta") or {}
    rel = ck.get("rel")
    if not rel or not ctx.exists(rel):
        if src["kind"] == "file":
            rel = src["rel"]
        elif src["platform"] == "direct":
            ext = pathlib.PurePosixPath(sources.urlparse(src["url"]).path).suffix.lower()
            rel = f"{base}/source{ext}"
            meta = _direct(ctx, src["url"], rel)
            ctx.commit(rel)
        else:
            file, meta = _ytdlp(ctx, src["url"], base, p.get("max_height", 1080))
            rel = f"{base}/{file.name}"
            if meta["transcripts"]:
                meta["subs"] = _find_subs(ctx, src["url"], base, meta["transcripts"])
            ctx.commit(rel)
        ctx.checkpoint({"rel": rel, "meta": meta})
    path = ctx.fetch(rel)
    try:
        info = ff.probe(path)
    except ff.MediaError as e:
        raise Permanent(str(e))
    if not info["has_video"]:
        raise Permanent("This file has no video track")
    if info["duration"] < 5:
        raise Permanent("This video is shorter than 5 seconds")
    d = info["duration"]
    audio = proxy = None
    if info["has_audio"]:
        audio = f"{base}/audio.flac"
        if not ctx.exists(audio):
            tmp = ctx.out(f"{base}/audio.part.flac")
            ff.run(["-i", path, "-vn", "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-c:a", "flac", "-compression_level", "2", tmp],
                   d, lambda x: ctx.progress(0.5 + 0.1 * x, "Extracting audio"), ctx.cancelled)
            tmp.replace(ctx.out(audio))
            ctx.commit(audio)
    proxy = f"{base}/proxy.mp4"
    if not ctx.exists(proxy):
        tmp = ctx.out(f"{base}/proxy.part.mp4")
        ff.run(["-i", path, "-map", "0:v:0", "-map", "0:a:0?", "-vf",
                "scale='if(gt(iw,ih),-2,min(480,iw))':'if(gt(iw,ih),min(480,ih),-2)',scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30",
                *ff.encoder_args(ctx.encoder, draft=True), "-g", "30", "-c:a", "aac", "-b:a", "96k", "-ac", "2", "-movflags", "+faststart", tmp],
               d, lambda x: ctx.progress(0.6 + 0.4 * x, "Preparing preview"), ctx.cancelled)
        tmp.replace(ctx.out(proxy))
        ctx.commit(proxy)
    return {"source": rel, "audio": audio, "proxy": proxy, "info": info, "meta": meta, "fingerprint": fingerprint(path)}
