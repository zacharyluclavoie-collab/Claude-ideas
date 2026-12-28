# ZAC CLIP AI

Turns long videos and streams into vertical clips on your own computers. It finds the moments, scores and explains them, edits them to 1080×1920 with captions, writes the post text, plans the calendar, posts through the official platform APIs, and learns from the real numbers.

There are no subscriptions, paid APIs or cloud AI. Videos stay on your computers unless you post them.

## Start

1. Copy this folder to the OMEN, somewhere short like `C:\ZacClip` (not inside OneDrive).
2. Double-click `setup.bat` and choose **1**. It installs Python, FFmpeg, Deno and Ollama if they are missing. All are free.
3. Double-click `start.bat`. The dashboard opens at http://localhost:8420. Create your password there.
4. Copy the folder to the ROG Ally (without `.venv`, `data` and `worker-data`), run `setup.bat`, choose **2**, then `start-worker.bat`.
5. In the dashboard, open **AI workers** and approve the Ally.

Keep the black window open while you use the app. To use it from your phone, open `http://OMEN-IP-ADDRESS:8420` on the same Wi-Fi.

Try a short video of your own first: **New project**, drop the file in, **Find clips**.

## How the two computers share work

| | OMEN | ROG Ally |
|---|---|---|
| Import, speech recognition, video analysis, editing | yes | no |
| Finding clips from the analysis, titles, descriptions | if the Ally is off | yes |

Jobs live in one queue. A job is leased to one computer at a time, saves checkpoints, and moves to another computer if the first one stops. If the Ally is asleep, the OMEN does its work after 20 seconds.

On first start each computer runs a benchmark. It tries every speech engine and video encoder and keeps only the ones that give correct results, so an unsupported graphics feature turns into a slower engine, not a crash. Results are under **AI workers**.

The GTX 1080 Ti needs an older NVIDIA library (cuDNN 9.10), because newer ones are reported to drop 10-series cards. `requirements-gpu.txt` holds that version. Do not upgrade it.

## Connecting accounts

Each platform wants you to register your own free developer app. **Accounts → Set up** shows the steps and the exact redirect address. You sign in on the platform's own page, so this app never sees your password. App secrets and sign-ins are encrypted, and on Windows the key is kept in Credential Manager.

| Platform | What works without an audit | Limit to know |
|---|---|---|
| YouTube | Uploading, statistics | Google may lock uploads from unaudited apps to private. In testing mode you sign in again about weekly. |
| TikTok | Sending clips to your TikTok drafts | Automatic posts from unaudited apps are visible only to you. |
| Instagram | Posting Reels to your own Business or Creator account linked to a Facebook Page | The app must stay in development mode with your account added to it. |

The app never works around these limits. When a platform says no, use **by hand**: at the planned time the calendar gives you the video and the text to copy.

Platforms change their rules. Check the current ones when you register.

## Permissions

Every video needs a permission record: who owns it, what allows you to use it, and when that ends. Revoking a record stops watching, cancels planned posts, and blocks new ones. This is a record of what you tell it. It cannot check that a permission is real.

Links from YouTube, Twitch and Kick are downloaded with yt-dlp. Those sites limit downloading in their terms, even for some of your own videos. The original file (upload it, or watch your OBS recordings folder) is the safest source.

## Scores

A score out of 100 combines eight parts: hook, entertainment, emotion, pacing, clarity, retention, shareability and picture. They come from speech, sound events (laughter, cheering, shouting), loudness, motion, faces and, for YouTube, the most-replayed graph when there is one. The reasons are listed on every clip. It is a prediction, not a promise.

After 6 posts that are at least a day old, the app compares your posts with each other and adjusts scores, caption look and posting times. Small samples are deliberately given little weight. Turn it off in **Settings → Learn from results**.

## Commands

Run these from this folder:

```
.venv\Scripts\python -m zacclip doctor            check that everything is installed
.venv\Scripts\python -m zacclip benchmark         measure this computer
.venv\Scripts\python -m zacclip backup            save a copy of the database
.venv\Scripts\python -m zacclip reset-password    forgot the password
.venv\Scripts\python -m pip install -U yt-dlp     fix links that stopped downloading
```

Everything is in `data`: `zacclip.db` holds projects and history, `projects` holds videos. Back up the whole folder to move computers. Accounts must be connected again there, because the encryption key stays on the old one.

## Security

- Other devices need your password. Workers need your approval.
- Traffic on your home network is not encrypted. Use it on Wi-Fi you trust, and never forward port 8420 on your router.
- The server refuses requests from other websites, unknown host names, and links that point into your home network.

## Settings by environment variable

| Name | Default | Purpose |
|---|---|---|
| `ZACCLIP_PORT` | 8420 | Dashboard port |
| `ZACCLIP_DATA` | `data` | Where videos and the database go |
| `ZACCLIP_WORKER_DATA` | `worker-data` | Models, benchmark and cache |
| `ZACCLIP_PUBLIC_URL` | `http://localhost:8420` | Address used for account sign-in |

## Tests

```
pip install -r requirements-dev.txt
python -m pytest              logic, security, queue, and platform rules against local stand-ins
python -m pytest -m slow      real processes, crashes and video edits (about 3 minutes)
```

The platform tests use stand-ins written from the public documentation. They prove this app's behaviour, not that the live services accept it.

## What was measured, and what was not

On a 4-core cloud computer with no graphics card (the OMEN should be faster, but that has not been measured):

| Work | Result |
|---|---|
| 31-minute video, from link to scored clips | 5 minutes 5 seconds |
| Speech recognition, `base` model on the processor | 11 to 15 times real time |
| Editing one clip | 14 to 47 seconds |
| Worker killed repeatedly during editing | A job survives 3 crashes, is marked failed on the 4th, and finishes after **Retry** |
| Server and worker killed mid-pipeline (automated test) | All work finished, nothing done twice |
| Sound level | within 0.3 LUFS of the -14 target |
| Sound and picture sync | within 1 frame |

Also run for real: listing a YouTube channel, reading a YouTube video's details and most-replayed graph, the `large-v3-turbo` speech model on a processor, and titles from Ollama with `qwen3:4b`.

Not tested: Windows itself (the setup script was only checked for errors and dry-run), the GTX 1080 Ti, the ROG Ally, downloading a full YouTube, Twitch or Kick video, and posting to live TikTok, YouTube or Instagram accounts.

## Included work by others

faster-whisper and Whisper (MIT), sherpa-onnx (Apache 2.0), YuNet face detection (MIT), CED audio tagging, pyannote segmentation (MIT), WeSpeaker, OpenCV, FFmpeg, yt-dlp, FastAPI. Fonts: Anton, Archivo Black, Bangers, Poppins and Instrument Sans (SIL Open Font License). Models are downloaded once, on first use, and checked against known fingerprints.
