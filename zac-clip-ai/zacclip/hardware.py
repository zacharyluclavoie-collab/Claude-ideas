"""Hardware detection, live stats, and the compatibility benchmark that picks inference and encode engines."""
import json
import os
import platform
import re
import shutil
import subprocess
import time

import psutil

from . import config, ff

_smi_dead = False


def _cmd(args, timeout=15):
    try:
        r = subprocess.run(args, capture_output=True, text=True, timeout=timeout, errors="replace", **ff.NOWIN)
        return r.stdout.strip() if r.returncode == 0 else ""
    except (OSError, subprocess.TimeoutExpired):
        return ""


def _smi(fields):
    global _smi_dead
    if _smi_dead or not shutil.which("nvidia-smi"):
        return None
    out = _cmd(["nvidia-smi", "--query-gpu=" + ",".join(fields), "--format=csv,noheader,nounits"], 8)
    if not out:
        _smi_dead = True
        return None
    return [s.strip() for s in out.splitlines()[0].split(",")]


def _num(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def detect():
    cpu = platform.processor()
    if os.name == "nt":
        cpu = _cmd(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"]) or cpu
    elif os.path.exists("/proc/cpuinfo"):
        m = re.search(r"model name\s*:\s*(.+)", open("/proc/cpuinfo").read())
        cpu = m[1] if m else cpu
    gpus = []
    g = _smi(["name", "memory.total", "driver_version"])
    if g:
        gpus.append({"name": g[0], "vendor": "nvidia", "vram_gb": round((_num(g[1]) or 0) / 1024, 1), "driver": g[2]})
    elif os.name == "nt":
        for n in _cmd(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_VideoController).Name"]).splitlines():
            gpus.append({"name": n.strip(), "vendor": "amd" if re.search("amd|radeon", n, re.I) else "other", "vram_gb": None})
    return {"cpu": cpu.strip() or "Unknown CPU", "cores": psutil.cpu_count(logical=False) or 1, "threads": psutil.cpu_count() or 1,
            "ram_gb": round(psutil.virtual_memory().total / 2**30, 1), "gpus": gpus, "os": f"{platform.system()} {platform.release()}"}


def stats():
    vm = psutil.virtual_memory()
    config.WORKER_DATA.mkdir(parents=True, exist_ok=True)
    s = {"cpu": psutil.cpu_percent(), "ram": vm.percent, "ram_free_gb": round(vm.available / 2**30, 1),
         "disk_free_gb": round(shutil.disk_usage(config.WORKER_DATA).free / 2**30, 1), "gpu": None}
    g = _smi(["utilization.gpu", "memory.used", "memory.total", "temperature.gpu"])
    if g:
        s["gpu"] = {"util": _num(g[0]), "vram_used_gb": round((_num(g[1]) or 0) / 1024, 1),
                    "vram_gb": round((_num(g[2]) or 0) / 1024, 1), "temp": _num(g[3])}
    try:
        t = psutil.sensors_temperatures()
        s["cpu_temp"] = max((x.current for v in t.values() for x in v), default=None)
    except (AttributeError, OSError):
        s["cpu_temp"] = None        # Windows does not expose this without extra drivers
    b = getattr(psutil, "sensors_battery", lambda: None)()
    s["battery"] = {"percent": b.percent, "plugged": b.power_plugged} if b else None
    return s


def _bench_encoders(log):
    out = {}
    for name in ff.ENCODERS:
        try:
            t = time.time()
            ff.run(["-f", "lavfi", "-i", "testsrc2=s=1080x1920:r=30:d=3", *ff.encoder_args(name), "-f", "null", "-"])
            out[name] = round(90 / (time.time() - t), 1)
        except ff.MediaError as e:
            out[name] = None
            log(f"{name}: not usable ({str(e)[-120:]})")
    return out


def _bench_whisper(log):
    """Try every compute type the GPU claims, and keep only ones that return the right words."""
    import ctranslate2
    from . import models
    models.cuda_dlls()
    audio = ff.pcm(config.ASSETS / "benchmark.flac")
    trials = []
    try:
        if ctranslate2.get_cuda_device_count():
            sup = ctranslate2.get_supported_compute_types("cuda")
            trials += [("cuda", c) for c in ("int8_float16", "int8_float32", "float16", "float32", "int8") if c in sup]
    except Exception as e:
        log(f"CUDA probe failed: {e}")
    trials.append(("cpu", "int8"))
    results = []
    for dev, comp in trials:
        r = {"device": dev, "compute": comp, "ok": False}
        try:
            m = models.whisper("tiny", dev, comp)
            list(m.transcribe(audio[:16000], language="en")[0])     # warm-up, not timed
            t = time.time()
            text = " ".join(s.text for s in m.transcribe(audio, language="en")[0]).lower()
            r["speed_x"] = round(len(audio) / 16000 / (time.time() - t), 1)
            r["ok"] = sum(w in text for w in ("quick", "brown", "fox", "captain", "weather", "door", "engine")) >= 6
            if not r["ok"]:
                r["error"] = "wrong output"
        except Exception as e:
            r["error"] = str(e)[:200]
        log(f"speech on {dev}/{comp}: " + (f"{r['speed_x']}x real time" if r["ok"] else r["error"]))
        results.append(r)
    good = [r for r in results if r["ok"]]
    gpu = [r for r in good if r["device"] == "cuda"]
    return max(gpu or good, key=lambda r: r["speed_x"], default=None), results


def recommend_model(hw, whisper):
    if not whisper:
        return None
    if whisper["device"] == "cuda":
        v = next((g["vram_gb"] or 0 for g in hw["gpus"] if g["vendor"] == "nvidia"), 0)
        return "large-v3-turbo" if v >= 7 else "small"
    return "small" if hw["cores"] >= 6 else "base"


def benchmark(force=False, log=print):
    """Cached per hardware/driver signature; re-runs by itself when the machine changes."""
    hw = detect()
    sig = json.dumps([hw["cpu"], hw["gpus"], hw["ram_gb"]])
    f = config.WORKER_DATA / "benchmark.json"
    if f.exists() and not force:
        b = json.loads(f.read_text())
        if b.get("sig") == sig:
            return b
    log("Benchmarking this machine")
    b = {"sig": sig, "hardware": hw, "ts": time.time(), "encoders": {}, "encoder": None, "whisper": None, "whisper_trials": [],
         "vision_fps": None, "problems": []}
    try:
        b["encoders"] = _bench_encoders(log)
        b["encoder"] = next((n for n in ff.ENCODERS if b["encoders"].get(n)), None)
    except Exception as e:
        b["problems"].append(f"FFmpeg: {e}")
    try:
        b["whisper"], b["whisper_trials"] = _bench_whisper(log)
        b["whisper_model"] = recommend_model(hw, b["whisper"])
    except Exception as e:
        b["problems"].append(f"Speech: {e}")
    try:
        import numpy as np
        from . import models
        d, im, t = models.faces(640, 360), np.random.default_rng(0).integers(0, 255, (360, 640, 3), np.uint8), time.time()
        for _ in range(30):
            d.detect(im)
        b["vision_fps"] = round(30 / (time.time() - t), 1)
    except Exception as e:
        b["problems"].append(f"Vision: {e}")
    if not b["problems"]:
        config.WORKER_DATA.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(b, indent=1))
    return b


def ollama_models(url=None):
    import httpx
    try:
        r = httpx.get((url or os.environ.get("OLLAMA_HOST_URL", "http://127.0.0.1:11434")) + "/api/tags", timeout=2)
        return [m["name"] for m in r.json().get("models", [])]
    except Exception:
        return []


def capabilities(bench):
    c = []
    if bench["encoder"]:
        c.append("media")
    if bench["whisper"]:
        c.append("whisper")
    if bench["vision_fps"]:
        c.append("vision")
    if ollama_models():
        c.append("llm")
    return c


def suggest_role(hw):
    """Machines with an NVIDIA card, or a desktop-class CPU without a battery, take heavy work."""
    if any(g["vendor"] == "nvidia" for g in hw["gpus"]):
        return "heavy"
    return "light" if getattr(psutil, "sensors_battery", lambda: None)() else "auto"
