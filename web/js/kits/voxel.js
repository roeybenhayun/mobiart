// Voxel style kit: the dashboards built from chunky bevelled cubes, matching themes/voxel.js.
// Display text is a 5×7 block font whose every pixel is a little cube (lit top, mid front, shaded
// side, procedural texture); changed glyphs pop their cubes back in with an overshoot. Casual sits
// in a sky that runs across the whole wall with a turf ledge at the bottom; world sits on a
// continuous clay-tile wall. Cube sprites, glyph bitmaps, backdrops and the chart are cached in
// offscreen canvases at device resolution, so a frame is mostly drawImage calls.

import { makeKit } from './base.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------------------------------------------------------------- colour + textures

const T = 10; // texels per block face

const rgbCache = new Map();
function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [n >> 16, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Shade a hex colour by a factor (1 = same, >1 lighter, <1 darker). */
function tone(hex, k) {
  const [r, g, b] = rgb(hex);
  const f = (v) => clamp(Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k), 0, 255);
  return [f(r), f(g), f(b)];
}
const css = ([r, g, b]) => `rgb(${r},${g},${b})`;

/** Build a T×T texture; `paint(x, y, r)` returns a hex string, an [r,g,b(,a)] array, or null. */
function tex(seed, paint, size = T) {
  const c = mk(size, size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const r = rng(seed);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let col = paint(x, y, r);
      if (!col) continue;
      if (typeof col === 'string') col = rgb(col);
      const o = (y * size + x) * 4;
      img.data[o] = col[0];
      img.data[o + 1] = col[1];
      img.data[o + 2] = col[2];
      img.data[o + 3] = col[3] ?? 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

const speckle = (base, amt, flecks = []) => (x, y, r) => {
  const p = r();
  let acc = 0;
  for (const [col, w] of flecks) {
    acc += w;
    if (p < acc) return col;
  }
  return tone(base, 1 + (r() - 0.5) * amt);
};

// Same original palette as the face theme: clay, moss, loam, granite, ore, water, wool.
const C = {
  wall: '#cf8e67', clay: '#ecb58c', moss: '#5aa845', moss2: '#4a9038', mossHi: '#86c95a',
  loam: '#7a5035', loamLo: '#5b3923', loamHi: '#93694a', granite: '#8d8890',
  water: '#3d8be0', snow: '#f3f7fc', wool: '#3aa9b8', moon: '#efe6b8', sun: '#ffcd3c',
  cloud: '#f3f6f9', storm: '#9aa5b3', oreT: '#46e0cc', petalP: '#ff7aa5', leaf: '#4f9e3a', bark: '#7d5a3a',
};

let MAT = null;

function buildMaterials() {
  const loamP = speckle(C.loam, 0.16, [[C.loamLo, 0.14], [C.loamHi, 0.1], ['#a39484', 0.025]]);
  const mossTop = speckle(C.moss, 0.2, [[C.moss2, 0.22], [C.mossHi, 0.12], ['#a6d65e', 0.03]]);
  const clayP = (base) => speckle(base, 0.07, [[tone(base, 0.9), 0.08], [tone(base, 1.08), 0.06]]);
  const graniteP = speckle(C.granite, 0.14, [['#b48782', 0.08], ['#4a4650', 0.1], ['#c9c5cb', 0.05]]);
  const m = {};
  const def = (name, front, top = front, side = front, extra = {}) => (m[name] = { front, top, side, ...extra });
  const one = (name, seed, p, extra) => {
    const t = tex(seed, p);
    def(name, t, t, t, extra);
  };
  one('loam', 11, loamP);
  const r0 = rng(14);
  const drip = Array.from({ length: T }, () => 2 + (r0() < 0.5 ? 1 : 0) + (r0() < 0.18 ? 1 : 0));
  const turfF = tex(13, (x, y, r) => {
    if (y < drip[x]) return tone(y === 0 ? C.mossHi : C.moss, 1 + (r() - 0.5) * 0.18);
    if (y === drip[x] && r() < 0.45) return tone(C.moss, 0.7);
    return loamP(x, y, r);
  });
  def('turf', turfF, tex(15, mossTop), turfF);
  one('snow', 22, speckle(C.snow, 0.05, [['#dce7f3', 0.14], ['#ffffff', 0.1]]));
  one('granite', 24, graniteP);
  one('wall', 27, clayP(C.wall), { flat: true });
  one('wall2', 28, clayP('#c98862'), { flat: true });
  one('clay', 29, clayP(C.clay));
  one('water', 42, (x, y, r) => {
    if ((x === 1 || x === 2) && (y === 1 || y === 2)) return [225, 245, 255, 240];
    const c = tone(C.water, 1 + (r() - 0.5) * 0.2 + (y < 4 ? 0.18 : 0));
    return [c[0], c[1], c[2], 235];
  });
  one('wool', 43, (x, y, r) => tone((x + y * 2) % 5 === 0 || (x * 3 + y) % 7 === 0 ? '#67c9d3' : C.wool, 1 + (r() - 0.5) * 0.1));
  one('woolLo', 60, (x, y, r) => tone((x + y) % 4 === 0 ? '#2f96a4' : '#25808e', 1 + (r() - 0.5) * 0.1));
  one('woolW', 44, (x, y, r) => tone((x + y * 2) % 5 === 0 ? '#dfe9f5' : '#f6f3ee', 1 + (r() - 0.5) * 0.05));
  one('moon', 45, (x, y, r) => {
    const crater = (x - 3) ** 2 + (y - 3) ** 2 < 3 || (x - 7) ** 2 + (y - 6) ** 2 < 2 || (x === 3 && y === 7);
    return tone(crater ? '#d6c98c' : C.moon, 1 + (r() - 0.5) * 0.06);
  });
  one('moonDark', 58, speckle('#6a76a8', 0.1, [['#5e6a9c', 0.2], ['#7a86b6', 0.1]]));
  one('sun', 46, (x, y, r) => tone(x === 0 || y === 0 || x === 9 || y === 9 ? '#ffb22a' : C.sun, 1 + (r() - 0.5) * 0.1));
  one('cloud', 47, speckle(C.cloud, 0.04, [['#e1e7ee', 0.15]]));
  one('storm', 48, speckle(C.storm, 0.08, [['#86919f', 0.18]]));
  one('smoke', 49, speckle('#6f7480', 0.1, [['#5d626d', 0.2]]));
  one('petalP', 51, speckle(C.petalP, 0.1, [['#ff9dbd', 0.2]]));
  one('leaf', 55, speckle(C.leaf, 0.16, [['#6cbd4c', 0.2], ['#3b7a2c', 0.15]]));
  one('leaf2', 56, speckle('#3f8a30', 0.16, [['#57a83f', 0.15], ['#2f6a24', 0.15]]));
  one('bark', 57, (x, y, r) => tone(x % 3 === 0 ? '#5e4129' : C.bark, 1 + (r() - 0.5) * 0.12));
  one('oreT', 25, (x, y, r) => (((x * 7 + y * 3) % 11 < 2) ? tone(C.oreT, 1.3) : tone(C.oreT, 0.9 + r() * 0.15)));
  one('star', 59, speckle('#fff6d0', 0.04, [['#ffffff', 0.3]]));
  return m;
}

/** Material by name, or a plain textured block for any '#rrggbb' colour. */
function mat(name) {
  if (!MAT) MAT = buildMaterials();
  let m = MAT[name];
  if (!m) {
    const hex = /^#[0-9a-f]{6}$/i.test(name) ? name : '#ff00ff';
    const t = tex(parseInt(hex.slice(1), 16) % 997, speckle(hex, 0.08, [[tone(hex, 0.9), 0.09], [tone(hex, 1.1), 0.07]]));
    m = MAT[name] = { front: t, top: t, side: t };
  }
  return m;
}

// ---------------------------------------------------------------- cube sprites (device px)

const sprites = new Map();

/** A w×h cube with extrusion `dep` toward the upper right, prerendered (front at (0, dep)). */
function sprite(name, w, h, dep) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  dep = Math.max(0, Math.round(dep));
  const key = `${name}|${w}|${h}|${dep}`;
  let s = sprites.get(key);
  if (s) return s;
  const M = mat(name);
  s = mk(w + dep, h + dep);
  const g = s.getContext('2d');
  g.imageSmoothingEnabled = Math.min(w, h) < T;
  const sw = h < w ? T : (T * w) / h;
  const sh = h < w ? (T * h) / w : T;
  const line = Math.max(1, Math.round(Math.min(w, h) / 40));
  if (dep > 0) {
    g.setTransform(w / T, 0, dep / T, -dep / T, 0, dep);
    g.drawImage(M.top, 0, 0, sw, T, 0, 0, T, T);
    g.fillStyle = 'rgba(255,250,235,0.26)';
    g.fillRect(0, 0, T, T);
    g.setTransform(dep / T, -dep / T, 0, h / T, w, dep);
    g.drawImage(M.side, T - sw, 0, sw, sh, 0, 0, T, T);
    g.fillStyle = 'rgba(20,10,30,0.36)';
    g.fillRect(0, 0, T, T);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  g.drawImage(M.front, 0, 0, sw, sh, 0, dep, w, h);
  if (Math.min(w, h) >= 3) {
    const bv = Math.max(1, Math.round(Math.min(w, h) / T));
    const flat = M.flat;
    g.fillStyle = flat ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.2)';
    g.fillRect(0, dep, w, bv);
    g.fillRect(0, dep + bv, bv, h - bv);
    g.fillStyle = flat ? 'rgba(0,0,0,0.07)' : 'rgba(0,0,0,0.2)';
    g.fillRect(0, dep + h - bv, w, bv);
    g.fillRect(w - bv, dep, bv, h - bv);
    g.strokeStyle = flat ? 'rgba(90,40,20,0.13)' : Math.min(w, h) < 16 ? 'rgba(30,15,10,0.3)' : 'rgba(30,15,10,0.45)';
    g.lineWidth = line;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(line / 2, dep + h - line / 2);
    g.lineTo(line / 2, dep + line / 2);
    if (dep > 0) {
      g.lineTo(dep + line / 2, line / 2);
      g.lineTo(w + dep - line / 2, line / 2);
      g.lineTo(w + dep - line / 2, h - line / 2);
    } else g.lineTo(w - line / 2, line / 2);
    g.lineTo(w - line / 2, dep + h - line / 2);
    g.closePath();
    g.moveTo(line / 2, dep + line / 2);
    g.lineTo(w - line / 2, dep + line / 2);
    g.lineTo(w - line / 2, dep + h - line / 2);
    if (dep > 0) {
      g.moveTo(w - line / 2, dep + line / 2);
      g.lineTo(w + dep - line / 2, line / 2);
    }
    g.stroke();
  }
  if (sprites.size > 3000) sprites.clear();
  sprites.set(key, s);
  return s;
}

let S = 1; // device px per CSS px for the current call

function scaleOf(ctx) {
  const m = ctx.getTransform ? ctx.getTransform() : null;
  return (m && Math.hypot(m.a, m.b)) || 1;
}
const snap = (v) => Math.round(v * S) / S;

/** Draw a cube with its front face's top-left at (x, y), all in CSS px. k scales about its centre. */
function cube(ctx, name, x, y, w, h, dep, k = 1) {
  const D = Math.round(dep * S);
  const s = sprite(name, w * S, h * S, D);
  if (k === 1) ctx.drawImage(s, snap(x), Math.round(y * S - D) / S, s.width / S, s.height / S);
  else {
    const cw = s.width / S;
    const chh = s.height / S;
    ctx.drawImage(s, x + (cw * (1 - k)) / 2, y - D / S + (chh * (1 - k)) / 2, cw * k, chh * k);
  }
}

/** Queue a cube whose *visual* box (front + top + side) is centred at (cx, cy). */
function centred(list, m, cx, cy, w, h, d, extra) {
  list.push({ m, x: cx - (w + d) / 2, y: cy - (h - d) / 2, w, h, d, ...extra });
}

/** Queue a pattern of cubes: rows of chars, '.' empty, others looked up in `mats`. */
function pattern(list, rows, x0, y0, u, mats, d = u * 0.32, extra) {
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch === '.' || ch === ' ') continue;
      const m = typeof mats === 'string' ? mats : mats[ch];
      if (m) list.push({ m, x: x0 + c * u, y: y0 + r * u, w: u, h: u, d, ...extra });
    }
  }
}

