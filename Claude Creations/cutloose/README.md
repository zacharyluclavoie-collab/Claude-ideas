# Cutloose

Paste a long video, get a week of vertical clips, and have them posted at your best times. Clip making runs in the browser tab. A small server on Cloudflare's free plan holds the connected accounts and posts on a one-minute timer.

## What it does
- Reads MP4, MOV, WebM and MKV files the browser can decode, up to 4 hours.
- Watches the picture, listens to the sound and writes down every word with its time.
- Picks the moments and scores each out of 100 in eight parts, with reasons. Claude helps pick and write titles when the page is opened signed in to Claude; without it, clips are picked by measurement.
- Frames each clip 9:16: follows the person talking, or stacks webcam and gameplay. Cuts pauses, zooms on hits, adds animated captions in seven styles, a headline and a handle.
- Exports 1080x1920 MP4 at -14 LUFS. One clip, or all of them in a zip.
- Plans posts on a calendar with reminders, and charts the views you type in.
- If the tab closes while it works, the next visit carries on from the words already transcribed.

- **Links (websites, not the page inside Claude):** plays a YouTube video in the page and records it as it plays. Twitch, Kick and videos that block embedding are watched in their own tab. Needs Chrome or Edge on a computer, and takes as long as the video.
- **While it watches:** see the sound live, press “Mark this moment” to guarantee a clip, or watch only part of a video.
- **Extras:** open with the best second, sound effects made from scratch, search every word and clip it, subtitles file, share menu on phones, a “Clip this” bookmark button.
- **Posting (Cloudflare site only):** connects YouTube, TikTok and Instagram through their official APIs, schedules clips at the best hours, retries safely, never posts twice, collects views, and shifts the hours toward what works for you after 8 posts.

## Limits set by the platforms
| Platform | Before they approve your app | After |
|---|---|---|
| Instagram | Fully automatic public Reels to your own Professional account | Same |
| TikTok | Clips land in your TikTok inbox at the planned time, you tap Post | Fully automatic public posts |
| YouTube | Uploads are locked to private | Fully automatic public Shorts |

Only post videos you made or whose creator allows clips. The score is an estimate; nobody can promise views. The spoken language has to be chosen.

## The free website (GitHub Pages)
Everything except posting by itself. In the repository: Settings, Pages, Source “Deploy from a branch”, choose this branch and `/ (root)`, Save. A few minutes later it is at https://zacharyluclavoie-collab.github.io/claude-ideas/cutloose/ and updates with every push. The speech model is not in git, so the page fetches it from Hugging Face and jsDelivr the first time and keeps it.

## Automatic posting (Cloudflare)
Needs a free Cloudflare account. From this folder:

    npm i -g wrangler
    CLOUDFLARE_API_TOKEN=... ./deploy.sh

The first run makes the database, storage and secrets, then prints a one-time setup link where the owner picks a password. Run it again to update the site; sign-ins and planned posts stay. The token needs Edit on Workers Scripts, Workers KV Storage, D1 and Workers AI, and Read on Account Settings.

## Tests
    WRANGLER=$(which wrangler) node tests/server.mjs    # posting, crashes, duplicates, security, with stand-in platforms
    WRANGLER=$(which wrangler) node tests/site.js       # the whole journey in a browser (needs Playwright, run build.sh first)
    TF=<transformers.web.min.js 4.3.2> node tests/pages.js   # the free website as GitHub serves it
    WRANGLER=$(which wrangler) node tests/setup.js      # first visit and password
    WAY=tall node tests/phone.js                       # a link on a phone, by screen recording (also WAY=wide)
    FILE=recording.mp4 node tests/webkit.mjs             # the same in Safari's engine; make the recording with KEEP=recording.mp4 node tests/phone.js
    node tests/timing.mjs
    python3 tests/serve.py & node tests/t1.js run       # also: edit, dl, resume

## Credits
Whisper base (OpenAI, MIT) through Transformers.js (Apache 2.0) and ONNX Runtime (MIT). YuNet face detector (MIT). Mediabunny (MPL 2.0). three.js (MIT). Fonts under the Open Font License. The sample film is original, drawn by `tools/film.js`, with a Piper voice trained on LibriTTS-R (CC BY 4.0). Three words in the sample transcript were corrected by hand.
