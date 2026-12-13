// Style kits: one per theme, used by the dashboard scenes (casual, world). Contract: kits/README.md.
import { makeKit } from './base.js';
import cartoon from './cartoon.js';
import pixel from './pixel.js';
import neon from './neon.js';
import realistic from './realistic.js';
import voxel from './voxel.js';
import stacker from './stacker.js';

// Icon kinds every themed kit draws itself. Newer kinds fall back to the base kit's vector icon,
// drawn in the theme's palette, until a kit restyles them (a kit can list extra kinds it handles in
// `iconKinds`).
const THEMED_ICONS = new Set([
  'clear', 'clear-night', 'cloudy', 'fog', 'rain', 'snow', 'storm', 'unknown',
  'sun', 'moon', 'sunrise', 'sunset', 'people', 'baby', 'smoke', 'tree', 'orbit', 'bolt',
]);

function withIconFallback(kit) {
  const handled = new Set([...THEMED_ICONS, ...(kit.iconKinds ?? [])]);
  const base = makeKit({ colors: kit.colors });
  return {
    ...kit,
    icon(ctx, f, kind, cx, cy, size, opts) {
      return handled.has(kind) ? kit.icon.call(kit, ctx, f, kind, cx, cy, size, opts) : base.icon(ctx, f, kind, cx, cy, size, opts);
    },
  };
}

const RAW = { cartoon, pixel, neon, realistic, voxel, stacker };
// cartoon is built from makeKit, so it already draws every base icon in its own ink style.
export const KITS = Object.fromEntries(
  Object.entries(RAW).map(([id, k]) => [id, id === 'cartoon' ? k : withIconFallback(k)]),
);

export function kitFor(themeId) {
  return KITS[themeId] ?? KITS.cartoon;
}
