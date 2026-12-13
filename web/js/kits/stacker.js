// Stacker style kit: the dashboards as a falling-block playfield, matching the Stacker face theme.
// Dark gridded board, a 3x5 font built from bevelled blocks, 9x9 block icons, block bars and
// block particles. Signature touch: when a keyed display value changes, the new glyph's blocks
// drop into place row by row (bottom row first) over ~300 ms.

import { makeKit } from './base.js';

const SHORT = 11; // board cells across the short side, as in the face theme
const C = {
  gold: '#ffd84d', amber: '#f7b32b', ember: '#ee8a3c', red: '#d9573b', pink: '#ff5d8f',
  teal: '#2ec4b6', lime: '#a7d84a', violet: '#9b7bff', blue: '#3d8bff', sky: '#7fd4ff',
  cream: '#f3f5ff', cloud: '#c9d3ee', cloud2: '#9fb2d6', slate: '#464e86', slate2: '#3b4274',
  skin: '#f1a57c', rose: '#e8457a', brown: '#9a5a3c', leaf: '#3fae5a', leaf2: '#2b8a4a',
  moon: '#ffe9a8', shade: '#323867', ink: '#232a63',
};
const BG = {
  neutral: ['#121428', '#090a17'],
  happy: ['#1a1230', '#0b0918'],
  sleepy: ['#0e1022', '#06070f'],
  asleep: ['#0b0c1b', '#05060c'],
  rainy: ['#0d1a30', '#060b18'],
  cold: ['#10202e', '#070e17'],
};

const base = makeKit({
  colors: {
    bg: '#0e1020', fg: C.cream, dim: '#6b74b8', accent: C.pink, accent2: C.blue, warm: C.amber,
    cold: C.sky, cloud: C.cloud, night: '#121428', moon: C.moon, moonShade: C.shade,
  },
  fontFamily: "'Trebuchet MS', system-ui, -apple-system, Roboto, sans-serif",
});
const colors = base.colors;
const col = (c) => (c && colors[c]) || c || colors.fg;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const dprOf = (ctx, f) => (ctx.canvas && ctx.canvas.width && f.w ? ctx.canvas.width / f.w : 1);
const snap = (v, dpr) => Math.round(v * dpr) / dpr;

function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w));
  cv.height = Math.max(1, Math.ceil(h));
  return cv;
}
const capped = (map, n) => {
  if (map.size > n) map.clear();
  return map;
};

// ---------------------------------------------------------------- colour + block sprites

