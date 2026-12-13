# Realistic theme sprites

`web/js/themes/realistic.js` composes the face from the layers listed below. For each name listed in
`manifest.json` it loads `web/assets/realistic/<name>.png`. Until that file loads, or for names that
aren't listed, the theme draws a procedural placeholder that it generates once per size and caches.
To use a real photo layer, save a PNG with the matching name here, add the name to `manifest.json`,
and reload. No code changes are needed.

## General rules

- **PNG with alpha.** Anything outside the subject must be transparent unless the table says the
  sprite is opaque.
- **Size.** The "nominal" size is the placeholder's size at scale 1. A photo can be bigger, and
  2x nominal is a good target for 1080p phones. Keep the **aspect ratio** where the table says it
  matters. Sprites that are "warped" are bent along a curve in slices, so their aspect only changes
  how the texture is stretched.
- **Orientation.** For left/right features, draw the sprite as the **viewer's right** eye or ear
  would appear. The code mirrors it for the other side. On these sprites, *left* is the nasal
  (inner) end and *right* is the temporal (outer) end. The ear is the exception: see its row.
- **Lighting.** Light comes from the upper left of the viewer. Keep baked shading soft, because
  the code adds lid shadows, socket shading, blush and mood tints on top.
- **Skin tone.** The placeholders use a base skin of about `rgb(226,174,146)`. Opaque skin layers
  (`lid_upper`, `ear`) should match `skin.png`.

## Sprites

| name | nominal px | how it is drawn | anchor / layout convention |
|---|---|---|---|
| `skin` | 512×512, opaque | tiled over every phone's background, one tile per 320 CSS px | must **tile seamlessly**: pores, mottling, fine grain |
| `sclera` | 512×256, opaque | stretched to the open eye's bounding box, masked by the lid opening | the eye white fills the whole image: inner corner with caruncle at the left edge, outer corner at the right. Veins and spherical shading are baked in, plus a darker top band for the lid shadow |
| `iris` | 256×256 | centered on the gaze point. Its diameter is 0.8 × the eye half-width. It is squashed for foreshortening as the eye turns | circle filling the image, soft alpha edge, limbal ring at the rim, **no pupil hole needed** (the pupil is drawn on top) |
| `pupil` | 128×128 | centered on the iris and scaled for dilation (happy, dark) | soft black disk filling the image |
| `highlight` | 128×128 | specular reflection, kept fixed to the light at the upper left. It moves 75% as much as the iris | centered. White window reflection on transparency |
| `lid_upper` | 512×192, opaque below the crease | **warped**: each column runs from the lid crease (top row) down to the moving lash line (bottom row). It stretches as the lid closes | top ~20%: fades from transparent into the crease fold. Bottom row: lid margin. Left: inner corner |
| `lid_shadow` | 256×64 | **warped** under the upper lash line onto the eyeball, and under the upper lip into the open mouth | top row is darkest, fading to transparent at the bottom |
| `lashes_upper` | 512×112 | **warped** along the upper lash line with the **bottom row on the lash line**. It is flipped vertically as the lid closes, so the lashes point down | lash roots on the bottom row, tips up. Shorter at the left (inner), longer and curling toward the right (outer) |
| `lashes_lower` | 512×48 | **warped** along the lower lid, top row on the lid margin | roots on the top row, tips down. Sparse, few at the inner end |
| `brow` | 512×112 | **warped** along the brow arch, with the **middle row on the curve**. Mood bends the arch (sad: inner end up) | inner end (thick, hairs pointing up) at the left, tapering tail at the right. Individual hair strokes on transparency |
| `lip_upper` | 512×128, opaque | **warped**: each column runs from the outer edge (Cupid's bow, top row) to the inner wet edge (bottom row) | top row: vermilion border. Bottom row: dark inner edge. Corners darker at both ends |
| `lip_lower` | 512×160, opaque | **warped**: each column runs from the inner wet edge (top row) to the outer edge (bottom row) | gloss highlight around 35–45% of the height. Corners darker |
| `teeth_upper` | 512×128 | **warped** along a gentle arc, top row just under the upper lip. Fixed to the skull and masked by the mouth opening | gum line at the top (~12%). Central incisors in the middle. Teeth darken toward the sides (depth) |
| `teeth_lower` | 512×96 | **warped**, top row at the jaw, so it moves with the opening | incisal edges at the top, gum at the bottom |
| `tongue` | 256×160 | stretched to about 1.25 × the mouth width, with its top at the back of the opening | dome-shaped tongue tip at the top, soft alpha edges |
| `mouth_cavity` | 256×128, opaque | stretched to the mouth opening's bounding box and masked by it | dark throat gradient, lighter in the lower middle |
| `hair` | 1024×384 | drawn 1.14 × the phone width (1.6 × on the ear phones), tips at the bottom of the top phone. It is sheared to sway. **Aspect matters** | scalp/roots at the top, opaque to ~70% of the height, ragged soft tips at the bottom row |
| `beanie` | 1024×384, opaque | **warped** along a slight arch, bottom row on the cuff edge (cold mood) | knit body above, folded rib cuff in the lower ~40% |
| `ear` | 256×448 | drawn at 0.78 × the phone width, **aspect matters**. It rotates (droop, wiggle) and scales (perk) about the attachment point at (80%, 46%) | the ear seen from the side, **opening toward the right** (toward the face). The **viewer's left** phone uses it as is, and the right phone mirrors it. Bake a soft drop shadow toward the lower right |
| `earmuff` | 256×256 | about 0.96 × the phone width over the ear (cold mood). The headband is drawn in code | round fluffy muff, centered, soft shadow |
| `droplet` | 64×64 | raindrops on the "glass" and the tear | centered water drop: mostly transparent, dark rim, bright glint |
| `glow` | 64×64 | generic soft blob, recolored in code for blush, shadows, breath vapor and snow | white radial falloff to transparent |

## Tips for photo layers

- Cut layers from one consistent reference, using the same light and the same person, so the
  shading agrees.
- Warped sprites should be shot straight on and flattened. Remove the curve of the lid or lip,
  because the code bends them itself.
- To check a layer, drop it in and open
  `gallery.html?theme=realistic&grid&gx=0.5&gy=-0.2`.

## Registering a photo layer

List each PNG you add in `manifest.json`, which is a JSON array of sprite names, e.g. `["iris", "sclera"]`. Only listed sprites are requested; everything else uses the procedural placeholder.
