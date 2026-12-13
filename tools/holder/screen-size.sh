#!/usr/bin/env bash
# Prints a connected device's lit screen size in millimetres, in the device's NATURAL orientation
# (phones: portrait; the Tab S4: landscape), from its pixel size and physical dpi. Use it for
# `screen.w/h` in web/js/holder/params.js: if the device sits in the holder turned 90° from its
# natural orientation, swap the two. The screen must come out smaller than the outline both ways.
#   tools/holder/screen-size.sh [serial]
set -euo pipefail
ADB="${ADB:-adb}"
command -v "$ADB" >/dev/null || ADB="$HOME/Android/Sdk/platform-tools/adb"
a() { "$ADB" ${1:+-s "$1"} "${@:2}"; }
serial="${1:-}"

model=$(a "$serial" shell getprop ro.product.model | tr -d '\r')
size=$(a "$serial" shell wm size | sed -n 's/^Physical size: //p' | tr -d '\r')
dpi=$(a "$serial" shell dumpsys display | grep -m1 -o 'xDpi=[0-9.]*' | cut -d= -f2)
ydpi=$(a "$serial" shell dumpsys display | grep -m1 -o 'yDpi=[0-9.]*' | cut -d= -f2)
[[ -n $size && -n $dpi && -n $ydpi ]] || { echo "could not read size/dpi from the device" >&2; exit 1; }
w=${size%x*}; h=${size#*x}
awk -v m="$model" -v w="$w" -v h="$h" -v x="$dpi" -v y="$ydpi" \
  'BEGIN { printf "%s: %d x %d px, %.0f dpi -> %.1f x %.1f mm (w x h, natural orientation)\n", m, w, h, x, w / x * 25.4, h / y * 25.4 }'
