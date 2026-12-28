"""Word-level transcription in resumable chunks cut at quiet points."""
import time

import numpy as np

from .. import ff, models

CHUNK = 240


def _cut(x, rate, target):
    """Quietest 0.3 s in the last 15 s before target."""
    a = max(0, target - 15 * rate)
    seg = np.abs(x[a:target])
    n = int(0.3 * rate)
    k = len(seg) // n
    return target if k < 2 else a + int(np.argmin(seg[:k * n].reshape(k, n).mean(1))) * n + n // 2


def run(ctx, p):
    dur, ck, b = p["duration"], ctx.ckpt or {}, ctx.bench["whisper"]
    want = p.get("model") or "auto"
    name = ctx.bench.get("whisper_model") or "base" if want == "auto" else want
    words, at, lang = ck.get("words", []), ck.get("at", 0.0), ck.get("language") or (None if p.get("language", "auto") == "auto" else p["language"])
    path, t0 = ctx.fetch(p["audio"]), time.time()
    ctx.progress(at / dur, f"Loading speech model {name}")
    try:
        m = models.whisper(name, b["device"], b["compute"])
    except Exception as e:
        if name in models.HF_WHISPER:        # large model unreachable or out of memory: keep working with a verified one
            ctx.progress(message=f"{name} unavailable ({str(e)[:80]}), using small")
            name = "small"
            m = models.whisper(name, b["device"], b["compute"])
        else:
            raise
    start = at
    while at < dur - 0.1:
        ctx.check()
        x = ff.pcm(path, at, min(CHUNK, dur - at) + 0.01)
        if len(x) < 1600:
            break
        end = len(x) if at + CHUNK >= dur else _cut(x, 16000, len(x))
        x = x[:end]
        segs, info = m.transcribe(x, language=lang, word_timestamps=True, vad_filter=True, beam_size=5 if b["device"] == "cuda" else 2,
                                  condition_on_previous_text=False, temperature=(0.0, 0.3, 0.6), vad_parameters={"min_silence_duration_ms": 400})
        for s in segs:
            ctx.progress((at + min(s.end, end / 16000)) / dur, f"Transcribing with {name}")
            if s.no_speech_prob > 0.85 and s.avg_logprob < -1 or s.compression_ratio > 2.6:
                continue        # typical hallucination over music or noise
            for w in s.words or []:
                t = w.word.strip()
                if not t:
                    continue
                if words and not w.word.startswith(" ") and not t[0].isalnum() and at + w.start - words[-1]["e"] < .1:
                    words[-1].update(w=words[-1]["w"] + t, e=round(at + w.end, 3))      # "10" + ",000" is one spoken word
                    continue
                words.append({"w": t, "s": round(at + w.start, 3), "e": round(at + w.end, 3), "p": round(w.probability, 2)})
        if words and not lang and info.language_probability > 0.6:
            lang = info.language
        at += end / 16000
        ctx.checkpoint({"words": words, "at": at, "language": lang}, at / dur)
    took = time.time() - t0
    return {"words": words, "language": lang, "model": name, "engine": f"{b['device']}/{b['compute']}",
            "speed_x": round((dur - start) / took, 1) if took else None}
