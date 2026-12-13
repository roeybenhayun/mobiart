// Cartoon theme: bold ink outlines on warm paper, like the original sketch.
// Reference implementation of the theme interface — see themes/README.md.

import { clamp, ellipse, curveThrough, zzz, precipitation, TAU, hash } from './util.js';

const PAPER = '#fbf3e4';
const INK = '#2b1d14';
const SKIN = '#f4c7a1';
const SKIN_DARK = '#d9976f';
const HAIR = '#3b2a20';
const HAIR_HI = '#6b4a35';
const IRIS = '#3f7cc9';
const MOUTH_IN = '#6b1f24';
const TONGUE = '#e0707a';

function paper(ctx, w, h) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(120,80,40,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------- top: hair

function drawTop(ctx, f) {
  const { w, h, t, mood } = f;
  const lw = Math.min(w, h) * 0.025;
  paper(ctx, w, h);

  const droop = mood === 'sleepy' || mood === 'asleep' ? 0.08 : 0;
  const bounce = mood === 'happy' ? 0.05 * Math.abs(Math.sin(t * 4)) : 0;
  const flutter = f.event?.name === 'whoosh' ? 6 : 1;
  const edge = h * (0.62 + droop - bounce);
  const waves = 7;
  const amp = h * (0.09 + (mood === 'happy' ? 0.03 : 0));
  const sway = f.gaze.x * 0.6 + Math.sin(t * 0.8 * flutter) * 0.15;

  ctx.save();
  ctx.translate(f.gaze.x * w * 0.01, 0);
  ctx.beginPath();
  ctx.moveTo(-w * 0.05, -lw);
  ctx.lineTo(w * 1.05, -lw);
  ctx.lineTo(w * 1.05, edge);
  for (let i = waves; i >= 0; i--) {
    const x = (i / waves) * w * 1.1 - w * 0.05;
    const xm = ((i - 0.5) / waves) * w * 1.1 - w * 0.05;
    if (i > 0) ctx.quadraticCurveTo(xm + Math.sin(sway + i) * w * 0.01, edge + amp * 1.6, x - (w * 1.1) / waves, edge);
  }
  ctx.closePath();
  ctx.fillStyle = HAIR;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // strands
  ctx.strokeStyle = HAIR_HI;
  ctx.lineWidth = lw * 0.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = w * (0.08 + i * 0.105);
    ctx.beginPath();
    ctx.moveTo(x, h * 0.08);
    ctx.quadraticCurveTo(x + w * 0.04 + Math.sin(sway * 2 + i) * w * 0.01, edge * 0.5, x + w * 0.01, edge * 0.85);
    ctx.stroke();
  }
  ctx.restore();

  if (mood === 'cold') beanie(ctx, w, h, lw, t);
  if (mood === 'rainy') {
    cloud(ctx, w * 0.78 + Math.sin(t * 0.3) * w * 0.05, h * 0.2, h * 0.16, lw);
    precipitation(ctx, w, h, t, { kind: 'rain', count: 30, scale: h / 300 });
  }
  if (mood === 'cold') precipitation(ctx, w, h, t, { kind: 'snow', count: 25, color: '#ffffff', scale: h / 300 });
  if (mood === 'happy') sparkles(ctx, w, h, t);
  if (mood === 'sleepy' || mood === 'asleep') zzz(ctx, w * 0.82, h * 0.85, h * 0.14, t, INK);
}

