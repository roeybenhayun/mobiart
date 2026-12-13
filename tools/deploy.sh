#!/usr/bin/env bash
# Install MobiArt on a phone over adb and prepare it to run as an art screen.
#
#   tools/deploy.sh [--serial SERIAL] [--role top|left|center|right|bottom|controller] [--brain HOST:PORT] [--kiosk] [--no-build]
#
# Without --role the phone opens the setup wizard. --kiosk makes MobiArt the home screen and keeps
# the screen on while charging (for art phones, not your personal phone).
set -euo pipefail
cd "$(dirname "$0")/.."

ADB="${ADB:-adb}"
command -v "$ADB" >/dev/null || ADB="$HOME/Android/Sdk/platform-tools/adb"
PKG=dev.mobiart.app
APK=android/build/outputs/apk/debug/android-debug.apk
SERIAL="" ROLE="" BRAIN="" KIOSK=0 BUILD=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --serial) SERIAL="$2"; shift 2 ;;
    --role) ROLE="$2"; shift 2 ;;
    --brain) BRAIN="$2"; shift 2 ;;
    --kiosk) KIOSK=1; shift ;;
    --no-build) BUILD=0; shift ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
done

a() { "$ADB" ${SERIAL:+-s "$SERIAL"} "$@"; }

[[ $BUILD == 1 ]] && ./gradlew :android:assembleDebug --console=plain -q
a get-state >/dev/null
echo "device: $(a shell getprop ro.product.manufacturer | tr -d '\r') $(a shell getprop ro.product.model | tr -d '\r'), Android $(a shell getprop ro.build.version.release | tr -d '\r') (SDK $(a shell getprop ro.build.version.sdk | tr -d '\r'))"

# MIUI refuses -g (grant on install); fall back to a plain install.
a install -r -g "$APK" 2>/dev/null || a install -r "$APK"
# Let it start itself after a reboot ("display over other apps"), run unrestricted in the background,
# and post its notification.
a shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow || true
a shell dumpsys deviceidle whitelist "+$PKG" >/dev/null || true
a shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS 2>/dev/null || true

if [[ $KIOSK == 1 ]]; then
  a shell settings put global stay_on_while_plugged_in 7      # AC + USB + wireless
  a shell pm enable "$PKG/.HomeAlias" >/dev/null
  a shell cmd package set-home-activity "$PKG/.HomeAlias" >/dev/null || true
  echo "kiosk: MobiArt is the home screen; screen stays on while charging"
fi

args=(-n "$PKG/.MainActivity")
[[ -n $ROLE ]] && args+=(--es role "$ROLE")
[[ -n $BRAIN ]] && args+=(--es brain "$BRAIN")
a shell am start "${args[@]}" >/dev/null
echo "started${ROLE:+ as $ROLE}"
if [[ $ROLE == bottom ]]; then
  ip=$(a shell ip -f inet addr show wlan0 | sed -n 's/.*inet \([0-9.]*\).*/\1/p' | tr -d '\r')
  echo "brain: http://$ip:8080  (controller: http://$ip:8080/controller.html)"
fi
