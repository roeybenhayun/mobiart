# Themes

A theme draws every array position of the `face` scene. It is a plain ES module, with no build step and no dependencies:

```js
export default {
  id: 'cartoon',          // must match the key in index.js and the brain's theme names
  name: 'Cartoon',
  draw(ctx, f) { ... },   // called every animation frame for one phone
};
```

`draw` must paint the **whole** canvas, background included, and must not leave canvas state changed. Use `save` and `restore`. The context is already scaled for device pixels, so draw in CSS pixels `0..f.w × 0..f.h`.

## The frame object `f`

| field | meaning |
|---|---|
| `part` | `top` (hair), `left` / `right` (ears, portrait phones; left = viewer's left), `center` (eyes and brows), `bottom` (mouth; the brain phone) |
| `w`, `h` | canvas size in CSS px. `top`, `center` and `bottom` are landscape (about 19.5:9); `left` and `right` are portrait |
| `t`, `dt` | time and frame delta, in seconds |
| `mood` | `neutral`, `happy`, `sleepy`, `asleep`, `rainy` or `cold`. Unknown moods should look like neutral |
| `gaze` | `{x, y}` in -1..1, already eased. x grows toward the viewer's right, y grows downward. The eyes look there |
| `tracking` | true while a real person is being followed; false during idle wandering |
| `lid` | 0..1 upper-eyelid closure. It already combines blinks, mood (sleepy ≈ 0.5, asleep = 1) and events |
| `mouthOpen` | 0..1 mouth opening driven by events (yawn, wake, hmm, talk). Combine it with the mood's own mouth shape using `max()` |
| `event` | `{name, p}` while an event plays (p = progress 0..1), otherwise null. Names: `yawn`, `wake`, `hmm`, `whoosh`, `talk` |
| `breathe` | 0..1 slow sine, for idle motion |
| `themeAge` | seconds since the theme last changed; can drive an entrance animation |

## Expectations per mood

- **neutral**: calm, slight smile.
- **happy**: big smile showing teeth, smiling eyes, lively hair.
- **sleepy**: half-closed lids, droopy, small "z".
- **asleep**: eyes closed, breathing mouth, "Zzz".
- **rainy**: sad brows and frown, rain or tear.
- **cold**: shivering or chattering, winter accessories (hat, earmuffs), snow.

Ears react a little too: they perk up toward the side the gaze points at, wiggle on `hmm`, and droop when asleep.

## Shared helpers (`util.js`)

`clamp`, `lerp`, `hash` (stable random), `ellipse`, `curveThrough`, `zzz`, `precipitation` (rain and snow), `whooshSweep`. The stage already draws the `whoosh` sweep on top of every theme.

## Preview

Serve `web/` (or run the brain server) and open:

- `gallery.html?theme=<id>` shows the array. Move the mouse to steer the gaze; buttons switch mood and trigger events.
- `gallery.html?theme=<id>&grid&gx=0.5&gy=-0.2` shows all moods with the gaze pinned, which is good for screenshots.
- `phone.html?pos=center&offline&theme=<id>&mood=happy` shows a single phone.

Take a headless screenshot with `tools/shot.sh <url> <out.png> [w] [h]`.
