"""Link recognition and yt-dlp access for YouTube, Twitch, Kick and direct files."""
import pathlib
import re
import shutil
from urllib.parse import parse_qs, unquote, urlparse

VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi", ".ts", ".flv"}


def identify(url):
    """-> (platform, id). The id is canonical so different link shapes of one video are caught as duplicates."""
    u = urlparse(url.strip())
    host = (u.hostname or "").lower().removeprefix("www.").removeprefix("m.")
    parts = [p for p in u.path.split("/") if p]
    if host == "youtu.be" and parts:
        return "youtube", parts[0]
    if host in ("youtube.com", "music.youtube.com"):
        if v := parse_qs(u.query).get("v"):
            return "youtube", v[0]
        if len(parts) > 1 and parts[0] in ("live", "shorts", "embed"):
            return "youtube", parts[1]
        raise ValueError("That is a YouTube channel or playlist. Add it under Creators, or paste a video link.")
    if host == "twitch.tv":
        if len(parts) > 1 and parts[-2] in ("videos", "v"):
            return "twitch", parts[-1]
        if len(parts) == 3 and parts[1] == "clip":
            return "twitch", parts[2]
        raise ValueError("Paste a Twitch VOD link (twitch.tv/videos/...). Add channels under Creators.")
    if host == "kick.com":
        m = re.search(r"/videos?/([\w-]+)", u.path)
        if m or "clip" in u.query or "clips" in u.path:
            return "kick", m[1] if m else (parse_qs(u.query).get("clip") or [parts[-1]])[0]
        raise ValueError("Paste a Kick VOD link (kick.com/name/videos/...). Add channels under Creators.")
    if pathlib.PurePosixPath(u.path).suffix.lower() in VIDEO_EXT:
        return "direct", u._replace(fragment="").geturl()
    raise ValueError("Unsupported link. Use a YouTube, Twitch or Kick video, or a direct link to a video file.")


def filename_title(url):
    return pathlib.PurePosixPath(unquote(urlparse(url).path)).stem.replace("_", " ").replace("-", " ").strip() or "Video"


def ydl_opts(**kw):
    o = {"quiet": True, "no_warnings": True, "noprogress": True, "retries": 5, "fragment_retries": 10, "socket_timeout": 30,
         "noplaylist": True, "continuedl": True, "overwrites": False}
    if shutil.which("node"):
        o["js_runtimes"] = {"deno": {}, "node": {}}
    return o | kw


def list_channel(kind, url, limit=15):
    """Newest uploads of a channel without downloading anything."""
    import yt_dlp
    u = url.rstrip("/")
    if kind == "youtube" and not re.search(r"/(videos|streams|playlist)", u):
        urls = [u + "/videos", u + "/streams"]
    elif kind == "twitch":
        urls = [re.sub(r"/videos.*$", "", u) + "/videos?filter=archives&sort=time"]
    else:
        urls = [u]
    out, errors = [], []
    for x in urls:
        try:
            with yt_dlp.YoutubeDL(ydl_opts(extract_flat="in_playlist", playlistend=limit, noplaylist=False)) as y:
                info = y.extract_info(x, download=False)
        except yt_dlp.utils.DownloadError as e:
            errors.append(str(e))       # a channel with no streams tab is normal
            continue
        for e in info.get("entries") or []:
            if e and e.get("id") and e.get("live_status") not in ("is_live", "is_upcoming"):
                out.append({"ext_id": str(e["id"]).removeprefix("v"), "title": e.get("title") or "Untitled",
                            "url": e.get("webpage_url") or e.get("url"), "duration": e.get("duration")})
    if not out and errors:
        raise RuntimeError(errors[0].removeprefix("ERROR: ")[:300])
    return out
