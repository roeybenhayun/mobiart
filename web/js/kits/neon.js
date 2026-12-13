// Neon style kit: glowing tube lettering and line-art on pure black, matching the Neon face theme.
// Display glyphs are a single-stroke tube font (SVG path data on a 100-unit cap height), lit the
// same way as the face: one path stroked wide/faint → thin/bright, composited with 'lighter'.
// Every glyph, body string and particle is rendered once into an offscreen sprite per size and
// colour; frames just blit sprites (no shadowBlur anywhere).

import { makeKit } from './base.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const strHash = (s) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003;
  return h;
};

const PINK = '#ff2d95';
const CYAN = '#18e4ff';
const YELLOW = '#ffe11f';
const VIOLET = '#a24dff';
const ORANGE = '#ff6a1c';
const ICE = '#a8f0ff';
const GREEN = '#3dff8a';
const WHITE = '#ffffff';

const base = makeKit({
  colors: {
    bg: '#000000', fg: CYAN, dim: '#7a45c8', accent: PINK, accent2: VIOLET,
    warm: YELLOW, cold: ICE, cloud: ICE, night: '#14002b',
    moon: '#fff6c8', moonShade: 'rgba(120,100,180,0.25)',
  },
  fontFamily: "'Trebuchet MS', 'Segoe UI', Roboto, 'Noto Sans', sans-serif",
});
const colors = base.colors;
const col = (c) => (c && colors[c]) || c || colors.fg;

// ================================================================= tube font