const rgbCache = new Map();
let probe = null;
function rgb(color) {
  let v = rgbCache.get(color);
  if (v) return v;
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    const n = parseInt(color.slice(1), 16);
    v = [n >> 16, (n >> 8) & 255, n & 255];
  } else {
    if (!probe) probe = canvas(1, 1).getContext('2d', { willReadFrequently: true });
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    v = [d[0], d[1], d[2]];
  }
  rgbCache.set(color, v);
  return v;
}
const css = ([r, g, b], a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

const sprites = new Map();

/** A bevelled block S device px square: light top-left edge, dark bottom-right, glossy glint. */
function sprite(color, S) {
  const key = `${color}|${S}`;
  let cv = sprites.get(key);
  if (cv) return cv;
  capped(sprites, 500);
  cv = canvas(S, S);
  const g = cv.getContext('2d');
  const base = rgb(color);
  const gap = S >= 9 ? Math.max(1, Math.round(S * 0.05)) : 0;
  const a = gap;
  const z = S - gap;
  if (S < 7) {
    // too small for a bevel to read: a flat block, a touch darker on its lower-right edge
    g.fillStyle = css(base);
    g.fillRect(0, 0, S, S);
    if (S >= 4) {
      g.fillStyle = css(mix(base, BLACK, 0.25));
      g.fillRect(S - 1, 0, 1, S);
      g.fillRect(0, S - 1, S, 1);
    }
  } else {
    const b = Math.max(1, Math.round(S * 0.14));
    const face = g.createLinearGradient(0, a, 0, z);
    face.addColorStop(0, css(mix(base, WHITE, 0.08)));
    face.addColorStop(1, css(mix(base, BLACK, 0.12)));
    g.fillStyle = face;
    g.fillRect(a, a, z - a, z - a);
    g.fillStyle = css(mix(base, WHITE, 0.45));
    g.beginPath();
    g.moveTo(a, a);
    g.lineTo(z, a);
    g.lineTo(z - b, a + b);
    g.lineTo(a + b, a + b);
    g.lineTo(a + b, z - b);
    g.lineTo(a, z);
    g.fill();
    g.fillStyle = css(mix(base, BLACK, 0.42));
    g.beginPath();
    g.moveTo(z, z);
    g.lineTo(a, z);
    g.lineTo(a + b, z - b);
    g.lineTo(z - b, z - b);
    g.lineTo(z - b, a + b);
    g.lineTo(z, a);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.fillRect(a + b + S * 0.05, a + b + S * 0.05, S * 0.34, Math.max(1, S * 0.1));
    g.fillRect(a + b + S * 0.05, a + b + S * 0.05, Math.max(1, S * 0.1), S * 0.22);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(a + b, a + b, z - a - 2 * b, (z - a - 2 * b) * 0.42);
  }
  sprites.set(key, cv);
  return cv;
}

/** Device px per block for a glyph cap height of `size` (5 rows): whole pixels once big enough. */
function blockPx(size, dpr) {
  const p = (size * dpr) / ROWS;
  return p >= 3 ? Math.floor(p + 0.35) : Math.max(1, p);
}

// ---------------------------------------------------------------- 3x5 block font

const ROWS = 5;
const GLYPHS = {
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '..#', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '#.#', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  ':': ['.', '#', '.', '#', '.'],
  '.': ['.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '#', '#'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
  '°': ['##', '##', '..', '..', '..'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '-': ['...', '...', '###', '...', '...'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  '!': ['#', '#', '#', '.', '#'],
  "'": ['#', '#', '.', '.', '.'],
  ' ': ['..', '..', '..', '..', '..'],
  '~': ['....', '.#.#', '#.#.', '....', '....'],
  '(': ['.#', '#.', '#.', '#.', '.#'],
  ')': ['#.', '.#', '.#', '.#', '#.'],
  '·': ['.', '.', '#', '.', '.'],
  '=': ['...', '###', '...', '###', '...'],
  '≈': ['...', '.##', '#..', '.##', '#..'],
  '↑': ['.#.', '###', '.#.', '.#.', '.#.'],
  '↓': ['.#.', '.#.', '.#.', '###', '.#.'],
};
const glyphOf = (ch) => GLYPHS[ch] ?? GLYPHS[ch.toUpperCase()] ?? GLYPHS['?'];

/** Advance in blocks: each glyph carries one gap column (half on each side). */
function widthBlocks(str) {
  let w = 0;
  for (const ch of str) w += glyphOf(ch)[0].length + 1;
  return w;
}

const glyphCache = new Map();
function glyphBitmap(ch, S, color) {
  const key = `${ch}|${S}|${color}`;
  let cv = glyphCache.get(key);
  if (cv) return cv;
  capped(glyphCache, 600);
  const rows = glyphOf(ch);
  const gw = rows[0].length;
  const X = (i) => Math.round(i * S);
  cv = canvas(X(gw), X(ROWS));
  const g = cv.getContext('2d');
  const spr = sprite(color, Math.max(1, Math.round(S)));
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < gw; i++) if (rows[j][i] === '#') g.drawImage(spr, X(i), X(j), X(i + 1) - X(i), X(j + 1) - X(j));
  }
  glyphCache.set(key, cv);
  return cv;
}

// ---------------------------------------------------------------- drop-in state per canvas + field

const fields = new WeakMap();
let lastKeyed = null; // { canvas, x, size, now, st } to spot the odometer's rolling partner digit

function fieldState(ctx, key) {
  const cvs = ctx.canvas || ctx;
  let m = fields.get(cvs);
  if (!m) fields.set(cvs, (m = new Map()));
  let st = m.get(key);
  if (!st) m.set(key, (st = { str: null, anims: [], changed: [], rollAt: -1e12 }));
  return st;
}

/** Record a new value; returns per-char {t0, dur} drop animations still worth playing. */
function track(st, str, now) {
  if (st.str === null) {
    st.str = str;
    return st.anims;
  }
  if (st.str !== str) {
    const prev = st.str;
    const n = [...str].length;
    const chars = [...str];
    const pchars = [...prev];
    const shift = n - pchars.length; // right-align, so a number growing a digit only drops the new ones
    const rolling = now - st.rollAt < 300;
    const anims = [];
    const changed = [];
    for (let i = 0; i < n; i++) {
      const pc = pchars[i - shift];
      const last = st.changed[i - shift] ?? -1e12;
      if (pc === chars[i]) {
        anims[i] = st.anims[i - shift];
        changed[i] = last;
        continue;
      }
      changed[i] = now;
      const gap = now - last;
      // fast-changing digits (and ones the scene is already rolling) just snap
      const dur = rolling || chars[i] === ' ' ? 0 : Math.min(320, gap * 0.85);
      anims[i] = dur >= 110 ? { t0: now, dur, prev: pc && pc !== ' ' ? pc : null } : null;
    }
    st.anims = anims;
    st.changed = changed;
    st.str = str;
  }
  return st.anims;
}

// ---------------------------------------------------------------- 9x9 block icons

const G = 9;
const CLOUD = ['..###...', '.######.', '########', '.######.'];
const CLOUD_S = ['..##..', '.#####', '######'];
const QM = ['###', '..#', '.##', '...', '.#.'];

function stamp(B, rows, c0, r0, colorFn) {
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === '#') B(c0 + i, r0 + j, colorFn(i, j));
  }
}
const cloudTone = (light, dark) => (i, j) => (j === 0 || (j === 1 && i % 3 === 1) ? C.cream : (i >> 1) % 2 ? dark : light);
const cloudAt = (B, c, r, light = C.cloud, dark = C.cloud2) => stamp(B, CLOUD, c, r, cloudTone(light, dark));

