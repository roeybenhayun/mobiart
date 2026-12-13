// Neon theme: glowing line-art tubes on pure black (OLED friendly, made for dark rooms).
// Glow = the same Path2D stroked a few times, wide/faint to thin/bright, composited with 'lighter'.
// No shadowBlur, so it stays cheap on old phones. See themes/README.md for the frame contract.

import { clamp, lerp, hash, curveThrough, TAU } from './util.js';

const PINK = '#ff2d95';
const CYAN = '#18e4ff';
const YELLOW = '#ffe11f';
const VIOLET = '#a24dff';
const ORANGE = '#ff6a1c';
const ICE = '#a8f0ff';
const WHITE = '#ffffff';

const SEED = { top: 1, left: 2, center: 3, right: 4, bottom: 5 };

// ---------------------------------------------------------------- glow primitives

/** Stroke a path as a lit neon tube: soft halo, inner glow, coloured tube, hot white core. */
function tube(ctx, p, color, lw, b = 1) {
  if (b <= 0.02) return;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.06 * b;
  ctx.lineWidth = lw * 7;
  ctx.stroke(p);
  ctx.globalAlpha = 0.14 * b;
  ctx.lineWidth = lw * 3.6;
  ctx.stroke(p);
  ctx.globalAlpha = 0.95 * b;
  ctx.lineWidth = lw * 1.3;
  ctx.stroke(p);
  ctx.strokeStyle = WHITE;
  ctx.globalAlpha = 0.6 * b;
  ctx.lineWidth = lw * 0.4;
  ctx.stroke(p);
}

/** An unlit glass tube: barely visible, like a neon sign that is switched off. */
function ghost(ctx, p, lw, a = 1) {
  ctx.strokeStyle = '#8a8aa0';
  ctx.globalAlpha = 0.09 * a;
  ctx.lineWidth = lw * 1.2;
  ctx.stroke(p);
}

/** A glowing filled dot (pupils, snow, pom-poms). */
function dot(ctx, x, y, r, color, b = 1) {
  if (b <= 0.02) return;
  ctx.fillStyle = color;
  const layers = [[2.6, 0.07], [1.6, 0.18], [1, 0.95]];
  for (const [k, a] of layers) {
    ctx.globalAlpha = a * b;
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = WHITE;
  ctx.globalAlpha = 0.7 * b;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.4, 0, TAU);
  ctx.fill();
}

/**
 * Brightness of a tube at time t: a constant mains buzz, a rare stutter, and a power-on
 * flicker when the theme was just switched in. `calm` (asleep) keeps only a soft buzz.
 */
function flick(f, seed, calm = false) {
  const t = f.t;
  const n = hash(Math.floor(t * 24) + seed * 977);
  let b = 0.93 + 0.07 * n;
  if (!calm) {
    const win = Math.floor(t / 3.1 + seed * 0.37);
    if (hash(win * 13.7 + seed) > 0.82) {
      const lt = t - (win - seed * 0.37) * 3.1;
      if (lt < 0.4 && n > 0.45) b *= 0.3;
    }
  }
  const age = f.themeAge ?? 10;
  if (age >= 0 && age < 1.1) {
    const on = hash(Math.floor(age * 16) + seed * 31) < age * 1.2;
    b *= on ? 1 : 0.08;
  }
  return b;
}

/** Overall brightness for a mood: dimmer and breathing at night. */
function moodGlow(f) {
  if (f.mood === 'asleep') return 0.55 + 0.3 * f.breathe;
  if (f.mood === 'sleepy') return 0.8 + 0.08 * f.breathe;
  return 1;
}

