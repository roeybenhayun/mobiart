# MobiArt: design

The full phase-1 design and reference. The short overview is in the [README](../README.md).

An art installation made from five old Android phones. Each phone shows one part of a face, arranged on a table now and in a custom holder later. The nose is a **physical object**, not a phone. The phones' cameras watch the room, and the eyes follow people as they walk by.

The system is a generic **phone array**, not only a face. "Face" is the first *scene*, and other scenes (e.g. dashboards) can be added later without changing the hardware or the protocol.

![sketch](../mobiartsketch.jpeg)

---

## 1. Physical layout

| Position | Face part (face scene) | Orientation | Camera | Role |
|---|---|---|---|---|
| `top` | Hair / brows | Landscape | cam3 | companion |
| `left` | Left ear | Portrait | cam1 | companion |
| `right` | Right ear | Portrait | cam2 | companion |
| `center` | Eyes (gaze-tracking) | Landscape | cam4 | companion |
| — | Nose | — | — | **physical object** between the eyes and the mouth |
| `bottom` | Mouth | Landscape | cam5 | **brain** (controller hub) |

- The **brain** is the `bottom` (mouth) phone. It plays sound to a paired **Bluetooth speaker** (changed from the wired jack on 2026-12-13, to avoid an audio cable) and, in later phases, uses its mic for voice control.
- All phones use the **front (selfie) camera**, which faces the viewers.
- The phones are **always on mains power** and run 24/7 as a dedicated installation.

## 2. Components

```
┌────────────── Home Wi-Fi (mDNS discovery) ──────────────┐
│                                                          │
│  Companions (top/left/right/center)     Brain (bottom)   │
│  ┌─────────────────────────┐           ┌──────────────┐  │
│  │ Kotlin shell            │  boxes    │ Kotlin shell │  │
│  │  • CameraX + detector ──┼──────────►│  • Hub (WS)  │  │
│  │  • WebView (art)  ◄─────┼───────────┤  • Brain core│  │
│  └─────────────────────────┘ scene/gaze│  • HTTP srv  │  │
│                                        │  • Audio out │──┼──► Bluetooth speaker
│                                        └──────▲───────┘  │
│                                               │ HTTP/WS  │
│                         Controller UI (web) ──┘          │
│                  any browser on personal phone,          │
│                  or the APK in "controller" role         │
└──────────────────────────────────────────────────────────┘
```

### 2.1 One APK, chosen role
- A single APK. On first launch you pick a **role**: `top | bottom | left | right | center | controller`. The role can also be set by the adb deploy script.
- `bottom` = brain. The other array positions are companions. `controller` is a thin WebView onto the brain's controller page, for convenience.
- **minSdk 28 (Android 9)**, a guess for phones about 4–5 years old. Revisit once the actual models are known.
- Runs in kiosk mode: starts on boot, keeps the screen on, full-screen immersive, and auto-reconnects.

### 2.2 Tech stack
- **Native shell: Kotlin.** Handles the camera (CameraX), on-device detection (ML Kit / MediaPipe), networking (Ktor server + WebSocket on the brain, client on companions), NSD/mDNS discovery, audio playback, kiosk and boot behaviour.
- **Art: web (HTML Canvas / SVG / WebGL) inside a WebView.** The same art bundle runs on the phones and in a desktop browser, which is what makes local testing possible.
- **Brain core: a pure Kotlin/JVM module** with no Android dependencies, holding the state machine, rules engine, gaze fusion and scene selection. It is unit-tested with JUnit and **also runs as a desktop server** for end-to-end local testing.
- **Controller: a web UI** served by the brain. It works from any browser (iPhone or Android, can be added to the home screen) and inside the APK's `controller` role.

### 2.3 Concepts
- **Scene**: a whole-array art type: `face`, `casual` (dashboard), `world` (stats wall), `news` or `screensaver`. A scene defines what each position renders. Mood and face sounds only apply to `face`; the theme applies everywhere.
- **Theme**: a visual style within a scene. The face scene has **Cartoon, Pixel/retro, Neon/line-art, Realistic, Voxel, Stacker**.
- **Mood / state**: an expression or variant chosen by the state machine (e.g. `sleepy`, `awake`, `rainy`, `weekend`).
- The brain broadcasts `{scene, theme, mood, gaze, events}`, and each phone renders its own part.