function beanie(ctx, w, h, lw, t) {
  const bh = h * 0.42;
  ctx.save();
  ctx.fillStyle = '#d94c4c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(w * 0.05, bh);
  ctx.quadraticCurveTo(w * 0.5, -h * 0.35, w * 0.95, bh);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(w * 0.03, bh - h * 0.06, w * 0.94, h * 0.14);
  ctx.strokeRect(w * 0.03, bh - h * 0.06, w * 0.94, h * 0.14);
  ctx.lineWidth = lw * 0.5;
  for (let x = w * 0.06; x < w * 0.95; x += w * 0.03) {
    ctx.beginPath();
    ctx.moveTo(x, bh - h * 0.05);
    ctx.lineTo(x, bh + h * 0.07);
    ctx.stroke();
  }
  ctx.fillStyle = '#f2f2f2';
  ellipse(ctx, w * 0.5 + Math.sin(t * 3) * w * 0.01, h * 0.03, h * 0.1, h * 0.1);
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

function cloud(ctx, x, y, r, lw) {
  ctx.save();
  ctx.fillStyle = '#e7ecf3';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  ctx.arc(x - r, y + r * 0.2, r * 0.7, 0, TAU);
  ctx.arc(x, y - r * 0.2, r, 0, TAU);
  ctx.arc(x + r, y + r * 0.2, r * 0.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function sparkles(ctx, w, h, t) {
  ctx.save();
  ctx.fillStyle = '#f5b82e';
  for (let i = 0; i < 5; i++) {
    const p = (t * 0.5 + hash(i)) % 1;
    const s = h * 0.05 * Math.sin(Math.PI * p);
    const x = w * (0.1 + hash(i + 10) * 0.8);
    const y = h * (0.75 + hash(i + 20) * 0.2);
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const r = k % 2 ? s * 0.35 : s;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- left/right: ears

function drawEar(ctx, f, side) {
  // side: -1 for the viewer's left phone, +1 for the right phone. The ear's opening faces the face.
  const { w, h, t, mood } = f;
  const lw = Math.min(w, h) * 0.035;
  paper(ctx, w, h);

  const perk = 1 + 0.07 * clamp(side * f.gaze.x, 0, 1);
  const wiggle = f.event?.name === 'hmm' ? Math.sin(f.event.p * Math.PI * 8) * 0.08 : mood === 'happy' ? Math.sin(t * 5) * 0.03 : 0;
  const droop = mood === 'asleep' ? 0.18 : mood === 'sleepy' ? 0.08 : 0;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(-side, 1); // draw a "right-facing opening" ear, mirrored for the right phone
  ctx.rotate(-droop + wiggle);
  ctx.scale(perk, perk);

  const ew = w * 0.62;
  const eh = h * 0.62;
  // outer ear
  ctx.beginPath();
  ctx.moveTo(ew * 0.35, -eh * 0.42);
  ctx.bezierCurveTo(-ew * 0.2, -eh * 0.62, -ew * 0.62, -eh * 0.35, -ew * 0.55, -eh * 0.02);
  ctx.bezierCurveTo(-ew * 0.5, eh * 0.25, -ew * 0.2, eh * 0.3, -ew * 0.2, eh * 0.45);
  ctx.bezierCurveTo(-ew * 0.2, eh * 0.62, ew * 0.2, eh * 0.62, ew * 0.25, eh * 0.4);
  ctx.lineTo(ew * 0.38, -eh * 0.1);
  ctx.closePath();
  ctx.fillStyle = mood === 'cold' ? '#f2a3a0' : SKIN;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // helix fold
  ctx.beginPath();
  ctx.moveTo(ew * 0.2, -eh * 0.3);
  ctx.bezierCurveTo(-ew * 0.15, -eh * 0.42, -ew * 0.42, -eh * 0.2, -ew * 0.35, eh * 0.05);
  ctx.bezierCurveTo(-ew * 0.3, eh * 0.2, -ew * 0.1, eh * 0.2, -ew * 0.05, eh * 0.32);
  ctx.lineWidth = lw * 0.7;
  ctx.lineCap = 'round';
  ctx.stroke();

  // concha shadow
  ellipse(ctx, ew * 0.08, eh * 0.02, ew * 0.18, eh * 0.16, 0.3);
  ctx.fillStyle = SKIN_DARK;
  ctx.fill();
  ctx.restore();

  if (mood === 'cold') earmuff(ctx, w, h, side, lw, t);
  if (mood === 'rainy') precipitation(ctx, w, h, t, { kind: 'rain', count: 18, scale: w / 300 });
  if (mood === 'asleep') zzz(ctx, w * 0.5, h * 0.2, w * 0.14, t + side, INK);
}

function earmuff(ctx, w, h, side, lw, t) {
  ctx.save();
  ctx.strokeStyle = '#7a5bd6';
  ctx.lineWidth = w * 0.08;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - side * w * 0.05, h * 0.45);
  ctx.quadraticCurveTo(w * 0.5 + side * w * 0.3, h * 0.1, w * 0.5 + side * w * 0.55, -h * 0.05);
  ctx.stroke();
  const r = w * 0.27;
  ctx.fillStyle = '#b89cff';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + t * 0.2;
    ellipse(ctx, w * 0.5 + Math.cos(a) * r * 0.75, h * 0.5 + Math.sin(a) * r * 0.75, r * 0.35, r * 0.35);
    ctx.fill();
  }
  ellipse(ctx, w * 0.5, h * 0.5, r * 0.85, r * 0.85);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- center: eyes + brows

function drawEyes(ctx, f) {
  const { w, h, t, mood } = f;
  const lw = Math.min(w, h) * 0.03;
  paper(ctx, w, h);

  const shiver = mood === 'cold' ? Math.sin(t * 40) * w * 0.003 : 0;
  const rx = Math.min(w * 0.17, h * 0.3);
  const ry = h * 0.3;
  const cy = h * 0.58;
  for (const [i, cx] of [w * 0.29, w * 0.71].entries()) {
    const side = i === 0 ? -1 : 1;
    eye(ctx, f, cx + shiver, cy, rx, ry, lw, side);
    brow(ctx, f, cx + shiver, cy - ry - h * 0.1, rx, lw, side);
  }
  if (mood === 'rainy') tear(ctx, w * 0.29 + rx * 0.5, cy + ry, ry, t);
}

function eye(ctx, f, cx, cy, rx, ry, lw, side) {
  const { gaze, lid, mood } = f;
  ctx.save();
  ellipse(ctx, cx, cy, rx, ry);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.save();
  ctx.clip();

  // iris + pupil follow gaze; slight convergence for depth
  const ir = ry * 0.52;
  const ix = cx + gaze.x * (rx - ir * 0.8) * 0.9 - side * rx * 0.04;
  const iy = cy + gaze.y * (ry - ir * 0.8) * 0.8;
  ellipse(ctx, ix, iy, ir, ir);
  ctx.fillStyle = IRIS;
  ctx.fill();
  const pupil = ir * (mood === 'happy' ? 0.62 : 0.5);
  ellipse(ctx, ix, iy, pupil, pupil);
  ctx.fillStyle = '#111';
  ctx.fill();
  ellipse(ctx, ix - ir * 0.35, iy - ir * 0.35, ir * 0.22, ir * 0.22);
  ctx.fillStyle = '#fff';
  ctx.fill();

  // happy: cheeks push the lower lid up
  if (mood === 'happy') {
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 1.2, cy + ry * 1.2);
    ctx.lineTo(cx - rx * 1.2, cy + ry * 0.75);
    ctx.quadraticCurveTo(cx, cy + ry * 0.1, cx + rx * 1.2, cy + ry * 0.75);
    ctx.lineTo(cx + rx * 1.2, cy + ry * 1.2);
    ctx.fill();
  }

  // upper lid comes down with `lid`
  const lidY = cy - ry + 2 * ry * lid;
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 1.2, cy - ry * 1.2);
  ctx.lineTo(cx + rx * 1.2, cy - ry * 1.2);
  ctx.lineTo(cx + rx * 1.2, lidY);
  ctx.quadraticCurveTo(cx, lidY + ry * 0.25 * (1 - lid), cx - rx * 1.2, lidY);
  ctx.fill();
  ctx.restore();

  ellipse(ctx, cx, cy, rx, ry);
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // lid line + lashes (the sketch's zigzag)
  ctx.lineCap = 'round';
  if (lid > 0.05) {
    ctx.beginPath();
    const half = Math.sqrt(Math.max(0, 1 - ((lidY - cy) / ry) ** 2)) * rx;
    ctx.moveTo(cx - half, lidY);
    ctx.quadraticCurveTo(cx, lidY + ry * 0.25 * (1 - lid) + (lid > 0.95 ? ry * 0.15 : 0), cx + half, lidY);
    ctx.lineWidth = lw * 1.2;
    ctx.stroke();
  }
  ctx.lineWidth = lw * 0.6;
  const top = Math.min(lidY, cy) - (lid > 0.95 ? -ry * 0.1 : ry * 0.02);
  for (let k = -2; k <= 2; k++) {
    const a = -Math.PI / 2 + k * 0.32;
    const x0 = cx + Math.cos(a) * rx;
    const y0 = lid > 0.5 ? lidY + ry * 0.05 : cy + Math.sin(a) * ry;
    ctx.beginPath();
    ctx.moveTo(x0, lid > 0.5 ? y0 : Math.min(y0, top + Math.abs(k) * ry * 0.08));
    ctx.lineTo(x0 + Math.cos(a) * rx * 0.18, (lid > 0.5 ? y0 + ry * 0.2 : y0 - ry * 0.18));
    ctx.stroke();
  }
  ctx.restore();
}

function brow(ctx, f, cx, cy, rx, lw, side) {
  const { mood, h } = f;
  // inner end is toward the nose (side * -1 direction)
  let innerLift = 0;
  let lift = 0;
  if (mood === 'happy') lift = h * 0.04;
  if (mood === 'rainy') innerLift = h * 0.08;
  if (mood === 'cold') innerLift = -h * 0.04;
  if (mood === 'sleepy' || mood === 'asleep') lift = -h * 0.04;
  if (f.event?.name === 'wake' || f.event?.name === 'hmm') lift += h * 0.06 * Math.sin(Math.PI * f.event.p);
  lift += -f.gaze.y * h * 0.02;

  const inner = cx - side * rx * 0.9;
  const outer = cx + side * rx * 0.9;
  ctx.save();
  ctx.strokeStyle = HAIR;
  ctx.lineWidth = lw * 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(inner, cy - lift - innerLift);
  curveThrough(ctx, inner, cy - lift - innerLift, cx, cy - lift - h * 0.06, outer, cy - lift + h * 0.02);
  ctx.stroke();
  ctx.restore();
}

function tear(ctx, x, y, ry, t) {
  const p = (t * 0.4) % 1;
  ctx.save();
  ctx.globalAlpha = 1 - p;
  ctx.fillStyle = '#6fb3f2';
  const ty = y + p * ry * 1.2;
  const r = ry * 0.09;
  ctx.beginPath();
  ctx.moveTo(x, ty - r * 2);
  ctx.quadraticCurveTo(x + r * 1.2, ty, x, ty + r);
  ctx.quadraticCurveTo(x - r * 1.2, ty, x, ty - r * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- bottom: mouth

const SMILE = { neutral: 0.35, happy: 1, sleepy: 0.1, asleep: 0.05, rainy: -0.7, cold: -0.15 };
const BASE_OPEN = { neutral: 0.08, happy: 0.38, sleepy: 0, asleep: 0.05, rainy: 0, cold: 0.12 };

function drawMouth(ctx, f) {
  const { w, h, t, mood } = f;
  const lw = Math.min(w, h) * 0.035;
  paper(ctx, w, h);

  const smile = SMILE[mood] ?? 0.3;
  let open = BASE_OPEN[mood] ?? 0.05;
  if (mood === 'cold') open = Math.sin(t * 28) > 0 ? 0.14 : 0.04; // chattering
  if (mood === 'asleep') open = 0.04 + f.breathe * 0.08;
  open = Math.max(open, f.mouthOpen);

  const cx = w / 2;
  const cy = h * 0.48;
  const half = w * (0.33 - open * 0.08 + Math.max(0, smile) * 0.03);
  const cornerY = cy - smile * h * 0.16;
  const topY = cy - open * h * 0.12 + smile * h * 0.02;
  const botY = cy + open * h * 0.42 + smile * h * 0.1;

  const path = () => {
    ctx.beginPath();
    ctx.moveTo(cx - half, cornerY);
    curveThrough(ctx, cx - half, cornerY, cx, topY, cx + half, cornerY);
    curveThrough(ctx, cx + half, cornerY, cx, botY, cx - half, cornerY);
    ctx.closePath();
  };

  if (open > 0.02) {
    path();
    ctx.fillStyle = MOUTH_IN;
    ctx.fill();
    ctx.save();
    path();
    ctx.clip();
    // tongue
    ellipse(ctx, cx, botY, half * 0.45, (botY - topY) * 0.45);
    ctx.fillStyle = TONGUE;
    ctx.fill();
    // upper teeth like the sketch: a white band with dividers
    const th = Math.min((botY - topY) * 0.45, h * 0.12);
    ctx.fillStyle = '#fffdf6';
    ctx.beginPath();
    ctx.moveTo(cx - half, cornerY - h);
    ctx.lineTo(cx + half, cornerY - h);
    ctx.lineTo(cx + half, cornerY + th * 0.3);
    curveThrough(ctx, cx + half, cornerY + th * 0.3, cx, topY + th, cx - half, cornerY + th * 0.3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,30,0.5)';
    ctx.lineWidth = lw * 0.35;
    for (let k = -4; k <= 4; k++) {
      const x = cx + (k / 5) * half;
      const yTop = topY + (cornerY - topY) * (k / 5) ** 2;
      ctx.beginPath();
      ctx.moveTo(x, yTop - h * 0.02);
      ctx.lineTo(x, yTop + th * (1 - (k / 5) ** 2 * 0.5));
      ctx.stroke();
    }
    ctx.restore();
  }

  path();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // dimples at the corners
  ctx.lineCap = 'round';
  ctx.lineWidth = lw * 0.7;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + s * half, cornerY, h * 0.05, s < 0 ? Math.PI * 0.6 : -Math.PI * 0.6 + Math.PI, s < 0 ? Math.PI * 1.4 : Math.PI * 0.4 + Math.PI);
    ctx.stroke();
  }

  if (mood === 'asleep') zzz(ctx, cx + half + w * 0.04, cornerY - h * 0.05, h * 0.12, t, INK);
}

export default {
  id: 'cartoon',
  name: 'Cartoon',
  draw(ctx, f) {
    if (f.part === 'top') drawTop(ctx, f);
    else if (f.part === 'left') drawEar(ctx, f, -1);
    else if (f.part === 'right') drawEar(ctx, f, 1);
    else if (f.part === 'center') drawEyes(ctx, f);
    else if (f.part === 'bottom') drawMouth(ctx, f);
  },
};
