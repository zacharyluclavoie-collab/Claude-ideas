"""Local AI models: pinned downloads, integrity checks and lazy single instances per worker process."""
import hashlib
import json
import os
import pathlib
import shutil
import sys
import tarfile
import threading
import time

import httpx

from . import config

GH = "https://github.com/"
SHERPA = GH + "k2-fsa/sherpa-onnx/releases/download/"
RHASSPY = GH + "rhasspy/models/releases/download/v1.0/asr_faster-whisper-"
FILES = {
    "yunet": ("https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
              "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4", "yunet.onnx"),
    "speaker": (SHERPA + "speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx",
                "ce2c5db3fb2c438f1d58de35577c951bc27ea0d41ef74968de4a480a1a59e39b", "speaker.onnx"),
    "tagging": (SHERPA + "audio-tagging-models/sherpa-onnx-ced-tiny-audio-tagging-2024-04-19.tar.bz2", "84baf315b57d61aa69480c4fee878dab54cbc7be3e877db334e65d8b087e23c3", None),
    "segmentation": (SHERPA + "speaker-segmentation-models/sherpa-onnx-pyannote-segmentation-3-0.tar.bz2", "24615ee884c897d9d2ba09bb4d30da6bb1b15e685065962db5b02e76e4996488", None),
    "whisper-tiny": (RHASSPY + "tiny-int8.tar.gz", "7dff611f8953d22f3c62c21435d22e2202b791b9955188f7d83dd7c812be4200", None),
    "whisper-base": (RHASSPY + "base-int8.tar.gz", "a1c34a061cb6bf3a295bb492fae9cd3b4267e28c6a84ca2dc06564ca507e8cc0", None),
    "whisper-small": (RHASSPY + "small-int8.tar.gz", "40a0ba985a48c315b2552760ee15ca663b1af398405214ac1851a83438aafd8b", None),
}
# Bigger models come from Hugging Face through faster-whisper itself (free, no account).
HF_WHISPER = {"medium", "large-v3", "large-v3-turbo", "distil-large-v3"}
# Cross-attention heads that track word timing, from OpenAI's published Whisper source. The archives above predate this field.
ALIGNMENT = {
    "tiny": [[2, 2], [3, 0], [3, 2], [3, 3], [3, 4], [3, 5]],
    "base": [[3, 1], [4, 2], [4, 3], [4, 7], [5, 1], [5, 2], [5, 4], [5, 6]],
    "small": [[5, 3], [5, 9], [8, 0], [8, 4], [8, 7], [8, 8], [9, 0], [9, 7], [9, 9], [10, 5]],
}
_lock = threading.RLock()
_cache = {}


def _once(key, make):
    with _lock:
        if key not in _cache:
            _cache[key] = make()
        return _cache[key]


def _download(url, dest, sha=None, tries=4):
    part = dest.with_suffix(dest.suffix + ".part")
    for i in range(tries):
        try:
            have = part.stat().st_size if part.exists() else 0
            with httpx.stream("GET", url, follow_redirects=True, timeout=60, headers={"Range": f"bytes={have}-"} if have else {}) as r:
                if r.status_code != 416:
                    r.raise_for_status()
                    with open(part, "ab" if r.status_code == 206 else "wb") as f:
                        for b in r.iter_bytes(1 << 20):
                            f.write(b)
            break
        except httpx.HTTPError:
            if i == tries - 1:
                raise
            time.sleep(2 ** i)
    h = hashlib.sha256()
    with open(part, "rb") as f:
        while b := f.read(1 << 20):
            h.update(b)
    if sha and h.hexdigest() != sha:
        part.unlink()
        raise RuntimeError(f"{url.rsplit('/', 1)[1]} failed its integrity check and was discarded")
    os.replace(part, dest)


def path(name):
    """Local path of a model, downloading and verifying it on first use."""
    url, sha, fname = FILES[name]
    with _lock:
        config.MODELS.mkdir(parents=True, exist_ok=True)
        if fname:
            p = config.MODELS / fname
            if not p.exists():
                _download(url, p, sha)
            return p
        d = config.MODELS / name
        if not d.exists():
            arc = config.MODELS / url.rsplit("/", 1)[1]
            _download(url, arc, sha)
            tmp = config.MODELS / (name + ".tmp")
            shutil.rmtree(tmp, ignore_errors=True)
            with tarfile.open(arc) as t:
                t.extractall(tmp, filter="data")
            os.replace(tmp, d)
            arc.unlink()
        return next(p for p in d.iterdir() if p.is_dir())