// [advance, svg path]; units: cap height 100, y down, baseline at 100.
const G = {
  0: [60, 'M30 0C11 0 3 20 3 50C3 80 11 100 30 100C49 100 57 80 57 50C57 20 49 0 30 0Z'],
  1: [60, 'M16 22L36 0V100'],
  2: [60, 'M5 22C5 8 16 0 30 0C46 0 56 10 56 25C56 42 44 52 31 64L4 100H57'],
  3: [60, 'M5 12C12 3 21 0 31 0C46 0 55 10 55 24C55 38 45 47 27 47C47 47 57 58 57 73C57 90 46 100 30 100C18 100 8 95 3 86'],
  4: [60, 'M44 100V0L3 68H58'],
  5: [60, 'M53 0H12L7 45C14 40 21 38 30 38C47 38 57 50 57 68C57 88 46 100 29 100C17 100 8 95 3 87'],
  6: [60, 'M52 9C46 3 39 0 31 0C12 0 3 20 3 52C3 84 13 100 31 100C47 100 57 88 57 70C57 52 47 41 31 41C17 41 7 50 3 62'],
  7: [60, 'M3 0H57L22 100M16 52H46'],
  8: [60, 'M30 46C16 46 7 38 7 23C7 9 17 0 30 0C43 0 53 9 53 23C53 38 44 46 30 46C14 46 3 57 3 73C3 89 15 100 30 100C45 100 57 89 57 73C57 57 46 46 30 46Z'],
  9: [60, 'M8 91C14 97 21 100 29 100C48 100 57 80 57 48C57 16 47 0 29 0C13 0 3 12 3 30C3 48 13 59 29 59C43 59 53 50 57 38'],
  A: [62, 'M2 100L31 0L60 100M13 64H49'],
  B: [58, 'M4 100V0H32C45 0 52 9 52 24C52 39 44 47 30 47H4M30 47C46 47 55 57 55 73C55 90 46 100 31 100H4'],
  C: [58, 'M56 16C50 6 41 0 31 0C13 0 2 20 2 50C2 80 13 100 31 100C41 100 50 94 56 84'],
  D: [60, 'M4 0V100H24C45 100 57 82 57 50C57 18 45 0 24 0Z'],
  E: [50, 'M47 0H4V100H47M4 48H38'],
  F: [48, 'M47 0H4V100M4 48H38'],
  G: [60, 'M56 14C50 5 41 0 31 0C13 0 2 20 2 50C2 80 13 100 31 100C47 100 57 88 57 70V56H34'],
  H: [58, 'M4 0V100M54 0V100M4 50H54'],
  I: [20, 'M10 0V100'],
  J: [46, 'M42 0V70C42 89 33 100 21 100C11 100 4 94 2 84'],
  K: [56, 'M4 0V100M52 0L4 60M20 42L54 100'],
  L: [46, 'M4 0V100H44'],
  M: [72, 'M4 100V0L36 70L68 0V100'],
  N: [60, 'M4 100V0L56 100V0'],
  O: [64, 'M32 0C12 0 2 20 2 50C2 80 12 100 32 100C52 100 62 80 62 50C62 20 52 0 32 0Z'],
  P: [54, 'M4 100V0H30C45 0 52 10 52 26C52 42 45 52 30 52H4'],
  Q: [64, 'M32 0C12 0 2 20 2 50C2 80 12 100 32 100C52 100 62 80 62 50C62 20 52 0 32 0ZM38 74L62 104'],
  R: [56, 'M4 100V0H30C45 0 52 10 52 26C52 42 45 52 30 52H4M28 52L54 100'],
  S: [54, 'M50 14C45 5 37 0 27 0C13 0 4 9 4 23C4 54 52 42 52 74C52 90 42 100 27 100C15 100 6 94 2 85'],
  T: [56, 'M0 0H56M28 0V100'],
  U: [58, 'M4 0V68C4 88 14 100 29 100C44 100 54 88 54 68V0'],
  V: [60, 'M2 0L30 100L58 0'],
  W: [82, 'M2 0L20 100L41 30L62 100L80 0'],
  X: [58, 'M3 0L55 100M55 0L3 100'],
  Y: [58, 'M3 0L29 50L55 0M29 50V100'],
  Z: [54, 'M4 0H50L4 100H50'],
  ':': [24, 'M8 28a4 4 0 1 0 8 0a4 4 0 1 0-8 0M8 74a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],
  '/': [40, 'M36 0L4 100'],
  '.': [20, 'M6 95a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],
  ',': [20, 'M12 92L6 108'],
  '%': [64, 'M54 2L10 98M5 20a11 15 0 1 0 22 0a11 15 0 1 0-22 0M37 80a11 15 0 1 0 22 0a11 15 0 1 0-22 0'],
  '°': [32, 'M5 14a11 11 0 1 0 22 0a11 11 0 1 0-22 0'],
  '+': [50, 'M25 28V76M3 52H47'],
  '-': [40, 'M5 52H35'],
  '~': [52, 'M3 58C10 40 20 40 26 50C32 60 42 60 49 42'],
  '?': [48, 'M4 22C4 8 13 0 25 0C38 0 46 9 46 22C46 36 26 42 26 62V70M22 95a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],
  '!': [20, 'M10 0V68M6 95a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],
  "'": [18, 'M9 0V26'],
  '↑': [40, 'M20 100V4M4 22L20 4L36 22'],
  '↓': [40, 'M20 0V96M4 78L20 96L36 78'],
  '(': [30, 'M24 -4C8 20 8 80 24 104'],
  ')': [30, 'M6 -4C22 20 22 80 6 104'],
  ' ': [34, ''],
};
const TRACK = 20; // units between glyphs
const paths = {};
const glyphOf = (ch) => {
  const u = G[ch] ? ch : G[ch.toUpperCase()] ? ch.toUpperCase() : '?';
  if (!paths[u]) paths[u] = new Path2D(G[u][1]);
  return u;
};
const advance = (ch) => G[glyphOf(ch)][0] + TRACK;

// ================================================================= sprites

const dprNow = () => Math.min(3, window.devicePixelRatio || 1);
const sprites = new Map();
function cached(key, make) {
  let c = sprites.get(key);
  if (!c) {
    if (sprites.size > 600) sprites.clear();
    c = make();
    sprites.set(key, c);
  }
  return c;
}
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Tube layers (width multiplier, alpha, white core?) for a stroke width lw in px. */
function layers(lw, rich = false) {
  if (rich && lw >= 3) return [[7, 0.022, 0], [5.2, 0.035, 0], [3.6, 0.06, 0], [2.3, 0.14, 0], [1.15, 0.95, 0], [0.4, 0.62, 1]];
  if (lw < 1.6) return [[2.4, 0.2, 0], [1.15, 1, 0], [0.45, 0.55, 1]];
  return [[4.6, 0.07, 0], [2.4, 0.17, 0], [1.15, 0.95, 0], [0.4, 0.62, 1]];
}

/** Stroke `p` as a lit tube on ctx (already in path units, `unit` px per path unit). */
function tubeStroke(g, p, color, lwPx, unit, b = 1, rich = false) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [k, a, core] of layers(lwPx, rich)) {
    g.strokeStyle = core ? WHITE : color;
    g.globalAlpha = a * b;
    g.lineWidth = (lwPx * k) / unit;
    g.stroke(p);
  }
  g.globalAlpha = 1;
}

const glyphLw = (size) => Math.max(1.2, size * 0.075);

/** Sprite of one lit glyph; returns {c, pad, px}. ghost = an unlit glass tube. */
function glyphSprite(u, size, color, ghost = false) {
  const px = dprNow();
  const q = Math.round(size * 4) / 4;
  return cached(`g|${u}|${q}|${color}|${px}|${ghost ? 1 : 0}`, () => {
    const lw = glyphLw(q);
    const pad = lw * 3.6 + 2;
    const k = q / 100;
    const c = canvas((G[u][0] * k + pad * 2) * px, (q * 1.12 + pad * 2) * px);
    const g = c.getContext('2d');
    g.scale(px, px);
    g.translate(pad, pad);
    g.scale(k, k);
    if (ghost) {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = '#9a9ab8';
      g.globalAlpha = 0.16;
      g.lineWidth = (lw * 1.2) / k;
      g.stroke(paths[u]);
    } else {
      g.globalCompositeOperation = 'lighter';
      tubeStroke(g, paths[u], color, lw, k, 1, true);
    }
    return { c, pad, px };
  });
}

/** Neon flicker for one tube: mains buzz, rare stutter, power-on after a theme switch. */
function flick(f, seed, strength = 1) {
  const t = f.t;
  const n = hash(Math.floor(t * 24) + seed * 977);
  let b = 1 - 0.07 * n * strength;
  if (f.mood !== 'asleep') {
    const win = Math.floor(t / 4.3 + hash(seed) * 3);
    if (hash(win * 13.7 + seed) > 0.93) {
      const lt = t / 4.3 + hash(seed) * 3 - win;
      if (lt < 0.07 && n > 0.4) b *= 0.35;
    }
  }
  const age = f.themeAge ?? 10;
  if (age >= 0 && age < 1.1) b *= hash(Math.floor(age * 16) + seed * 31) < age * 1.2 ? 1 : 0.06;
  return b;
}

function moodGlow(f) {
  if (f.mood === 'asleep') return 0.8 + 0.15 * Math.sin(f.t * 1.3);
  return 1;
}

// ================================================================= body text

const BODY_FAMILY = "'Trebuchet MS', 'Segoe UI', Roboto, 'Noto Sans', sans-serif";
const bodyFont = (size) => `400 ${size / 0.7}px ${BODY_FAMILY}`;

function bodySprite(ctx, str, size, color) {
  const px = dprNow();
  const q = Math.round(size * 4) / 4;
  return cached(`b|${str}|${q}|${color}|${px}`, () => {
    ctx.save();
    ctx.font = bodyFont(q);
    const w = ctx.measureText(str).width;
    ctx.restore();
    const pad = q * 0.5;
    if ((w + pad * 2) * px > 8000) return null; // too long to cache: draw live
    const c = canvas((w + pad * 2) * px, (q * 2.4) * px);
    const g = c.getContext('2d');
    g.scale(px, px);
    drawBody(g, str, pad, q * 1.2, q, color);
    return { c, pad, px, h: q * 2.4 };
  });
}

function drawBody(g, str, x, y, size, color) {
  g.font = bodyFont(size);
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = color;
  g.globalAlpha = 0.08;
  g.lineWidth = size * 0.45;
  g.strokeText(str, x, y);
  g.globalAlpha = 0.2;
  g.lineWidth = size * 0.2;
  g.strokeText(str, x, y);
  g.globalAlpha = 1;
  g.fillStyle = color;
  g.fillText(str, x, y);
  g.globalAlpha = 0.3;
  g.fillStyle = WHITE;
  g.fillText(str, x, y);
  g.globalAlpha = 1;
}

// ================================================================= icons

/** Draw a Path2D as a tube directly on the main ctx (icons; already in 'lighter'). */
function tube(ctx, p, color, lw, b = 1) {
  if (b <= 0.02) return;
  tubeStroke(ctx, p, color, lw, 1, b);
}

function dotSprite(color, r) {
  const px = dprNow();
  const q = Math.max(1, Math.round(r * 2) / 2);
  return cached(`d|${color}|${q}|${px}`, () => {
    const R = q * 4;
    const c = canvas(R * 2 * px, R * 2 * px);
    const g = c.getContext('2d');
    g.scale(px, px);
    const gr = g.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, WHITE);
    gr.addColorStop(0.18, color);
    gr.addColorStop(0.3, hexA(color, 0.45));
    gr.addColorStop(0.55, hexA(color, 0.12));
    gr.addColorStop(1, hexA(color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, R * 2, R * 2);
    return { c, R };
  });
}
function glowDot(ctx, x, y, r, color, a = 1) {
  if (a <= 0.01) return;
  const s = dotSprite(color, r);
  const k = r / Math.max(1, Math.round(r * 2) / 2);
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(s.c, x - s.R * k, y - s.R * k, s.R * 2 * k, s.R * 2 * k);
  ctx.globalAlpha = 1;
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function cloudPath(cx, cy, s) {
  const p = new Path2D();
  const b = cy + s * 0.2;
  p.moveTo(cx - s * 0.3, b);
  p.arc(cx - s * 0.28, cy + s * 0.04, s * 0.16, Math.PI * 0.5, Math.PI * 1.45);
  p.arc(cx - s * 0.04, cy - s * 0.08, s * 0.23, Math.PI * 1.1, Math.PI * 1.9);
  p.arc(cx + s * 0.24, cy + s * 0.04, s * 0.16, Math.PI * 1.5, Math.PI * 0.5);
  p.closePath();
  return p;
}

function circle(p, x, y, r) {
  p.moveTo(x + r, y);
  p.arc(x, y, r, 0, TAU);
}

function sun(ctx, f, cx, cy, s, b) {
  const lw = s * 0.035;
  const disc = new Path2D();
  circle(disc, cx, cy, s * 0.2);
  tube(ctx, disc, YELLOW, lw, b);
  const rays = new Path2D();
  const rot = f.t * 0.3;
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * TAU;
    const r0 = s * 0.29;
    const r1 = s * (0.4 + 0.035 * Math.sin(f.t * 3 + i * 1.7));
    rays.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    rays.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
  }
  tube(ctx, rays, ORANGE, lw * 0.8, b * flick(f, 51));
}

function moonShape(ctx, f, cx, cy, r, phase, b, lw) {
  const ring = new Path2D();
  circle(ring, cx, cy, r);
  ctx.strokeStyle = '#8a8ab0';
  ctx.globalAlpha = 0.14 * b;
  ctx.lineWidth = lw;
  ctx.stroke(ring);
  ctx.globalAlpha = 1;
  const k = Math.cos(phase * TAU); // 1 new, -1 full
  if (k > 0.97) return;
  const waning = phase > 0.5;
  const lit = new Path2D();
  const m = new DOMMatrix().translate(cx, cy).scale(waning ? -1 : 1, 1);
  const shape = new Path2D();
  shape.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  shape.ellipse(0, 0, Math.max(0.01, Math.abs(k) * r), r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
  shape.closePath();
  lit.addPath(shape, m);
  ctx.fillStyle = YELLOW;
  ctx.globalAlpha = 0.1 * b;
  ctx.fill(lit);
  ctx.globalAlpha = 1;
  tube(ctx, lit, '#fff2a0', lw, b);
}

function bolt(cx, cy, h) {
  const p = new Path2D();
  p.moveTo(cx + h * 0.12, cy - h * 0.5);
  p.lineTo(cx - h * 0.16, cy + h * 0.04);
  p.lineTo(cx + h * 0.06, cy + h * 0.04);
  p.lineTo(cx - h * 0.1, cy + h * 0.5);
  return p;
}

function person(p, x, y, h) {
  circle(p, x, y - h * 0.66, h * 0.17);
  p.moveTo(x - h * 0.3, y);
  p.lineTo(x - h * 0.3, y - h * 0.18);
  p.quadraticCurveTo(x - h * 0.3, y - h * 0.42, x, y - h * 0.42);
  p.quadraticCurveTo(x + h * 0.3, y - h * 0.42, x + h * 0.3, y - h * 0.18);
  p.lineTo(x + h * 0.3, y);
}

const ICONS = {
  clear: (ctx, f, cx, cy, s, o, b) => sun(ctx, f, cx, cy, s, b),
  sun: (ctx, f, cx, cy, s, o, b) => sun(ctx, f, cx, cy, s, b),
  'clear-night': (ctx, f, cx, cy, s, o, b) => {
    moonShape(ctx, f, cx - s * 0.06, cy + s * 0.04, s * 0.28, 0.2, b, s * 0.035);
    const st = new Path2D();
    for (let i = 0; i < 3; i++) {
      const x = cx + s * (0.22 + 0.09 * i);
      const y = cy - s * (0.3 - 0.17 * i);
      const r = s * 0.05 * (0.6 + 0.4 * Math.abs(Math.sin(f.t * 1.4 + i * 2)));
      st.moveTo(x - r, y);
      st.lineTo(x + r, y);
      st.moveTo(x, y - r);
      st.lineTo(x, y + r);
    }
    tube(ctx, st, ICE, s * 0.022, b);
  },
  moon: (ctx, f, cx, cy, s, o, b) => moonShape(ctx, f, cx, cy, s * 0.36, o.phase ?? 0.5, b, s * 0.035),
  cloudy: (ctx, f, cx, cy, s, o, b) => {
    tube(ctx, cloudPath(cx + s * 0.14 + Math.sin(f.t * 0.5) * s * 0.03, cy - s * 0.14, s * 0.65), VIOLET, s * 0.028, b * 0.8);
    tube(ctx, cloudPath(cx - s * 0.04 + Math.sin(f.t * 0.4 + 1) * s * 0.04, cy + s * 0.06, s), ICE, s * 0.035, b);
  },
  fog: (ctx, f, cx, cy, s, o, b) => {
    for (let i = 0; i < 4; i++) {
      const p = new Path2D();
      const y = cy - s * 0.27 + i * s * 0.18;
      const off = Math.sin(f.t * 0.8 + i) * s * 0.07;
      for (let k = 0; k <= 16; k++) {
        const x = cx - s * 0.38 + (k / 16) * s * 0.76;
        const yy = y + Math.sin(k * 0.8 + f.t * 2 + i) * s * 0.025;
        if (k) p.lineTo(x + off, yy);
        else p.moveTo(x + off, yy);
      }
      tube(ctx, p, i % 2 ? VIOLET : ICE, s * 0.026, b * (0.55 + 0.12 * i));
    }
  },
  rain: (ctx, f, cx, cy, s, o, b) => {
    tube(ctx, cloudPath(cx, cy - s * 0.1, s), ICE, s * 0.035, b);
    const d = new Path2D();
    for (let i = 0; i < 5; i++) {
      const p = (f.t * 1.3 + hash(i)) % 1;
      const x = cx - s * 0.24 + i * s * 0.12 - p * s * 0.04;
      const y = cy + s * 0.17 + p * s * 0.25;
      d.moveTo(x, y);
      d.lineTo(x - s * 0.025, y + s * 0.07);
    }
    tube(ctx, d, CYAN, s * 0.026, b);
  },
  snow: (ctx, f, cx, cy, s, o, b) => {
    tube(ctx, cloudPath(cx, cy - s * 0.1, s), ICE, s * 0.035, b);
    for (let i = 0; i < 6; i++) {
      const p = (f.t * 0.35 + hash(i + 3)) % 1;
      glowDot(ctx, cx - s * 0.27 + i * s * 0.11 + Math.sin(f.t * 2 + i) * s * 0.03, cy + s * 0.17 + p * s * 0.28, s * 0.022, WHITE, b * (1 - p * 0.7));
    }
  },
  storm: (ctx, f, cx, cy, s, o, b) => {
    const flash = (f.t % 2.3) < 0.18;
    tube(ctx, cloudPath(cx, cy - s * 0.1, s), VIOLET, s * 0.035, b * (flash ? 1.3 : 1));
    tube(ctx, bolt(cx + s * 0.03, cy + s * 0.25, s * 0.38), YELLOW, s * 0.03, b * (flash ? 1 : 0.35));
  },
  unknown: (ctx, f, cx, cy, s, o, b) => {
    tube(ctx, cloudPath(cx, cy, s), VIOLET, s * 0.035, b * 0.7);
    const gs = glyphSprite(glyphOf('?'), s * 0.26, PINK);
    ctx.globalAlpha = b * flick(f, 77);
    ctx.drawImage(gs.c, cx - s * 0.12 - gs.pad, cy - s * 0.13 + s * 0.02 - gs.pad, gs.c.width / gs.px, gs.c.height / gs.px);
    ctx.globalAlpha = 1;
  },
  sunrise: (ctx, f, cx, cy, s, o, b) => horizon(ctx, f, cx, cy, s, 1, b),
  sunset: (ctx, f, cx, cy, s, o, b) => horizon(ctx, f, cx, cy, s, -1, b),
  people: (ctx, f, cx, cy, s, o, b) => {
    const bob = (i) => Math.sin(f.t * 3 + i * 1.7) * s * 0.02;
    const a = new Path2D();
    person(a, cx - s * 0.27, cy + s * 0.3 + bob(0), s * 0.5);
    tube(ctx, a, CYAN, s * 0.03, b * flick(f, 61));
    const c = new Path2D();
    person(c, cx + s * 0.27, cy + s * 0.3 + bob(1), s * 0.5);
    tube(ctx, c, YELLOW, s * 0.03, b * flick(f, 62));
    const m = new Path2D();
    person(m, cx, cy + s * 0.38 + bob(2), s * 0.68);
    tube(ctx, m, PINK, s * 0.035, b * flick(f, 63));
  },
  baby: (ctx, f, cx, cy, s, o, b) => {
    // a pram with turning wheels
    const p = new Path2D();
    const bx = cx - s * 0.05;
    const by = cy + s * 0.02;
    p.moveTo(bx - s * 0.32, by);
    p.lineTo(bx + s * 0.32, by);
    p.quadraticCurveTo(bx + s * 0.3, by + s * 0.22, bx, by + s * 0.22);
    p.quadraticCurveTo(bx - s * 0.3, by + s * 0.22, bx - s * 0.32, by);
    p.moveTo(bx, by);
    p.arc(bx, by, s * 0.32, 0, -Math.PI / 2, true);
    p.lineTo(bx, by);
    p.moveTo(bx + s * 0.32, by);
    p.lineTo(bx + s * 0.44, by - s * 0.22);
    p.lineTo(bx + s * 0.52, by - s * 0.22);
    tube(ctx, p, PINK, s * 0.032, b);
    const wh = new Path2D();
    const a = -f.t * 2;
    for (const wx of [bx - s * 0.18, bx + s * 0.18]) {
      const wy = by + s * 0.33;
      circle(wh, wx, wy, s * 0.085);
      for (let k = 0; k < 3; k++) {
        const aa = a + (k / 3) * Math.PI;
        wh.moveTo(wx - Math.cos(aa) * s * 0.085, wy - Math.sin(aa) * s * 0.085);
        wh.lineTo(wx + Math.cos(aa) * s * 0.085, wy + Math.sin(aa) * s * 0.085);
      }
    }
    tube(ctx, wh, CYAN, s * 0.022, b);
    const hb = 0.5 + 0.5 * Math.sin(f.t * 4);
    const hx = cx + s * 0.3;
    const hy = cy - s * 0.32;
    const r = s * 0.06;
    const h = new Path2D();
    h.moveTo(hx, hy + r * 1.4);
    h.bezierCurveTo(hx - r * 2, hy, hx - r, hy - r * 1.4, hx, hy - r * 0.4);
    h.bezierCurveTo(hx + r, hy - r * 1.4, hx + r * 2, hy, hx, hy + r * 1.4);
    tube(ctx, h, PINK, s * 0.022, b * (0.4 + 0.6 * hb));
  },
  smoke: (ctx, f, cx, cy, s, o, b) => {
    const fac = new Path2D();
    const y0 = cy + s * 0.36;
    fac.moveTo(cx - s * 0.4, y0);
    fac.lineTo(cx - s * 0.4, cy + s * 0.08);
    fac.lineTo(cx - s * 0.2, cy + s * 0.18);
    fac.lineTo(cx - s * 0.2, cy + s * 0.08);
    fac.lineTo(cx, cy + s * 0.18);
    fac.lineTo(cx, cy - s * 0.12);
    fac.lineTo(cx + s * 0.14, cy - s * 0.12);
    fac.lineTo(cx + s * 0.14, y0);
    fac.closePath();
    tube(ctx, fac, ORANGE, s * 0.03, b);
    for (let i = 0; i < 4; i++) {
      const p = (f.t * 0.3 + i / 4) % 1;
      const pp = new Path2D();
      circle(pp, cx + s * 0.07 + p * s * 0.18 + Math.sin(p * 5) * s * 0.03, cy - s * 0.2 - p * s * 0.25, s * (0.05 + p * 0.07));
      tube(ctx, pp, VIOLET, s * 0.022, b * Math.sin(Math.PI * p));
    }
  },
  tree: (ctx, f, cx, cy, s, o, b) => {
    const sway = Math.sin(f.t * 1.2) * s * 0.02;
    const t = new Path2D();
    t.moveTo(cx, cy + s * 0.42);
    t.lineTo(cx, cy + s * 0.05);
    t.moveTo(cx, cy + s * 0.2);
    t.lineTo(cx + s * 0.1, cy + s * 0.08);
    tube(ctx, t, ORANGE, s * 0.032, b);
    const c = new Path2D();
    const tx = cx + sway;
    c.moveTo(tx - s * 0.08, cy + s * 0.08);
    c.bezierCurveTo(tx - s * 0.42, cy + s * 0.1, tx - s * 0.42, cy - s * 0.24, tx - s * 0.18, cy - s * 0.26);
    c.bezierCurveTo(tx - s * 0.16, cy - s * 0.48, tx + s * 0.16, cy - s * 0.48, tx + s * 0.18, cy - s * 0.26);
    c.bezierCurveTo(tx + s * 0.42, cy - s * 0.24, tx + s * 0.42, cy + s * 0.1, tx + s * 0.08, cy + s * 0.08);
    c.closePath();
    tube(ctx, c, GREEN, s * 0.035, b);
  },
  orbit: (ctx, f, cx, cy, s, o, b) => {
    const e = new Path2D();
    e.ellipse(cx, cy, s * 0.42, s * 0.18, -0.25, 0, TAU);
    tube(ctx, e, VIOLET, s * 0.022, b * 0.8);
    const pl = new Path2D();
    circle(pl, cx, cy, s * 0.13);
    pl.moveTo(cx - s * 0.13, cy);
    pl.quadraticCurveTo(cx, cy + s * 0.06, cx + s * 0.13, cy);
    tube(ctx, pl, CYAN, s * 0.03, b);
    const a = f.t * 0.9;
    const x = s * 0.42 * Math.cos(a);
    const y = s * 0.18 * Math.sin(a);
    const r = -0.25;
    glowDot(ctx, cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r), s * 0.035, YELLOW, b);
  },
  bolt: (ctx, f, cx, cy, s, o, b) => {
    const p = bolt(cx, cy, s * 0.85);
    tube(ctx, p, YELLOW, s * 0.04, b * ((f.t % 1.7) < 0.1 ? 0.3 : flick(f, 88, 2)));
  },
};

function horizon(ctx, f, cx, cy, s, dir, b) {
  const lift = Math.sin(f.t * 0.8) * s * 0.03 * dir;
  const sy = cy + s * 0.1;
  const disc = new Path2D();
  const r = s * 0.2;
  disc.arc(cx, sy - lift + s * 0.04, r, Math.PI, 0);
  tube(ctx, disc, YELLOW, s * 0.035, b);
  const rays = new Path2D();
  for (let i = 1; i < 6; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    rays.moveTo(cx + Math.cos(a) * s * 0.28, sy + s * 0.04 - lift + Math.sin(a) * s * 0.28);
    rays.lineTo(cx + Math.cos(a) * s * 0.38, sy + s * 0.04 - lift + Math.sin(a) * s * 0.38);
  }
  tube(ctx, rays, ORANGE, s * 0.028, b);
  const l = new Path2D();
  l.moveTo(cx - s * 0.42, sy + s * 0.06);
  l.lineTo(cx + s * 0.42, sy + s * 0.06);
  const ay = cy + s * 0.32;
  l.moveTo(cx, ay - dir * s * 0.08);
  l.lineTo(cx, ay + dir * s * 0.08);
  l.moveTo(cx - s * 0.06, ay - dir * s * 0.02);
  l.lineTo(cx, ay - dir * s * 0.09);
  l.lineTo(cx + s * 0.06, ay - dir * s * 0.02);
  tube(ctx, l, PINK, s * 0.03, b);
}

// ================================================================= kit

const PARTICLE = { dot: CYAN, puff: VIOLET, leaf: GREEN, spark: YELLOW, star: WHITE };

const kit = {
  ...base,

  background(ctx, f) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, f.w, f.h);
    ctx.restore();
  },

  measure(ctx, f, str, size, opts = {}) {
    if (opts.role === 'body') {
      ctx.save();
      ctx.font = bodyFont(size);
      const w = ctx.measureText(str).width;
      ctx.restore();
      return w;
    }
    let u = 0;
    for (const ch of str) u += advance(ch);
    return (u * size) / 100;
  },

  text(ctx, f, str, x, y, size, opts = {}) {
    if (!str || size <= 0.5) return;
    const align = opts.align ?? 'center';
    const color = col(opts.color);
    const w = kit.measure(ctx, f, str, size, opts);
    let x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const aBase = ctx.globalAlpha * moodGlow(f);
    const a0 = aBase * (opts.alpha ?? 1);
    if (opts.role === 'body') {
      const s = bodySprite(ctx, str, size, color);
      ctx.globalAlpha = a0;
      if (s) ctx.drawImage(s.c, x0 - s.pad, y - s.h / 2, s.c.width / s.px, s.c.height / s.px);
      else drawBody(ctx, str, x0, y, size, color);
      ctx.restore();
      return;
    }
    const seed = strHash(opts.key ?? str);
    const k = size / 100;
    const buzzy = /^time/.test(opts.key ?? '');
    let i = 0;
    for (const ch of str) {
      const u = glyphOf(ch);
      if (u !== ' ') {
        let b = flick(f, seed + i * 7);
        const gx = x0 + (TRACK / 2) * k;
        const gy = y - size / 2;
        if (u === ':' && buzzy) {
          // the clock colon buzzes on a bad transformer
          const n = hash(Math.floor(f.t * 45) + 3);
          b *= 0.55 + 0.45 * n;
          if ((f.t % 2.9) < 0.12) b *= hash(Math.floor(f.t * 90)) > 0.5 ? 0.15 : 1;
          const gh = glyphSprite(u, size, color, true);
          ctx.globalAlpha = Math.min(1, aBase);
          ctx.drawImage(gh.c, gx - gh.pad, gy - gh.pad, gh.c.width / gh.px, gh.c.height / gh.px);
        }
        const s = glyphSprite(u, size, color);
        ctx.globalAlpha = clamp(a0 * b, 0, 1);
        ctx.drawImage(s.c, gx - s.pad, gy - s.pad, s.c.width / s.px, s.c.height / s.px);
      }
      x0 += advance(ch) * k;
      i++;
    }
    ctx.restore();
  },

  icon(ctx, f, kind, cx, cy, size, opts = {}) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const b = flick(f, strHash(kind) % 97, 0.6) * moodGlow(f);
    (ICONS[kind] ?? ICONS.unknown)(ctx, f, cx, cy, size, opts, b);
    ctx.restore();
  },

  bar(ctx, f, x, y, w, h, frac, opts = {}) {
    const color = col(opts.color ?? 'accent');
    const lw = Math.max(1.5, h * 0.42);
    const cy = y + h / 2;
    const x0 = x + h / 2;
    const x1 = x + w - h / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // unlit glass tube for the whole length
    const track = new Path2D();
    track.moveTo(x0, cy);
    track.lineTo(x1, cy);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a8ab0';
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = lw * 1.25;
    ctx.stroke(track);
    const fx = x0 + (x1 - x0) * clamp(frac, 0, 1);
    const lit = new Path2D();
    lit.moveTo(x0, cy);
    lit.lineTo(Math.max(x0 + 0.5, fx), cy);
    const b = flick(f, strHash(color), 0.5) * moodGlow(f);
    tube(ctx, lit, color, lw, b);
    glowDot(ctx, fx, cy, lw * 0.9, color, b);
    ctx.restore();
  },

  chart(ctx, f, values, x, y, w, h, opts = {}) {
    if (!values.length) return;
    const step = w / Math.max(1, values.length - 1);
    const px = (i) => x + i * step;
    const py = (v) => y + h - clamp(v, 0, 1) * h;
    const b = moodGlow(f);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (opts.bars) {
      const bc = col(opts.barColor ?? 'accent2');
      const bl = Math.max(1.2, step * 0.18);
      opts.bars.forEach((v, i) => {
        if (v <= 0.02) return;
        const p = new Path2D();
        p.moveTo(px(i), y + h);
        p.lineTo(px(i), y + h - v * h * 0.6);
        tube(ctx, p, bc, bl, (0.35 + 0.65 * v) * b);
      });
    }
    const color = col(opts.color ?? 'warm');
    const line = new Path2D();
    values.forEach((v, i) => (i ? line.lineTo(px(i), py(v)) : line.moveTo(px(i), py(v))));
    const area = new Path2D(line);
    area.lineTo(px(values.length - 1), y + h);
    area.lineTo(px(0), y + h);
    area.closePath();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, hexA(color, 0.14));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    ctx.fill(area);
    // baseline tube
    const base = new Path2D();
    base.moveTo(x, y + h);
    base.lineTo(x + w, y + h);
    tube(ctx, base, VIOLET, Math.max(1, h * 0.012), 0.5 * b);
    tube(ctx, line, color, Math.max(1.5, h * 0.022), b * flick(f, 44, 0.5));
    values.forEach((v, i) => glowDot(ctx, px(i), py(v), Math.max(1.5, h * 0.022), color, b));
    ctx.restore();
  },

  particle(ctx, f, kind, x, y, size, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const c = PARTICLE[kind] ?? CYAN;
    let a = alpha * 1.6;
    if (kind === 'star') a *= 0.6 + 0.4 * Math.sin(f.t * 3 + x * 0.1);
    const r = kind === 'puff' ? size * 1.6 : size * 0.8;
    glowDot(ctx, x, y, r, c, a);
    ctx.restore();
  },
};

export default kit;
