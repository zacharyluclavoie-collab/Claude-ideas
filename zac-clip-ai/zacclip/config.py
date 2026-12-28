"""Paths and environment configuration. Everything else lives in the settings table."""
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
FONTS = ASSETS / "fonts"
WEB = ROOT / "web"
HOME = pathlib.Path(os.environ.get("ZACCLIP_HOME", ROOT.parent)).resolve()
DATA = pathlib.Path(os.environ.get("ZACCLIP_DATA", HOME / "data")).resolve()
WORKER_DATA = pathlib.Path(os.environ.get("ZACCLIP_WORKER_DATA", HOME / "worker-data")).resolve()
MODELS = pathlib.Path(os.environ.get("ZACCLIP_MODELS", WORKER_DATA / "models")).resolve()

HOST = os.environ.get("ZACCLIP_HOST", "0.0.0.0")
PORT = int(os.environ.get("ZACCLIP_PORT", "8420"))
BEACON_PORT = int(os.environ.get("ZACCLIP_BEACON_PORT", "8421"))
# Address the browser uses for OAuth callbacks. Must match what is registered with each platform.
PUBLIC_URL = os.environ.get("ZACCLIP_PUBLIC_URL", f"http://localhost:{PORT}").rstrip("/")
LEASE = float(os.environ.get("ZACCLIP_LEASE", "60"))          # seconds a job stays owned without a heartbeat
HEARTBEAT = float(os.environ.get("ZACCLIP_HEARTBEAT", "5"))
ALLOW_PRIVATE_URLS = os.environ.get("ZACCLIP_ALLOW_PRIVATE_URLS") == "1"

DEFAULT_EDIT = {
    "layout": "auto", "fps": 30, "zoom": "subtle", "remove_silence": True, "silence_gap": 0.6,
    "remove_fillers": True, "denoise": True, "loudness": -14.0, "transition": "punch",
    "progress_bar": False, "facecam": None, "crop_x": None, "split_ratio": 0.38,
    "caption": {"enabled": True, "preset": "pop", "y": 0.70, "size": 1.0, "words": 3,
                "uppercase": True, "color": None, "highlight": None, "speaker_colors": False},
    "hook": {"enabled": True, "text": None, "seconds": 3.0},
    "brand": {"enabled": True},
}
DEFAULT_SETTINGS = {
    "edit": DEFAULT_EDIT,
    "discovery": {"min_len": 15, "max_len": 60, "min_score": 55, "max_clips": 0, "auto_render": True},
    "brand": {"handle": "", "logo": None, "logo_pos": "tr", "logo_scale": 0.16, "logo_opacity": 0.85,
              "color": "#FF5A3C"},
    "ai": {"whisper_model": "auto", "language": "auto", "ollama_model": "auto", "use_ollama": True,
           "use_existing_transcript": False},
    "publishing": {"require_approval": True, "learn": True, "min_gap_minutes": 90,
                   "slots": ["12:00", "17:30", "20:30"], "tz_offset_minutes": 0},
    "storage": {"keep_source_days": 0},
    "platform_apps": {},
}


def merge(base, over):
    """Deep-merge dicts; None in `over` is a real value and wins."""
    out = dict(base)
    for k, v in (over or {}).items():
        out[k] = merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out
