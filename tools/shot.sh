#!/usr/bin/env bash
# Headless screenshot of a web page: tools/shot.sh <url> <out.png> [width] [height]
# Waits ~1.5s of virtual time so canvases animate.
set -euo pipefail
url=$1; out=$2; w=${3:-1400}; h=${4:-1000}
google-chrome --headless=new --disable-gpu --hide-scrollbars --no-first-run \
  --user-data-dir="$(mktemp -d)" --window-size="$w,$h" --virtual-time-budget=1500 \
  --screenshot="$out" "$url" >/dev/null 2>&1
echo "$out"
