// Pixel style kit: the dashboards drawn like the Pixel face theme. PICO-8 palette, a hand-made
// 5x7 bitmap font with a hard drop shadow, 16x16 pixel-art icons blown up with smoothing off,
// segmented bars, a stepped chart and an LED-grid backdrop. Everything is cached in offscreen
// canvases per size and colour; icons are redrawn only when their animation frame changes.

import { makeKit } from './base.js';

const PAL = {
  black: '#000000', navy: '#1d2b53', plum: '#7e2553', green: '#008751', brown: '#ab5236',
  grey: '#5f574f', silver: '#c2c3c7', white: '#fff1e8', red: '#ff004d', orange: '#ffa300',
  yellow: '#ffec27', lime: '#00e436', blue: '#29adff', lav: '#83769c', pink: '#ff77a8', peach: '#ffccaa',
};
const BG = '#14203f'; // a touch darker than PICO-8 navy so navy can still be drawn on it
const CELLS = 36; // LED cells across the short side, as in the face theme

const base = makeKit({
  colors: {
    bg: BG, fg: PAL.white, dim: PAL.lav, accent: PAL.red, accent2: PAL.blue, warm: PAL.yellow,
    cold: PAL.blue, cloud: PAL.white, night: PAL.navy, moon: PAL.white, moonShade: PAL.grey,
  },
  fontFamily: "ui-monospace, 'DejaVu Sans Mono', 'Droid Sans Mono', 'Courier New', monospace",
});
const colors = base.colors;
const col = (c) => (c && colors[c]) || c || colors.fg;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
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

function capped(map, n) {
  if (map.size > n) map.clear();
  return map;
}

// ---------------------------------------------------------------- 5x7 bitmap font

const GLYPHS = {
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  ':': ['.', '#', '#', '.', '#', '#', '.'],
  '.': ['.', '.', '.', '.', '.', '#', '#'],
  ',': ['..', '..', '..', '..', '..', '.#', '#.'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '%': ['##...', '##..#', '...#.', '..#..', '.#...', '#..##', '...##'],
  '°': ['.#.', '#.#', '.#.', '...', '...', '...', '...'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '-': ['....', '....', '....', '####', '....', '....', '....'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  "'": ['#', '#', '.', '.', '.', '.', '.'],
  ' ': ['...', '...', '...', '...', '...', '...', '...'],
  '~': ['.....', '.....', '.#...', '#.#.#', '...#.', '.....', '.....'],
  '(': ['.#', '#.', '#.', '#.', '#.', '#.', '.#'],
  ')': ['#.', '.#', '.#', '.#', '.#', '.#', '#.'],
  '·': ['.', '.', '.', '#', '.', '.', '.'],
  '=': ['....', '....', '####', '....', '####', '....', '....'],
  '≈': ['.....', '.#...', '#.#.#', '...#.', '.#...', '#.#.#', '...#.'],
  '↑': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'],
  '↓': ['..#..', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'],
};
const ROWS = 7;

const glyphOf = (ch) => GLYPHS[ch] ?? GLYPHS[ch.toUpperCase()] ?? GLYPHS['?'];

/** Device px per font cell: whole pixels once they are big enough, so every cell is identical. */
function cellPx(size, dpr) {
  const p = (size * dpr) / ROWS;
  return p >= 2 ? Math.floor(p + 0.35) : Math.max(0.5, p);
}

/** Advance in cells: every glyph carries one gap cell (half each side), so parts drawn one after
 * another (the clock draws HH, ':', MM separately) space exactly like one string. */
function displayWidthCells(str) {
  let w = 0;
  for (const ch of str) w += glyphOf(ch)[0].length + 1;
  return w;
}

const glyphCache = new Map();
const shadows = new Map();

/** The text colour pushed most of the way to black: a one-cell drop shadow under every glyph. */
function shadowOf(color) {
  let s = shadows.get(color);
  if (s) return s;
  const g = canvas(1, 1).getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  s = `rgb(${(r * 0.28) | 0},${(gg * 0.22) | 0},${(b * 0.3 + 12) | 0})`;
  shadows.set(color, s);
  return s;
}

/** One glyph rendered at `p` device px per cell, in `color`, with a 1-cell hard shadow baked in. */
function glyphBitmap(ch, p, color) {
  const key = `${ch}|${p}|${color}`;
  let cv = glyphCache.get(key);
  if (cv) return cv;
  capped(glyphCache, 600);
  const rows = glyphOf(ch);
  const gw = rows[0].length;
  const sh = p >= 2 ? 1 : 0;
  cv = canvas(gw * p, (ROWS + sh) * p);
  const g = cv.getContext('2d');
  const X = (i) => Math.round(i * p);
  const paint = (dx, dy, fill) => {
    g.fillStyle = fill;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < gw; i++) {
        if (rows[j][i] !== '#') continue;
        g.fillRect(X(i + dx), X(j + dy), X(i + dx + 1) - X(i + dx), X(j + dy + 1) - X(j + dy));
      }
    }
  };
  if (sh) {
    // a whole cell of shadow on small text, a slimmer slab on big digits so strokes stay clean
    const o = p <= 4 ? p : Math.max(4, Math.round(p * 0.25));
    g.fillStyle = shadowOf(color);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < gw; i++) {
        if (rows[j][i] === '#') g.fillRect(X(i), X(j) + o, X(i + 1) - X(i), X(j + 1) - X(j));
      }
    }
  }
  paint(0, 0, color);
  glyphCache.set(key, cv);
  return cv;
}

