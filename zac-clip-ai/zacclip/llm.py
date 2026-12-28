"""Local language model through Ollama. No cloud calls."""
import json
import os
import re

import httpx

PREFERRED = ("qwen3", "qwen2.5", "llama3.1", "gemma3", "llama3.2", "mistral", "phi4")


class Unavailable(RuntimeError):
    pass


class Ollama:
    def __init__(self, model="auto", url=None):
        self.url = url or os.environ.get("OLLAMA_HOST_URL", "http://127.0.0.1:11434")
        try:
            have = [m["name"] for m in httpx.get(self.url + "/api/tags", timeout=3).json()["models"]]
        except Exception as e:
            raise Unavailable(f"Ollama is not running: {e}")
        if not have:
            raise Unavailable("Ollama has no models installed")
        if model != "auto":
            pick = next((h for h in have if h == model or h.split(":")[0] == model), None)
            if not pick:
                raise Unavailable(f"Model {model} is not installed in Ollama")
        else:
            pick = next((h for p in PREFERRED for h in have if h.startswith(p)), have[0])
        self.model = pick

    def json(self, system, user, temperature=0.6):
        try:
            r = httpx.post(self.url + "/api/chat", timeout=180, json={
                "model": self.model, "stream": False, "format": "json", "think": False, "options": {"temperature": temperature, "num_ctx": 8192},
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]})
            if r.status_code == 400 and "think" in r.text:      # models without a thinking mode reject the flag
                r = httpx.post(self.url + "/api/chat", timeout=180, json={
                    "model": self.model, "stream": False, "format": "json", "options": {"temperature": temperature, "num_ctx": 8192},
                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]})
            r.raise_for_status()
            t = r.json()["message"]["content"]
        except (httpx.HTTPError, KeyError) as e:
            raise Unavailable(str(e))
        return json.loads(re.sub(r"<think>.*?</think>|^```(json)?|```$", "", t, flags=re.S | re.M).strip())
