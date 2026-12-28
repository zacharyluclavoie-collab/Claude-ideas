"""Synthetic voice for the sample film (Piper LibriTTS-R, CC BY 4.0). Usage: voice.py MODEL_DIR OUT_DIR"""
import json, sys, wave, pathlib
import numpy as np, sherpa_onnx as so
M, O = map(pathlib.Path, sys.argv[1:3])
L = [("tense", "Okay. Forty nine pancakes. One more, and we break the world record.", .35, 1.0),
     ("tense", "Nobody breathe. Nobody even blink.", .5, .95), ("tense", "Easy. Easy.", .7, .9),
     ("joy", "Yes! Fifty! We did it! We actually did it!", .9, 1.08), ("odd", "Wait. Why is there a goat?", .45, 1.0),
     ("fear", "No. No, no, no. Do not eat the bottom one!", .8, 1.1), ("flat", "He ate the bottom one.", .7, .95),
     ("shock", "Oh my god! The whole tower is coming down!", 2.2, 1.12), ("flat", "Fifty pancakes. Six hours. One goat.", 1.6, .92),
     ("tell", "Did I ever tell you how I got fired from a real pancake house?", .35, 1.03),
     ("tell", "It was my first day. The manager said, whatever you do, never touch the big red lever.", .4, 1.05),
     ("sly", "So of course, I touched the big red lever.", .5, 1.0),
     ("tell", "It turns out the lever was the syrup. All of the syrup. Four hundred liters.", .4, 1.03),
     ("shock", "I opened the door, and a wave of syrup carried me into the parking lot!", .5, 1.08),
     ("flat", "And the worst part? They made me mop it up, and then they fired me.", 1.5, 1.0),
     ("odd", "Hang on. The goat is back. And this time, he brought a friend.", 2.0, 1.0)]
m = next(M.glob("*.onnx"))
t = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(vits=so.OfflineTtsVitsModelConfig(model=str(m), tokens=str(M / "tokens.txt"), data_dir=str(M / "espeak-ng-data")), num_threads=4)))
out, at, cues = [np.zeros(int(.6 * t.sample_rate), np.float32)], .6, []
GAIN = {"shock": 1.5, "joy": 1.4, "fear": 1.3, "flat": .75, "tense": .7}
for mood, s, gap, sp in L:
    a = t.generate(s, sid=int(sys.argv[3]) if len(sys.argv) > 3 else 3, speed=sp)
    x = np.array(a.samples, np.float32); x = x / max(abs(x).max(), .01) * .5 * GAIN.get(mood, 1)
    cues.append({"s": round(at, 3), "e": round(at + len(x) / a.sample_rate, 3), "mood": mood, "text": s})
    out += [x, np.zeros(int(gap * a.sample_rate), np.float32)]; at += len(x) / a.sample_rate + gap
y = np.concatenate(out); r = t.sample_rate
with wave.open(str(O / "voice.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(r); w.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())
n = r // 30; env = [round(float(np.sqrt(np.mean(y[i:i + n] ** 2))), 3) for i in range(0, len(y) - n, n)]
(O / "voice.json").write_text(json.dumps({"dur": round(len(y) / r, 2), "cues": cues, "env": env}))
print(len(y) / r, [(c["s"], c["mood"]) for c in cues])