/** Neon "Z" letters drifting up from (x, y). */
function neonZzz(ctx, x, y, size, t, color, b, count = 3) {
  for (let i = 0; i < count; i++) {
    const p = (t * 0.3 + i / count) % 1;
    const s = size * (0.55 + p * 0.8);
    const zx = x + p * size * 1.8 + Math.sin(p * 6 + i) * size * 0.2;
    const zy = y - p * size * 4.2;
    const z = new Path2D();
    z.moveTo(zx - s / 2, zy - s / 2);
    z.lineTo(zx + s / 2, zy - s / 2);
    z.lineTo(zx - s / 2, zy + s / 2);
    z.lineTo(zx + s / 2, zy + s / 2);
    tube(ctx, z, color, Math.max(1.2, s * 0.09), b * Math.sin(Math.PI * p));
  }
}

function rain(ctx, w, h, t, count, scale, b) {
  const p = new Path2D();
  for (let i = 0; i < count; i++) {
    const speed = 0.9 + hash(i) * 0.6;
    const y = ((hash(i + 99) + t * speed) % 1) * (h + 40) - 20;
    const x = hash(i + 7) * w - y * 0.15;
    p.moveTo(x, y);
    p.lineTo(x - 3 * scale, y + 14 * scale);
  }
  tube(ctx, p, CYAN, 1.3 * scale, b);
}

function snow(ctx, w, h, t, count, scale, b) {
  const halo = new Path2D();
  const core = new Path2D();
  for (let i = 0; i < count; i++) {
    const y = ((hash(i + 99) + t * (0.15 + hash(i) * 0.15)) % 1) * (h + 40) - 20;
    const x = hash(i + 7) * w + Math.sin(t * 1.5 + i) * 10 * scale;
    const r = (1.5 + hash(i + 3) * 2) * scale;
    halo.moveTo(x + r * 2.4, y);
    halo.arc(x, y, r * 2.4, 0, TAU);
    core.moveTo(x + r, y);
    core.arc(x, y, r, 0, TAU);
  }
  ctx.fillStyle = ICE;
  ctx.globalAlpha = 0.15 * b;
  ctx.fill(halo);
  ctx.fillStyle = WHITE;
  ctx.globalAlpha = 0.85 * b;
  ctx.fill(core);
}

/** Black out a region so tubes drawn behind it disappear (hats, earmuffs). */
function blackout(ctx, p) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fill(p);
  ctx.globalCompositeOperation = 'lighter';
}

// ---------------------------------------------------------------- top: hair

const HAIR_COLORS = [VIOLET, PINK, CYAN, VIOLET, PINK];

