# Style kits

The face scene is drawn by the themes (`js/themes/`). The **dashboard scenes** (`casual` and `world`, in `js/scenes/`) are written once and draw everything through the current theme's **style kit**. So each kit is what makes a dashboard look Pixel, Neon, Voxel and so on.

A kit is the default export of `js/kits/<themeId>.js`. Start from `makeKit({...})` in `base.js`, which implements every primitive in a neutral vector style. Then pass your palette and font, and override the primitives you want to restyle, keeping the same signatures:

```js
import { makeKit } from './base.js';
const base = makeKit({ colors: {...}, fontFamily: '...', outline: null });
export default { ...base, background(ctx, f) {...}, text(ctx, f, str, x, y, size, opts) {...}, ... };
```

## Primitives

| primitive | contract |
|---|---|
| `colors` | `{ bg, fg, dim, accent, accent2, warm, cold, cloud, night, moon, moonShade }`. Scenes pass these keys as `opts.color`. `bg` must be the dominant backdrop colour, because the ticker fades into it. `background()` may update `colors.bg` when the backdrop changes (for example per mood), and scenes read it after calling `background()` |
| `background(ctx, f)` | Paint the whole canvas with the theme's backdrop. It can animate and can use `f.wall` to make the backdrop continuous across phones |
| `text(ctx, f, str, x, y, size, opts)` | Draw `str` with its vertical **middle** at `y`. `size` is the cap height in px. `opts.align`: `left`, `center` (default) or `right`. `opts.color`: a palette key or CSS colour. `opts.alpha`. `opts.role`: `display` (default; digits and short UPPERCASE labels; **digits must be fixed-width** so clocks don't jitter) or `body` (sentences, mixed case, e.g. the ticker; must stay readable). `opts.key` is a stable id for the field (e.g. `time4`, `odo3`), which a kit can use to animate a change of value. Odometer wheels also pass `opts.cell` (the clipped `{x, y, w, h}` digit window), `opts.roll` (0..1) and `opts.incoming` (true for the digit rolling in; it carries no `key`, so value-change animations ignore it), so drum-style kits can draw the wheel once around the cell |
| `measure(ctx, f, str, size, opts)` | Width in px that `text` would use. **Must agree with `text`**, and must grow in proportion to `size`, because scenes lay out with it and `fit()` measures at size 100 and scales |
| `icon(ctx, f, kind, cx, cy, size, opts)` | Animated icon centred in a `size`×`size` box. Kinds: weather `clear` `clear-night` `cloudy` `fog` `rain` `snow` `storm` `unknown`; sky `sun` `moon` (`opts.phase` 0 = new, 0.5 = full) `sunrise` `sunset`; stats `people` `baby` `smoke` `tree` `orbit` `bolt` |
| `bar(ctx, f, x, y, w, h, frac, opts)` | Horizontal progress bar, `frac` 0..1, `opts.color` |
| `chart(ctx, f, values, x, y, w, h, opts)` | Temperature curve. `values` are already scaled to 0..1. `opts.bars` holds 0..1 columns (rain chance) |
| `odometerRoll` | Optional. Set it to `false` and the world odometer won't roll its wheels; digits just change, so a kit's own `opts.key` change animation plays instead |
| `particle(ctx, f, kind, x, y, size, alpha)` | One ambient particle for the world wall. Kinds: `dot` `puff` `leaf` `spark` `star` |

Everything must leave the ctx state unchanged (wrap in `save`/`restore`), animate only from `f.t` or `f.nowMs`, and stay fast. Each phone draws about 10–40 text calls and a few icons per frame on a ~2019 Android WebView, so cache glyphs and sprites in offscreen canvases.

## Frame fields the scenes use

These are in addition to the face fields in `themes/README.md`:

- `f.scene`: the current scene.
- `f.now` (Date) and `f.nowMs`: the brain-synced clock.
- `f.data`: `{ weather, forecast, ticker, location }`.
- `f.wall`: this phone's slot in the array, `{x, y, w, h, W, H}`, in array units (`layout.js`).
- `f.themeAge`: time since the theme or scene changed, for entrance animations.
- `f.mood`: the stage dims dashboards when sleepy or asleep; kits may add more.

## Preview

- `gallery.html?scene=casual&theme=<id>` and `gallery.html?scene=world&theme=<id>` show a scene with sample data.
- `cartoon.js` is the reference kit; `base.js` holds the defaults.
- Take a screenshot with `tools/shot.sh <url> <out.png> [w] [h]`.
- The casual right and bottom phones rotate panels every 20 s, and world rotates stats every 40 s. Add `&shift=<ms>` to shift the gallery clock (for example `&shift=10000` or `&shift=20000`) to see the other panels, or `&shift=40000` for the next world stat.
