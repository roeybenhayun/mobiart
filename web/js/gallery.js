// Theme gallery: renders the whole array without a brain.
// gallery.html?scene=casual&theme=neon&mood=rainy[&grid][&gx=0.5&gy=-0.2][&event=yawn] — gx/gy pin the gaze, event replays (handy for screenshots).

import { Animator } from './animator.js';
import { createStage } from './stage.js';
import { buildArray } from './layout.js';
import { THEMES, MOODS } from './themes/index.js';
import { EVENTS } from './animator.js';
import { SCENE_IDS, MOOD_SCENES } from './scenes/index.js';
import { sampleData } from './scenes/sample.js';

const q = new URLSearchParams(location.search);
let scene = q.get('scene') || 'face';
let theme = q.get('theme') || 'cartoon';
let mood = q.get('mood') || 'neutral';
const pinned = q.has('gx') ? { x: +q.get('gx'), y: +(q.get('gy') ?? 0), tracking: true } : null;
const animators = [];
const now = () => performance.now() / 1000;

function mountArray(host, fixedMood) {
  buildArray(host, (part) => {
    const c = document.createElement('canvas');
    const a = new Animator();
    a.fixedMood = fixedMood;
    a.setLook({ scene, theme, mood: fixedMood ?? mood }, 0);
    a.setData(sampleData());
    a.clockOffset = +(q.get('shift') ?? 0); // ms; e.g. &shift=10000 to see the other rotating panel
    if (pinned) a.setGaze(pinned);
    animators.push(a);
    queueMicrotask(() => createStage(c, part, a));
    return c;
  });
}

function apply() {
  for (const a of animators) a.setLook({ scene, theme, mood: a.fixedMood ?? mood }, now());
  for (const b of document.querySelectorAll('#scenes button')) b.classList.toggle('on', b.dataset.v === scene);
  for (const b of document.querySelectorAll('#moods button, #events button')) b.disabled = !MOOD_SCENES.has(scene);
  for (const b of document.querySelectorAll('#themes button')) b.classList.toggle('on', b.dataset.v === theme);
  for (const b of document.querySelectorAll('#moods button')) b.classList.toggle('on', b.dataset.v === mood);
  const u = new URL(location);
  u.searchParams.set('scene', scene);
  u.searchParams.set('theme', theme);
  u.searchParams.set('mood', mood);
  history.replaceState(null, '', u);
}

function buttons(id, values, onClick) {
  const g = document.getElementById(id);
  for (const v of values) {
    const b = document.createElement('button');
    b.textContent = v;
    b.dataset.v = v;
    b.onclick = () => onClick(v);
    g.append(b);
  }
}

buttons('scenes', SCENE_IDS, (v) => { scene = v; apply(); });
buttons('themes', Object.keys(THEMES), (v) => { theme = v; apply(); });
buttons('moods', MOODS, (v) => { mood = v; apply(); });
buttons('events', Object.keys(EVENTS), (v) => animators.forEach((a) => a.event(v, now())));

const grid = q.has('grid');
document.getElementById('single').hidden = grid;
document.getElementById('grid').hidden = !grid;
document.getElementById('gridToggle').onclick = () => {
  const u = new URL(location);
  if (grid) u.searchParams.delete('grid');
  else u.searchParams.set('grid', '');
  location.href = u;
};

if (grid) {
  for (const m of MOODS) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.innerHTML = `<h3>${m}</h3><div class="host"></div>`;
    document.getElementById('grid').append(cell);
    mountArray(cell.querySelector('.host'), m);
  }
} else {
  mountArray(document.getElementById('single'));
}

if (!pinned) {
  addEventListener('pointermove', (e) => {
    const g = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1, tracking: true };
    animators.forEach((a) => a.setGaze(g));
  });
  document.addEventListener('pointerleave', () => animators.forEach((a) => a.setGaze({ x: 0, y: 0, tracking: false })));
}
apply();

// ?event=yawn replays that event every 3 s (for checking event animations in screenshots).
if (q.get('event')) {
  const fire = () => animators.forEach((a) => a.event(q.get('event'), now()));
  fire();
  setInterval(fire, 3000);
}
