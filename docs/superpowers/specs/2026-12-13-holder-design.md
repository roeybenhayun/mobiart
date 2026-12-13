# MobiArt holder: design (phase 2)

Status: draft for approval · 2026-12-13
Visuals: options page https://claude.ai/artifact/4KMtvCTHxzD1HoW6mFi5dD · 3D mockup https://claude.ai/artifact/XQ7KKPVDzQxtCvm4A2H54h

## 1. Intent

Turn the loose array (four old phones plus a Galaxy Tab S4, tested on a table on 2026-12-12) into one finished object. It stands on top of the living-room sideboard and reads as a face, not as a pile of gadgets. The piece is about old devices getting a second life, so the holder works with the devices the owner already has. It doesn't replace them with matching new ones.

The holder looks like a deliberate piece of furniture or art. It keeps every device powered 24/7 without visible cables. It never presses device buttons, never covers a front camera, and lets any device be taken out for maintenance.

## 2. Goals, non-goals, anti-goals

**Goals**
- A standing, self-supporting holder for five devices in the face layout, placed on top of a sideboard (top surface ~40 cm deep) against the wall.
- A uniform look from the front: the panel hides the device bezels, the cases and the different phone sizes.
- One power cable from the holder to the wall, for the charger in the base. The speaker is a separate **Bluetooth** speaker placed anywhere nearby, with no audio cable (owner's decision, 2026-12-13).
- Cut files that can be uploaded to an online laser-cutting service in the Netherlands and assembled at home with hand tools.
- The software's wall layout (wall-spanning visuals, gaze) matches the real physical geometry.

**Non-goals**
- Buying new or matching devices.
- Wall mounting.
- A physical nose. The nose will be drawn on the tablet later; that's a separate software change, not part of this work.
- Over-the-air updates, voice, or any other later software phase.

**Anti-goals** (the holder is a failure if any of these happen, even if it stands up)
- It looks like a streaming or phone-testing rig.
- Cables are visible from the front, or plugs stick out at the sides.
- A side button is pressed while a device sits in its pocket, for example volume changing on the mouth.
- A front camera is covered, partly blocked, or sees mostly wood.
- Taking a device out means taking the whole face apart, or needs tools.
- Devices overheat or batteries swell unnoticed behind a closed panel.

## 3. Constraints

- **Devices and parts** (decided):

  | Part | Device | Notes |
  |---|---|---|
  | center (eyes) | Galaxy Tab S4 (SM-T830) | Landscape; the nose will later be drawn on it |
  | bottom (mouth) | Galaxy S9+ (SM-G965F) | Landscape; the brain (the best phone). Plays sound to the Bluetooth speaker |
  | top | Galaxy A53 | Landscape. *(My call; it's a parameter, so swapping is cheap)* |
  | left ear | Pixel 6 | Portrait, mounted upside down so its buttons face outward *(my call)* |
  | right ear | Redmi Note 9 | Portrait. The weakest phone (3 GB RAM) goes on an ear *(my call)* |

  The S9+ has some cracks but is the best phone and the only one with an audio output, so it stays the mouth (owner).

- **Published sizes** (L × W × T, mm, without cases). These are planning values only; real measurements replace them (§6.1):
  - S9+: 158.1 × 73.8 × 8.5
  - Pixel 6: 158.6 × 74.8 × 8.9 (the camera bar sticks out on the back)
  - A53: 159.6 × 74.8 × 8.1
  - Redmi Note 9: 162.3 × 77.2 × 8.9
  - Tab S4: 249.3 × 164.3 × 7.1
- **Devices go in without cases.** The pockets are cut to the bare devices.
- **Placement:** top of the sideboard, ~40 cm deep, standing straight up (no tilt), back about 3 cm from the wall. The wall socket is behind the sideboard, and the cable drops down behind it. Height is not limited.
- **Power:** all devices connected 24/7.
- **Audio:** the brain (S9+) plays to a paired Bluetooth speaker. The speaker must stay on while powered: no auto-off, or auto-off can be disabled. Bluetooth lag (about 0.1–0.2 s) is fine for the sound effects; the later voice phase must delay the mouth animation to match.
- **Fabrication:** cut by an online laser service. Candidates are Het Laser Lokaal (Amsterdam origin, first choice), Snijlab (Eindhoven), Eurocut and OpenFab. They accept SVG/DXF at 1:1 in mm. The owner assembles at home: screwdriver, sandpaper, glue, oil or paint. No jigsaw, no tracing.
- **Software:** the existing APK and web art are unchanged, except the layout and camera-mount numbers (§7).

## 4. Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| **A. Laser-cut layered plywood panel on a base box** | A finished look; mixed device sizes are handled by per-device pockets; button and camera reliefs and cable slots are designed in. Needs careful measuring and an online order. | **Chosen** |
| B. Deep picture frame with a cut mat | Cheapest finished look. Fixed frame sizes bend the layout, it gets warm when enclosed, and foam holding is imprecise. | Rejected |
| C. Floating cradles on a backboard | A sculptural look, but cases and bezels show (the device mix is visible) and cables show from the side. | Rejected |
| D. Off-the-shelf clamp stand (AliExpress) | Cheap and instant, but looks like equipment, presses buttons and leaves cables hanging. | Rejected; acceptable only as a temporary stand-in |

The owner also considered buying four matching phones (about €100 each new). Rejected: the cost, and the tablet would still be a different size.

Spacing options: tight 6 mm, "face" 15 mm with 55 mm under the eyes, and spread 35 mm. Chosen: **15 mm everywhere**. The 55 mm nose gap was dropped once the nose moved onto the tablet.

## 5. The design

### 5.1 Overall
- **Panel:** about 504 W × 419 H × 24 D mm. The inner face area is 434 × 349 mm, with a 35 mm border all round.
- **Base box:** 504 W × 180 D × 50 H mm. The panel stands in a slot in the base lid, inserted 10 mm deep, with 70 mm of base in front of the panel's front face.
- **Overall:** about 504 W × 459 H × 180 D mm. Weight is about 3.5–4 kg with the devices.
- **Front layout** (as seen from the front; every gap 15 mm):
  - **top phone:** landscape, centred above the tablet;
  - **tablet:** landscape, centred;
  - **ears:** portrait, one each side of the tablet, vertically centred on it. Each ear is mounted so its side buttons face **outward**, away from the tablet. Phones with buttons on the right edge put the **left ear upside down** (port at the top), and the app locks that phone to reverse portrait. *(My call: this keeps the tablet-side edge of each ear pocket free, so the tablet's plug fits in the 15 mm gap.)*
  - **mouth:** landscape, centred below the tablet.
  - Phone slots are sized to each phone's own measured outline, centred on a common slot grid sized to the largest phone. That keeps the gaps even to the eye.
  - The 15 mm is measured **between device outlines**, the way the owner tested it on the table. *(My call.)*

### 5.2 Panel layers (front to back)
1. **Front plate, 6 mm birch plywood. The windows hide the bezels** (owner's decision).
   - Each window is cut to that device's **lit screen area** (its active area) only. The wood covers every bezel, so the front shows five clean pictures set in wood, and the device sizes and borders disappear. The wood around each window also stops the device falling forward.
   - **Cameras:** the A53, Pixel 6 and Redmi have their front cameras inside the screen, so they're inside their windows. The S9+ and the Tab S4 have bezel cameras, so each gets its own round hole (about 6 mm, lined up with the measured lens) in the front plate.
   - The S9+ screen curves at its long edges. Its window shows the flat part; the curved strips sit behind the wood.
   - Touch still works through the windows, including the hidden exit (hold the top-left of the screen for 5 s).
2. **Pocket layer, 12 mm.** One cut-out per device: the measured outline plus 0.8 mm clearance. Each cut-out has:
   - relief notches wherever that device has side buttons, so no edge presses them;
   - a notch at the USB-C port of each device, so the angled plug fits.

   Either one 12 mm sheet or two 6 mm sheets glued together; the builder chooses by availability and price.
3. **Back: one hatch per device, 6 mm.** No single back plate. The front plate and pocket layer are glued into one rigid panel, and each pocket is closed by its own small hatch. *(My call, answering "how easy is it to take devices in and out".)*
   - **Tool-free:** each hatch is held by two or more rotating turn-buttons (the kind used on picture frames) screwed to the pocket layer. Turn them and the hatch lifts off. Magnets are an acceptable alternative.
   - **Each hatch has:**
     - a grid of vent holes (about 10 mm holes on a ~22 mm pitch);
     - a slot (about 18 × 32 mm) at the device's cable port, so the cable stays plugged in when the hatch comes off;
     - a finger hole over the power button, so a device can be restarted from behind without opening anything.
   - Behind each device, a thin foam pad on the hatch pushes the device forward against the front plate. This takes up the difference between pocket depth and device thickness (the tablet is thinner than the phones). Devices sit at the front of the pocket with air behind them.
   - **Putting a device in:**
     1. Turn the holder round.
     2. Open that device's hatch.
     3. Drop the device in screen-first, plug in its cable, and close the hatch.

     About a minute per device. The panel never comes out of the base, and the other devices aren't disturbed.

### 5.3 Base box
- **Height:** 50 mm is the target, not a fixed proportion. Size the box to the charger actually chosen, up to about 70 mm. *(My call.)*
- A plywood box (finger-jointed or glued and screwed) with a lid. The lid has a slot about 24.4 mm wide for the panel. Two screws from behind fix the panel in the slot.
- Inside the box:
  - **One multi-port USB charger** (at least 5 ports; about 60 W total is enough). It powers all five devices.
  - Spare cable length.
- **The speaker is not in the base.** It's a Bluetooth speaker placed anywhere nearby; no audio cable goes through the holder.
- **Openings:**
  - vent slots in the back and the floor;
  - one rear hole for the charger's mains cable;
  - one opening in the lid behind the panel, where the device cables enter.

### 5.4 Cables
- Use 90° (angled) USB-C cables whose cable bends **backwards**, straight through the back plate, not sideways along the device edge.5 mm audio cable for the S9+. The plug body that sits beside the device edge must stay under about 9 mm, so the tablet's plug fits in the 15 mm web next to an ear. *(My call: choose low-profile plugs; this goes on the shopping list.)*
- Plug orientation: landscape phones point their port toward the vertical centre line, ears point their port down, and the tablet's port points toward the nearest side. That keeps runs short.
- Cables leave through the back-plate slots, run in small clips or a cut channel down the back of the panel, and enter the base through the lid opening.

### 5.5 Heat and batteries
- Every pocket is open to the back through its vent grid, and the base box is vented.
- Turn on a charge limit wherever the device offers one, for example Samsung "Protect battery" at 85%.
- Owner's routine: check the backs for swelling every few months. The removable back plate makes this easy.

### 5.6 Finish and decoration
Birch plywood, sanded and oiled or painted. The owner wants the option of decorating the front. The design supports three ways, and the choice can wait until after the first cut:
- **Laser engraving:** artwork on the front plate, engraved in the same order. It's a separate colour layer in the same cut file.
- **A printed vinyl sticker cut to the exact shape:** the generator exports the front plate's outline and windows as a contour-cut file. A sticker or print shop prints any design and cuts it to that shape, so the sticker fits around the windows and camera holes exactly.
- **Thin laser-cut veneer or coloured acrylic** shapes glued onto the front plate (for example eyebrows, cheeks or a frame), cut from the same file set.

## 6. How it gets made

### 6.1 Measuring (before anything is cut)
For each bare device, record (mm, to 0.1 mm with calipers if available, otherwise a steel ruler):
- the outline (L × W × T) and corner radius;
- the screen's active area, and its offset from the outline edges;
- the front camera's position from the top-left corner (as the device sits in the holder);
- each side button: which edge, its start and end distance from a corner;
- each port in use: which edge, its centre position, and the plug-body clearance needed by the 90° plug.

These go into one parameters file (§6.2), and they replace the published sizes.

### 6.2 One source of truth
One parameters file (devices, positions, gaps, border, sheet thickness, lip, clearance) feeds a generator. The generator produces:
- the laser cut files: one SVG per sheet at 1:1 in mm. Red hairlines are cuts; a separate colour marks optional engraving such as part labels.
- the 3D preview (the web mockup reads the same numbers);
- the software layout numbers (§7).

Changing a measurement and re-running updates all three together.

### 6.3 Ordering and assembly
1. Check the chosen service's maximum part size against the panel's ~504 × 419 mm, and its plywood thicknesses and actual tolerance. If a 504 mm part is too large, split the panel along a gap line and join it with a hidden backing strip.
2. Optional before the full order: a cheap test cut of one phone pocket and window in 3 mm card or MDF, to check the fit.
3. Order the cut parts. Glue the front plate to the pocket layer. Set threaded inserts. Build the base box. Fit the charger. Pair the S9+ with the Bluetooth speaker. Route the cables. Insert the devices with foam pads. Close the back plate. Stand the panel in the base.

## 7. Software changes that follow from the holder
- `web/js/layout.js` `ARRAY`: the slot positions and sizes come from the real geometry. Today they are abstract equal-sized slots (405 × 360 units); after this change the tablet slot is about 1.6× wider and about 2.1× taller than a phone in landscape.
  - Wall-spanning visuals (aquarium, world map, particles) and the simulator array then match the physical object.
  - Because each window is the device's lit screen area, the phones keep drawing full screen: no clipping or per-device insets are needed in the themes. Only the S9+'s curved edges sit slightly behind the wood, which the art tolerates.
- `CAMERA_MOUNTS` in `web/js/layout.js` and the mounts in `brain-core` `GazeFusion` (which must match): camera positions come from the measured camera locations.
- Nothing else changes in the APK or the brain for this phase.

## 8. Left to the builder
- 12 mm pocket layer as one sheet or two 6 mm sheets.
- Fastener type and count (M3 or M4 inserts, roughly 8–10 across the back plate).
- Base box joinery (finger joints or glued and screwed).
- The exact vent pattern, as long as each device has open area behind it.
- How the generator is implemented, and where the parameters file lives in the repo.
- Cable clip method on the back of the panel.

## 9. Owner decisions (2026-12-13)
- Windows hide the bezels; camera holes where a camera is in a bezel.
- The S9+ stays the mouth and brain despite its cracks.
- Audio goes over Bluetooth to a speaker that stays on (replaces the wired jack, 2026-12-13). Brand not chosen; it doesn't affect the cut files.
- Decoration (engraving, sticker or veneer) is chosen after the first cut; the files support all three.
