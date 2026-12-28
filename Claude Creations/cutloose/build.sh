#!/bin/sh
# Collects the finished site into dist/ for Cloudflare.
set -e; cd "$(dirname "$0")"; [ -f model/decoder-2.bin ] && [ -f lib/transformers.mjs ] && [ -f lib/ort-wasm-simd-threaded.wasm ] || ./get-models.sh
rm -rf dist; mkdir dist; cp -r index.html icon.svg icon-192.png icon-512.png manifest.webmanifest css js fonts lib model demo dist/
printf '/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Robots-Tag: noindex\n' > dist/_headers