function drawTop(ctx, f) {
  const { w, h, t, mood } = f;
  const lw = Math.max(1.5, h * 0.018);
  const glow = moodGlow(f);
  const calm = mood === 'asleep';
  const night = mood === 'sleepy' || mood === 'asleep';

  if (mood === 'asleep') stars(ctx, w, h, t, glow);
  if (mood === 'asleep' || mood === 'sleepy') moon(ctx, w * 0.12, h * 0.26, h * 0.13, lw, flick(f, 41, true) * (mood === 'asleep' ? 0.9 : 0.6));

  const speed = { happy: 2.2, sleepy: 0.35, asleep: 0.22, cold: 1.2 }[mood] ?? 0.8;
  const whoosh = f.event?.name === 'whoosh' ? Math.sin(Math.PI * f.event.p) : 0;
  const ampK = (mood === 'happy' ? 1.35 : night ? 0.7 : 1) * (1 + whoosh * 1.5);
  const droop = night ? h * 0.07 : 0;
  const bounce = mood === 'happy' ? -h * 0.03 * Math.abs(Math.sin(t * 4)) : 0;
  const sway = f.gaze.x * 0.8;
  const ph = t * speed;
  const N = HAIR_COLORS.length;
  const steps = 40;

  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const base = h * (0.12 + 0.11 * i) + droop * k + bounce * k;
    const amp = h * (0.025 + 0.03 * k) * ampK;
    const freq = 1.6 + i * 0.35;
    const p = new Path2D();
    for (let s = 0; s <= steps; s++) {
      const u = -0.05 + (s / steps) * 1.1;
      const frame = h * 0.2 * k * (2 * u - 1) ** 2; // sides fall lower, framing the face
      const y = base + frame + amp * Math.sin(u * freq * TAU + ph * (1 + i * 0.15) + i * 0.9 + sway) + f.gaze.x * h * 0.03 * (u - 0.5);
      const x = u * w + f.gaze.x * w * 0.01;
      if (s === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    tube(ctx, p, HAIR_COLORS[i], lw, glow * flick(f, 10 + i, calm));
  }

  // fringe: a line of curls along the hairline
  const fr = new Path2D();
  const R = h * 0.055 * (mood === 'happy' ? 1.2 : 1) * (1 + whoosh * 0.5);
  const cs = 120;
  const fb = h * 0.74 + droop + bounce;
  for (let s = 0; s <= cs; s++) {
    const u = -0.05 + (s / cs) * 1.1;
    const th = u * 13 * TAU + ph * 1.5 + sway * 2;
    const x = u * w + R * 1.1 * Math.cos(th) + f.gaze.x * w * 0.01;
    const y = fb + h * 0.22 * (2 * u - 1) ** 2 - h * 0.12 + R * Math.sin(th);
    if (s === 0) fr.moveTo(x, y);
    else fr.lineTo(x, y);
  }
  tube(ctx, fr, PINK, lw, glow * flick(f, 17, calm));

  if (mood === 'cold') beanie(ctx, f, lw);
  if (mood === 'rainy') {
    cloud(ctx, w * 0.78 + Math.sin(t * 0.3) * w * 0.05, h * 0.22, h * 0.14, lw, flick(f, 21));
    rain(ctx, w, h, t, 26, h / 300, 1);
  }
  if (mood === 'cold') snow(ctx, w, h, t, 24, h / 300, 1);
  if (mood === 'happy') sparkles(ctx, w, h, t, lw);
  if (night) neonZzz(ctx, w * 0.84, h * 0.78, h * 0.12, t, VIOLET, glow + 0.2, mood === 'sleepy' ? 1 : 3);
}


function stars(ctx, w, h, t, glow) {
  ctx.fillStyle = WHITE;
  for (let i = 0; i < 18; i++) {
    const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + hash(i + 5)) + i * 2.1);
    ctx.globalAlpha = 0.15 + 0.45 * tw * glow;
    ctx.beginPath();
    ctx.arc(hash(i + 40) * w, hash(i + 60) * h * 0.95, 0.6 + hash(i + 80) * 1.2, 0, TAU);
    ctx.fill();
  }
}

/** Crescent moon: outer arc of one circle, inner arc of a shifted circle. */
function moon(ctx, x, y, r, lw, b) {
  const dx = r * 0.55;
  const dy = -r * 0.3;
  const d = Math.hypot(dx, dy);
  const ux = dx / d;
  const uy = dy / d;
  const half = Math.sqrt(r * r - (d / 2) ** 2);
  const mx = x + dx / 2;
  const my = y + dy / 2;
  const p1 = [mx - uy * half, my + ux * half];
  const p2 = [mx + uy * half, my - ux * half];
  const a = (px, py, cx, cy) => Math.atan2(py - cy, px - cx);
  const p = new Path2D();
  p.arc(x, y, r, a(p1[0], p1[1], x, y), a(p2[0], p2[1], x, y), false);
  p.arc(x + dx, y + dy, r, a(p2[0], p2[1], x + dx, y + dy), a(p1[0], p1[1], x + dx, y + dy), true);
  p.closePath();
  tube(ctx, p, YELLOW, lw * 0.9, b);
}

