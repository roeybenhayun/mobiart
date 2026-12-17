# MobiArt

An art installation made from five old Android devices arranged as a face. Each device shows one part of
the face, the front cameras watch the room, and the eyes follow people as they walk by. When nobody is
around, the same array becomes a clock and weather dashboard, a live world-stats wall, a news wall or an
aquarium.

![The holder in 3D](docs/holder/holder-front.png)

*The laser-cut plywood holder. [Open the interactive 3D model](https://claude.ai/artifact/XQ7KKPVDzQxtCvm4A2H54h).*

## The devices

| Position | Part of the face | Device |
|---|---|---|
| `top` | hair | Galaxy A53 |
| `left` | left ear | Pixel 6 (upside down, so its buttons face outward) |
| `center` | eyes | Galaxy Tab S4 |
| `right` | right ear | Redmi Note 9 |
| `bottom` | mouth, and the **brain** that runs the show | Galaxy S9+ |

One APK runs on every device; on first launch you pick its position. The brain hosts a WebSocket hub,
picks the scene from time, weather and presence, fuses the camera detections into one gaze target, and
serves a controller page you can open from any phone's browser.

## What's in the repo

| Folder | What |
|---|---|
| `brain-core/` | Pure Kotlin/JVM brain: rules engine, gaze fusion, wire protocol (unit-tested) |
| `brain-server/` | Ktor host for the brain, used on the desktop for local testing |
| `android/` | The APK: setup wizard, brain service, full-screen WebView art, kiosk mode |
| `web/` | Everything drawn on screen: 6 face themes, dashboard scenes, simulator, controller, holder 3D viewer |
| `tools/holder/` | Generator for the holder's laser-cut files |
| `holder/cut-files/` | The generated wood design files (SVG), ready for a laser service |
| `docs/` | Full design (`design.md`), holder measuring, ordering and assembly guides |

## Quick start

Run the brain and the 5-screen simulator on your computer, no phones needed:

```bash
./gradlew :brain-core:test     # unit tests
./gradlew :brain-server:run    # then open http://localhost:8080/simulator.html
```

Put it on the devices (one at a time over USB):

```bash
tools/deploy.sh --role bottom --kiosk               # the brain
tools/deploy.sh --role center --brain HOST:8080 --kiosk
```

## The holder

A layered plywood panel holds the five devices and stands in a finger-jointed base box that hides a USB-C
charger:

- **front plate** (6 mm) with a window for each screen and holes for the bezel cameras;
- **pocket layer** (12 mm, two 6 mm sheets glued) that the devices sit in, with cable notches;
- **back frames** (6 mm), one per device, held by turn-buttons; the backs stay open for cooling;
- **base box** (6 mm), finger-jointed, with a slot for the panel and room for the charger.

Every shape is computed from one file of device measurements, `web/js/holder/params.js`, and shared by
the cut files and the 3D viewer. Optional engraved labels (`--no-labels` leaves them out) show how the parts go together.

```bash
node tools/holder/generate.mjs                  # generic files: red = cut, blue = engrave
node tools/holder/generate.mjs --service cre8 --no-labels  # CRE8 Amsterdam: blue = cut only, 5 mm edge
node --test tools/holder/test/*.test.mjs        # geometry, joints and file tests
```

Guides: [measuring the devices](docs/holder/measuring.md) ·
[ordering and assembly](docs/holder/ordering.md) · [holder design](docs/superpowers/specs/2026-12-13-holder-design.md)

## More

The full design (scenes, themes, protocol, rules, deployment and status) is in
[docs/design.md](docs/design.md).