function moonCells(B, cx, cy, R, phase, lit = C.moon, dark = C.shade) {
  const k = Math.cos(phase * Math.PI * 2);
  const waning = phase > 0.5;
  for (let r = 0; r < G; r++) {
    for (let c = 0; c < G; c++) {
      const dx = c + 0.5 - cx;
      const dy = r + 0.5 - cy;
      if (dx * dx + dy * dy > R * R) continue;
      const half = Math.sqrt(Math.max(0.01, R * R - dy * dy));
      const on = (waning ? -dx : dx) / half > k;
      B(c, r, on ? ((c * 7 + r * 3) % 5 === 0 ? '#f0d488' : lit) : dark);
    }
  }
}

function sunCells(B, fr, cx = 4, cy = 4) {
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      if (Math.abs(r) === 2 && Math.abs(c) === 2) continue;
      B(cx + c, cy + r, (c + r + 8) % 3 === 0 ? C.amber : r < 0 && c < 0 ? '#ffe680' : C.gold);
    }
  }
  const s = Math.floor(fr / 3) % 2;
  if (s) for (const [dc, dr] of [[0, -4], [0, 4], [-4, 0], [4, 0]]) B(cx + dc, cy + dr, C.gold);
  else for (const [dc, dr] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) B(cx + dc, cy + dr, C.ember);
}

function person(B, c, r, color, big) {
  B(c, r, C.skin);
  B(c - 1, r + 1, color); B(c, r + 1, color); B(c + 1, r + 1, color);
  if (big) { B(c - 1, r + 2, color); B(c, r + 2, color); B(c + 1, r + 2, color); }
  const lr = r + (big ? 3 : 2);
  B(c, lr, color);
  B(c - 1, lr + 1, C.slate); B(c + 1, lr + 1, C.slate);
}

