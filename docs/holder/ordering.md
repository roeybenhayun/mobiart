# Ordering and building the holder

Design: `docs/superpowers/specs/2026-12-13-holder-design.md`. Measure first: `docs/holder/measuring.md`.

## 1. Pick the service

All of these take SVG files at 1:1 in millimetres:

| Service | Notes |
|---|---|
| **CRE8** (Amsterdam, Kabelweg 32) | Upload at c-r-e-8.nl/lasersnijden-aanvraag; quote within a working day; 3 working days; poplar multiplex up to 12 mm cut, stocked up to 9 mm. Use `--service cre8` (below) |
| **Het Laser Lokaal** (first choice) | Started in Amsterdam; online price tool; orders from one piece; ships within NL |
| Snijlab (Eindhoven) | Online upload; several plywood types; fast delivery options |
| Eurocut | Online instant pricing; delivers to NL |
| OpenFab | Marketplace of local makers with laser cutters |

## 2. Before ordering

1. **Maximum part size.** The front and pocket sheets are about 501 × 413 mm. Look up the service's maximum part size and enter it in `web/js/holder/params.js` → `service.maxPart`, for example `{ w: 600, h: 400 }`. Re-run `node tools/holder/generate.mjs`: any part that's too big is listed by name.
2. **Real plywood thickness.** "6 mm" plywood often measures 5.7–6.3 mm. Ask the service, or measure a sample, and enter the real values in `sheets`. The base slot is sized from these numbers, so the panel fits snugly.
3. **No DRAFT in the file names.** Every device must be measured (`measured: true`).
4. **Optional test cut.** Order one phone's pocket and window in 3 mm card or MDF first, to check the fit before cutting everything in plywood.

## 3. What to order

**For CRE8**, run `node tools/holder/generate.mjs --service cre8 --no-labels` (cut only, no engraving) and upload from `holder-out/cre8/` (the ordered set is also committed in `holder/cut-files/cre8/`). CRE8 reads blue as cut and red as engrave (these files have no red), and wants no text and 5 mm clear at the edges; these files follow that. Choose *populieren multiplex 6 mm* for every file, and order `pocket.svg` twice (glued into the 12 mm layer).

For other services:

Upload from `holder-out/`:

| File | Material | Notes |
|---|---|---|
| `front.svg` | Birch plywood 6 mm | Red lines = cut. Blue lines = assembly labels, engrave lightly (`--no-labels` leaves them out) |
| `pocket.svg` | Birch plywood 12 mm, or 2 × 6 mm glued | |
| `hatches.svg` | Birch plywood 6 mm | five back frames: each holds its device by a 6 mm lip, the back stays open for cooling |
| `base.svg` | Birch plywood 6 mm | |
| `sticker.svg` | *(not for the laser)* | Contour file for a sticker or print shop (see §6) |

## 4. Shopping list

- 5 × **low-profile 90° USB-C cables** whose cable exits **backwards** (plug body ≤ 9 mm from the device edge)
- 1 × **desktop USB charger** with at least 5 ports, about 60 W total, a **detachable** mains cord (the cord threads through the 30 mm hole in the back wall) and at most about **40 mm tall** (the base is 44 mm high inside). It sits behind the riser with its ports pointing sideways. Prefer a known brand with CE marking and over-temperature protection: it runs day and night in a closed box
- 1 × **Bluetooth speaker** that stays on while powered (no auto-off, or auto-off can be disabled)
- ≥ 10 × picture-frame **turn-buttons** with small screws (2 per hatch)
- self-adhesive **foam tape** (about 10 mm wide, 3 mm thick) for the lip of each frame
- 4 × **6 mm wooden dowels**, 18 mm long (cut from a 6 mm dowel rod), to line up the panel layers
- wood glue, sandpaper, oil or paint
- small adhesive cable clips

## 5. Assembly

The CRE8 files are cut only, with no labels. The shapes tell the parts apart:

- **Front plate** (**A**): the sheet with the screen-sized windows and the camera holes. **Pocket plates** (**B**, two identical copies): the sheets with the larger device-shaped holes and the cable notches.
- **Which way round:** seen from the front, the one dowel hole that sits off its corner is at the **top left**, and the wider plain border is at the bottom (it goes into the base). Every layer has the same dowel pattern, so a flipped or upside-down layer won't line up.
- **Back frames:** each fits only its own pocket; its cable slot lines up with that pocket's cable notch.
- **Base:** the **back wall** has the round cable hole; the front wall is plain. The **floor** has its vent slots towards the back. The **lid front** is the narrow lid piece (70 mm deep); the **lid back** has the cable opening. The fingers only mate one way. The riser (30 mm high) and the two cleats (14 mm) are the plain strips.

1. Sand the edges. Oil or paint the front plate and base now if you want a finish.
2. **Panel.** Glue the two **B** plates together, then glue **A** on, all with the off-corner dowel hole at the top left as seen from the front. Push the 4 dowels through the corner holes before clamping, so the windows and pockets line up exactly. One dowel hole sits off its corner, so a flipped layer simply won't fit. Clamp or weigh it down overnight, then sand the dowel ends flush.
3. Screw **two turn-buttons per pocket** onto the back of the pocket layer, so each hatch can be locked and released by hand.
4. **Base box.** The pieces have interlocking fingers and slot together square: the floor, then the front and back walls, then the two sides, then the two lid pieces with the panel slot between them. Glue the joints; a few small screws are optional. Glue the riser on the floor under the slot and the two cleats under the lid on each side of it.
5. Put the **charger** in the base. Feed its mains cable out through the round hole at the back.
6. Plug the angled USB-C cables into the charger. Lead them up through the lid opening behind the panel, and clip them to the back of the panel.
7. For each device:
   1. Open its hatch.
   2. Drop it in screen-first.
   3. Plug in its cable through the hatch's port slot.
   4. Stick foam tape along the frame's lip (the side facing the device), put the frame on and lock it.
8. Stand the panel in the base slot and fix it with two screws from behind.
9. Pair the S9+ (the brain) with the Bluetooth speaker.

## 6. Decoration (optional)

- **Sticker:** give `sticker.svg` to a sticker or print shop together with your design. They print it and cut it along the contour, so it fits around the windows and camera holes exactly.
- **Engraving:** add artwork to the front plate as blue engrave lines and order it engraved with the cut.
- **Veneer or acrylic shapes:** cut extra shapes in the same order and glue them on.

## 7. Battery care

- Turn on the charge limit where a device offers one: Samsung "Protect battery" (85%).
- Every few months, look at each device's back through its frame: a bulging back or a lifted screen means a swelling battery; take that device out.