function beanie(ctx, f, lw) {
  const { w, h, t } = f;
  const bh = h * 0.5;
  const dome = new Path2D();
  dome.moveTo(w * 0.06, bh);
  dome.quadraticCurveTo(w * 0.5, -h * 0.22, w * 0.94, bh);
  dome.closePath();
  const band = new Path2D();
  band.roundRect(w * 0.04, bh - h * 0.05, w * 0.92, h * 0.16, h * 0.05);
  const pomR = h * 0.075;
  const px = w * 0.5 + Math.sin(t * 3) * w * 0.01;
  const pom = new Path2D();
  pom.arc(px, h * 0.11, pomR, 0, TAU);
  const all = new Path2D();
  all.addPath(dome);
  all.addPath(band);
  blackout(ctx, all);
  blackout(ctx, pom);
  const b = flick(f, 31);
  tube(ctx, dome, CYAN, lw, b);
  tube(ctx, band, ICE, lw, b);
  const ribs = new Path2D();
  for (let x = w * 0.08; x < w * 0.94; x += w * 0.035) {
    ribs.moveTo(x, bh - h * 0.02);
    ribs.lineTo(x, bh + h * 0.08);
  }
  tube(ctx, ribs, CYAN, lw * 0.4, b * 0.6);
  tube(ctx, pom, YELLOW, lw, flick(f, 33));
}

function cloud(ctx, x, y, r, lw, b) {
  const p = new Path2D();
  p.moveTo(x - r * 1.6, y + r * 0.9);
  p.arc(x - r, y + r * 0.2, r * 0.7, Math.PI * 0.62, Math.PI * 1.7);
  p.arc(x, y - r * 0.2, r, Math.PI * 1.12, Math.PI * 1.9);
  p.arc(x + r, y + r * 0.2, r * 0.7, Math.PI * 1.3, Math.PI * 2.38);
  p.closePath();
  blackout(ctx, p);
  tube(ctx, p, ICE, lw * 0.9, b);
}

function sparkles(ctx, w, h, t, lw) {
  for (let i = 0; i < 5; i++) {
    const p = (t * 0.5 + hash(i)) % 1;
    const s = h * 0.06 * Math.sin(Math.PI * p);
    const x = w * (0.1 + hash(i + 10) * 0.8);
    const y = h * (0.08 + hash(i + 20) * 0.25);
    const st = new Path2D();
    st.moveTo(x - s, y);
    st.lineTo(x + s, y);
    st.moveTo(x, y - s);
    st.lineTo(x, y + s);
    tube(ctx, st, YELLOW, lw * 0.6, Math.sin(Math.PI * p));
  }
}

// ---------------------------------------------------------------- left/right: ears