## 3. Phase 1 scope

### 3.1 Face scene and themes
| Theme | Approach |
|---|---|
| Cartoon | Bold vector shapes like the sketch (round eyes, wavy hair, toothy mouth) |
| Pixel / retro | 8-bit sprites, chunky animation |
| Neon / line-art | Glowing strokes on black (looks good in the dark, saves power on OLED) |
| Realistic | **Image/sprite based**: layered photo-style assets (eyeball, iris, lids, mouth frames). Placeholder assets for now, swappable for your own photos later |
| Voxel | Original blocky voxel/craft look: bevelled cubes with procedural block textures (in the spirit of block-building games, not a copy of any) |
| Stacker | Original falling-block puzzle look: the face assembles from falling 4-cell pieces on a dark playfield; rows flash and clear |

Every theme implements the same per-position renderer interface: it receives state and gaze and draws its part.

### 3.2 Gaze tracking
- **Detection runs on each phone** (companions and brain): a lightweight **person** detector at about 5–10 fps. Phones send **only bounding boxes** and timestamps to the brain.
- The **brain fuses** the boxes into one gaze target, using the known position and facing direction of each camera in the array. If several people are visible, it follows the most salient one (closest or most recently arrived), with hysteresis so the eyes don't jitter.
- The brain broadcasts the gaze target to `center`, which animates the eyes smoothly (with easing and limits on how far the eyes can turn).
- **Calibration: simple + manual tune.** Each camera has default geometry from its position, and the controller has per-camera offset/gain sliders.
- **Idle behaviour ("alive")**: when nobody is detected, the eyes make random saccades, blink, and occasionally glance at the ears. After N minutes with nobody seen, the face falls asleep.

### 3.3 Privacy
- Camera images **never leave a phone**. The one exception is an optional **debug preview** in the controller, which is off by default and never recorded.

### 3.4 Automatic mode (state machine)
Inputs:
- **Time of day**: morning (wakes up), day, evening, night (sleepy, dimmed).
- **Day of week**: e.g. a different mood or theme at the weekend.
- **Weather**: from Open-Meteo (free, no API key). The location is set in the controller.
- **Presence**: nobody seen for N minutes means sleep; someone arrives and the face wakes up and looks at them.

Rules map these inputs to `{scene, theme, mood}`. They are data-driven (editable config) and live in the pure Kotlin core.

### 3.5 Controller
- Shows a live status of the array: which phones are connected, the current scene/theme/mood, and the gaze target.
- Lets you set the scene, theme and mood by hand.
- **Manual override with timeout**: a manual choice wins for a set time (e.g. 1h) or until you release it, then automatic mode resumes.
- Settings: location (city search via Open-Meteo geocoding, or manual name/coordinates/country code), rule thresholds, calibration sliders, volume, and the debug camera preview. The location is stored by the brain (`data/settings.json`) and drives the weather, sun times and the city shown on the casual dashboard. The brain phone's own on-device settings screen comes with the Android app.

### 3.6 Dashboard scenes

Scenes are written once and drawn through each theme's **style kit** (digits, icons, bars, charts, particles; see `web/js/kits/README.md`). So every scene works in all 6 themes, and the time and weather rules keep choosing the theme.

**Casual**

| Phone | Shows |
|---|---|
| center | `HH:MM:SS` (24 h) |
| top | weekday + `dd/mm/yyyy` |
| left | city name + flag, animated weather icon, temperature, condition, today's high/low |
| right | alternates every 20 s: **sun & moon** (sun or moon moving along a sunrise→sunset arc, day length, moon phase) / **progress** (day, week and year bars plus a weekend countdown) |
| bottom | alternates every 20 s: **12-hour forecast** (temperature curve, rain-chance bars, icons) / **ticker** (your controller messages, Wikipedia "on this day" items with grim ones filtered out, built-in fun facts) |