const ICONS = {
  clear(B, fr) { sunCells(B, fr); },
  sun(B, fr) { sunCells(B, fr); },
  'clear-night'(B, fr) {
    for (let r = 0; r < G; r++) {
      for (let c = 0; c < G; c++) {
        const a = (c + 0.5 - 3.6) ** 2 + (r + 0.5 - 4.6) ** 2 <= 3.6 * 3.6;
        const b = (c + 0.5 - 5.4) ** 2 + (r + 0.5 - 3.4) ** 2 <= 3.1 * 3.1;
        if (a && !b) B(c, r, (c + r) % 4 === 0 ? '#f0d488' : C.moon);
      }
    }
    [[7, 1], [8, 5], [6, 8]].forEach(([c, r], i) => { if ((Math.floor(fr / 4) + i) % 3) B(c, r, i === 1 ? C.gold : C.cream); });
  },
  moon(B, fr, o) { moonCells(B, 4.5, 4.5, 4.4, o.phase ?? 0.5); },
  cloudy(B, fr) {
    const s = Math.floor(fr / 6) % 4;
    stamp(B, CLOUD_S, 3 - (s === 2 ? 1 : 0), 1, (i, j) => (j === 0 ? C.cloud2 : (i >> 1) % 2 ? C.slate : '#5b64a3'));
    cloudAt(B, s === 1 ? 1 : 0, 4);
  },
  fog(B, fr) {
    const s = Math.floor(fr / 4);
    for (let k = 0; k < 4; k++) {
      const row = 1 + k * 2;
      const off = (k % 2 ? s : -s) % 4;
      for (let c = 0; c < G; c++) if (((c + off + 8) % 4) !== 3) B(c, row, k % 2 ? C.cloud2 : C.cloud);
    }
  },
  rain(B, fr) {
    cloudAt(B, 0, 0);
    for (let i = 0; i < 4; i++) {
      const r = 4 + ((fr + i * 2) % 5);
      B(1 + i * 2, r, C.blue);
    }
  },
  snow(B, fr) {
    cloudAt(B, 0, 0);
    const s = Math.floor(fr / 2);
    for (let i = 0; i < 3; i++) {
      const r = 4 + ((s + i * 2) % 5);
      B(1 + i * 3 + ((s + i) % 2), r, C.cream);
    }
  },
  storm(B, fr) {
    const cyc = fr % 18;
    const flash = cyc < 2 || cyc === 3;
    cloudAt(B, 0, 0, flash ? C.cream : C.slate, flash ? C.cloud : C.slate2);
    if (cyc < 8) for (const [c, r] of [[5, 4], [4, 5], [3, 6], [4, 6], [5, 6], [4, 7], [3, 8]]) B(c, r, flash ? C.cream : C.gold);
    B(7, 4 + (fr % 5), C.blue);
    B(1, 4 + ((fr + 2) % 5), C.blue);
  },
  unknown(B, fr) {
    const bob = Math.floor(fr / 4) % 2;
    cloudAt(B, 0, 5, '#5b64a3', C.slate);
    stamp(B, QM, 3, bob, () => C.cream);
  },
  sunrise(B, fr) { horizon(B, fr, 1); },
  sunset(B, fr) { horizon(B, fr, -1); },
  people(B, fr) {
    const b = (i) => (Math.floor(fr / 3) + i) % 2;
    person(B, 1, 3 + b(0), C.teal);
    person(B, 7, 3 + b(1), C.violet);
    person(B, 4, 1 + b(2), C.pink, true);
  },
  baby(B, fr) {
    const bob = Math.floor(fr / 5) % 2;
    for (let r = 0; r < G; r++) {
      for (let c = 0; c < G; c++) {
        if ((c + 0.5 - 4) ** 2 + (r + 0.5 - 5.2) ** 2 <= 3.3 * 3.3) B(c, r - bob, C.skin);
      }
    }
    B(4, 1 - bob, C.brown);
    const blink = fr % 24 < 2;
    if (!blink) { B(2, 4 - bob, C.ink); B(5, 4 - bob, C.ink); }
    B(1, 6 - bob, '#ff7fa8'); B(6, 6 - bob, '#ff7fa8');
    B(3, 6 - bob, C.rose); B(4, 6 - bob, C.rose);
    if (Math.floor(fr / 4) % 2) for (const [c, r] of [[6, 0], [8, 0], [6, 1], [7, 1], [8, 1], [7, 2]]) B(c, r, C.pink);
  },
  smoke(B, fr) {
    for (let i = 0; i < 3; i++) {
      const p = ((fr / 4 + i * 2) % 6);
      const r = 2 - Math.floor(p);
      const c = 6 - Math.floor(p / 2);
      B(c, r, p > 3 ? C.slate : C.cloud2);
    }
    for (let r = 2; r < G; r++) B(6, r, r === 2 ? C.slate2 : C.red);
    B(7, 2, C.slate2);
    for (let r = 3; r < G; r++) B(7, r, '#b8402f');
    for (const c of [0, 2, 4]) B(c, 5, C.slate);
    for (let r = 6; r < G; r++) for (let c = 0; c < 6; c++) B(c, r, r === 7 && c % 2 === 1 ? (fr % 12 < 9 ? C.gold : C.amber) : C.slate);
  },
  tree(B, fr) {
    const sway = Math.floor(fr / 5) % 4 === 2 ? 1 : 0;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < G; c++) {
        const dc = r < 2 ? sway : 0;
        if ((c + 0.5 - 4.5) ** 2 + ((r + 0.5 - 3) * 1.15) ** 2 <= 3.6 * 3.6) B(c + dc, r, (c * 3 + r * 5) % 4 === 0 ? C.lime : (c + r) % 3 ? C.leaf : C.leaf2);
      }
    }
    B(4, 6, C.brown); B(4, 7, C.brown); B(4, 8, C.brown); B(3, 8, C.brown); B(5, 8, C.brown);
    const p = fr % 16;
    if (p < 9) B(7 + (p % 4 === 1 ? 1 : 0), p, C.lime);
  },
  orbit(B, fr, o, dots) {
    const ring = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      ring.push([Math.round(4 + Math.cos(a) * 4.2), Math.round(4 + Math.sin(a) * 2.6)]);
    }
    for (const [c, r] of ring) dots(c, r);
    B(4, 4, C.gold); B(3, 4, C.amber); B(5, 4, C.amber); B(4, 3, C.amber); B(4, 5, C.amber);
    const [ec, er] = ring[Math.floor(fr / 2) % ring.length];
    B(ec, er, C.blue);
  },
  bolt(B, fr) {
    const flash = fr % 14 < 2;
    const cells = [[5, 0], [6, 0], [4, 1], [5, 1], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [4, 4], [5, 4], [3, 5], [4, 5], [2, 6], [3, 6], [2, 7], [1, 8]];
    cells.forEach(([c, r], i) => B(c, r, flash ? C.cream : i % 3 === 0 ? C.amber : C.gold));
  },
};

