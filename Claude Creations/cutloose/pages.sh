#!/bin/sh
# Copies the free website into its own repository. Usage: ./pages.sh /path/to/zacharyluclavoie-collab.github.io, then commit and push there.
set -e; cd "$(dirname "$0")"; [ -d "$1/.git" ] || { echo "Give the folder of the website repository"; exit 1; }
for d in css js fonts lib model demo; do rm -rf "$1/$d"; done
git ls-files -z index.html 404.html icon.svg icon-192.png icon-512.png manifest.webmanifest css js fonts lib model demo | xargs -0 cp --parents -t "$1"; touch "$1/.nojekyll"
printf '# Cutloose\n\nThe live website. The source, tests and server are in https://github.com/zacharyluclavoie-collab/Claude-ideas\n' > "$1/README.md"
