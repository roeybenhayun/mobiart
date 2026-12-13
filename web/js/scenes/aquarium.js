// Aquarium screensaver: one tank spanning the whole array. Everything is laid out in wall units
// and animated from the brain-synced clock, so fish swim from phone to phone across the gaps.
// When someone is being tracked, a small school of fish gathers toward them.

import { ARRAY } from '../layout.js';

const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const mod = (a, n) => ((a % n) + n) % n;

// Everything is placed relative to the real slots (mm, see layout.js), so the sand stays on the mouth
// and the ledges on the ears whatever the holder's measurements.
const S = ARRAY.slots;
export const SAND_Y = S.bottom.y + S.bottom.h * 0.9; // the bottom phone holds the sea floor
export const LEDGE_Y = S.left.y + S.left.h - 6; // the ears' bottoms are rocky ledges
const mouthX = (f) => S.bottom.x + f * S.bottom.w;
const leftX = (f) => S.left.x + f * S.left.w;
const rightX = (f) => S.right.x + f * S.right.w;

function local(f) {
  const k = f.w / f.wall.w;
  return { k, X: (x) => (x - f.wall.x) * k, Y: (y) => (y - f.wall.y) * k };
}

function water(ctx, f, kit) {
  const { Y } = local(f);
  const c = kit.colors;
  const g = ctx.createLinearGradient(0, Y(0), 0, Y(f.wall.H));
  g.addColorStop(0, c.accent2);
  g.addColorStop(0.55, c.night);
  g.addColorStop(1, c.night);
  ctx.save();
  ctx.globalAlpha *= 0.75;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, f.w, f.h);
  ctx.restore();
}