function horizon(B, fr, dir) {
  const k = Math.floor(fr / 5) % 3;
  const lift = dir > 0 ? k : 2 - k;
  const cy = 6.5 - lift;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < G; c++) {
      if ((c + 0.5 - 4.5) ** 2 + (r + 0.5 - cy) ** 2 <= 2.7 * 2.7) B(c, r, r < cy - 1.5 ? '#ffe680' : C.gold);
    }
  }
  for (let c = 0; c < G; c++) B(c, 6, c % 2 ? C.red : C.ember);
  if (dir > 0) { B(4, 7, C.cream); B(3, 8, C.cream); B(4, 8, C.cream); B(5, 8, C.cream); }
  else { B(3, 7, C.cream); B(4, 7, C.cream); B(5, 7, C.cream); B(4, 8, C.cream); }
}

const iconCache = new Map();

function iconBitmap(kind, S, fr, opts) {
  const phase = kind === 'moon' ? Math.round((opts.phase ?? 0.5) * 48) : 0;
  const key = `${kind}|${S}|${phase}`;
  let e = iconCache.get(key);
  if (!e) {
    capped(iconCache, 80);
    e = { cv: canvas(S * G, S * G), fr: -1 };
    iconCache.set(key, e);
  }
  if (e.fr !== fr) {
    const g = e.cv.getContext('2d');
    g.clearRect(0, 0, e.cv.width, e.cv.height);
    const B = (c, r, color) => {
      if (c < 0 || r < 0 || c >= G || r >= G) return;
      g.drawImage(sprite(color, S), c * S, r * S);
    };
    const dots = (c, r) => {
      const d = Math.max(1, Math.round(S * 0.22));
      g.fillStyle = 'rgba(150,160,255,0.45)';
      g.fillRect(c * S + (S - d) / 2, r * S + (S - d) / 2, d, d);
    };
    (ICONS[kind] ?? ICONS.unknown)(B, fr, { phase: phase / 48 }, dots);
    e.fr = fr;
  }
  return e.cv;
}