**World**: the five phones act as one wall.
- A giant mechanical odometer reads top→bottom across the landscape phones: millions+ / thousands / units.
- The left ear names the stat and its source.
- The right ear shows a **LIVE** or **ESTIMATE** badge, the rate or live facts, and the position in the rotation.
- The wall behind is shared by all five screens: particles, or for live stats a dotted world map (Natural Earth, public domain) or aurora curtains.
- Stats rotate every 35 s (deliberately not a divisor of an hour, so each hour's 5-minute slot shows different ones).

| Kind | Stats |
|---|---|
| Estimates (20), computed from published rates; sources are in `web/js/scenes/world-stats.js` | people on Earth, births and deaths today, CO2 this year, trees cut, lightning flashes, Olympic pools of rain, terajoules of sunlight, polar ice lost, plastic made, km around the Sun, km through the Milky Way, space dust fallen, km the equator spun, cups of coffee, human heartbeats, emails sent, smartphones sold, MWh of electricity, MWh of solar power |
| Live (4), fetched by the brain from free, keyless sources | **Earthquakes**: USGS feed every 5 min; count, last hour, biggest; rings on the map. **ISS**: wheretheiss.at every 15 s; position and trail on the map, speed, altitude; plus people in space (corquaid open dataset, every 6 h). **Space weather**: NOAA SWPC every 5 min; solar wind, Kp/aurora chance, X-ray flare class; aurora curtains. **Wikipedia**: Wikimedia recent-changes stream, sampled (30 s every 10 min, continuous while World is on screen); human article edits per minute and recent titles |

Live stats join the rotation once their data has arrived. A feed that fails keeps its last good value. Ticker items and Wikipedia titles go through a gentleness filter (no deaths, wars or disasters).

**News**: each phone shows a different headline.
- Each phone has a topic tag on top, the headline (word-wrapped to fit), and the flag + country name + source at the bottom.
- Every interval/5 seconds the next headline lands on the next phone in turn, so each phone changes every `intervalSeconds` (default 45) and the five headlines are always distinct.
- Source: Google News public RSS (no key), one feed per topic × country edition:
  - topics `world, politics, business, technology, science, sports, health, entertainment` ("politics" is Google's national-news section);
  - default countries US, GB, IN, AU, CA, ZA, NG, IE;
  - feeds are fetched in interleaved order and refreshed about once an hour;
  - the pool is interleaved so neighbouring headlines differ in topic and country, and wire stories repeated across editions are de-duplicated.
- An optional gentleness filter (on by default) skips headlines about deaths, wars and disasters.
- The interval, topics, countries and filter are set in the controller (*Settings → News*).

**Screensaver**: modes selectable in *Settings → Screensaver*; the first is **aquarium**.
- One tank spans all five phones: water, light rays, a surface shimmer, sand and a crab on the bottom phone, rocky ledges and seaweed in the ears, bubbles, jellyfish, fish crossing from phone to phone, and an occasional big visitor.
- A school of small fish gathers toward a person the cameras are tracking.
- Creatures are drawn by the style kit's `creature()` primitive in the theme's palette.

**Choosing a scene** (default rules, editable in the controller; "Restore defaults" resets them):
- Someone around → `face`.
- Nobody seen for the away timeout → `casual`.
- Minutes :00–:05 of each hour (morning to evening) with nobody around → `world`.
- At night, nobody around → `asleep`: the face sleeps and dashboards dim.
- `news` and `screensaver` aren't in the default rules: pick them in the controller, or add a rule (e.g. `{"name":"evening news","condition":{"timeOfDay":["evening"],"present":false},"then":{"scene":"news"}}`).

The phones keep their displayed time in sync with the brain through a once-a-second `clock` message. This makes all screens agree, makes simulated time visible, and keeps the world wall in step.

### 3.7 Audio (phase 1)
- **Simple sound effects** through the brain's Bluetooth speaker, for events such as a yawn on going to sleep, a "hmm" when someone arrives, or a blink tick. The mouth animates along with each sound.

## 4. Local development & testing (before any phone)
1. **5-screen array simulator (browser)**: all positions laid out like the physical array at real phone aspect ratios, using the same art bundle as the phones.
2. **Fake tracking input**: a mouse pointer or the laptop webcam stands in for a person, so the eyes follow it.
3. **Brain core as a local desktop server**: the same Kotlin core and protocol. The simulator "phones" and the controller UI connect to it end to end.
4. **Time/weather override**: fake the clock, weekday, weather and presence so rule changes can be tested quickly.
5. **JUnit tests** for the state machine, rules, override timeout and gaze fusion.

### 4.1 Running it locally

```bash
./gradlew :brain-core:test        # unit tests: rules, override timeout, sleep/wake, gaze fusion, protocol
./gradlew :brain-server:run       # desktop brain on http://localhost:8080
```

| URL | What |
|---|---|
| `http://localhost:8080/simulator.html` | The 5-phone array, a fake person (mouse or webcam), time/weather/sleep overrides, an event log, and the controller embedded in a phone frame |
| `http://localhost:8080/controller.html` | The controller UI. From your phone use `http://<pc-ip>:8080/controller.html` |
| `http://localhost:8080/gallery.html?scene=casual&theme=neon` | Gallery without a brain, using sample data. `&grid` shows all moods, `&gx=0.5&gy=0` pins the gaze, `&event=yawn` replays an event, `&shift=20000` shifts the clock |
| `http://localhost:8080/phone.html?pos=center` | A single array phone. This is the page the APK's WebView will load |

Settings changed from the controller are saved to `data/settings.json`. `tools/shot.sh <url> <png>` takes a headless screenshot.

### 4.2 Code layout

```
brain-core/    pure Kotlin/JVM (no Android): Brain, RulesEngine, GazeFusion, wire protocol, settings model
brain-server/  Ktor host for the core: /ws hub, static web files, 15 Hz tick, Open-Meteo weather, settings file
web/           everything drawn on screens (runs on the phones' WebViews and the desktop browser)
  phone.html       one array position (?pos=top|left|center|right|bottom)
  controller.html  controller UI
  simulator.html   desktop simulator
  gallery.html     theme gallery
  js/animator.js   brain state → smooth gaze, idle saccades, blinks, event envelopes
  js/themes/       face scene: cartoon, pixel, neon, realistic, voxel, stacker (contract in js/themes/README.md)
  js/scenes/       dashboard scenes: casual, world (+ world-stats.js, astro.js)
  js/kits/         per-theme style kits used by the dashboard scenes (contract in js/kits/README.md)
  js/sfx.js        synthesized sound effects (played by the brain phone)
```

**Wire protocol** (JSON over the `/ws` WebSocket, `type` discriminator, defined in `brain-core/.../Protocol.kt`):
- To the brain: `hello{role}`, `detections{position, boxes[]}`, `setOverride{patch, durationMinutes}`, `releaseOverride`, `updateSettings{settings}`, `resetRules`, `simTime{localDateTime}`, `simWeather{weather}`, `playSound{name}`.
- From the brain: `state{look, autoLook, inputs, matchedRules, override, connected, settings, forecast, ticker}`, `live{quakes, iss, people, space, wiki}` (on change), `clock{localTime}` (1 Hz), `gaze{x, y, tracking}` (~15 Hz while tracking), `event{name}` (`yawn`, `wake`, `hmm`, `whoosh`).
- Boxes are normalized to the **mirrored** (selfie-preview) image, so x grows toward the viewer's right.
- Gaze is in screen space, -1..1.

## 5. Deployment
- **Hardware:** `top` Galaxy A53, `left` Pixel 6 (upside down), `center` Galaxy Tab S4, `right` Redmi Note 9, `bottom` Galaxy S9+ (brain).
- **Build and install:** connect one phone at a time over USB and run `tools/deploy.sh`. It builds `android/` and installs the APK with permissions granted. Wi-Fi adb works too: `adb connect IP:PORT`, then `--serial IP:PORT`.
  - Optional `--role top|left|center|right|bottom|controller` skips the wizard. Use `--brain HOST:8080` for companions.
  - `--kiosk` makes MobiArt the home screen and keeps the screen on while charging. Use it for art phones, not a personal phone.
- **First launch** opens the setup wizard: pick the part, then on companions confirm the brain address. The brain is found automatically via mDNS `_mobiart._tcp`, or you can type its IP.
  - The brain shows its address, the controller link and a speaker test.
  - After setup, the phone goes straight to full-screen art, including after a reboot.
  - Hold the **top-left corner for 5 s** to get back to setup. On the controller, Back does it.
- **The brain phone** runs `BrainServer` as a foreground service on port 8080. It serves the web art bundled in the APK, and its first-run settings come from `data/settings.json`.
- **Companions** load `phone.html` from the brain, so web changes need only a reinstall of the brain. If the brain disappears, they retry and look for it again.
- Over-the-air updates from the brain are deferred to a later phase.

### Dev environment (already on this machine)
- Android Studio (`/opt/android-studio`, with bundled JDK and Gradle), Android SDK (`~/Android/Sdk`), adb, Node 22, git, Python 3.

## 6. Status

- ✅ **Brain core** (`brain-core`) with 26 unit tests: the rules engine, override with timeout, presence-based sleep and wake, events, gaze fusion, simulated time and weather, and the protocol.
- ✅ **Desktop brain server** (`brain-server`): WebSocket hub, Open-Meteo weather, saved settings.
- ✅ **Web art**: 6 face themes (Cartoon, Pixel, Neon, Realistic, Voxel, Stacker) × 6 moods × 5 positions, plus an animator (idle saccades, blinks, event animations) and synthesized sound effects.
- ✅ **Simulator, controller and theme gallery**, tested end to end against the real brain.
- ✅ **News** (Google News RSS, configurable) and **screensaver** (aquarium) scenes.
- ✅ **Dashboard scenes** `casual` and `world`, with per-theme style kits, live Open-Meteo forecast and sun times, a Wikipedia "on this day" ticker, a brain-synced clock, and scene rules.
- ✅ **Android APK** (`android/`): setup wizard, brain service (`BrainServer` on the phone), mDNS discovery, full-screen WebView art, boot autostart, hidden exit, and `tools/deploy.sh`. The brain role was checked on a Galaxy A53 running Android 16.
- ✅ **Link robustness** (after the first real-array test, where the right ear on the Redmi got stuck on an old mode):
  - Each phone gets its own lossless outbox on the brain, which keeps only the newest state/live/clock/gaze and queues events (bounded). A slow phone can no longer fall behind the look.
  - Phones abandon a silent socket after 5 s and reconnect.
  - The render loop survives a failing frame.
  - The app rebuilds the WebView if Android kills its renderer.
  - Stress-tested on the Redmi: 40/40 rapid look switches followed while gaze traffic flowed, and it recovered after a Wi-Fi drop.
- 🔧 **Phase 2 · holder** (`web/js/holder/`, `tools/holder/`):
  - **Design:** `docs/superpowers/specs/2026-12-13-holder-design.md`.
  - **Parameters** (`web/js/holder/params.js`): one file of device measurements, all measured.
  - **Generated from it:**
    - laser cut files and a sticker template: `node tools/holder/generate.mjs`;
    - the 3D preview: `/holder.html`;
    - the software wall layout and camera mounts.
  - **Status:** cut files ordered from CRE8 Amsterdam on 2026-12-15 (`holder/cut-files/cre8/`). Assembly guide: `docs/holder/ordering.md`.
- ⏭ **Next:** cameras, using CameraX + an on-device person detector to send `detections`. Also a Setup/phones section in the controller (identify, reassign).
- ⚠️ **Not yet measured on real phones:** frame rate of each theme, especially Realistic and the Neon hair. Realistic needs WebView 68+.

## 7. Later phases (out of scope for phase 1)
- **Voice control**: the brain's mic, plus an agent on the brain that works out what the speaker intends and controls the art.
- **ElevenLabs** TTS for a realistic voice, with the mouth lip-synced to it.
- More **scenes**, using the same array, protocol and style kits.
- Better calibration (a guided wizard), using camera geometry more fully.
- Over-the-air APK updates from the brain.
- Hotspot mode for venues without Wi-Fi.

## 8. Open items
- Actual phone models and Android versions. These confirm minSdk and which detector runs fast enough.
- Holder geometry is fixed; use it to refine the per-camera calibration defaults.
- Realistic theme assets (placeholders until you supply photos).