function drawEar(ctx, f, side) {
  const { w, h, t, mood } = f;
  const lw = Math.max(1.5, w * 0.022);
  const glow = moodGlow(f);
  const calm = mood === 'asleep';
  const seed = side < 0 ? 50 : 60;

  const perk = 1 + 0.08 * clamp(side * f.gaze.x, 0, 1);
  const lift = -h * 0.03 * clamp(side * f.gaze.x, 0, 1);
  const wiggle = f.event?.name === 'hmm' ? Math.sin(f.event.p * Math.PI * 8) * 0.09 : mood === 'happy' ? Math.sin(t * 5) * 0.035 : 0;
  const droop = mood === 'asleep' ? 0.2 : mood === 'sleepy' ? 0.09 : 0;
  const shiver = mood === 'cold' ? Math.sin(t * 40) * w * 0.006 : 0;

  ctx.save();
  ctx.translate(w / 2 + shiver, h / 2 + lift + (mood === 'asleep' ? h * 0.04 : 0));
  ctx.scale(-side, 1);
  ctx.rotate(-droop + wiggle);
  ctx.scale(perk, perk);

  const ew = w * 0.62;
  const eh = h * 0.62;
  const outer = new Path2D();
  outer.moveTo(ew * 0.35, -eh * 0.42);
  outer.bezierCurveTo(-ew * 0.2, -eh * 0.62, -ew * 0.62, -eh * 0.35, -ew * 0.55, -eh * 0.02);
  outer.bezierCurveTo(-ew * 0.5, eh * 0.25, -ew * 0.2, eh * 0.3, -ew * 0.2, eh * 0.45);
  outer.bezierCurveTo(-ew * 0.2, eh * 0.62, ew * 0.2, eh * 0.62, ew * 0.25, eh * 0.4);
  outer.lineTo(ew * 0.38, -eh * 0.1);
  outer.closePath();

  const helix = new Path2D();
  helix.moveTo(ew * 0.2, -eh * 0.3);
  helix.bezierCurveTo(-ew * 0.15, -eh * 0.42, -ew * 0.42, -eh * 0.2, -ew * 0.35, eh * 0.05);
  helix.bezierCurveTo(-ew * 0.3, eh * 0.2, -ew * 0.1, eh * 0.2, -ew * 0.05, eh * 0.32);

  const concha = new Path2D();
  concha.ellipse(ew * 0.08, eh * 0.02, ew * 0.14, eh * 0.12, 0.3, Math.PI * 0.6, Math.PI * 1.9);

  tube(ctx, outer, CYAN, lw, glow * flick(f, seed, calm));
  tube(ctx, helix, VIOLET, lw * 0.8, glow * flick(f, seed + 1, calm));
  tube(ctx, concha, PINK, lw * 0.7, glow * flick(f, seed + 2, calm));

  // swinging hoop earring
  const swing = Math.sin(t * 2.2 + side) * 0.15 + wiggle * 3 - f.gaze.x * side * 0.1;
  const hr = ew * 0.11;
  const hx = -ew * 0.02 + Math.sin(swing) * hr;
  const hy = eh * 0.56 + Math.cos(swing) * hr;
  const hoop = new Path2D();
  hoop.arc(hx, hy, hr, 0, TAU);
  tube(ctx, hoop, YELLOW, lw * 0.6, glow * flick(f, seed + 3, calm) * 0.9);
  ctx.restore();

  if (mood === 'cold') earmuff(ctx, f, side, lw);
  if (mood === 'rainy') rain(ctx, w, h, t, 16, w / 300, 1);
  if (mood === 'cold') snow(ctx, w, h, t, 14, w / 300, 1);
  if (mood === 'asleep') neonZzz(ctx, w * 0.45, h * 0.2, w * 0.12, t + side, VIOLET, glow + 0.2);
}

function earmuff(ctx, f, side, lw) {
  const { w, h, t } = f;
  const r = w * 0.24;
  const mx = w * 0.5;
  const my = h * 0.5;
  // headband arcs up and over toward the top phone
  const band = new Path2D();
  band.moveTo(mx, my - r);
  band.bezierCurveTo(mx, h * 0.2, mx + side * w * 0.15, h * 0.06, mx + side * w * 0.55, -h * 0.02);
  const muff = new Path2D();
  muff.arc(mx, my, r, 0, TAU);
  const inner = new Path2D();
  inner.arc(mx, my, r * 0.62, 0, TAU);
  const fluff = new Path2D();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + t * 0.15;
    const fx = mx + Math.cos(a) * r * 0.81;
    const fy = my + Math.sin(a) * r * 0.81;
    fluff.moveTo(fx + r * 0.05, fy);
    fluff.arc(fx, fy, r * 0.05, 0, TAU);
  }
  blackout(ctx, muff);
  const b = flick(f, 70 + side);
  tube(ctx, band, VIOLET, lw * 1.3, b);
  tube(ctx, muff, PINK, lw * 1.2, b);
  tube(ctx, inner, PINK, lw * 0.7, b * 0.7);
  ctx.fillStyle = ICE;
  ctx.globalAlpha = 0.8 * b;
  ctx.fill(fluff);
}

// ---------------------------------------------------------------- center: eyes + brows