/** Draw queued cubes back to front (bottom rows first, then left to right). */
function flush(ctx, list) {
  list.sort((a, b) => (a.z || 0) - (b.z || 0) || b.y + b.h - (a.y + a.h) || a.x - b.x);
  const base = ctx.globalAlpha;
  for (const b of list) {
    ctx.globalAlpha = base * (b.a ?? 1);
    cube(ctx, b.m, b.x, b.y, b.w, b.h, b.d ?? b.w * 0.32);
  }
  ctx.globalAlpha = base;
}

// ---------------------------------------------------------------- block font (5×7)

const G = (...rows) => rows;
const FONT = {
  0: G('.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'),
  1: G('..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'),
  2: G('.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'),
  3: G('####.', '....#', '....#', '.###.', '....#', '....#', '####.'),
  4: G('...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'),
  5: G('#####', '#....', '####.', '....#', '....#', '#...#', '.###.'),
  6: G('..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'),
  7: G('#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'),
  8: G('.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'),
  9: G('.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'),
  A: G('.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'),
  B: G('####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'),
  C: G('.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'),
  D: G('####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'),
  E: G('#####', '#....', '#....', '####.', '#....', '#....', '#####'),
  F: G('#####', '#....', '#....', '####.', '#....', '#....', '#....'),
  G: G('.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'),
  H: G('#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'),
  I: G('###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'),
  J: G('..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'),
  K: G('#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'),
  L: G('#....', '#....', '#....', '#....', '#....', '#....', '#####'),
  M: G('#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'),
  N: G('#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'),
  O: G('.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'),
  P: G('####.', '#...#', '#...#', '####.', '#....', '#....', '#....'),
  Q: G('.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'),
  R: G('####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'),
  S: G('.####', '#....', '#....', '.###.', '....#', '....#', '####.'),
  T: G('#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'),
  U: G('#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'),
  V: G('#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'),
  W: G('#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'),
  X: G('#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'),
  Y: G('#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'),
  Z: G('#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'),
  ' ': G('...', '...', '...', '...', '...', '...', '...'),
  ':': G('.', '#', '.', '.', '.', '#', '.'),
  '.': G('.', '.', '.', '.', '.', '.', '#'),
  ',': G('..', '..', '..', '..', '..', '.#', '#.'),
  '/': G('....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'),
  '%': G('##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'),
  '°': G('###', '#.#', '###', '...', '...', '...', '...'),
  '+': G('.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'),
  '-': G('....', '....', '....', '####', '....', '....', '....'),
  '?': G('.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'),
  '!': G('#', '#', '#', '#', '#', '.', '#'),
  "'": G('#', '#', '.', '.', '.', '.', '.'),
  '~': G('.....', '.....', '.#...', '#.#.#', '...#.', '.....', '.....'),
  '↑': G('..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'),
  '↓': G('..#..', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'),
  '*': G('.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'),
  '(': G('.#', '#.', '#.', '#.', '#.', '#.', '.#'),
  ')': G('#.', '.#', '.#', '.#', '.#', '.#', '#.'),
};

const glyphOf = (ch) => FONT[ch] ?? FONT[ch.toUpperCase()] ?? null;
const colsOf = (ch) => (glyphOf(ch)?.[0].length ?? 5);

/** Cell size in CSS px for cap height `size`: whole device pixels, never larger than size/7. */
const cellOf = (size) => {
  const c = (size * S) / 7;
  // big text snaps to whole device pixels (crisp cubes); small text keeps its exact size
  return (c < 6 ? Math.max(1, c) : Math.floor(c)) / S;
};
const depOf = (C) => (C >= 3 ? Math.max(1, Math.round(C * 0.34)) : C >= 2 ? 1 : 0);
const shOf = (C) => Math.max(1, Math.round(C * 0.28));
const outOf = (C) => Math.max(1, Math.round(C * 0.12));

const glyphs = new Map();

/** Cached bitmap of one glyph: a drop shadow plus its cubes, front origin at (0, dep). */
function glyphBitmap(ch, C, hex) {
  const key = `${ch}|${C}|${hex}`;
  let b = glyphs.get(key);
  if (b) return b;
  const rows = glyphOf(ch);
  const cols = colsOf(ch);
  const dep = depOf(C);
  const sh = shOf(C);
  const o = outOf(C);
  b = mk(cols * C + dep + sh + o * 2, 7 * C + dep + sh + o * 2);
  const g = b.getContext('2d');
  g.translate(o, o);
  if (rows) {
    const each = (fn) => {
      for (let r = 0; r < 7; r++) for (let c = 0; c < cols; c++) if (rows[r][c] === '#') fn(c * C, dep + r * C);
    };
    // dark mortar outline + drop shadow keep thin glyphs readable on sky and clay
    g.fillStyle = 'rgba(22,26,52,0.5)';
    each((x, y) => g.fillRect(x + sh, y + sh, C, C));
    g.fillStyle = 'rgba(22,26,52,0.55)';
    each((x, y) => g.fillRect(x - o, y - o - dep, C + dep + o * 2, C + dep + o * 2));
    const s = sprite(hex, C, C, dep);
    for (let r = 6; r >= 0; r--) for (let c = 0; c < cols; c++) if (rows[r][c] === '#') g.drawImage(s, c * C, r * C);
  } else {
    // anything outside the block font: a bold canvas glyph with the same block shadow
    g.font = `900 ${(7 * C) / 0.72}px 'Arial Black', Roboto, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(25,20,45,0.45)';
    g.fillText(ch, (cols * C) / 2 + sh, dep + 3.5 * C + sh);
    g.fillStyle = hex;
    g.fillText(ch, (cols * C) / 2, dep + 3.5 * C);
  }
  if (glyphs.size > 1500) glyphs.clear();
  glyphs.set(key, b);
  return b;
}

const easeBack = (p) => {
  const c1 = 1.9;
  return 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2;
};
const POP = 0.34; // seconds per cube pop

/** Draw one glyph's cubes individually, each popping in after its own delay since `t0`. */
function popGlyph(ctx, ch, x, y, C, hex, age, u) {
  const rows = glyphOf(ch);
  if (!rows) return;
  const cols = rows[0].length;
  const dep = depOf(C);
  const base = ctx.globalAlpha;
  const s = sprite(hex, C, C, dep);
  for (let r = 6; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      if (rows[r][c] !== '#') continue;
      const p = clamp((age - (6 - r) * 0.025 - c * 0.012) / POP, 0, 1);
      const k = 0.35 + 0.65 * easeBack(p);
      const w = s.width * u * k;
      const h = s.height * u * k;
      const cx = x + (c * C + s.width / 2) * u;
      const cy = y + (r * C + s.height / 2) * u - (1 - p) ** 2 * C * u * 1.5;
      ctx.globalAlpha = base * Math.min(1, 0.35 + p * 3);
      ctx.drawImage(s, cx - w / 2, cy - h / 2, w, h);
    }
  }
  ctx.globalAlpha = base;
}

// ---------------------------------------------------------------- per-canvas state

const states = new WeakMap();
function stateOf(ctx) {
  let s = states.get(ctx);
  if (!s) states.set(ctx, (s = { fields: new Map(), bgKey: '', bg: null, chartKey: '', chart: null }));
  return s;
}

/**
 * Which glyphs of a keyed field are popping. A changed glyph pops, unless the field is moving
 * (odometer wheels roll instead) or changes too fast for a pop to read (fast odometer digits).
 */
function popTimes(ctx, f, key, str, x, y) {
  const st = stateOf(ctx).fields;
  const t = f.t;
  let e = st.get(key);
  if (!e) {
    e = { str, x, y, last: t, at: Array.from(str, () => ((f.themeAge ?? 10) < 1.2 ? t - (f.themeAge ?? 0) : -1e9)) };
    st.set(key, e);
    return e.at;
  }
  if (e.str !== str) {
    const moving = Math.abs(e.x - x) > 0.5 || Math.abs(e.y - y) > 0.5;
    const quick = t - e.last < 0.6;
    const same = e.str.length === str.length;
    e.at = Array.from(str, (ch, i) => (same && e.str[i] === ch ? e.at[i] ?? -1e9 : moving || quick ? -1e9 : t));
    e.str = str;
    e.last = t;
  }
  e.x = x;
  e.y = y;
  return e.at;
}

// ---------------------------------------------------------------- icons

const W_ = { cloud: ['...###..', '.######.', '########', '.######.'], small: ['.##..', '#####', '.###.'] };

function cloudAt(list, cx, cy, width, m, shape = W_.cloud, extra) {
  const u = width / shape[0].length;
  pattern(list, shape, cx - width / 2, cy - (shape.length * u) / 2, u, m, u * 0.38, extra);
}

const step = (v, q) => Math.round(v / q) * q;

function sunIcon(list, ctx, f, cx, cy, s) {
  const pulse = Math.sin(f.t * 3) > 0 ? 1 : 0;
  const core = s * 0.42;
  const d = s * 0.1;
  ctx.fillStyle = `rgba(255,214,90,${0.16 + 0.1 * pulse})`;
  const g1 = core * (0.75 + 0.1 * pulse);
  ctx.fillRect(snap(cx - g1), snap(cy - g1), snap(g1 * 2), snap(g1 * 2));
  centred(list, 'sun', cx, cy, core, core, d, { z: 1 });
  const r = s * 0.11;
  // rays: cardinal and diagonal cubes that step in and out alternately
  for (let i = 0; i < 8; i++) {
    const diag = i % 2;
    const dx = Math.round(Math.cos((i / 8) * TAU));
    const dy = Math.round(Math.sin((i / 8) * TAU));
    const dist = s * (diag ? 0.3 : 0.4) + (diag === pulse ? s * 0.035 : 0);
    centred(list, 'sun', cx + dx * dist, cy + dy * dist, r, r, r * 0.35);
  }
}

function moonIcon(list, cx, cy, s, phase, bob = 0) {
  const N = 9;
  const u = s / N;
  const x0 = cx - (N * u) / 2 - u * 0.15;
  const y0 = cy - (N * u) / 2 + u * 0.15 + bob;
  const k = Math.cos(phase * TAU);
  const waning = phase > 0.5;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const dx = i - (N - 1) / 2;
      const dy = j - (N - 1) / 2;
      if (dx * dx + dy * dy > 19) continue;
      const nx = dx / (N / 2);
      const ny = dy / (N / 2);
      const t = k * Math.sqrt(Math.max(0, 1 - ny * ny));
      const lit = (waning ? -nx : nx) > t;
      list.push({ m: lit ? 'moon' : 'moonDark', x: x0 + i * u, y: y0 + j * u, w: u, h: u, d: u * 0.32, a: lit ? 1 : 0.6 });
    }
  }
}

function twinkles(ctx, f, cx, cy, s, n, seed) {
  const u = Math.max(1 / S, step(s * 0.03, 1 / S));
  ctx.fillStyle = '#fff6d0';
  for (let i = 0; i < n; i++) {
    const tw = Math.sin(f.t * 2 + i * 1.9 + seed);
    if (tw < -0.2) continue;
    const L = tw > 0.6 ? 2 : 1;
    const x = snap(cx + (hash(i + seed) - 0.5) * s);
    const y = snap(cy + (hash(i + seed + 9) - 0.5) * s);
    ctx.fillRect(x - u * L, y, u * (2 * L + 1), u);
    ctx.fillRect(x, y - u * L, u, u * (2 * L + 1));
  }
}

function drops(list, f, cx, cy, s, n, m, speed, size, seed = 0) {
  for (let i = 0; i < n; i++) {
    const p = (f.t * speed + hash(i + seed)) % 1;
    const sway = m === 'snow' ? Math.sin(f.t * 2 + i) * s * 0.04 : -p * s * 0.05;
    const x = cx - s * 0.3 + (i / Math.max(1, n - 1)) * s * 0.6 + step(sway, s * 0.025);
    const y = cy + step(p * s * 0.4, s * 0.05);
    centred(list, m, x, y, size, size, size * 0.35, { a: Math.min(1, (1 - p) * 2.5), z: -1 });
  }
}

const BOLT = ['...###', '..###.', '.###..', '######', '..###.', '.###..', '.##...', '##....'];
const CRADLE = ['w.....w', 'w.....w', 'bwwwwwb', '.bbbbb.'];
const FACTORY = ['.....g.', '.....g.', '.g.g.g.', 'ggggggg', 'gwgwgcg', 'ggggggg'];
const HEART = ['##.##', '#####', '.###.', '..#..'];
const ARROW_UP = ['..#..', '.###.', '#####', '..#..', '..#..'];

function person(list, x, base, h, shirt, z) {
  const head = h * 0.32;
  const body = h * 0.38;
  const leg = h * 0.26;
  list.push({ m: 'loam', x: x - body * 0.42, y: base - leg, w: body * 0.36, h: leg, d: body * 0.18, z });
  list.push({ m: 'loam', x: x + body * 0.06, y: base - leg, w: body * 0.36, h: leg, d: body * 0.18, z });
  list.push({ m: shirt, x: x - body / 2, y: base - leg - body, w: body, h: body, d: body * 0.3, z });
  list.push({ m: 'clay', x: x - head / 2, y: base - leg - body - head, w: head, h: head, d: head * 0.32, z });
}

function makeIcons(colors, drawGlyphText) {
  return {
    clear: (l, ctx, f, cx, cy, s) => sunIcon(l, ctx, f, cx, cy, s),
    sun: (l, ctx, f, cx, cy, s) => sunIcon(l, ctx, f, cx, cy, s),
    'clear-night': (l, ctx, f, cx, cy, s) => {
      moonIcon(l, cx - s * 0.08, cy + s * 0.04, s * 0.62, 0.18);
      twinkles(ctx, f, cx + s * 0.22, cy - s * 0.15, s * 0.5, 4, 3);
    },
    moon: (l, ctx, f, cx, cy, s, o) => moonIcon(l, cx, cy, s * 0.8, o.phase ?? 0.5, Math.sin(f.t * 1.2) > 0 ? 0 : -s * 0.02),
    cloudy: (l, ctx, f, cx, cy, s) => {
      const q = s * 0.03;
      cloudAt(l, cx + s * 0.16 + step(Math.sin(f.t * 0.5) * s * 0.05, q), cy - s * 0.16, s * 0.5, 'storm', W_.small, { z: -1 });
      cloudAt(l, cx - s * 0.04 + step(Math.sin(f.t * 0.4 + 1) * s * 0.05, q), cy + s * 0.06, s * 0.82, 'cloud');
    },
    fog: (l, ctx, f, cx, cy, s) => {
      for (let i = 0; i < 4; i++) {
        const off = step(Math.sin(f.t * 0.7 + i * 1.3) * s * 0.1, s * 0.04);
        const w = s * (0.5 + 0.2 * hash(i));
        const h = s * 0.09;
        l.push({ m: i % 2 ? 'storm' : 'cloud', x: cx - w / 2 + off, y: cy - s * 0.3 + i * s * 0.17, w, h, d: h * 0.6, a: 0.92 });
      }
    },
    rain: (l, ctx, f, cx, cy, s) => {
      cloudAt(l, cx, cy - s * 0.14, s * 0.78, 'cloud');
      drops(l, f, cx, cy + s * 0.04, s, 5, 'water', 1.3, s * 0.08);
    },
    snow: (l, ctx, f, cx, cy, s) => {
      cloudAt(l, cx, cy - s * 0.14, s * 0.78, 'cloud');
      drops(l, f, cx, cy + s * 0.04, s, 5, 'snow', 0.45, s * 0.07, 7);
    },
    storm: (l, ctx, f, cx, cy, s) => {
      const flash = f.t % 2.3 < 0.22;
      cloudAt(l, cx, cy - s * 0.14, s * 0.8, flash ? 'cloud' : 'storm');
      if (flash) pattern(l, BOLT, cx - s * 0.15, cy + s * 0.02, s * 0.05, 'sun', s * 0.018, { z: -1 });
      drops(l, f, cx, cy + s * 0.04, s, 3, 'water', 1.5, s * 0.07, 3);
    },
    unknown: (l, ctx, f, cx, cy, s) => {
      cloudAt(l, cx, cy, s * 0.82, 'storm');
      l.after = () => drawGlyphText(ctx, f, '?', cx, cy + s * 0.04, s * 0.26, 'fg');
    },
    sunrise: (l, ctx, f, cx, cy, s) => horizon(l, ctx, f, cx, cy, s, 1),
    sunset: (l, ctx, f, cx, cy, s) => horizon(l, ctx, f, cx, cy, s, -1),
    people: (l, ctx, f, cx, cy, s) => {
      const hop = (i) => (Math.sin(f.t * 3 + i * 2.1) > 0.55 ? -s * 0.05 : 0);
      person(l, cx - s * 0.27, cy + s * 0.36 + hop(0), s * 0.56, colors.accent2, 0);
      person(l, cx + s * 0.27, cy + s * 0.36 + hop(1), s * 0.56, colors.warm, 0);
      person(l, cx, cy + s * 0.42 + hop(2), s * 0.72, colors.accent, 1);
    },
    baby: (l, ctx, f, cx, cy, s) => {
      // a swaddled baby in a rocking wool cradle, a block heart pulsing above
      const u = s * 0.11;
      const rock = Math.round(Math.sin(f.t * 2) * 1.4) * u * 0.25;
      const x0 = cx - u * 3.5 + rock;
      const yb = cy + s * 0.36;
      pattern(l, CRADLE, x0, yb - 3 * u, u, { w: 'wool', b: 'woolLo' }, u * 0.35);
      l.push({ m: 'clay', x: x0 + u * 1.1, y: yb - 3.15 * u, w: u * 1.5, h: u * 1.5, d: u * 0.5, z: -1 });
      l.push({ m: 'woolW', x: x0 + u * 2.6, y: yb - 2.75 * u, w: u * 3.2, h: u * 1.1, d: u * 0.5, z: -1 });
      const beat = Math.sin(f.t * 4) > 0 ? 1 : 0.85;
      const hu = s * 0.06 * beat;
      pattern(l, HEART, cx - hu * 2.5, cy - s * 0.3 - hu * 2, hu, 'petalP', hu * 0.35);
    },
    smoke: (l, ctx, f, cx, cy, s) => {
      // a granite factory with a saw-tooth roof; smoke cubes swell and fade from the chimney
      const u = s * 0.11;
      const x0 = cx - u * 3.5;
      const yb = cy + s * 0.42;
      pattern(l, FACTORY, x0, yb - FACTORY.length * u, u, { g: 'granite', w: 'sun', c: 'loam' }, u * 0.35);
      for (let i = 0; i < 4; i++) {
        const p = (f.t * 0.3 + i / 4) % 1;
        const sz = u * (0.8 + p * 1.1);
        centred(l, 'smoke', x0 + u * 5.5 + step(p * s * 0.2, s * 0.03), yb - u * 7 - step(p * s * 0.42, s * 0.03), sz, sz, sz * 0.35, { a: Math.min(1, (1 - p) * 1.6), z: 1 });
      }
    },
    tree: (l, ctx, f, cx, cy, s) => {
      const u = s * 0.13;
      const sway = Math.round(Math.sin(f.t * 1.2)) * u * 0.18;
      const tx = cx - u * 0.45;
      for (let j = 0; j < 3; j++) l.push({ m: 'bark', x: tx, y: cy + s * 0.42 - (j + 1) * u, w: u * 0.8, h: u, d: u * 0.3 });
      const canopy = ['.###.', '#####', '#####', '.###.'];
      const cx0 = cx - u * 2.5 + sway;
      const cy0 = cy + s * 0.42 - 3 * u - 4 * u + u * 0.3;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          if (canopy[r][c] !== '#') continue;
          l.push({ m: hash(r * 5 + c) < 0.3 ? 'leaf2' : 'leaf', x: cx0 + c * u, y: cy0 + r * u, w: u, h: u, d: u * 0.32, z: 1 });
        }
      }
    },
    orbit: (l, ctx, f, cx, cy, s) => {
      const rx = s * 0.44;
      const ry = s * 0.24;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        const sz = s * 0.05;
        centred(l, 'star', cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, sz, sz, sz * 0.3, { a: 0.75, z: Math.sin(a) > 0 ? 2 : 0 });
      }
      centred(l, 'sun', cx, cy, s * 0.3, s * 0.3, s * 0.09, { z: 1 });
      const a = f.t * 0.8;
      const e = s * 0.15;
      centred(l, 'wool', cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, e, e, e * 0.35, { z: Math.sin(a) > 0 ? 3 : 0.5 });
    },
    bolt: (l, ctx, f, cx, cy, s) => {
      const flash = f.t % 1.7 < 0.14;
      const u = s * 0.105;
      if (flash) {
        ctx.fillStyle = 'rgba(255,230,120,0.28)';
        ctx.fillRect(snap(cx - s * 0.4), snap(cy - s * 0.48), snap(s * 0.8), snap(s * 0.96));
      }
      pattern(l, BOLT, cx - u * 3.2, cy - u * 3.8, u, 'sun', u * 0.35, { a: flash ? 1 : 0.92 });
    },
  };
}

function horizon(l, ctx, f, cx, cy, s, dir) {
  const u = s * 0.12;
  const gy = cy + s * 0.12;
  const rise = Math.round(((f.t * 0.5) % 1) * 3) * u * 0.3;
  const sz = s * 0.36;
  const sy = dir > 0 ? gy - sz * 0.6 - rise : gy - sz * 1.2 + rise;
  l.push({ m: 'sun', x: cx - sz / 2, y: sy, w: sz, h: sz, d: sz * 0.25, z: -2 });
  for (let i = -3; i <= 3; i++) l.push({ m: 'turf', x: cx + (i - 0.5) * u, y: gy, w: u, h: u, d: u * 0.35 });
  const a = s * 0.05;
  const rows = dir > 0 ? ARROW_UP : [...ARROW_UP].reverse();
  pattern(l, rows, cx - a * 2.5 + s * 0.3, gy + u * 1.3, a, dir > 0 ? '#ffcd3c' : '#e0574f', a * 0.3, { z: 3 });
}

// ---------------------------------------------------------------- backdrops

const SKY = {
  neutral: ['#2f78cf', '#6fb6ec', '#8fcdf3'],
  happy: ['#2a7fd8', '#68bdf2', '#93d6f8'],
  sleepy: ['#4b3f8f', '#9b78b8', '#f0a98a'],
  asleep: ['#0b1230', '#1b2756', '#2b3b72'],
  rainy: ['#4b5869', '#76869a', '#93a2b4'],
  cold: ['#6e9fca', '#a9cbe6', '#cfe3f3'],
};
const WALL_BG = '#c98863';

/** Sky across the whole wall with a turf ledge along its foot (casual). */
function paintSky(g, f, k, cw, ch) {
  const { wall } = f;
  const [a, b, c] = SKY[f.mood] ?? SKY.neutral;
  const Y = (wy) => (wy - wall.y) * k;
  const grd = g.createLinearGradient(0, Y(0), 0, Y(wall.H));
  grd.addColorStop(0, a);
  grd.addColorStop(0.55, b);
  grd.addColorStop(1, c);
  g.fillStyle = grd;
  g.fillRect(0, 0, cw, ch);
  if (f.mood === 'asleep' || f.mood === 'sleepy') {
    const n = 60;
    for (let i = 0; i < n; i++) {
      const wx = hash(i + 3) * wall.W;
      const wy = hash(i + 50) * wall.H * 0.8;
      const x = (wx - wall.x) * k;
      const y = Y(wy);
      if (x < 0 || y < 0 || x > cw || y > ch) continue;
      const s = Math.max(1, Math.round(k * (hash(i + 9) < 0.3 ? 1.6 : 1)));
      g.fillStyle = `rgba(255,250,220,${f.mood === 'asleep' ? 0.35 + hash(i) * 0.5 : 0.15 + hash(i) * 0.25})`;
      g.fillRect(Math.round(x), Math.round(y), s, s);
    }
  }
  // turf ledge: one row of turf cubes on the wall grid, loam below
  const B = 13;
  const top = wall.H - 7;
  if (wall.y + wall.h > top - 6) {
    const Bp = B * k;
    const dep = Math.round(Bp * 0.3);
    const ox = -((wall.x * k) % Bp);
    for (let x = ox - Bp; x < cw + Bp; x += Bp) {
      for (let row = 1; row >= 0; row--) {
        const s = sprite(row ? 'loam' : 'turf', Bp, Bp, dep);
        g.drawImage(s, Math.round(x), Math.round(Y(top) + row * Bp - dep));
      }
    }
  }
  return c;
}

/** Clay tiles on the wall grid with a wall-wide vignette (world). */
function paintWall(g, f, k, cw, ch) {
  const { wall } = f;
  g.fillStyle = WALL_BG;
  g.fillRect(0, 0, cw, ch);
  const B = 15;
  const Bp = B * k;
  const i0 = Math.floor(wall.x / B);
  const j0 = Math.floor(wall.y / B);
  for (let j = j0; j * B < wall.y + wall.h; j++) {
    for (let i = i0; i * B < wall.x + wall.w; i++) {
      const x = Math.round((i * B - wall.x) * k);
      const y = Math.round((j * B - wall.y) * k);
      const x1 = Math.round(((i + 1) * B - wall.x) * k);
      const y1 = Math.round(((j + 1) * B - wall.y) * k);
      const s = sprite(hash(i * 17.3 + j * 5.1) < 0.35 ? 'wall2' : 'wall', x1 - x, y1 - y, 0);
      g.drawImage(s, x, y);
    }
  }
  const cx = (wall.W / 2 - wall.x) * k;
  const cy = (wall.H / 2 - wall.y) * k;
  const v = g.createRadialGradient(cx, cy, wall.H * 0.25 * k, cx, cy, wall.W * 0.65 * k);
  v.addColorStop(0, 'rgba(40,20,10,0)');
  v.addColorStop(1, 'rgba(40,20,10,0.3)');
  g.fillStyle = v;
  g.fillRect(0, 0, cw, ch);
  if (f.mood === 'asleep') {
    g.fillStyle = 'rgba(10,15,45,0.35)';
    g.fillRect(0, 0, cw, ch);
  }
  return WALL_BG;
}

/** Cube clouds drifting across the wall in wall units, so they pass from phone to phone. */
function skyClouds(ctx, f, k) {
  if (f.mood === 'asleep') return;
  const { wall } = f;
  const T0 = f.nowMs / 1000;
  const m = f.mood === 'rainy' ? 'storm' : 'cloud';
  const list = [];
  for (let i = 0; i < 4; i++) {
    const u = (3 + hash(i + 20) * 1.5) * k;
    const shape = i % 2 ? W_.small : W_.cloud;
    const span = wall.W + 80;
    const wx = (((T0 * (2 + hash(i) * 2.5) + hash(i + 5) * span) % span) + span) % span - 50;
    const wy = [8, 118, 200, 300][i];
    const x = (wx - wall.x) * k;
    const y = (wy - wall.y) * k;
    if (x > f.w + 10 || y > f.h + 10 || x + u * 8 < -10 || y + u * 4 < -10) continue;
    pattern(list, shape, snap(step(x, u * 0.25)), snap(y), u, m, u * 0.38, { a: 0.75 });
  }
  flush(ctx, list);
}

// ---------------------------------------------------------------- the kit

const BODY_FAMILY = "'Arial Black', 'Roboto Black', Roboto, 'Segoe UI', system-ui, sans-serif";
const CAP = 0.72;

const base = makeKit({
  colors: {
    bg: SKY.neutral[2], fg: '#fbf7ee', dim: '#6b4a33', accent: '#5fb83f', accent2: '#2f6fd2',
    warm: '#ffcd3c', cold: '#c9ecff', cloud: '#f3f6f9', night: '#1b2140',
    moon: '#efe6b8', moonShade: '#46507e',
  },
  fontFamily: BODY_FAMILY,
});
const colors = base.colors;

const hexCache = new Map();
let probe = null;
/** Palette key or any CSS colour to '#rrggbb' (alpha ignored), for material lookups. */
function hexOf(c) {
  const v = (c && colors[c]) || c || colors.fg;
  let h = hexCache.get(v);
  if (h) return h;
  if (/^#[0-9a-f]{6}$/i.test(v)) h = v.toLowerCase();
  else {
    probe ??= mk(1, 1).getContext('2d');
    probe.fillStyle = '#000000';
    probe.fillStyle = v;
    const s = probe.fillStyle;
    if (s[0] === '#') h = s;
    else {
      const n = s.match(/[\d.]+/g)?.map(Number) ?? [255, 0, 255];
      h = '#' + n.slice(0, 3).map((x) => x.toString(16).padStart(2, '0')).join('');
    }
  }
  hexCache.set(v, h);
  return h;
}

const bodyFont = (size) => `900 ${size / CAP}px ${BODY_FAMILY}`;

function measure(ctx, f, str, size, opts = {}) {
  S = scaleOf(ctx);
  if (opts.role === 'body') {
    ctx.save();
    ctx.font = bodyFont(size);
    const w = ctx.measureText(str).width;
    ctx.restore();
    return w;
  }
  const C = cellOf(size);
  let n = 0;
  for (const ch of str) n += colsOf(ch) + 1;
  return n * C;
}

function text(ctx, f, str, x, y, size, opts = {}) {
  S = scaleOf(ctx);
  str = String(str);
  const align = opts.align ?? 'center';
  const hex = hexOf(opts.color);
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  if (opts.role === 'body') {
    ctx.font = bodyFont(size);
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    // stacked block shadow, one device pixel per step
    const n = clamp(Math.round(size * S * 0.09), 1, 4);
    const d = Math.max(1, (size * 0.09) / n);
    ctx.fillStyle = css(tone(hex, 0.32));
    for (let i = n; i >= 1; i--) ctx.fillText(str, snap(x + i * d), snap(y + i * d));
    ctx.fillStyle = hex;
    ctx.fillText(str, snap(x), snap(y));
    ctx.restore();
    return;
  }
  const C = cellOf(size);
  const Cp = Math.ceil(C * S - 0.01);
  const u = C / Cp; // CSS px per bitmap px (1/S for snapped big text)
  const crisp = Math.abs(u * S - 1) < 0.001;
  const px = (v) => (crisp ? snap(v) : v);
  const w = measure(ctx, f, str, size, opts);
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const top = y - 3.5 * C;
  const at = opts.key ? popTimes(ctx, f, opts.key, str, x, y) : null;
  let i = 0;
  for (const ch of str) {
    const cols = colsOf(ch);
    const gx = cx + C / 2;
    if (ch !== ' ') {
      const age = at ? f.t - at[i] : 99;
      if (age < POP + 0.25 && age >= 0 && glyphOf(ch)) popGlyph(ctx, ch, px(gx), px(top) - depOf(Cp) * u, Cp, hex, age, u);
      else {
        const b = glyphBitmap(ch, Cp, hex);
        const o = outOf(Cp);
        ctx.drawImage(b, px(gx) - o * u, px(top) - (depOf(Cp) + o) * u, b.width * u, b.height * u);
      }
    }
    cx += (cols + 1) * C;
    i++;
  }
  ctx.restore();
}

const ICONS = makeIcons(colors, (ctx, f, s, x, y, size, color) => text(ctx, f, s, x, y, size, { color }));

const kit = {
  ...base,
  colors,

  background(ctx, f) {
    S = scaleOf(ctx);
    const st = stateOf(ctx);
    const k = f.w / f.wall.w;
    const cw = Math.round(f.w * S);
    const ch = Math.round(f.h * S);
    const world = f.scene === 'world';
    const key = `${world}|${f.part}|${f.mood}|${cw}x${ch}|${f.wall.x},${f.wall.y}`;
    if (st.bgKey !== key) {
      const c = st.bg && st.bg.width === cw && st.bg.height === ch ? st.bg : mk(cw, ch);
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cw, ch);
      st.bgColor = (world ? paintWall : paintSky)(g, f, k * S, cw, ch);
      st.bg = c;
      st.bgKey = key;
    }
    // the ticker fades into colors.bg, so keep it equal to the backdrop actually showing
    colors.bg = st.bgColor;
    ctx.save();
    ctx.drawImage(st.bg, 0, 0, f.w, f.h);
    if (!world) skyClouds(ctx, f, k);
    ctx.restore();
  },

  font: (size, role) => (role === 'body' ? bodyFont(size) : base.font(size, role)),
  measure,
  text,

  icon(ctx, f, kind, cx, cy, size, opts = {}) {
    S = scaleOf(ctx);
    ctx.save();
    const list = [];
    (ICONS[kind] ?? ICONS.unknown)(list, ctx, f, cx, cy, size, opts);
    flush(ctx, list);
    list.after?.();
    ctx.restore();
  },

  bar(ctx, f, x, y, w, h, frac, opts = {}) {
    S = scaleOf(ctx);
    ctx.save();
    const hex = hexOf(opts.color ?? 'accent');
    const n = Math.max(1, Math.round(w / (h * 1.15)));
    const cw = w / n;
    const fill = clamp(frac, 0, 1) * n;
    const d = h * 0.34;
    // empty sockets: recessed dark slots
    ctx.fillStyle = 'rgba(30,20,40,0.28)';
    ctx.fillRect(snap(x), snap(y), snap(w), snap(h));
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(snap(x), snap(y + h - Math.max(1 / S, h * 0.12)), snap(w), Math.max(1 / S, snap(h * 0.12)));
    const list = [];
    for (let i = 0; i < n && i < fill; i++) {
      const part = Math.min(1, fill - i);
      list.push({ m: hex, x: x + i * cw, y, w: cw * part, h, d });
    }
    flush(ctx, list);
    // the leading cube glints
    if (fill > 0 && fill < n) {
      const gl = 0.5 + 0.5 * Math.sin(f.t * 4);
      ctx.globalAlpha *= 0.25 * gl;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(snap(x + (Math.ceil(fill) - 1) * cw), snap(y), snap(cw * Math.min(1, fill - Math.ceil(fill) + 1)), snap(h));
    }
    ctx.restore();
  },

  chart(ctx, f, values, x, y, w, h, opts = {}) {
    if (!values.length) return;
    S = scaleOf(ctx);
    const st = stateOf(ctx);
    const hex = hexOf(opts.color ?? 'warm');
    const barHex = hexOf(opts.barColor ?? 'accent2');
    const key = [values.map((v) => v.toFixed(3)).join(','), (opts.bars ?? []).map((v) => v.toFixed(2)).join(','), x, y, w, h, hex, barHex, S].join('|');
    if (st.chartKey !== key) {
      const stepX = w / Math.max(1, values.length - 1);
      const levels = Math.max(4, Math.round(h / Math.max(3, Math.min(stepX, h / 6))));
      const ch = h / levels;
      const pad = stepX + ch;
      const c = mk((w + pad * 2) * S, (h + pad * 2) * S);
      const g = c.getContext('2d');
      g.setTransform(S, 0, 0, S, (pad - x) * S, (pad - y) * S);
      const L = values.map((v) => Math.round(clamp(v, 0, 1) * (levels - 1)));
      const colX = (i) => x + i * stepX - stepX / 2;
      const rowY = (lv) => y + h - (lv + 1) * ch;
      // faint fill under the line
      g.fillStyle = hex;
      g.globalAlpha = 0.16;
      L.forEach((lv, i) => g.fillRect(colX(i), rowY(lv) + ch, stepX, y + h - rowY(lv) - ch));
      g.globalAlpha = 1;
      const list = [];
      (opts.bars ?? []).forEach((b, i) => {
        const n = Math.round(b * levels * 0.6);
        const bw = stepX * 0.55;
        for (let j = 0; j < n; j++) list.push({ m: barHex, x: x + i * stepX - bw / 2, y: y + h - (j + 1) * ch * 0.8, w: bw, h: ch * 0.8, d: bw * 0.3, a: 0.45 + 0.4 * b, z: -1 });
      });
      L.forEach((lv, i) => {
        const nb = Math.min(L[i - 1] ?? lv, L[i + 1] ?? lv);
        const lo = Math.min(lv, nb + 1);
        for (let k2 = lv; k2 >= lo; k2--) list.push({ m: hex, x: colX(i), y: rowY(k2), w: stepX, h: ch, d: Math.min(stepX, ch) * 0.4 });
      });
      flush(g, list);
      st.chart = { c, pad };
      st.chartKey = key;
    }
    const { c, pad } = st.chart;
    ctx.drawImage(c, snap(x - pad), snap(y - pad), c.width / S, c.height / S);
  },

  particle(ctx, f, kind, x, y, size, alpha) {
    S = scaleOf(ctx);
    const m = { dot: 'oreT', puff: 'smoke', leaf: 'leaf', spark: 'sun', star: 'star' }[kind] ?? 'star';
    const s = Math.max(2 / S, step(size * 1.5, 1 / S));
    ctx.save();
    ctx.globalAlpha *= clamp(alpha * 1.6, 0, 1);
    cube(ctx, m, snap(x - s / 2), snap(y - s / 2), s, s, s * 0.35);
    if ((kind === 'spark' || kind === 'star') && alpha > 0.35) {
      const u = Math.max(1 / S, snap(s * 0.25));
      const L = snap(s * 0.9);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(snap(x + s * 0.4) - L, snap(y - s * 0.6), L * 2 + u, u);
      ctx.fillRect(snap(x + s * 0.4), snap(y - s * 0.6) - L, u, L * 2 + u);
    }
    ctx.restore();
  },
};

export default kit;
