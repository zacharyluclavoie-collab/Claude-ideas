# Zac Clip AI (web version)

Turns one long video into short vertical clips, inside the browser. No install, no paid services, nothing uploaded: speech, faces, editing and export all run in the tab.

## What it does
- Reads MP4, MOV, WebM and MKV files the browser can decode, up to 4 hours.
- Watches the picture, listens to the sound and writes down every word with its time.
- Picks the moments and scores each out of 100 in eight parts, with reasons. Claude helps pick and write titles when the page is opened signed in to Claude; without it, clips are picked by measurement.
- Frames each clip 9:16: follows the person talking, or stacks webcam and gameplay. Cuts pauses, zooms on hits, adds animated captions in seven styles, a headline and a handle.
- Exports 1080x1920 MP4 at -14 LUFS. One clip, or all of them in a zip.
- Plans posts on a calendar with reminders, and charts the views you type in.
- If the tab closes while it works, the next visit carries on from the words already transcribed.

## What it does not do
- It cannot fetch YouTube, Twitch or Kick links, post to accounts or watch creators. A page has no server to do that. The older `zac-clip-ai/` folder has a server version that covers links and monitoring.
- It does not guess the spoken language. Choose it before starting.
- The score is an estimate. No platform publishes how its feed ranks videos.

## Run it from this folder
    ./get-models.sh
    python3 tests/serve.py      # http://localhost:9010
    node tests/t1.js run        # also: edit, dl, resume (needs Playwright and serve.py)

## Credits
Whisper base (OpenAI, MIT) through Transformers.js (Apache 2.0) and ONNX Runtime (MIT). YuNet face detector (MIT). Mediabunny (MPL 2.0). three.js (MIT). Fonts under the Open Font License. The sample film is original, drawn by `tools/film.js`, with a Piper voice trained on LibriTTS-R (CC BY 4.0). Three words in the sample transcript were corrected by hand.