// ---------------------------------------------------------------- body text: monospace, pixelated

const bodyCache = new Map();
const BODY_FONT = "700 Xpx ui-monospace, 'DejaVu Sans Mono', 'Droid Sans Mono', 'Courier New', monospace";
let capRatio = 0;
let measureCtx = null;

function mctx() {
  if (!measureCtx) measureCtx = canvas(4, 4).getContext('2d');
  if (!capRatio) {
    measureCtx.font = BODY_FONT.replace('X', 100);
    const m = measureCtx.measureText('H');
    capRatio = (m.actualBoundingBoxAscent || 72) / 100;
  }
  return measureCtx;
}

/** Integer upscale k and low-res cap height L so the text is drawn L px tall then blown up k×. */
function bodyScale(size, dpr) {
  const dev = size * dpr;
  const k = Math.max(1, Math.floor(dev / 9));
  return { k, L: dev / k };
}

function bodyWidth(str, size, dpr) {
  const { k, L } = bodyScale(size, dpr);
  const g = mctx();
  g.font = BODY_FONT.replace('X', (L / capRatio).toFixed(2));
  return (Math.ceil(g.measureText(str).width) * k) / dpr;
}

/** The string rendered small, alpha-thresholded to hard pixels, with a 1-px shadow. */
function bodyBitmap(str, size, dpr, color) {
  const { k, L } = bodyScale(size, dpr);
  const key = `${str}|${L.toFixed(2)}|${k}|${color}`;
  let e = bodyCache.get(key);
  if (e) return e;
  capped(bodyCache, 40);
  const g0 = mctx();
  const font = BODY_FONT.replace('X', (L / capRatio).toFixed(2));
  g0.font = font;
  const w = Math.ceil(g0.measureText(str).width) + 2;
  const pad = Math.ceil(L * 0.25) + 1;
  const h = Math.ceil(L * 1.5) + pad * 2;
  const cv = canvas(w + 1, h + 1);
  const g = cv.getContext('2d');
  g.font = font;
  g.fillStyle = color;
  g.textBaseline = 'alphabetic';
  const baseY = pad + L;
  g.fillText(str, 0, baseY);
  const img = g.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  const W = cv.width;
  const lit = new Uint8Array(W * cv.height);
  for (let i = 0; i < lit.length; i++) lit[i] = d[i * 4 + 3] > 100 ? 1 : 0;
  // one solid colour for every lit pixel (no anti-aliased fringes), black shadow down-right
  const probe = canvas(1, 1).getContext('2d');
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, gg, b] = probe.getImageData(0, 0, 1, 1).data;
  for (let y = 0; y < cv.height; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = i * 4;
      if (lit[i]) {
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
      } else if (k > 1 && x > 0 && y > 0 && lit[i - W - 1]) {
        d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = 190;
      } else d[o + 3] = 0;
    }
  }
  g.putImageData(img, 0, 0);
  e = { cv, k, midY: pad + L / 2 };
  bodyCache.set(key, e);
  return e;
}