function drawEyes(ctx, f) {
  const { w, h, t, mood } = f;
  const lw = Math.max(1.5, h * 0.022);
  const glow = moodGlow(f);
  const shiver = mood === 'cold' ? Math.sin(t * 40) * w * 0.003 : 0;
  const rx = Math.min(w * 0.17, h * 0.34);
  const ry = h * 0.27;
  const cy = h * 0.6;
  for (const [i, cx] of [w * 0.29, w * 0.71].entries()) {
    const side = i === 0 ? -1 : 1;
    eye(ctx, f, cx + shiver, cy, rx, ry, lw, side, glow);
    brow(ctx, f, cx + shiver, cy - ry - h * 0.12, rx, lw, side, glow);
  }
  if (mood === 'rainy') tear(ctx, w * 0.29 + rx * 0.45, cy + ry * 0.7, ry, t, lw);
  if (mood === 'cold') snow(ctx, w, h, t, 18, h / 300, 0.8);
}

function eye(ctx, f, cx, cy, rx, ry, lw, side, glow) {
  const { gaze, mood } = f;
  const lid = clamp(f.lid, 0, 1);
  const calm = mood === 'asleep';
  const seed = side < 0 ? 80 : 90;
  const happy = mood === 'happy';

  const xL = cx - rx;
  const xR = cx + rx;
  const lowY = happy ? cy - ry * 0.1 : cy + ry;
  const openY = cy - ry * 1.05;
  const upY = lerp(openY, lowY - ry * 0.04, lid);

  const lower = new Path2D();
  lower.moveTo(xL, cy);
  curveThrough(lower, xL, cy, cx, lowY, xR, cy);

  const upper = new Path2D();
  upper.moveTo(xL, cy);
  curveThrough(upper, xL, cy, cx, upY, xR, cy);

  // the unlit tube where the open upper lid would be
  if (lid > 0.08) {
    const g = new Path2D();
    g.moveTo(xL, cy);
    curveThrough(g, xL, cy, cx, openY, xR, cy);
    ghost(ctx, g, lw, 1);
  }

  const b = glow * flick(f, seed, calm);
  if (lid < 0.94) {
    const opening = new Path2D();
    opening.moveTo(xL, cy);
    curveThrough(opening, xL, cy, cx, upY, xR, cy);
    curveThrough(opening, xR, cy, cx, lowY, xL, cy);
    opening.closePath();

    const ir = ry * 0.56;
    const ix = cx + gaze.x * (rx - ir * 0.9) - side * rx * 0.04;
    const iy = cy + gaze.y * ry * 0.45 + (happy ? -ry * 0.25 : 0);
    ctx.save();
    ctx.clip(opening);
    const iris = new Path2D();
    iris.arc(ix, iy, ir, 0, TAU);
    tube(ctx, iris, PINK, lw * 0.9, b * flick(f, seed + 3, calm));
    const rays = new Path2D();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.2;
      rays.moveTo(ix + Math.cos(a) * ir * 0.55, iy + Math.sin(a) * ir * 0.55);
      rays.lineTo(ix + Math.cos(a) * ir * 0.78, iy + Math.sin(a) * ir * 0.78);
    }
    tube(ctx, rays, PINK, lw * 0.35, b * 0.5);
    dot(ctx, ix, iy, ir * (happy ? 0.36 : 0.3), PINK, b);
    dot(ctx, ix - ir * 0.38, iy - ir * 0.38, ir * 0.08, WHITE, b);
    ctx.restore();

    tube(ctx, upper, CYAN, lw, b);
    tube(ctx, lower, CYAN, lw, b * (happy ? 1 : 0.85));
  } else {
    // closed: one soft curve with lashes hanging down
    const closed = new Path2D();
    const cY = lerp(cy, lowY, 0.55);
    closed.moveTo(xL, cy);
    curveThrough(closed, xL, cy, cx, cY, xR, cy);
    tube(ctx, closed, CYAN, lw, b);
    const lashes = new Path2D();
    for (let k = -1; k <= 1; k++) {
      const u = 0.5 + k * 0.28;
      const x = lerp(xL, xR, u);
      const y = cy + (cY - cy) * (1 - (2 * u - 1) ** 2) * 1.0;
      lashes.moveTo(x, y + ry * 0.06);
      lashes.lineTo(x + k * rx * 0.08, y + ry * 0.26);
    }
    tube(ctx, lashes, CYAN, lw * 0.6, b * 0.8);
  }

  // outer-corner lashes when awake
  if (lid < 0.94) {
    const outer = side < 0 ? xL : xR;
    const lash = new Path2D();
    const y0 = lerp(cy, upY, 0.15);
    lash.moveTo(outer + side * rx * 0.02, y0);
    lash.lineTo(outer + side * rx * 0.2, y0 - ry * 0.22);
    lash.moveTo(outer - side * rx * 0.12, lerp(cy, upY, 0.45));
    lash.lineTo(outer + side * rx * 0.02, lerp(cy, upY, 0.45) - ry * 0.3);
    tube(ctx, lash, CYAN, lw * 0.6, b * 0.8);
  }
}

