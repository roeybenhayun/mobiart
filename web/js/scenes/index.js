// Whole-array scenes. 'face' is drawn by the themes themselves; the dashboards use style kits.
import casual from './casual.js';
import world from './world.js';
import news from './news.js';
import screensaver from './screensaver.js';

export const SCENES = { casual, world, news, screensaver };
export const SCENE_IDS = ['face', 'casual', 'world', 'news', 'screensaver'];
/** Scenes where mood and face events (sounds) mean something; elsewhere the controls are disabled. */
export const MOOD_SCENES = new Set(['face']);