// ---------------------------------------------------------------- 16x16 pixel-art icons

const N = 16;

/** Tiny raster helpers over a 16x16 canvas context. */
function painter(g) {
  const P = (x, y, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const R = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const disc = (cx, cy, r, c) => {
    g.fillStyle = c;
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) g.fillRect(x, y, 1, 1);
      }
    }
  };
  const spr = (rows, x, y, map) => {
    for (let j = 0; j < rows.length; j++) {
      for (let i = 0; i < rows[j].length; i++) {
        const c = map[rows[j][i]];
        if (c) P(x + i, y + j, c);
      }
    }
  };
  return { P, R, disc, spr, g };
}

const CLOUD_BIG = [
  '.......kkkk.....',
  '......kwwhwk....',
  '..kkk.kwwwwwk...',
  '.kwhwkwwwwwwwkk.',
  '.kwwwwwwwwwwwhwk',
  'kwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwk',
  'kssssssssssssssk',
  '.kkkkkkkkkkkkkk.',
];
const CLOUD_SMALL = [
  '...kkkk....',
  '..kwwhwk...',
  '.kkwwwwwkk.',
  'kwwwwwwwwhk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  '.kkkkkkkkk.',
];

/** The big 16x9 cloud sprite with its top-left at (x, y). */
function cloud(d, x, y, body = PAL.white, shade = PAL.silver, outline = PAL.black, rows = CLOUD_BIG) {
  d.spr(rows, x, y, { k: outline, w: body, h: body === PAL.white ? PAL.peach : PAL.white, s: shade });
}

function sunBody(d, cx, cy, r) {
  d.disc(cx, cy, r + 1, PAL.orange);
  d.disc(cx - 0.5, cy - 0.5, r, PAL.yellow);
  d.P(cx - 2, cy - 2, PAL.white);
  d.P(cx - 1, cy - 2, PAL.white);
  d.P(cx - 2, cy - 1, PAL.white);
}

function sunRays(d, cx, cy, fr) {
  const on = Math.floor(fr / 3) % 2;
  const o = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (const [dx, dy] of o) {
    const n = on ? 2 : 1;
    for (let k = 0; k < n; k++) d.P(cx - 0.5 + dx * (6 + k), cy - 0.5 + dy * (6 + k), PAL.yellow);
  }
  const g = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [dx, dy] of g) {
    d.P(cx - 0.5 + dx * 5, cy - 0.5 + dy * 5, on ? PAL.orange : PAL.yellow);
    if (!on) d.P(cx - 0.5 + dx * 6, cy - 0.5 + dy * 6, PAL.orange);
  }
}

/** Phase-lit moon disc; waxing lights the right side. */
function moonDisc(d, cx, cy, r, phase) {
  const k = Math.cos(phase * Math.PI * 2);
  const waning = phase > 0.5;
  for (let y = Math.floor(cy - r); y < cy + r; y++) {
    for (let x = Math.floor(cx - r); x < cx + r; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r * r) continue;
      const half = Math.sqrt(Math.max(0.01, r * r - dy * dy));
      const xn = (waning ? -dx : dx) / half;
      const lit = xn > k;
      const rim = (dx * dx + dy * dy) > (r - 1) * (r - 1);
      let c = lit ? PAL.white : rim ? PAL.lav : PAL.navy;
      if (lit && ((x - cx > 0.5 && x - cx < 2 && y - cy > 0.5 && y - cy < 2) || (x - cx < -1.5 && x - cx > -3 && y - cy > -3 && y - cy < -1.5))) c = PAL.silver;
      d.P(x, y, c);
    }
  }
}