function brow(ctx, f, cx, cy, rx, lw, side, glow) {
  const { mood, h } = f;
  let innerLift = 0;
  let lift = 0;
  if (mood === 'happy') lift = h * 0.04;
  if (mood === 'rainy') innerLift = h * 0.08;
  if (mood === 'cold') innerLift = -h * 0.04;
  if (mood === 'sleepy' || mood === 'asleep') lift = -h * 0.05;
  if (f.event?.name === 'wake' || f.event?.name === 'hmm') lift += h * 0.06 * Math.sin(Math.PI * f.event.p);
  lift += -f.gaze.y * h * 0.02;

  const inner = cx - side * rx * 0.9;
  const outer = cx + side * rx * 0.95;
  const p = new Path2D();
  p.moveTo(inner, cy - lift - innerLift);
  curveThrough(p, inner, cy - lift - innerLift, cx, cy - lift - h * 0.06, outer, cy - lift + h * 0.02);
  tube(ctx, p, YELLOW, lw * 1.2, glow * flick(f, side < 0 ? 85 : 95, mood === 'asleep'));
}

function tear(ctx, x, y, ry, t, lw) {
  const p = (t * 0.4) % 1;
  const ty = y + p * ry * 1.3;
  const r = ry * 0.1;
  const d = new Path2D();
  d.moveTo(x, ty - r * 2);
  d.quadraticCurveTo(x + r * 1.3, ty, x, ty + r);
  d.quadraticCurveTo(x - r * 1.3, ty, x, ty - r * 2);
  tube(ctx, d, ICE, lw * 0.7, 1 - p);
}

// ---------------------------------------------------------------- bottom: mouth

const SMILE = { neutral: 0.35, happy: 1, sleepy: 0.1, asleep: 0.05, rainy: -0.7, cold: -0.15 };
const BASE_OPEN = { neutral: 0.06, happy: 0.38, sleepy: 0, asleep: 0.05, rainy: 0, cold: 0.12 };

