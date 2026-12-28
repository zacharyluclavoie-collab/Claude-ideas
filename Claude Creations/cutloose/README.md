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

- **Links (own site only):** plays a YouTube video in the page and records it as it plays. Twitch, Kick and videos that block embedding are watched in their own tab. Needs Chrome or Edge on a computer, and takes as long as the video.
- **Posting (own site only):** connects YouTube, TikTok and Instagram through their official APIs, schedules clips at the best hours, retries safely, never posts twice, collects views, and shifts the hours toward what works for you after 8 posts.

## Limits set by the platforms
| Platform | Before they approve your app | After |
|---|---|---|
| Instagram | Fully automatic public Reels to your own Professional account | Same |
| TikTok | Clips land in your TikTok inbox at the planned time, you tap Post | Fully automatic public posts |
| YouTube | Uploads are locked to private | Fully automatic public Shorts |

Only post videos you made or whose creator allows clips. The score is an estimate; nobody can promise views. The spoken language has to be chosen.

## Put it online
Needs a free Cloudflare account. From this folder:

    npm i -g wrangler
    ./build.sh
    wrangler deploy                          # makes the database and clip storage by itself
    wrangler secret put OWNER_PASSWORD       # at least 10 characters, this opens the site
    wrangler secret put SEAL_KEY             # at least 24 random characters, encrypts the sign-ins

Then open the address it prints, sign in, and follow the steps under Accounts. Never commit the two secrets.

## Tests
    WRANGLER=$(which wrangler) node tests/server.mjs    # posting, crashes, duplicates, security, with stand-in platforms
    WRANGLER=$(which wrangler) node tests/site.js       # the whole journey in a browser (needs Playwright, run build.sh first)
    node tests/timing.mjs
    python3 tests/serve.py & node tests/t1.js run       # also: edit, dl, resume

## Credits
Whisper base (OpenAI, MIT) through Transformers.js (Apache 2.0) and ONNX Runtime (MIT). YuNet face detector (MIT). Mediabunny (MPL 2.0). three.js (MIT). Fonts under the Open Font License. The sample film is original, drawn by `tools/film.js`, with a Piper voice trained on LibriTTS-R (CC BY 4.0). Three words in the sample transcript were corrected by hand.