const BOLT = ['..ooy', '.oyy.', 'oyy..', 'yyyyy', '..yy.', '.yy..', 'yy...', 'y....'];
const QMARK = ['###', '..#', '.#.', '...', '.#.'];
const PERSON = ['.ss.', '.ss.', 'cccc', 'cccc', 'c..c'];
const TREE_TOP = [
  '...gggg...',
  '..gglggg..',
  '.gglllggg.',
  'ggglggggdg',
  'gggggggdgg',
  '.ggggdgdg.',
  '..dgdddd..',
];
const FACTORY = [
  '......kk..',
  '......gg..',
  '#.#.#.gg..',
  '##########',
  '#yy#yy#yy#',
  '##########',
];

const ICONS = {
  clear(d, fr) {
    sunRays(d, 8, 8, fr);
    sunBody(d, 8, 8, 3.6);
  },
  sun(d, fr) {
    ICONS.clear(d, fr);
  },
  'clear-night'(d, fr) {
    moonDisc(d, 7, 8.5, 5.5, 0.2);
    const stars = [[13, 3], [11, 1], [14, 8]];
    stars.forEach(([x, y], i) => {
      const tw = (Math.floor(fr / 4) + i) % 3;
      d.P(x, y, tw ? PAL.yellow : PAL.white);
      if (!tw) {
        d.P(x - 1, y, PAL.orange);
        d.P(x + 1, y, PAL.orange);
        d.P(x, y - 1, PAL.orange);
        d.P(x, y + 1, PAL.orange);
      }
    });
  },
  moon(d, fr, o) {
    moonDisc(d, 8, 8, 7, o.phase ?? 0.5);
  },
  cloudy(d, fr) {
    const s = Math.floor(fr / 8) % 4;
    const off = s === 3 ? 1 : s;
    cloud(d, 3 + off, 1, PAL.silver, PAL.lav, PAL.black, CLOUD_SMALL);
    cloud(d, 0, 6);
  },
  fog(d, fr) {
    for (let i = 0; i < 5; i++) {
      const sh = (Math.floor(fr / 4) + i * 3) % 6;
      for (let x = -6; x < N; x += 6) {
        const xx = x + (i % 2 ? sh : -sh + 6);
        d.R(xx, 3 + i * 2.5, 4, 1, i % 2 ? PAL.silver : PAL.white);
      }
    }
  },
  rain(d, fr) {
    for (let i = 0; i < 4; i++) {
      const x = 3 + i * 3.4;
      const y = 10 + ((fr + i * 5) % 6);
      d.R(x - (y - 10) * 0.3, y, 1, 2, PAL.blue);
    }
    cloud(d, 0, 1);
  },
  snow(d, fr) {
    for (let i = 0; i < 4; i++) {
      const y = 10 + ((Math.floor(fr / 2) + i * 3) % 6);
      const x = 3 + i * 3.4 + ((Math.floor(fr / 4) + i) % 2);
      d.P(x, y, PAL.white);
      if ((i + Math.floor(fr / 2)) % 2) {
        d.P(x - 1, y, PAL.silver);
        d.P(x + 1, y, PAL.silver);
        d.P(x, y - 1, PAL.silver);
        d.P(x, y + 1, PAL.silver);
      }
    }
    cloud(d, 0, 1);
  },
  storm(d, fr) {
    const cyc = fr % 24;
    const flash = cyc < 2 || cyc === 4;
    if (flash || cyc < 8) d.spr(BOLT, 6, 8, { y: flash ? PAL.white : PAL.yellow, o: PAL.orange });
    for (let i = 0; i < 2; i++) d.R(3 + i * 9, 10 + ((fr + i * 3) % 5), 1, 2, PAL.blue);
    cloud(d, 0, 1, flash ? PAL.white : PAL.grey, flash ? PAL.silver : PAL.navy);
  },
  unknown(d, fr) {
    const bob = Math.floor(fr / 6) % 2;
    cloud(d, 0, 4, PAL.lav, PAL.grey);
    d.spr(QMARK, 7, 6 + bob, { '#': PAL.yellow });
  },
  sunrise(d, fr) {
    horizon(d, fr, 1);
  },
  sunset(d, fr) {
    horizon(d, fr, -1);
  },
  people(d, fr) {
    const cols = [[PAL.blue, 1], [PAL.red, 6], [PAL.yellow, 11]];
    cols.forEach(([c, x], i) => {
      const bob = (Math.floor(fr / 3) + i) % 2;
      const y = (i === 1 ? 6 : 8) - bob;
      d.spr(PERSON, x, y, { s: PAL.peach, c });
      if (i === 1) d.R(x, y + 5, 4, 2, c), d.R(x + 1, y + 6, 2, 1, BG);
      else d.R(x, y + 5, 1, 2, c), d.R(x + 3, y + 5, 1, 2, c);
      d.P(x + 1, y, PAL.brown);
      d.P(x + 2, y, PAL.brown);
    });
  },
  baby(d, fr) {
    const rock = [0, 1, 0, -1][Math.floor(fr / 4) % 4];
    const cx = 7 + rock;
    d.disc(cx, 9, 6, PAL.black);
    d.disc(cx, 9, 5, PAL.peach);
    d.R(cx - 2, 3, 2, 1, PAL.brown);
    d.P(cx, 2, PAL.brown);
    const blink = fr % 20 < 2;
    d.R(cx - 3, 8, 1, blink ? 1 : 2, PAL.black);
    d.R(cx + 2, 8, 1, blink ? 1 : 2, PAL.black);
    d.P(cx - 4, 10, PAL.pink);
    d.P(cx + 3, 10, PAL.pink);
    d.R(cx - 1, 11, 2, 1, PAL.red);
    if (Math.floor(fr / 4) % 2) d.spr(['#.#', '###', '.#.'], 12, 1, { '#': PAL.pink });
    else d.spr(['#.#.', '####', '.##.'], 12, 1, { '#': PAL.red });
  },
  smoke(d, fr) {
    for (let i = 0; i < 4; i++) {
      const p = ((fr / 16) + i / 4) % 1;
      const r = 0.9 + p * 1.6;
      d.disc(12.5 - p * 5, 6 - p * 6, r, p > 0.6 ? PAL.grey : PAL.silver);
    }
    d.spr(FACTORY, 3, 8, { '#': PAL.grey, g: PAL.lav, k: PAL.black, y: (fr % 16) < 12 ? PAL.yellow : PAL.orange });
  },
  tree(d, fr) {
    const sway = [0, 0, 1, 0][Math.floor(fr / 5) % 4];
    d.R(7, 10, 2, 5, PAL.brown);
    d.P(7, 14, PAL.plum);
    d.R(4, 15, 8, 1, PAL.green);
    d.spr(TREE_TOP.slice(0, 3), 3 + sway, 2, { g: PAL.green, l: PAL.lime, d: '#00603a' });
    d.spr(TREE_TOP.slice(3), 3, 5, { g: PAL.green, l: PAL.lime, d: '#00603a' });
    const p = (fr % 24) / 24;
    d.P(13 + Math.round(Math.sin(p * 9)), 5 + p * 10, PAL.lime);
  },
  orbit(d, fr) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      if (i % 2) d.P(7.5 + Math.cos(a) * 7, 7.5 + Math.sin(a) * 3.6, PAL.lav);
    }
    sunBody(d, 8, 8, 2);
    const a = (fr / 48) * Math.PI * 2;
    const x = Math.round(7 + Math.cos(a) * 7);
    const y = Math.round(7 + Math.sin(a) * 3.6);
    d.R(x, y, 2, 2, PAL.blue);
    d.P(x, y, PAL.lime);
  },
  bolt(d, fr) {
    const cyc = fr % 14;
    const flash = cyc < 2;
    d.spr(['....ooyy', '...oyyy.', '..oyyy..', '.oyyyyyy', 'oyyyyyy.', '...yyy..', '..yyy...', '..yy....', '.yy.....', '.y......'], 4, 3,
      { y: flash ? PAL.white : PAL.yellow, o: flash ? PAL.yellow : PAL.orange });
    if (flash) {
      d.P(2, 4, PAL.yellow);
      d.P(13, 11, PAL.yellow);
      d.P(12, 3, PAL.white);
    }
  },
};

