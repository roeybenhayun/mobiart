import cartoon from './cartoon.js';
import pixel from './pixel.js';
import neon from './neon.js';
import realistic from './realistic.js';
import voxel from './voxel.js';
import stacker from './stacker.js';

export const THEMES = { cartoon, pixel, neon, realistic, voxel, stacker };
export const PARTS = ['top', 'left', 'center', 'right', 'bottom'];
export const MOODS = ['neutral', 'happy', 'sleepy', 'asleep', 'rainy', 'cold'];

export function themeFor(id) {
  return THEMES[id] ?? cartoon;
}