// ---------------------------------------------------------------- board backdrop

const boards = new Map();

function board(f, dpr) {
  const mood = BG[f.mood] ? f.mood : 'neutral';
  const key = `${f.w}|${f.h}|${dpr}|${mood}`;
  let cv = boards.get(key);
  if (cv) return cv;
  capped(boards, 16);
  const { w, h } = f;
  const s = Math.min(w, h) / SHORT;
  const Cn = Math.floor(w / s + 1e-6);
  const Rn = Math.floor(h / s + 1e-6);
  const ox = (w - Cn * s) / 2;
  const oy = (h - Rn * s) / 2;
  cv = canvas(w * dpr, h * dpr);
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  const [top, bot] = BG[mood];
  const lg = g.createLinearGradient(0, 0, 0, h);
  lg.addColorStop(0, top);
  lg.addColorStop(1, bot);
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  const lw = Math.max(1 / dpr, s * 0.03);
  g.fillStyle = 'rgba(150,160,255,0.07)';
  for (let i = 0; i <= Cn; i++) g.fillRect(snap(ox + i * s, dpr) - lw / 2, 0, lw, h);
  for (let j = 0; j <= Rn; j++) g.fillRect(0, snap(oy + j * s, dpr) - lw / 2, w, lw);
  g.fillStyle = 'rgba(170,180,255,0.16)';
  for (let i = 0; i <= Cn; i++) for (let j = 0; j <= Rn; j++) g.fillRect(snap(ox + i * s, dpr) - lw, snap(oy + j * s, dpr) - lw, lw * 2, lw * 2);
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  boards.set(key, cv);
  return cv;
}

// ---------------------------------------------------------------- the kit

const BODY_FAMILY = "'Trebuchet MS', system-ui, -apple-system, Roboto, sans-serif";
const bodyFont = (size) => `700 ${(size / 0.72).toFixed(2)}px ${BODY_FAMILY}`;

function measure(ctx, f, str, size, opts = {}) {
  if (opts.role === 'body') {
    ctx.save();
    ctx.font = bodyFont(size);
    const w = ctx.measureText(str).width;
    ctx.restore();
    return w;
  }
  const dpr = dprOf(ctx, f);
  return (widthBlocks(str) * blockPx(size, dpr)) / dpr;
}

/** One glyph falling into place: rows land bottom-first, each block dropping from above. */
function dropGlyph(ctx, ch, x, y, S, color, anim, now, dpr) {
  const rows = glyphOf(ch);
  const gw = rows[0].length;
  const e = now - anim.t0;
  const step = anim.dur * 0.1;
  const fall = anim.dur - step * (ROWS - 1);
  const spr = sprite(color, Math.max(1, Math.round(S)));
  const s = S / dpr;
  for (let j = 0; j < ROWS; j++) {
    const p = clamp((e - (ROWS - 1 - j) * step) / fall, 0, 1);
    if (p <= 0) continue;
    const dy = -(1 - p * p) * (j + 2.5) * s;
    const land = p >= 1 ? 1 - clamp((e - (ROWS - 1 - j) * step - fall) / 90, 0, 1) : 0;
    for (let i = 0; i < gw; i++) {
      if (rows[j][i] !== '#') continue;
      const bx = x + i * s;
      const by = y + j * s + dy;
      ctx.drawImage(spr, bx, by, s, s);
      if (land > 0) {
        ctx.save();
        ctx.globalAlpha *= land * 0.55;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx, by, s, s);
        ctx.restore();
      }
    }
  }
}