function lightRays(ctx, f) {
  const { X, Y } = local(f);
  const T = f.nowMs / 1000;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const span = ARRAY.width + 115;
    const x0 = mod(hash(i) * span + T * (2 + hash(i + 1) * 3), span) - 60;
    const spread = 18 + hash(i + 2) * 24;
    const alpha = 0.05 + 0.04 * Math.sin(T * 0.5 + i * 1.7);
    const g = ctx.createLinearGradient(0, Y(0), 0, Y(300));
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(X(x0), Y(0));
    ctx.lineTo(X(x0 + spread), Y(0));
    ctx.lineTo(X(x0 + spread * 2.2 + 50), Y(300));
    ctx.lineTo(X(x0 + 50), Y(300));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function surface(ctx, f, kit) {
  const { X, Y, k } = local(f);
  if (Y(14) < 0) return;
  const T = f.nowMs / 1000;
  ctx.save();
  ctx.strokeStyle = kit.colors.cloud;
  ctx.globalAlpha *= 0.5;
  ctx.lineWidth = Math.max(1, k * 1.2);
  ctx.beginPath();
  for (let x = f.wall.x - 4; x <= f.wall.x + f.wall.w + 4; x += 3) {
    const y = 8 + Math.sin(x * 0.06 + T * 1.6) * 2 + Math.sin(x * 0.021 - T) * 2;
    if (x === f.wall.x - 4) ctx.moveTo(X(x), Y(y));
    else ctx.lineTo(X(x), Y(y));
  }
  ctx.stroke();
  ctx.restore();
}

function seaFloor(ctx, f, kit) {
  const { X, Y, k } = local(f);
  const T = f.nowMs / 1000;
  const c = kit.colors;
  // sand along the bottom phone
  if (Y(SAND_Y) < f.h) {
    ctx.save();
    ctx.fillStyle = c.warm;
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.moveTo(0, f.h);
    for (let x = f.wall.x; x <= f.wall.x + f.wall.w + 4; x += 4) ctx.lineTo(X(x), Y(SAND_Y + Math.sin(x * 0.05) * 3));
    ctx.lineTo(f.w, f.h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    kit.creature(ctx, f, 'rock', X(mouthX(0.18)), Y(SAND_Y + 6), 26 * k);
    kit.creature(ctx, f, 'starfish', X(mouthX(0.8)), Y(SAND_Y + 10), 12 * k, { phase: 0.3 });
    // a crab pacing the sand
    const cx = mouthX(0.08 + 0.82 * (0.5 + 0.5 * Math.sin(T * 0.12)));
    kit.creature(ctx, f, 'crab', X(cx), Y(SAND_Y + 4), 16 * k, { phase: 1 });
  }
  // rocky ledges at the bottom of the ear phones
  for (const [x, w] of [[leftX(0.22), 50], [leftX(0.78), 30], [rightX(0.22), 40], [rightX(0.72), 34]]) {
    if (Y(LEDGE_Y) < f.h && X(x) > -w * k && X(x) < f.w + w * k) kit.creature(ctx, f, 'rock', X(x), Y(LEDGE_Y + 6), w * k);
  }
  // seaweed rooted on the sand and the ledges
  const weeds = [[mouthX(0.05), SAND_Y, 60], [mouthX(0.12), SAND_Y, 42], [mouthX(0.51), SAND_Y, 70], [mouthX(0.95), SAND_Y, 52],
    [leftX(0.17), LEDGE_Y, 110], [leftX(0.42), LEDGE_Y, 80], [leftX(0.69), LEDGE_Y, 95],
    [rightX(0.33), LEDGE_Y, 120], [rightX(0.59), LEDGE_Y, 85], [rightX(0.86), LEDGE_Y, 100]];
  for (const [i, [x, y, h]] of weeds.entries()) {
    if (X(x) < -40 || X(x) > f.w + 40 || Y(y - h) > f.h || Y(y) < 0) continue;
    kit.creature(ctx, f, 'seaweed', X(x), Y(y), h * k, { phase: i * 1.3 });
  }
}

function bubbles(ctx, f, kit) {
  const { X, Y, k } = local(f);
  const T = f.nowMs / 1000;
  const vents = [[mouthX(0.18), SAND_Y], [leftX(0.33), LEDGE_Y], [rightX(0.61), LEDGE_Y]];
  for (const [v, [vx, vy]] of vents.entries()) {
    for (let i = 0; i < 9; i++) {
      const speed = 18 + hash(v * 31 + i) * 10;
      const y = vy - mod(T * speed + hash(v * 7 + i) * vy, vy);
      const x = vx + Math.sin(T * 2 + i) * 4;
      const lx = X(x);
      const ly = Y(y);
      if (lx < -10 || lx > f.w + 10 || ly < -10 || ly > f.h + 10) continue;
      kit.creature(ctx, f, 'bubble', lx, ly, (2 + hash(i + v) * 3) * k);
    }
  }
}

function jellies(ctx, f, kit) {
  const { X, Y, k } = local(f);
  const T = f.nowMs / 1000;
  for (let i = 0; i < 3; i++) {
    const y = ARRAY.height - 17 - mod(T * (3 + i) + i * 110, ARRAY.height);
    const x = ARRAY.width * (0.15 + i * 0.35) + Math.sin(T * 0.2 + i) * 30;
    const size = (26 + i * 6) * k;
    if (X(x) < -size || X(x) > f.w + size || Y(y) < -size * 2 || Y(y) > f.h + size) continue;
    kit.creature(ctx, f, 'jelly', X(x), Y(y), size, { phase: i * 2 });
  }
}

function fish(ctx, f, kit) {
  const { X, Y, k } = local(f);
  const T = f.nowMs / 1000;
  const c = kit.colors;
  const palette = [c.accent, c.warm, c.cold, c.fg, c.accent];
  const span = f.wall.W + 140;
  for (let i = 0; i < 14; i++) {
    const dir = hash(i + 40) < 0.5 ? -1 : 1;
    const speed = 10 + hash(i + 1) * 22;
    const size = 10 + hash(i + 2) * 16;
    const lane = 30 + hash(i + 3) * (ARRAY.height - 100);
    let x = mod(T * speed + hash(i + 4) * span, span) - 70;
    if (dir < 0) x = f.wall.W - x;
    const y = lane + Math.sin(T * 0.7 + i) * 8;
    if (X(x) < -size * k * 2 || X(x) > f.w + size * k * 2 || Y(y) < -size * k || Y(y) > f.h + size * k) continue;
    kit.creature(ctx, f, 'fish', X(x), Y(y), size * k, { dir, color: palette[i % palette.length], variant: i % 3, phase: i });
  }

  // a big, slow visitor every couple of minutes
  const cycle = 150;
  const p = mod(T, cycle) / 60;
  if (p < 1) {
    const x = -90 + p * (f.wall.W + 180);
    kit.creature(ctx, f, 'fish', X(x), Y(150), 80 * k, { dir: 1, color: c.dim, variant: 2, phase: 3 });
  }

  // a school that gathers toward a tracked person, otherwise wanders
  const target = f.tracking
    ? { x: f.wall.W / 2 + f.gaze.x * f.wall.W * 0.45, y: 180 + f.gaze.y * 90 }
    : { x: f.wall.W / 2 + Math.sin(T * 0.07) * 170, y: 170 + Math.sin(T * 0.11) * 80 };
  for (let i = 0; i < 9; i++) {
    const a = T * (0.9 + hash(i) * 0.4) + i * 0.7;
    const x = target.x + Math.cos(a) * (18 + hash(i + 9) * 22);
    const y = target.y + Math.sin(a * 1.3) * (10 + hash(i + 19) * 14);
    const dir = -Math.sin(a) >= 0 ? 1 : -1;
    if (X(x) < -20 || X(x) > f.w + 20 || Y(y) < -20 || Y(y) > f.h + 20) continue;
    kit.creature(ctx, f, 'fish', X(x), Y(y), 9 * k, { dir, color: c.warm, variant: 2, phase: i });
  }
}

export default {
  id: 'aquarium',
  draw(ctx, f, kit) {
    kit.background(ctx, f);
    water(ctx, f, kit);
    lightRays(ctx, f);
    surface(ctx, f, kit);
    jellies(ctx, f, kit);
    seaFloor(ctx, f, kit);
    fish(ctx, f, kit);
    bubbles(ctx, f, kit);
  },
};
