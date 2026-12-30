#!/bin/sh
# Puts Cutloose online, or updates it. Needs CLOUDFLARE_API_TOKEN. The first run makes the secrets and prints a one-time setup link.
set -e; cd "$(dirname "$0")"; W="${WRANGLER:-npx wrangler}"; export CI=1 WRANGLER_SEND_METRICS=false; ./build.sh
out=$($W deploy 2>&1) || { echo "$out"; exit 1; }; echo "$out" | tail -8; url=$(echo "$out" | grep -oE 'https://[a-z0-9.-]+\.workers\.dev' | head -1)
if ! $W secret list 2>/dev/null | grep -q SEAL_KEY; then
  code=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n'); f=$(mktemp); trap 'rm -f "$f"' EXIT
  printf '{"SEAL_KEY":"%s","SETUP_CODE":"%s"}' "$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')" "$code" > "$f"; $W secret bulk "$f" > /dev/null; echo "Choose your password here, once: $url/#setup=$code"
fi
