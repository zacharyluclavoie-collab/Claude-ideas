"""FFmpeg helpers: probing, progress-reporting runs, raw frame and audio streaming, encoder choice."""
import json
import os
import re
import shutil
import subprocess
import threading

import numpy as np

NOWIN = {"creationflags": 0x08000000} if os.name == "nt" else {}


class MediaError(RuntimeError):
    pass


def exe(name="ffmpeg"):
    p = os.environ.get("ZACCLIP_" + name.upper()) or shutil.which(name)
    if not p:
        raise MediaError(f"{name} was not found. Install FFmpeg and make sure it is on PATH.")
    return p


def probe(path):
    r = subprocess.run([exe("ffprobe"), "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace", **NOWIN)
    if r.returncode:
        raise MediaError("Not a readable media file: " + (r.stderr.strip().splitlines() or ["unknown error"])[-1])
    d = json.loads(r.stdout)
    v = next((s for s in d["streams"] if s["codec_type"] == "video" and not s.get("disposition", {}).get("attached_pic")), None)
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
    out = {"duration": float(d["format"].get("duration") or (v or a or {}).get("duration") or 0),
           "size": int(d["format"].get("size") or 0), "has_audio": bool(a), "has_video": bool(v),
           "audio_codec": a and a.get("codec_name"),
           "subtitle_streams": [s.get("tags", {}).get("language", "und") for s in d["streams"] if s["codec_type"] == "subtitle"]}
    if v:
        w, h = v["width"], v["height"]
        rot = next((abs(int(x["rotation"])) for x in v.get("side_data_list", []) if "rotation" in x), 0)
        if rot in (90, 270):
            w, h = h, w
        n, _, m = (v.get("avg_frame_rate") or "0/1").partition("/")
        fps = float(n) / float(m or 1) if float(m or 1) else 0
        out.update(width=w, height=h, video_codec=v["codec_name"], fps=round(fps or 30, 3))
    return out


def run(args, duration=None, progress=None, cancelled=None, cwd=None):
    """Run ffmpeg, reporting 0..1 progress. Returns stderr text; raises MediaError with the real reason."""
    p = subprocess.Popen([exe(), "-hide_banner", "-nostdin", "-y", "-progress", "pipe:1", *map(str, args)], stdout=subprocess.PIPE,
                         stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace", cwd=cwd, **NOWIN)
    err = []
    t = threading.Thread(target=lambda: err.extend(p.stderr), daemon=True)
    t.start()
    try:
        for line in p.stdout:
            if cancelled and cancelled():
                p.kill()
                raise InterruptedError("cancelled")
            m = re.match(r"out_time_us=(\d+)", line)
            if m and duration and progress:
                progress(min(1, int(m[1]) / 1e6 / duration))
        p.wait()
    finally:
        if p.poll() is None:
            p.kill()
            p.wait()
    t.join(5)
    if p.returncode:
        raise MediaError("ffmpeg: " + " | ".join(s.strip() for s in err[-4:]))
    return "".join(err)


def pcm(path, start=0, dur=None, rate=16000, channels=1):
    """Decode a section to float32 samples; shape (n,) or (n, channels)."""
    a = [exe(), "-v", "error", "-nostdin", "-ss", f"{max(0, start):.3f}", "-i", str(path)]
    if dur is not None:
        a += ["-t", f"{dur:.3f}"]
    r = subprocess.run(a + ["-vn", "-ac", str(channels), "-ar", str(rate), "-f", "f32le", "-"], capture_output=True, **NOWIN)
    if r.returncode:
        raise MediaError("audio decode failed: " + r.stderr.decode(errors="replace")[-300:])
    x = np.frombuffer(r.stdout, np.float32)
    return x.reshape(-1, channels) if channels > 1 else x


def frames(path, start, dur, w, h, fps, hwaccel=None):
    """Yield constant-rate BGR frames of exactly w x h."""
    a = [exe(), "-v", "error", "-nostdin"]
    if hwaccel:
        a += ["-hwaccel", hwaccel]
    a += ["-ss", f"{max(0, start):.3f}", "-i", str(path)]
    if dur is not None:
        a += ["-t", f"{dur:.3f}"]
    a += ["-an", "-sn", "-vf", f"fps={fps},scale={w}:{h}:flags=bilinear", "-pix_fmt", "bgr24", "-f", "rawvideo", "-"]
    p = subprocess.Popen(a, stdout=subprocess.PIPE, stderr=subprocess.PIPE, bufsize=w * h * 3 * 4, **NOWIN)
    n, done = w * h * 3, False
    err = []
    t = threading.Thread(target=lambda: err.append(p.stderr.read()), daemon=True)
    t.start()
    try:
        while True:
            b = p.stdout.read(n)
            if len(b) < n:
                done = True
                break
            yield np.frombuffer(b, np.uint8).reshape(h, w, 3)
    finally:
        p.stdout.close()
        if not done:
            p.kill()
        p.wait()
        t.join(5)
    if p.returncode:
        raise MediaError("video decode failed: " + (err[0] if err else b"").decode(errors="replace")[-300:])


ENCODERS = {
    "h264_nvenc": ["-c:v", "h264_nvenc", "-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", "20", "-b:v", "0", "-maxrate", "16M",
                   "-bufsize", "24M", "-spatial_aq", "1"],
    "h264_amf": ["-c:v", "h264_amf", "-quality", "quality", "-rc", "cqp", "-qp_i", "20", "-qp_p", "22"],
    "h264_qsv": ["-c:v", "h264_qsv", "-preset", "slower", "-global_quality", "21"],
    "libx264": ["-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-maxrate", "16M", "-bufsize", "24M"],
}


def encoder_args(name, draft=False):
    a = list(ENCODERS.get(name, ENCODERS["libx264"]))
    if draft:
        if name == "libx264":
            a = ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "27"]
        elif name == "h264_nvenc":
            a = ["-c:v", "h264_nvenc", "-preset", "p2", "-rc", "vbr", "-cq", "30", "-b:v", "0"]
    return a + ["-pix_fmt", "yuv420p"]
