"""Command line: start (server + worker, supervised), server, worker, benchmark, doctor, backup."""
import signal
import subprocess
import sys
import threading
import time


def supervise(names, extra):
    """Keep child processes alive: restart on exit with backoff that resets after a stable run."""
    stop, procs = threading.Event(), {}

    def keep(name):
        delay = 1
        while not stop.is_set():
            t = time.time()
            p = procs[name] = subprocess.Popen([sys.executable, "-m", "zacclip", name, "--child", *extra.get(name, [])])
            code = p.wait()
            if stop.is_set():
                return
            delay = 1 if time.time() - t > 60 or code == 4 else min(15, delay * 2)      # 4 = asked to restart
            print(f"[supervisor] {name} stopped (code {code}), restarting in {delay}s", flush=True)
            stop.wait(delay)
    for s in (signal.SIGINT, signal.SIGTERM):
        signal.signal(s, lambda *_: stop.set())
    ts = [threading.Thread(target=keep, args=(n,), daemon=True) for n in names]
    for t in ts:
        t.start()
    while not stop.is_set():
        time.sleep(.3)
    for p in procs.values():
        p.terminate()
    for p in procs.values():
        try:
            p.wait(10)
        except subprocess.TimeoutExpired:
            p.kill()


def main():
    a = sys.argv[1:] or ["start"]
    cmd, rest = a[0], a[1:]
    child = "--child" in rest
    rest = [x for x in rest if x != "--child"]
    if cmd == "start":
        from . import config
        print(f"ZAC CLIP AI: open http://localhost:{config.PORT}", flush=True)
        supervise(["server", "worker"], {"worker": ["--server", f"http://127.0.0.1:{config.PORT}", *rest]})
    elif cmd in ("server", "worker") and not child:
        supervise([cmd], {cmd: rest})
    elif cmd == "server":
        import uvicorn
        from . import config
        uvicorn.run("zacclip.server:app", host=config.HOST, port=config.PORT, log_level="warning", timeout_graceful_shutdown=5)
    elif cmd == "worker":
        from . import worker
        worker.main(rest)
    elif cmd == "benchmark":
        import json
        from . import hardware
        b = hardware.benchmark(force=True)
        b.pop("sig")
        print(json.dumps(b, indent=2))
    elif cmd == "doctor":
        sys.exit(doctor())
    elif cmd == "backup":
        import sqlite3
        from . import config
        out = rest[0] if rest else str(config.DATA / f"backup-{time.strftime('%Y%m%d-%H%M%S')}.db")
        src, dst = sqlite3.connect(config.DATA / "zacclip.db"), sqlite3.connect(out)
        with dst:
            src.backup(dst)
        print("Saved", out)
    elif cmd == "reset-password":
        from . import db
        db.connect()
        db.run("DELETE FROM settings WHERE key='admin'")
        db.run("DELETE FROM sessions")
        print("Password cleared. Open the dashboard on this computer to set a new one.")
    else:
        print(__doc__)
        sys.exit(2)


def doctor():
    """Plain check of everything a machine needs."""
    from . import ff, hardware, models
    bad = 0

    def line(ok, name, detail="", required=True):
        nonlocal bad
        bad += (not ok) and required
        print(("OK    " if ok else "FAIL  " if required else "NOTE  ") + name + (": " + str(detail) if detail else ""))
    line(sys.version_info >= (3, 11), "Python", sys.version.split()[0])
    for n in ("ffmpeg", "ffprobe"):
        try:
            line(True, n, ff.exe(n))
        except ff.MediaError as e:
            line(False, n, e)
    hw = hardware.detect()
    line(True, "Hardware", f"{hw['cpu']}, {hw['ram_gb']} GB RAM, " + (", ".join(g["name"] for g in hw["gpus"]) or "no dedicated GPU found"))
    for n in ("yunet", "speaker", "tagging", "segmentation", "whisper-tiny"):
        try:
            line(True, f"Model {n}", models.path(n))
        except Exception as e:
            line(False, f"Model {n}", e)
    o = hardware.ollama_models()
    line(bool(o), "Ollama", ", ".join(o) or "not running (optional, clips get transcript-based copy instead)", False)
    return 1 if bad else 0


if __name__ == "__main__":
    main()
