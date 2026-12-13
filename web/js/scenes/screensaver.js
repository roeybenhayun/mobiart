// Screensaver scene: dispatches to the mode chosen in settings (screensaver.mode).
import aquarium from './aquarium.js';

export const SCREENSAVERS = { aquarium };

export default {
  id: 'screensaver',
  draw(ctx, f, kit) {
    (SCREENSAVERS[f.data.screensaver?.mode] ?? aquarium).draw(ctx, f, kit);
  },
};