function horizon(d, fr, dir) {
  const k = Math.floor(fr / 6) % 4; // 0..3 steps of rising (or setting)
  const lift = dir > 0 ? k : 3 - k;
  const cy = 12 - lift;
  d.g.save();
  d.g.beginPath();
  d.g.rect(0, 0, N, 10);
  d.g.clip();
  for (const [dx, dy] of [[0, -1], [-1, -1], [1, -1]]) d.P(7.5 + dx * 6, cy - 0.5 + dy * 6, PAL.yellow);
  sunBody(d, 8, cy, 4);
  d.g.restore();
  d.R(0, 10, N, 1, PAL.orange);
  d.R(2, 11, 3, 1, PAL.plum);
  d.R(9, 11, 5, 1, PAL.plum);
  // arrow
  const ay = 12;
  if (dir > 0) d.spr(['..#..', '.###.', '#.#.#', '..#..'], 6, ay, { '#': PAL.white });
  else d.spr(['..#..', '#.#.#', '.###.', '..#..'], 6, ay, { '#': PAL.white });
}

const iconCache = new Map();

function iconBitmap(kind, fr, opts) {
  const phase = kind === 'moon' ? Math.round((opts.phase ?? 0.5) * 64) : 0;
  const key = `${kind}|${phase}`;
  let e = iconCache.get(key);
  if (!e) {
    capped(iconCache, 64);
    const cv = canvas(N, N);
    e = { cv, fr: -1, d: painter(cv.getContext('2d')) };
    iconCache.set(key, e);
  }
  if (e.fr !== fr) {
    e.d.g.clearRect(0, 0, N, N);
    (ICONS[kind] ?? ICONS.unknown)(e.d, fr, { phase: phase / 64 });
    e.fr = fr;
  }
  return e.cv;
}

