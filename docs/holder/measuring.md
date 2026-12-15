# Measuring the devices

The cut files are generated from `web/js/holder/params.js`. Today it holds published sizes, so every generated file says **DRAFT**. Measure each device once, enter the numbers, and the files, the 3D preview and the software layout all update together.

## Before you start

- Take every device **out of its case**.
- Use digital calipers if you can (a cheap pair is fine); a steel ruler works for everything except thickness.
- Measure each device **as it will sit in the holder, seen from the front**:

  | Part | Device | How it sits |
  |---|---|---|
  | top | Galaxy A53 | Landscape: the phone's top end on the **left** |
  | left ear | Pixel 6 | Portrait **upside down**: the charging port at the **top** |
  | center | Galaxy Tab S4 | Landscape, front camera at the **top** |
  | right ear | Redmi Note 9 | Portrait, upright: the charging port at the **bottom** |
  | bottom | Galaxy S9+ | Landscape: the phone's top end on the **left** |

- All positions are measured from the device's **top-left corner in that position**, in millimetres. "Edge" means top, right, bottom or left as you look at it.

## The easy way: photos

You don't need calipers. Send photos and the positions are read from them:

1. In the controller, set the scene to **measure** (Manual → scene `measure`). Every phone turns white, with a thin black line exactly along the edge of its lit screen.
2. Take each device **out of its case**.
3. Lay it on a plain sheet of paper with a **ruler** next to it, touching the device's edge.
4. Take two photos from **straight above**, filling most of the frame:
   - **the front**, held the way it sits in the holder (table below);
   - **each side that has buttons or the charging port**, again with the ruler alongside.
5. Send the photos. The ruler gives the scale, so the screen offsets, camera, buttons and port can be read from them.

The sections below are the manual way, with a ruler or calipers.

## Screen size without a ruler

Plug the device in over USB and run:

```bash
tools/holder/screen-size.sh
```

It prints the lit screen size in the device's natural orientation, for example `69.5 x 150.6 mm (w x h, natural orientation)`.
- Phones are naturally portrait: for the top and bottom phones, which sit in landscape, swap the two numbers.
- The Tab S4 is naturally landscape and sits in landscape: use the numbers as printed.
- Check: the screen must be smaller than the outline in both directions. The generator reports an error if a window sticks out of its device.

## What to record, per device

| Field in params.js | What to measure |
|---|---|
| `outline.w`, `outline.h` | Outer width and height of the bare device, as it sits |
| `outline.t` | Thickness at the thickest point, **excluding** a camera bump on the back |
| `screen.x`, `screen.y` | From the device's top-left corner to the top-left corner of the **lit** area (switch the screen on, white background) |
| `screen.w`, `screen.h` | From `screen-size.sh` (swap only when the device sits turned 90° from its natural orientation) |
| `camera.x`, `camera.y` | Centre of the front camera lens |
| `buttons` | For each side button: the edge it's on, and where it starts and ends along that edge (`from`, `to`; measured from the top for left/right edges, from the left for top/bottom edges). Record buttons on **every** edge, including the one the device rests on: an unrecorded button there is pressed by the device's own weight. The to-scale drawings on dimensions.com show the buttons for most phones |
| `ports` | The charging port: its edge and the position of its centre along that edge (`at`). Leave `plug: 9` unless your angled cable's plug body sticks out further |
| `powerButton` | Which edge, and the centre of the power button along it (`at`) |

Then set `measured: true` for that device.

Worksheet (copy one per device):

```
Part: ________   Device: ______________

outline   w ______  h ______  t ______
screen    x ______  y ______  w ______  h ______
camera    x ______  y ______
buttons   edge ______  from ______  to ______
          edge ______  from ______  to ______
port      edge ______  at ______
power     edge ______  at ______
```

## After entering the numbers

```bash
node tools/holder/generate.mjs
```

- Files appear in `holder-out/`. They lose the `-DRAFT` suffix once all five devices are `measured: true`.
- Any `ERROR` line means something can't be built, for example a camera behind the wood or two pockets too close. Fix the number or ask before ordering.
- Open `web/holder.html` through the brain (`http://localhost:8080/holder.html`) to check the result in 3D.