function drawMouth(ctx, f) {
  const { w, h, t, mood } = f;
  const lw = Math.max(1.5, h * 0.024);
  const glow = moodGlow(f);
  const calm = mood === 'asleep';

  const smile = SMILE[mood] ?? 0.35;
  let open = BASE_OPEN[mood] ?? 0.06;
  if (mood === 'cold') open = Math.sin(t * 28) > 0 ? 0.22 : 0.12;
  if (mood === 'asleep') open = 0.04 + f.breathe * 0.1;
  open = Math.max(open, f.mouthOpen);
  const shiver = mood === 'cold' ? Math.sin(t * 40) * w * 0.003 : 0;

  const cx = w / 2 + shiver;
  const cy = h * 0.48;
  const b = glow * flick(f, 100, calm);

  if (mood === 'asleep' && f.mouthOpen < 0.05) {
    // breathing "o"
    const r = h * (0.07 + 0.05 * f.breathe);
    const o = new Path2D();
    o.ellipse(cx, cy + h * 0.04, r * 1.25, r, 0, 0, TAU);
    tube(ctx, o, PINK, lw, b);
    neonZzz(ctx, cx + w * 0.1, cy - h * 0.08, h * 0.12, t, VIOLET, glow + 0.2);
    return;
  }

  const half = w * (0.3 - open * 0.08 + Math.max(0, smile) * 0.03);
  const cornerY = cy - smile * h * 0.16;
  const topY = cy - open * h * 0.12 + smile * h * 0.02;
  const botY = cy + open * h * 0.42 + smile * h * 0.1;

  const mouth = new Path2D();
  mouth.moveTo(cx - half, cornerY);
  curveThrough(mouth, cx - half, cornerY, cx, topY, cx + half, cornerY);
  curveThrough(mouth, cx + half, cornerY, cx, botY, cx - half, cornerY);
  mouth.closePath();

  if (open > 0.1) {
    ctx.save();
    ctx.clip(mouth);
    const th = Math.min((botY - topY) * 0.4, h * 0.11);
    // tongue
    const tg = new Path2D();
    tg.moveTo(cx - half * 0.42, botY + h * 0.01);
    curveThrough(tg, cx - half * 0.42, botY + h * 0.01, cx, botY - (botY - topY) * 0.32, cx + half * 0.42, botY + h * 0.01);
    tube(ctx, tg, ORANGE, lw * 0.8, b * 0.8);
    // upper teeth: a white edge with dividers
    if (smile > 0.2 || f.mouthOpen > 0.3) {
      const teeth = new Path2D();
      teeth.moveTo(cx - half, cornerY + th * 0.3);
      curveThrough(teeth, cx - half, cornerY + th * 0.3, cx, topY + th, cx + half, cornerY + th * 0.3);
      for (let k = -3; k <= 3; k++) {
        const u = k / 4;
        const x = cx + u * half;
        const yTop = topY + (cornerY - topY) * u * u;
        teeth.moveTo(x, yTop);
        teeth.lineTo(x, yTop + th * (1 - u * u * 0.45));
      }
      tube(ctx, teeth, WHITE, lw * 0.5, b * 0.75);
    }
    ctx.restore();
  }

  tube(ctx, mouth, PINK, lw, b);

  if (mood === 'cold') {
    // chattering zigzag teeth
    const z = new Path2D();
    const n = 9;
    for (let k = 0; k <= n; k++) {
      const x = cx - half * 0.7 + (k / n) * half * 1.4;
      const y = lerp(topY, botY, 0.5) + (k % 2 ? -1 : 1) * (botY - topY) * 0.18;
      if (k === 0) z.moveTo(x, y);
      else z.lineTo(x, y);
    }
    tube(ctx, z, ICE, lw * 0.5, b * 0.8);
    snow(ctx, w, h, t, 18, h / 300, 0.8);
  }

  // dimples
  const dim = new Path2D();
  for (const s of [-1, 1]) {
    const x = cx + s * half;
    const a0 = s < 0 ? Math.PI * 0.65 : -Math.PI * 0.35;
    dim.moveTo(x + Math.cos(a0) * h * 0.06, cornerY + Math.sin(a0) * h * 0.06);
    dim.arc(x, cornerY, h * 0.06, a0, a0 + Math.PI * 0.7);
  }
  tube(ctx, dim, PINK, lw * 0.6, b * 0.6);

  if (mood === 'rainy') rain(ctx, w, h, t, 22, h / 300, 0.8);
  if (mood === 'sleepy') neonZzz(ctx, cx + half + w * 0.03, cornerY - h * 0.05, h * 0.1, t, VIOLET, glow, 1);
}

export default {
  id: 'neon',
  name: 'Neon',
  draw(ctx, f) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, f.w, f.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (f.part === 'top') drawTop(ctx, f);
    else if (f.part === 'left') drawEar(ctx, f, -1);
    else if (f.part === 'right') drawEar(ctx, f, 1);
    else if (f.part === 'center') drawEyes(ctx, f);
    else if (f.part === 'bottom') drawMouth(ctx, f);
    ctx.restore();
  },
};