// ---------------------------------------------------------------- backdrop

const bgCache = new Map();

function backdrop(f, dpr) {
  const key = `${f.w}|${f.h}|${dpr}`;
  let cv = bgCache.get(key);
  if (cv) return cv;
  capped(bgCache, 12);
  const W = Math.round(f.w * dpr);
  const H = Math.round(f.h * dpr);
  cv = canvas(W, H);
  const g = cv.getContext('2d');
  g.fillStyle = BG;
  g.fillRect(0, 0, W, H);
  const cell = Math.min(W, H) / CELLS;
  if (cell >= 4) {
    // LED matrix: faint dark seams between cells, like the face theme
    g.fillStyle = 'rgba(0,0,0,0.22)';
    const seam = Math.max(1, Math.round(cell / 12));
    for (let x = cell; x < W; x += cell) g.fillRect(Math.round(x) - seam, 0, seam, H);
    for (let y = cell; y < H; y += cell) g.fillRect(0, Math.round(y) - seam, W, seam);
  }
  bgCache.set(key, cv);
  return cv;
}

// ---------------------------------------------------------------- the kit

function measure(ctx, f, str, size, opts = {}) {
  const dpr = dprOf(ctx, f);
  if (opts.role === 'body') return bodyWidth(str, size, dpr);
  return (displayWidthCells(str) * cellPx(size, dpr)) / dpr;
}

function drawImageCrisp(ctx, img, x, y, w, h) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, w, h);
}