def _build_tokenizer(folder):
    """faster-whisper wants tokenizer.json and otherwise fetches it online. A BPE vocabulary in rank order fully
    determines its merges, so rebuild the file from the model's own vocabulary."""
    out = folder / "tokenizer.json"
    if out.exists() or not (folder / "vocabulary.txt").exists():
        return
    from tokenizers import AddedToken, Tokenizer, decoders, models, pre_tokenizers
    toks = (folder / "vocabulary.txt").read_text("utf-8").split("\n")
    if toks[-1] == "":
        toks.pop()
    eot = toks.index("<|endoftext|>")
    rank = {t: i for i, t in enumerate(toks[:eot])}
    merges = []
    for i, t in enumerate(toks[:eot]):
        if len(t) == 1:
            continue
        parts = list(t)
        while len(parts) > 2:
            r, k = min((rank.get(parts[k] + parts[k + 1], 1 << 30), k) for k in range(len(parts) - 1))
            if r >= i:
                break
            parts[k:k + 2] = [parts[k] + parts[k + 1]]
        if len(parts) == 2:
            merges.append(tuple(parts))
    tk = Tokenizer(models.BPE(vocab=rank, merges=merges, fuse_unk=False))
    tk.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tk.decoder = decoders.ByteLevel()
    tk.add_special_tokens([AddedToken(t, special=True, normalized=False) for t in toks[eot:]])
    if any(tk.token_to_id(t) != i for i, t in enumerate(toks[eot:], eot)):
        raise RuntimeError("tokenizer rebuild produced mismatched ids")
    tk.save(str(out))


def cuda_dlls():
    """Make pip-installed NVIDIA runtime libraries visible to CTranslate2 (needed on Windows)."""
    if os.name != "nt" or "cuda_dlls" in _cache:
        return
    dirs = [d for sp in sys.path if sp for d in (pathlib.Path(sp) / "nvidia").glob("*/bin")]
    _cache["cuda_dlls"] = [os.add_dll_directory(str(d)) for d in dirs]
    os.environ["PATH"] = os.pathsep.join([str(d) for d in dirs] + [os.environ.get("PATH", "")])


def whisper(name, device="cpu", compute="int8"):
    """Only one speech model stays loaded, so an 11 GB card is never asked to hold two."""
    key = ("whisper", name, device, compute)
    with _lock:
        if key in _cache:
            return _cache[key]
        for k in [k for k in _cache if isinstance(k, tuple) and k[0] == "whisper"]:
            del _cache[k]
        cuda_dlls()
        from faster_whisper import WhisperModel
        if "whisper-" + name in FILES:
            p = path("whisper-" + name)
            _build_tokenizer(p)
            cfg = json.loads((p / "config.json").read_text())
            if "alignment_heads" not in cfg:
                (p / "config.json").write_text(json.dumps({**cfg, "alignment_heads": ALIGNMENT[name]}))
            src = str(p)
        elif name in HF_WHISPER:
            src = name
        else:
            raise ValueError(f"Unknown speech model {name}")
        import psutil
        _cache[key] = WhisperModel(src, device=device, compute_type=compute, download_root=str(config.MODELS / "hf"),
                                   cpu_threads=min(8, psutil.cpu_count(logical=False) or 4))
        return _cache[key]


def faces(w, h, score=0.7):
    """A YuNet detector for one frame size. Not cached: each video thread needs its own."""
    import cv2
    return cv2.FaceDetectorYN.create(str(path("yunet")), "", (w, h), score, 0.3, 200)


def _sherpa_file(name):
    d = path(name)
    return str(next(p for p in (d / "model.int8.onnx", d / "model.onnx") if p.exists())), d


def tagger():
    def make():
        import sherpa_onnx as so
        m, d = _sherpa_file("tagging")
        return so.AudioTagging(so.AudioTaggingConfig(model=so.AudioTaggingModelConfig(ced=m, num_threads=2),
                                                     labels=str(d / "class_labels_indices.csv"), top_k=12))
    return _once("tagger", make)


def diarizer():
    def make():
        import sherpa_onnx as so
        m, _ = _sherpa_file("segmentation")
        return so.OfflineSpeakerDiarization(so.OfflineSpeakerDiarizationConfig(
            segmentation=so.OfflineSpeakerSegmentationModelConfig(
                pyannote=so.OfflineSpeakerSegmentationPyannoteModelConfig(model=m), num_threads=2),
            embedding=so.SpeakerEmbeddingExtractorConfig(model=str(path("speaker")), num_threads=2),
            clustering=so.FastClusteringConfig(num_clusters=-1, threshold=0.5), min_duration_on=0.3, min_duration_off=0.5))
    return _once("diarizer", make)