export default {
  ...base,
  colors,

  /** Kits whose digits drop in would rather the odometer switch digits than roll them. */
  odometerRoll: false,

  background(ctx, f) {
    ctx.drawImage(board(f, dprOf(ctx, f)), 0, 0, f.w, f.h);
  },

  measure,

  text(ctx, f, str, x, y, size, opts = {}) {
    if (!str) return;
    if (opts.role === 'body') {
      ctx.save();
      ctx.font = bodyFont(size);
      ctx.textAlign = opts.align ?? 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha *= opts.alpha ?? 1;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(str, x, y + Math.max(1, size * 0.08));
      ctx.fillStyle = col(opts.color);
      ctx.fillText(str, x, y);
      ctx.restore();
      return;
    }
    const dpr = dprOf(ctx, f);
    const color = col(opts.color);
    const now = f.t * 1000; // the frame clock: smooth and monotonic, unlike the brain-synced wall clock
    const align = opts.align ?? 'center';
    const w = measure(ctx, f, str, size, opts);
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    const S = blockPx(size, dpr);
    const s = S / dpr;

    let anims = null;
    if (opts.key) {
      const st = fieldState(ctx, opts.key);
      anims = track(st, str, now);
      lastKeyed = { canvas: ctx.canvas, x, size, now, st };
    } else if (lastKeyed && lastKeyed.canvas === ctx.canvas && lastKeyed.now === now && Math.abs(lastKeyed.x - x) < 0.5 && lastKeyed.size === size) {
      lastKeyed.st.rollAt = now; // the odometer is drawing this digit's successor rolling in
    }

    ctx.save();
    ctx.globalAlpha *= opts.alpha ?? 1;
    ctx.imageSmoothingEnabled = false;
    const top = snap(y - (ROWS * s) / 2, dpr);
    let cx = snap(x0, dpr) * dpr + S / 2;
    let i = 0;
    for (const ch of str) {
      const gw = glyphOf(ch)[0].length;
      if (ch !== ' ') {
        const gx = Math.round(cx) / dpr;
        const a = anims && anims[i];
        if (a && now - a.t0 < a.dur + 90) {
          // the old glyph flashes white and clears like a completed line while the new one drops
          const e = now - a.t0;
          const clear = 1 - e / (a.dur * 0.4);
          if (a.prev && clear > 0) {
            const old = glyphBitmap(a.prev, S, color);
            const pw = glyphOf(a.prev)[0].length;
            const ox = Math.round(((gw - pw) * S) / 2) / dpr;
            ctx.save();
            ctx.globalAlpha *= Math.min(1, clear * 1.6);
            ctx.drawImage(old, gx + ox, top, old.width / dpr, old.height / dpr);
            const flash = glyphBitmap(a.prev, S, '#ffffff');
            ctx.globalAlpha *= 0.75;
            ctx.drawImage(flash, gx + ox, top, flash.width / dpr, flash.height / dpr);
            ctx.restore();
          }
          dropGlyph(ctx, ch, gx, top, S, color, a, now, dpr);
        }
        else {
          const bm = glyphBitmap(ch, S, color);
          ctx.drawImage(bm, gx, top, bm.width / dpr, bm.height / dpr);
        }
      }
      cx += (gw + 1) * S;
      i++;
    }
    ctx.restore();
  },

  icon(ctx, f, kind, cx, cy, size, opts = {}) {
    const dpr = dprOf(ctx, f);
    const S = Math.max(1, Math.floor((size * dpr) / G));
    const bm = iconBitmap(kind, S, Math.floor(f.t * 6), opts);
    const s = (S * G) / dpr;
    ctx.save();
    ctx.drawImage(bm, snap(cx - s / 2, dpr), snap(cy - s / 2, dpr), s, s);
    ctx.restore();
  },

  bar(ctx, f, x, y, w, h, frac, opts = {}) {
    const dpr = dprOf(ctx, f);
    const color = col(opts.color ?? 'accent');
    const S = Math.max(3, Math.round(h * dpr * 1.25));
    const s = S / dpr;
    const n = Math.max(1, Math.floor(w / s));
    const x0 = snap(x + (w - n * s) / 2, dpr);
    const y0 = snap(y + h / 2 - s / 2, dpr);
    const on = clamp(frac, 0, 1) * n;
    const full = Math.floor(on);
    ctx.save();
    // the well: dark slots with a faint rim
    ctx.fillStyle = 'rgba(5,6,16,0.75)';
    ctx.fillRect(x0 - 1 / dpr, y0 - 1 / dpr, n * s + 2 / dpr, s + 2 / dpr);
    ctx.fillStyle = 'rgba(150,160,255,0.1)';
    for (let i = full; i < n; i++) ctx.fillRect(x0 + i * s + s * 0.12, y0 + s * 0.12, s * 0.76, s * 0.76);
    const spr = sprite(color, S);
    for (let i = 0; i < full; i++) ctx.drawImage(spr, x0 + i * s, y0, s, s);
    // the next block hovers, falling into its slot as the fraction fills
    const part = on - full;
    if (full < n && part > 0.02) {
      ctx.globalAlpha *= 0.35 + 0.5 * part;
      ctx.drawImage(spr, x0 + full * s, y0 - (1 - part) * s * 0.6, s, s);
    }
    ctx.restore();
  },

  chart(ctx, f, values, x, y, w, h, opts = {}) {
    if (!values.length) return;
    const dpr = dprOf(ctx, f);
    const step = w / Math.max(1, values.length - 1);
    const R = 7;
    const S = Math.max(2, Math.round(Math.min(h / R, step * 0.9) * dpr));
    const s = S / dpr;
    const rows = Math.floor(h / s);
    const bottom = y + h;
    const warm = col(opts.color ?? 'warm');
    const barC = col(opts.barColor ?? 'accent2');
    const sprW = sprite(warm, S);
    const sprB = sprite(barC, S);
    ctx.save();
    const wide = step > s * 2.6 ? 2 : 1;
    values.forEach((v, i) => {
      const cx0 = snap(x + i * step - (s * wide) / 2, dpr);
      for (let m = 0; m < wide; m++) {
      const cx = cx0 + m * s;
      const lvl = Math.round(clamp(v, 0, 1) * (rows - 1));
      const rain = opts.bars ? Math.round(clamp(opts.bars[i] ?? 0, 0, 1) * (rows - 1) * 0.6) : 0;
      // faint stack under the temperature block, rain blocks from the floor
      for (let k = 0; k < lvl; k++) {
        const by = snap(bottom - (k + 1) * s, dpr);
        if (k < rain) {
          ctx.globalAlpha = 0.85;
          ctx.drawImage(sprB, cx, by, s, s);
        } else {
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = warm;
          ctx.fillRect(cx + s * 0.1, by + s * 0.1, s * 0.8, s * 0.8);
        }
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(sprW, cx, snap(bottom - (lvl + 1) * s, dpr), s, s);
      }
    });
    ctx.restore();
  },

  particle(ctx, f, kind, x, y, size, alpha) {
    const dpr = dprOf(ctx, f);
    const S = Math.max(2, Math.round(size * 2.2 * dpr));
    const s = S / dpr;
    const color = { dot: C.blue, puff: C.slate, leaf: C.leaf, spark: C.gold, star: C.cream }[kind] ?? C.cream;
    ctx.save();
    ctx.globalAlpha = clamp(alpha * 2.2, 0, 0.9);
    ctx.drawImage(sprite(color, S), snap(x - s / 2, dpr), snap(y - s / 2, dpr), s, s);
    ctx.restore();
  },
};