export default {
  ...base,
  colors,

  background(ctx, f) {
    const dpr = dprOf(ctx, f);
    ctx.drawImage(backdrop(f, dpr), 0, 0, f.w, f.h);
  },

  measure,

  text(ctx, f, str, x, y, size, opts = {}) {
    if (!str) return;
    const dpr = dprOf(ctx, f);
    const color = col(opts.color);
    const align = opts.align ?? 'center';
    const w = measure(ctx, f, str, size, opts);
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.save();
    ctx.globalAlpha *= opts.alpha ?? 1;
    ctx.imageSmoothingEnabled = false;
    if (opts.role === 'body') {
      const e = bodyBitmap(str, size, dpr, color);
      const k = e.k / dpr;
      ctx.drawImage(e.cv, snap(x0, dpr), snap(y - e.midY * k, dpr), e.cv.width * k, e.cv.height * k);
    } else {
      const p = cellPx(size, dpr);
      const top = snap(y - (ROWS * p) / dpr / 2, dpr);
      let cx = snap(x0, dpr) * dpr + p / 2;
      for (const ch of str) {
        const gw = glyphOf(ch)[0].length;
        if (ch !== ' ') {
          const bm = glyphBitmap(ch, p, color);
          ctx.drawImage(bm, Math.round(cx) / dpr, top, bm.width / dpr, bm.height / dpr);
        }
        cx += (gw + 1) * p;
      }
    }
    ctx.restore();
  },

  icon(ctx, f, kind, cx, cy, size, opts = {}) {
    const dpr = dprOf(ctx, f);
    const fr = Math.floor(f.t * 8);
    const bm = iconBitmap(kind, fr, opts);
    let q = (size * dpr) / N;
    if (q >= 1) q = Math.floor(q);
    const s = (q * N) / dpr;
    ctx.save();
    drawImageCrisp(ctx, bm, snap(cx - s / 2, dpr), snap(cy - s / 2, dpr), s, s);
    ctx.restore();
  },

  bar(ctx, f, x, y, w, h, frac, opts = {}) {
    const dpr = dprOf(ctx, f);
    const color = col(opts.color ?? 'accent');
    const u = Math.max(1, Math.round((h * dpr) / 6)) / dpr; // one "pixel" of the bar
    x = snap(x, dpr);
    y = snap(y, dpr);
    w = snap(w, dpr);
    h = Math.max(u * 4, snap(h, dpr));
    ctx.save();
    // frame: black outline, dim inner track
    ctx.fillStyle = '#000000';
    ctx.fillRect(x - u, y - u, w + 2 * u, h + 2 * u);
    ctx.fillStyle = PAL.navy;
    ctx.fillRect(x, y, w, h);
    // segments
    const seg = Math.max(u * 2, Math.round((h * 0.8 * dpr)) / dpr);
    const n = Math.max(1, Math.floor((w - u) / (seg + u)));
    const segW = (w - u - n * u) / n;
    const on = clamp(frac, 0, 1) * n;
    const full = Math.floor(on);
    const blink = Math.floor(f.t * 3) % 2;
    for (let i = 0; i < n; i++) {
      const sx = snap(x + u + i * (segW + u), dpr);
      const sw = snap(x + u + (i + 1) * (segW + u), dpr) - u - sx;
      if (i < full || (i === full && on - full > 0.02 && blink)) {
        ctx.fillStyle = color;
        ctx.fillRect(sx, y + u, sw, h - 2 * u);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(sx, y + u, sw, u);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(sx, y + h - 2 * u, sw, u);
      } else {
        ctx.fillStyle = 'rgba(131,118,156,0.18)';
        ctx.fillRect(sx, y + u, sw, h - 2 * u);
      }
    }
    ctx.restore();
  },

  chart(ctx, f, values, x, y, w, h, opts = {}) {
    if (!values.length) return;
    const dpr = dprOf(ctx, f);
    const u = Math.max(2, Math.round((h * dpr) / 22)) / dpr; // chart pixel
    const step = w / Math.max(1, values.length - 1);
    const line = col(opts.color ?? 'warm');
    const qy = (v) => y + Math.round(((1 - clamp(v, 0, 1)) * h) / u) * u;
    ctx.save();
    // rain chance: stacked pixel columns
    if (opts.bars) {
      ctx.fillStyle = col(opts.barColor ?? 'accent2');
      const bw = Math.max(u, Math.round((step * 0.45) / u) * u);
      opts.bars.forEach((b, i) => {
        const n = Math.round((b * h * 0.6) / u);
        const bx = snap(x + i * step - bw / 2, dpr);
        for (let k = 0; k < n; k++) {
          ctx.globalAlpha = 0.35 + 0.4 * b;
          ctx.fillRect(bx, snap(y + h - (k + 1) * u, dpr), bw, u - 1 / dpr);
        }
      });
      ctx.globalAlpha = 1;
    }
    // temperature: a stepped pixel line with a dithered fill under it
    const cols = Math.max(2, Math.floor(w / u));
    const ys = new Float32Array(cols + 1);
    for (let i = 0; i <= cols; i++) {
      const fx = ((i * u) / w) * (values.length - 1);
      const i0 = Math.min(values.length - 1, Math.floor(fx));
      const i1 = Math.min(values.length - 1, i0 + 1);
      const v = values[i0] + (values[i1] - values[i0]) * (fx - i0);
      ys[i] = qy(v);
    }
    ctx.fillStyle = PAL.orange;
    ctx.globalAlpha = 0.35;
    for (let i = 0; i <= cols; i++) {
      for (let yy = ys[i] + u * 2, r = 0; yy < y + h; yy += u, r++) {
        if ((i + r) % 2) ctx.fillRect(snap(x + i * u, dpr), snap(yy, dpr), u, u);
      }
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i <= cols; i++) {
      const px = snap(x + i * u, dpr);
      const top = Math.min(ys[i], i ? ys[i - 1] : ys[i]);
      const bot = Math.max(ys[i], i ? ys[i - 1] : ys[i]);
      ctx.fillStyle = '#000000';
      ctx.fillRect(px, snap(top + u, dpr), u, bot - top + u);
      ctx.fillStyle = line;
      ctx.fillRect(px, snap(top, dpr), u, bot - top + u);
    }
    // sample points: white 2x2 pixels
    values.forEach((v, i) => {
      const px = snap(x + i * step - u, dpr);
      const py = qy(v) - u / 2;
      ctx.fillStyle = '#000000';
      ctx.fillRect(px + u / 2, snap(py + u / 2, dpr), u * 2, u * 2);
      ctx.fillStyle = PAL.white;
      ctx.fillRect(px, snap(py - u / 2, dpr), u * 2, u * 2);
    });
    ctx.restore();
  },

  particle(ctx, f, kind, x, y, size, alpha) {
    const dpr = dprOf(ctx, f);
    const u = Math.max(1, Math.round(size * 0.9 * dpr)) / dpr;
    // snap to the particle's own pixel grid so motion steps like a sprite
    const px = Math.round(x / u) * u;
    const py = Math.round(y / u) * u;
    ctx.save();
    ctx.globalAlpha = clamp(alpha * 1.6, 0, 1);
    if (kind === 'star' || kind === 'spark') {
      const tw = kind === 'spark' || (Math.floor(f.t * 3 + x * 0.1) % 4 === 0);
      ctx.fillStyle = kind === 'spark' ? PAL.yellow : PAL.white;
      ctx.fillRect(px, py, u, u);
      if (tw) {
        ctx.fillStyle = kind === 'spark' ? PAL.orange : PAL.lav;
        ctx.fillRect(px - u, py, u, u);
        ctx.fillRect(px + u, py, u, u);
        ctx.fillRect(px, py - u, u, u);
        ctx.fillRect(px, py + u, u, u);
      }
    } else if (kind === 'leaf') {
      const flip = Math.floor(f.t * 2 + x * 0.05) % 2;
      ctx.fillStyle = PAL.lime;
      ctx.fillRect(px, py, u, u);
      ctx.fillStyle = PAL.green;
      ctx.fillRect(px + (flip ? u : -u), py + u, u, u);
    } else if (kind === 'puff') {
      ctx.fillStyle = PAL.silver;
      ctx.fillRect(px, py, u * 2, u * 2);
      ctx.fillStyle = PAL.lav;
      ctx.fillRect(px + u, py + u, u, u);
    } else {
      ctx.fillStyle = PAL.blue;
      ctx.fillRect(px, py, u, u);
    }
    ctx.restore();
  },
};
