// Stacker theme: a falling-block puzzle playfield. Every feature is a picture of locked,
// bevelled blocks; pieces drop in step by step to build it, and idle rows flash and clear.
// All motion is a pure function of f.t / f.themeAge / f.event plus seeded hashes, so every
// phone stays in step. See themes/README.md for the frame contract.

import { clamp, lerp, hash } from './util.js';

const SHORT = 11; // cells across the short side of every phone (same cell size on all five)
const ASM_START = 0.15; // entrance: first piece lands at this themeAge...
const ASM_SPAN = 1.45; // ...and the last one this much later
const ASM_RATE = 30; // rows per second while dropping in
const ASM_END = ASM_START + ASM_SPAN + 0.25;
const PART_PHASE = { top: 0, left: 0.2, center: 0.4, right: 0.6, bottom: 0.8 };

// Own palette: warm ember hair, cream eyes, rose mouth, peach skin, slate garbage.
const C_HAIR = ['#d9573b', '#ee8a3c', '#b8402f', '#f4a95a'];
const C_HAIR_HAPPY = ['#ff6a4d', '#ffa53a', '#ffcf4a', '#ff5f86'];
const C_EYE = '#f3f5ff';
const C_PUPIL = '#232a63';
const C_LID = '#f1ab84';
const C_LASH = '#8a2f6a';
const C_CHEEK = '#ff7fa8';
const C_SKIN = ['#f1a57c', '#e8956c'];
const C_FOLD = '#d4735a';
const C_CAVITY = '#9c3f4a';
const C_LIP_U = '#e8457a';
const C_LIP_L = '#c7356a';
const C_MOUTH_IN = '#3b0f2c';
const C_TEETH = ['#fff3de', '#f0dfc2'];
const C_TONGUE = '#ff8394';
const C_GARBAGE = ['#3b4274', '#323867', '#464e86'];
const C_DROP = ['#2ec4b6', '#ff5d8f', '#a7d84a', '#f7b32b', '#9b7bff'];
const C_RAIN = '#3d8bff';
const C_BEANIE = ['#2fa58c', '#e0566a', '#eef3f2'];
const C_POM = '#ffffff';
const C_MUFF = ['#b58cff', '#9d70f0'];
const C_BAND = '#6a4fc0';
const C_CLOUD = ['#9fb2d6', '#8396bd'];
const C_Z = '#c9b8ff';
const C_GOLD = '#ffd84d';

const BG = {
  neutral: ['#121428', '#090a17'],
  happy: ['#1a1230', '#0b0918'],
  sleepy: ['#0e1022', '#06070f'],
  asleep: ['#0b0c1b', '#05060c'],
  rainy: ['#0d1a30', '#060b18'],
  cold: ['#10202e', '#070e17'],
};

// ---------------------------------------------------------------- colour + block sprites

const rgbCache = new Map();
function rgb(hex) {
  let v = rgbCache.get(hex);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    v = [n >> 16, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, v);
  }
  return v;
}
const css = ([r, g, b], a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];
const ICE = [205, 238, 255];

const sprites = new Map();

/** A bevelled block: light top-left edge, dark bottom-right, glossy highlight. `ice` adds frost. */
function sprite(color, S, ice) {
  const key = `${color}|${S}|${ice ? 1 : 0}`;
  let cv = sprites.get(key);
  if (cv) return cv;
  if (sprites.size > 400) sprites.clear();
  cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  let base = rgb(color);
  if (ice) base = mix(base, ICE, 0.3);
  const gap = S >= 10 ? Math.max(1, Math.round(S * 0.04)) : 0;
  const a = gap;
  const z = S - gap;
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

  // glossy highlight: a soft bar plus a pin-point glint near the top-left
  g.fillStyle = 'rgba(255,255,255,0.42)';
  g.fillRect(a + b + S * 0.05, a + b + S * 0.05, S * 0.34, Math.max(1, S * 0.1));
  g.fillRect(a + b + S * 0.05, a + b + S * 0.05, Math.max(1, S * 0.1), S * 0.22);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(a + b, a + b, z - a - 2 * b, (z - a - 2 * b) * 0.42);

  if (ice) {
    // white outline, frost in the corners, a hairline crack
    const small = S < 14;
    g.strokeStyle = small ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.85)';
    g.lineWidth = Math.max(1, S * 0.05);
    g.strokeRect(a + g.lineWidth / 2, a + g.lineWidth / 2, z - a - g.lineWidth, z - a - g.lineWidth);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    const fr = S * (small ? 0.15 : 0.22);
    g.beginPath();
    g.moveTo(a, a);
    g.lineTo(a + fr, a);
    g.lineTo(a, a + fr);
    g.moveTo(z, z);
    g.lineTo(z - fr * 0.8, z);
    g.lineTo(z, z - fr * 0.8);
    g.fill();
    if (!small) {
      const seed = color.charCodeAt(1) + color.charCodeAt(3) + color.charCodeAt(5);
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = Math.max(1, S * 0.035);
      g.beginPath();
      let x = S * (0.55 + hash(seed) * 0.3);
      let y = a;
      g.moveTo(x, y);
      for (let i = 1; i <= 3; i++) {
        x += S * (hash(seed + i) - 0.65) * 0.3;
        y += S * 0.2;
        g.lineTo(x, y);
      }
      g.lineTo(x + S * 0.18, y + S * 0.1);
      g.stroke();
    }
  }
  sprites.set(key, cv);
  return cv;
}

// ---------------------------------------------------------------- board (cell grid + cached background)

const boards = new Map();

function boardFor(f, dpr) {
  const { w, h, part } = f;
  const mood = BG[f.mood] ? f.mood : 'neutral';
  const key = `${part}|${w}|${h}|${dpr}|${mood}`;
  let B = boards.get(key);
  if (B) return B;
  if (boards.size > 30) boards.clear();
  let s, C, R;
  if (h > w) {
    s = w / SHORT;
    C = SHORT;
    R = Math.floor(h / s + 1e-6);
  } else {
    s = h / SHORT;
    R = SHORT;
    C = Math.floor(w / s + 1e-6);
  }
  const ox = (w - C * s) / 2;
  const oy = (h - R * s) / 2;
  const S = Math.max(2, Math.round(s * dpr));
  const xs = new Float32Array(C + 2);
  const ys = new Float32Array(R + 2);
  const snap = (v) => Math.round(v * dpr) / dpr;
  for (let i = 0; i <= C + 1; i++) xs[i] = snap(ox + i * s);
  for (let j = 0; j <= R + 1; j++) ys[j] = snap(oy + j * s);

  // background: deep gradient, faint grid, vignette
  const bg = document.createElement('canvas');
  bg.width = Math.max(1, Math.round(w * dpr));
  bg.height = Math.max(1, Math.round(h * dpr));
  const g = bg.getContext('2d');
  g.scale(dpr, dpr);
  const [top, bot] = BG[mood];
  const lg = g.createLinearGradient(0, 0, 0, h);
  lg.addColorStop(0, top);
  lg.addColorStop(1, bot);
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(150,160,255,0.07)';
  const lw = Math.max(1 / dpr, s * 0.03);
  for (let i = 0; i <= C; i++) g.fillRect(xs[i] - lw / 2, 0, lw, h);
  for (let j = 0; j <= R; j++) g.fillRect(0, ys[j] - lw / 2, w, lw);
  g.fillStyle = 'rgba(170,180,255,0.16)';
  for (let i = 0; i <= C; i++) for (let j = 0; j <= R; j++) g.fillRect(xs[i] - lw, ys[j] - lw, lw * 2, lw * 2);
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);

  B = { C, R, s, S, ox, oy, xs, ys, bg, dpr };
  boards.set(key, B);
  return B;
}

const cx0 = (B, c) => (c >= 0 && c <= B.C + 1 && c === (c | 0) ? B.xs[c] : B.ox + c * B.s);
const cy0 = (B, r) => (r >= 0 && r <= B.R + 1 && r === (r | 0) ? B.ys[r] : B.oy + r * B.s);

function block(ctx, B, c, r, color, ice) {
  const x = cx0(B, c);
  const y = cy0(B, r);
  ctx.drawImage(sprite(color, B.S, ice), x, y, cx0(B, c + 1) - x, cy0(B, r + 1) - y);
}

function flashCell(ctx, B, c, r, a, color = '#ffffff') {
  if (a <= 0) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.fillStyle = color;
  const x = cx0(B, c);
  const y = cy0(B, r);
  ctx.fillRect(x, y, cx0(B, c + 1) - x, cy0(B, r + 1) - y);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- pieces

const DIRS = [[0, -1], [1, 0], [-1, 0], [0, 1]];
const ck = (c, r) => (c + 64) * 512 + (r + 64);

/** Split a region of cells into connected pieces of up to 4 cells, bottom-up, seeded. */
function decompose(cells, seed) {
  const set = new Set(cells.map(([c, r]) => ck(c, r)));
  const owner = new Map();
  const order = cells.slice().sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const pieces = [];
  for (const [c, r] of order) {
    if (owner.has(ck(c, r))) continue;
    const id = pieces.length;
    const piece = [[c, r]];
    owner.set(ck(c, r), id);
    const target = hash(seed + id * 13.7) < 0.12 ? 3 : 4;
    while (piece.length < target) {
      const cand = [];
      for (const [pc, pr] of piece) {
        for (const [dc, dr] of DIRS) {
          const k = ck(pc + dc, pr + dr);
          if (set.has(k) && !owner.has(k) && !cand.some(([a, b]) => a === pc + dc && b === pr + dr)) cand.push([pc + dc, pr + dr]);
        }
      }
      if (!cand.length) break;
      const pick = cand[Math.floor(hash(seed + id * 7.3 + piece.length * 1.9) * cand.length)];
      owner.set(ck(pick[0], pick[1]), id);
      piece.push(pick);
    }
    pieces.push(piece);
  }
  // fold lonely single cells into a small neighbour so pieces read as pieces
  for (let id = 0; id < pieces.length; id++) {
    const p = pieces[id];
    if (p.length !== 1) continue;
    const [c, r] = p[0];
    for (const [dc, dr] of DIRS) {
      const o = owner.get(ck(c + dc, r + dr));
      if (o !== undefined && o !== id && pieces[o].length < 4 && pieces[o].length > 0) {
        pieces[o].push(p[0]);
        owner.set(ck(c, r), o);
        pieces[id] = [];
        break;
      }
    }
  }
  return { pieces: pieces.filter((p) => p.length), owner };
}

/** Add a region to the layout as pieces, colouring neighbours differently from `palette`. */
function addRegion(L, cells, palette, opts = {}) {
  if (!cells.length) return;
  const seed = (opts.seed ?? 0) + L.pieces.length * 3.1;
  const { pieces } = decompose(cells, seed);
  const colorAt = new Map();
  for (const [i, cellsOfPiece] of pieces.entries()) {
    const used = new Set();
    for (const [c, r] of cellsOfPiece) for (const [dc, dr] of DIRS) { const u = colorAt.get(ck(c + dc, r + dr)); if (u) used.add(u); }
    const start = Math.floor(hash(seed + i * 5.9) * palette.length);
    let color = palette[start];
    for (let k = 0; k < palette.length; k++) {
      const cand = palette[(start + k) % palette.length];
      if (!used.has(cand)) { color = cand; break; }
    }
    for (const [c, r] of cellsOfPiece) colorAt.set(ck(c, r), color);
    let minR = 1e9, maxR = -1e9, sumC = 0;
    for (const [c, r] of cellsOfPiece) { minR = Math.min(minR, r); maxR = Math.max(maxR, r); sumC += c; }
    L.pieces.push({
      cells: cellsOfPiece,
      color: opts.colorFn ? opts.colorFn(cellsOfPiece, color) : color,
      group: opts.group ?? 'x',
      layer: opts.layer ?? 0,
      minR, maxR,
      mc: sumC / cellsOfPiece.length,
      seed: hash(seed + i * 2.3) * 1000,
    });
  }
}

/** Fix the drop order (bottom-up, lower layers first) and entry slides once a layout is complete. */
function finish(L) {
  const order = L.pieces.slice().sort((a, b) => a.layer - b.layer || b.maxR - a.maxR || a.mc - b.mc);
  const n = Math.max(1, order.length - 1);
  order.forEach((p, i) => {
    p.k = i / n;
    p.dx0 = Math.round((hash(p.seed + 1) - 0.5) * 8);
  });
  L.draw = L.pieces.slice().sort((a, b) => a.layer - b.layer);
  L.allCells = L.pieces.flatMap((p) => p.cells);
  return L;
}

const layouts = new Map();
function layoutFor(f, B) {
  const mood = BG[f.mood] ? f.mood : 'neutral';
  const key = `${f.part}|${mood}|${B.C}|${B.R}`;
  let L = layouts.get(key);
  if (L) return L;
  if (layouts.size > 60) layouts.clear();
  L = { pieces: [] };
  const build = { top: buildTop, left: buildEar, right: buildEar, center: buildCenter, bottom: buildMouth }[f.part];
  build?.(L, B, mood, f.part);
  layouts.set(key, finish(L));
  return L;
}

// ---------------------------------------------------------------- layouts per part

function buildTop(L, B, mood) {
  const { C } = B;
  const pal = mood === 'happy' ? C_HAIR_HAPPY : C_HAIR;
  const cold = mood === 'cold';
  const hair = [];
  for (let c = 0; c < C; c++) {
    const tri = [0, 2, 1, 3, 1][c % 5];
    const len = 5 + tri + (hash(c * 1.7 + 4) > 0.75 ? 1 : 0) - (mood === 'sleepy' || mood === 'asleep' ? 0 : 0);
    for (let r = 0; r < Math.min(len, B.R - 2); r++) hair.push([c, r]);
  }
  if (!cold) {
    addRegion(L, hair, pal, { group: 'hair', seed: 11 });
    return;
  }
  // block beanie: striped crown, cuff, pom-pom; hair peeks out underneath
  const cuff = 5;
  addRegion(L, hair.filter(([, r]) => r > cuff), pal, { group: 'hair', seed: 11 });
  for (let r = 0; r <= cuff; r++) {
    const row = [];
    const inset = r === 0 ? 2 : 0;
    for (let c = inset; c < C - inset; c++) row.push([c, r]);
    const color = r >= cuff - 1 ? C_BEANIE[2] : C_BEANIE[r % 2];
    addRegion(L, row, [color], { group: 'hat', layer: 1, seed: 40 + r });
  }
  const mid = Math.floor(C / 2) - 1;
  addRegion(L, [[mid, 0], [mid + 1, 0], [mid, 1], [mid + 1, 1]], [C_POM], { group: 'pom', layer: 2, seed: 70 });
}

// Left ear, opening toward the face (viewer's right). o = rim, h = fold, d = cavity.
const EAR = [
  '..ooooo..',
  '.ooooooo.',
  'oohhhhhoo',
  'ohh...hho',
  'oh.....ho',
  'oh..hhh.o',
  'oh.hdddd.',
  'oh.hdddd.',
  'oh.hdddd.',
  'oh..hddd.',
  'ooh..hhd.',
  '.oh....o.',
  '.ooh..oo.',
  '..oohoo..',
  '..ooooo..',
  '...ooo...',
  '....o....',
];

function buildEar(L, B, mood, part) {
  const side = part === 'left' ? -1 : 1;
  const W = EAR[0].length;
  const c0 = Math.floor((B.C - W) / 2) + (side < 0 ? 1 : 0);
  const r0 = Math.max(1, Math.floor((B.R - EAR.length) / 2) - 1);
  const rim = [], fold = [], cav = [];
  EAR.forEach((row, j) => {
    for (let i = 0; i < W; i++) {
      const ch = row[side < 0 ? i : W - 1 - i];
      const cell = [c0 + i, r0 + j];
      if (ch === 'o') rim.push(cell);
      else if (ch === 'h') fold.push(cell);
      else if (ch === 'd') cav.push(cell);
    }
  });
  addRegion(L, rim, C_SKIN, { group: 'ear', seed: 21 });
  addRegion(L, fold, [C_FOLD], { group: 'ear', seed: 22 });
  addRegion(L, cav, [C_CAVITY], { group: 'ear', seed: 23 });
  L.ear = { c0, r0, W, H: EAR.length };
  if (mood === 'cold') {
    const mc = c0 + W / 2 - 0.5;
    const mr = r0 + EAR.length * 0.45;
    const muff = [];
    for (let c = c0 - 2; c <= c0 + W + 1; c++) {
      for (let r = Math.floor(mr - 6); r <= mr + 6; r++) {
        if (((c - mc) / 3.6) ** 2 + ((r - mr) / 4.3) ** 2 <= 1) muff.push([c, r]);
      }
    }
    const top = Math.min(...muff.map(([, r]) => r));
    const bc = side < 0 ? c0 + W - 3 : c0 + 1;
    const band = [];
    for (let r = 0; r < top; r++) band.push([bc, r], [bc + 1, r]);
    addRegion(L, band, [C_BAND], { group: 'ear', layer: 1, seed: 31 });
    addRegion(L, muff, C_MUFF, { group: 'ear', layer: 2, seed: 32 });
  }
}

const EW = 7;
const EH = 6;
const BROWS = {
  neutral: [0, 0, -1, -1, -1, 0, 0],
  happy: [0, -1, -1, -1, -1, -1, 0],
  sleepy: [1, 1, 1, 1, 1, 1, 1],
  asleep: [1, 1, 1, 1, 1, 1, 1],
  rainy: [-1, -1, 0, 0, 0, 1, 1],
  cold: [1, 1, 0, 0, 0, 0, -1],
};

function buildCenter(L, B, mood) {
  const { C } = B;
  const left = Math.round((C - 1) * 0.29) - 3;
  const r0 = 3;
  L.eyes = [];
  for (const side of [-1, 1]) {
    const c0 = side < 0 ? left : C - left - EW;
    const set = new Set();
    const cells = [];
    for (let j = 0; j < EH; j++) {
      for (let i = 0; i < EW; i++) {
        if ((j === 0 || j === EH - 1) && (i === 0 || i === EW - 1)) continue;
        if (mood === 'happy' && (j === EH - 1 || (j === EH - 2 && (i === 0 || i === EW - 1)))) continue; // cheeks push up
        cells.push([c0 + i, r0 + j]);
        set.add(ck(c0 + i, r0 + j));
      }
    }
    const low = new Map(); // lowest eye cell per column, for the closed-lid lash line
    for (const [c, r] of cells) low.set(c, Math.max(low.get(c) ?? -1, r));
    L.eyes.push({ side, c0, r0, set, low, group: side < 0 ? 'eyeL' : 'eyeR' });
    addRegion(L, cells, [C_EYE], { group: side < 0 ? 'eyeL' : 'eyeR', seed: 50 + side });
    if (mood === 'happy') {
      const oc = side < 0 ? c0 : c0 + EW - 2;
      addRegion(L, [[oc, r0 + EH - 1], [oc + 1, r0 + EH - 1]], [C_CHEEK], { group: side < 0 ? 'eyeL' : 'eyeR', seed: 55 + side });
    }
    // brow: inner end toward the nose
    const shape = BROWS[mood] ?? BROWS.neutral;
    const brow = [];
    let prev = null;
    for (let i = 0; i < EW; i++) {
      const r = 1 + shape[side < 0 ? EW - 1 - i : i];
      // close each stair step so the brow stays one connected stroke
      if (prev !== null && prev !== r) brow.push([c0 + i, prev]);
      brow.push([c0 + i, r]);
      prev = r;
    }
    addRegion(L, brow, mood === 'happy' ? C_HAIR_HAPPY : C_HAIR, { group: 'brow', layer: 1, seed: 60 + side });
  }
}

const SMILE = { neutral: 0.35, happy: 1, sleepy: 0.1, asleep: 0.05, rainy: -0.75, cold: -0.2 };
const BASE_OPEN = { neutral: 0, happy: 0.38, sleepy: 0, asleep: 0.05, rainy: 0, cold: 0.1 };

function buildMouth(L, B, mood) {
  const smile = SMILE[mood] ?? 0.3;
  const cx = Math.floor((B.C - 1) / 2);
  const half = mood === 'happy' ? 7 : 6;
  const base = 4 + (smile > 0.5 ? 1 : 0);
  const up = [], lo = [];
  for (let dx = -half; dx <= half; dx++) {
    const r = base - Math.round(smile * 3 * (dx / half) ** 2);
    up.push([cx + dx, r]);
    lo.push([cx + dx, r + 1]);
  }
  addRegion(L, up, [C_LIP_U], { group: 'lipU', seed: 80 });
  addRegion(L, lo, [C_LIP_L], { group: 'lipL', seed: 81 });
  L.mouth = { cx, half, base };
}

// ---------------------------------------------------------------- motion

/** -1/0/1 sideways nudge during `hmm`, different per seed. */
function nudge(f, seed) {
  if (f.event?.name !== 'hmm') return 0;
  const p = f.event.p;
  const k = Math.floor(p * 7);
  if (p > 0.9) return 0;
  return hash(seed * 0.37 + k * 5.1) < 0.55 ? (k % 2 ? 1 : -1) * (hash(seed + 3) < 0.5 ? 1 : -1) : 0;
}

/** Entrance drop, whoosh collapse/rebuild and hmm nudge for one piece. */
function pieceMotion(f, B, p, age) {
  let dx = 0, dy = 0, flash = 0;
  const T = ASM_START + p.k * ASM_SPAN;
  if (age < T + 0.25) {
    const rows = Math.ceil((T - age) * ASM_RATE * (f.mood === 'sleepy' || f.mood === 'asleep' ? 0.6 : 1));
    if (rows > 0) {
      dy -= rows;
      dx += Math.round(p.dx0 * clamp(rows / 12, 0, 1));
    } else flash = 1 - (age - T) / 0.25;
  }
  if (f.event?.name === 'whoosh') {
    const q = f.event.p;
    if (q < 0.38) {
      // collapse: pieces tumble down out of the well, lowest first
      const start = (1 - p.k) * 0.12;
      const u = Math.max(0, q - start) / 0.26;
      dy += Math.floor(u * u * (B.R + 6) * (0.7 + 0.3 * hash(p.seed)));
      dx += Math.round(u * (hash(p.seed + 9) - 0.5) * 4);
    } else {
      const T2 = 0.4 + p.k * 0.45;
      const rows = Math.ceil((T2 - q) * (B.R + 4) * 5);
      if (rows > 0) {
        dy -= rows;
        dx += Math.round(p.dx0 * clamp(rows / 12, 0, 1) * 0.5);
      } else flash = Math.max(flash, 1 - (q - T2) / 0.12);
    }
  }
  return { dx, dy, flash };
}

const settledAt = (f) => f.themeAge > ASM_END && !(f.event?.name === 'whoosh' && f.event.p < 0.95);

function drawPieces(ctx, B, f, L, age, ice, groupOffset) {
  for (const p of L.draw) {
    const m = pieceMotion(f, B, p, age);
    const g = groupOffset(p);
    if (g === null) continue;
    const dx = m.dx + g.dx;
    const dy = m.dy + g.dy;
    if (p.maxR + dy < 0) continue;
    for (const [c, r] of p.cells) block(ctx, B, c + dx, r + dy, p.color, ice);
    if (m.flash > 0) for (const [c, r] of p.cells) flashCell(ctx, B, c + dx, r + dy, m.flash * 0.8);
  }
}

// ---------------------------------------------------------------- ambient: garbage row, rain pile, overlays

/** Bottom garbage row with a gap; now and then a piece drops in, the row flashes and clears. */
function idleRow(ctx, B, f, ice) {
  const { C, R } = B;
  const sleepy = f.mood === 'sleepy' || f.mood === 'asleep';
  const P = f.mood === 'happy' ? 5 : sleepy ? 11 : 8;
  const tt = f.t + (PART_PHASE[f.part] ?? 0) * P + 1.3;
  const k = Math.floor(tt / P);
  const u = tt - k * P;
  const rate = sleepy ? 4 : 18;
  const tLand = P - 1.3;
  const row = R - 1;
  const gapOf = (n) => {
    const len = 2 + Math.floor(hash(n * 7.13 + 1) * 3);
    return { len, c: Math.floor(hash(n * 3.31 + 2) * (C - len + 1)) };
  };
  const garbage = (n, dy, a) => {
    const g = gapOf(n);
    ctx.globalAlpha = a;
    for (let c = 0; c < C; c++) {
      if (c >= g.c && c < g.c + g.len) continue;
      block(ctx, B, c, row + dy, C_GARBAGE[Math.floor(hash(n * 1.7 + Math.floor(c / 3) * 0.9) * 3)], ice);
    }
    ctx.globalAlpha = 1;
  };
  const g = gapOf(k);
  const color = C_DROP[k % C_DROP.length];
  const dim = 0.55;
  if (u < tLand) {
    garbage(k, 0, dim);
    const rows = Math.ceil((tLand - u) * rate);
    if (rows <= R + 1) {
      const slide = Math.round(clamp(rows / 8, 0, 1) * (hash(k + 0.5) - 0.5) * 6);
      for (let i = 0; i < g.len; i++) block(ctx, B, g.c + i + slide, row - rows, color, ice);
    }
  } else if (u < tLand + 0.5) {
    // full row: flash
    garbage(k, 0, dim);
    for (let i = 0; i < g.len; i++) block(ctx, B, g.c + i, row, color, ice);
    const on = Math.floor((u - tLand) / 0.085) % 2 === 0;
    for (let c = 0; c < C; c++) flashCell(ctx, B, c, row, on ? 0.85 : 0.15, f.mood === 'happy' ? '#fff6c2' : '#ffffff');
  } else if (u < tLand + 0.8) {
    // clear: blocks shrink away from the centre outward, with a sparkle burst when happy
    const q = (u - tLand - 0.5) / 0.3;
    const y = cy0(B, row);
    for (let c = 0; c < C; c++) {
      const d = Math.abs(c - (C - 1) / 2) / (C / 2);
      const sz = clamp(1 - (q * 1.6 - d * 0.6), 0, 1);
      if (sz <= 0) continue;
      const x = cx0(B, c);
      ctx.globalAlpha = sz;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + (B.s * (1 - sz)) / 2, y + (B.s * (1 - sz)) / 2, B.s * sz, B.s * sz);
    }
    ctx.globalAlpha = 1;
    if (f.mood === 'happy') {
      for (let i = 0; i < 9; i++) {
        const c = hash(k * 3 + i) * C;
        star(ctx, cx0(B, 0) + c * B.s, y + B.s / 2 - q * B.s * (1 + hash(i + 4) * 2), B.s * 0.6 * Math.sin(Math.PI * q), i % 2 ? C_GOLD : '#ffffff');
      }
    }
  } else {
    // a fresh garbage row rises from below
    garbage(k + 1, u < tLand + 1.0 ? 1 : 0, dim);
  }
}

/** Blue single-cell rain blocks that fall, pile up along the bottom, then flash and clear. */
function rainPile(ctx, B, f) {
  const { C, R } = B;
  const P = 7;
  const tt = f.t + (PART_PHASE[f.part] ?? 0) * 2.1;
  const k = Math.floor(tt / P);
  const u = tt - k * P;
  const D = C + Math.floor(C * 0.45);
  const W = 4.0;
  const rate = (R + 1) / 0.9;
  const flashAt = W + 1.2;
  const clearAt = flashAt + 0.5;
  if (u > clearAt + 0.25) return;
  const counts = new Array(C).fill(0);
  const perm = Array.from({ length: C }, (_, i) => i).sort((a, b) => hash(k * 31.7 + a * 1.37) - hash(k * 31.7 + b * 1.37));
  for (let j = 0; j < D; j++) {
    const col = j < C ? perm[j] : perm[Math.floor(hash(k * 17.3 + j * 3.1) * C)];
    const idx = counts[col]++;
    const s0 = (j / D) * W + hash(k * 5.1 + j) * 0.05;
    if (u < s0) continue;
    const land = R - 1 - idx;
    const tl = s0 + (land + 1) / rate;
    if (u < tl) {
      block(ctx, B, col, land - Math.ceil((tl - u) * rate), C_RAIN);
    } else if (u < clearAt) {
      block(ctx, B, col, land, C_RAIN);
      if (u > flashAt) flashCell(ctx, B, col, land, Math.floor((u - flashAt) / 0.08) % 2 ? 0.15 : 0.8, '#cfe6ff');
    } else {
      const q = (u - clearAt) / 0.25;
      flashCell(ctx, B, col, land, 1 - q, '#cfe6ff');
    }
  }
}

function star(ctx, x, y, r, color) {
  if (r <= 0.3) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.22, y - r * 0.22);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * 0.22, y + r * 0.22);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.22, y + r * 0.22);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - r * 0.22, y - r * 0.22);
  ctx.closePath();
  ctx.fill();
}

/** Happy: glints twinkle on the corners of locked blocks. */
function glints(ctx, B, f, L, n) {
  const cells = L.allCells;
  if (!cells.length) return;
  for (let i = 0; i < n; i++) {
    const v = f.t * 1.4 + hash(i + 1) * 3;
    const m = Math.floor(v);
    const p = v - m;
    const [c, r] = cells[Math.floor(hash(m * 13.1 + i * 7.7) * cells.length)];
    star(ctx, cx0(B, c) + B.s * 0.2, cy0(B, r) + B.s * 0.2, B.s * 0.55 * Math.sin(Math.PI * p), i % 3 ? C_GOLD : '#ffffff');
  }
}

const ZBITS = ['#####', '...#.', '..#..', '.#...', '#####'];

/** Block-built "Z"s climbing in cell-sized steps from cell (c, r). */
function blockZ(ctx, B, f, c, r, ice = false) {
  const count = 2;
  for (let i = 0; i < count; i++) {
    const p = (f.t * 0.2 + i / count) % 1;
    const k = Math.floor(p * 5);
    const m = B.s * (0.22 + k * 0.04);
    const x = cx0(B, c) + k * B.s * 0.7;
    const y = cy0(B, r) - k * B.s * 1.05;
    ctx.globalAlpha = k === 4 ? 1 - (p * 5 - 4) : 1;
    const S = Math.max(2, Math.round(m * B.dpr));
    const o = Math.max(1 / B.dpr, m * 0.18);
    ctx.fillStyle = 'rgba(6,6,20,0.85)';
    for (let j = 0; j < 5; j++) for (let q = 0; q < 5; q++) if (ZBITS[j][q] === '#') ctx.fillRect(x + q * m - o, y + j * m - o, m + 2 * o, m + 2 * o);
    for (let j = 0; j < 5; j++) for (let q = 0; q < 5; q++) if (ZBITS[j][q] === '#') ctx.drawImage(sprite(C_Z, S, ice), x + q * m, y + j * m, m, m);
  }
  ctx.globalAlpha = 1;
}

function snow(ctx, B, f, count) {
  const q = B.s / 3;
  ctx.fillStyle = 'rgba(240,250,255,0.9)';
  const rowsTotal = B.R * 3 + 4;
  for (let i = 0; i < count; i++) {
    const sp = 2 + hash(i + 3) * 2;
    const y = (Math.floor(hash(i + 11) * rowsTotal + f.t * sp) % rowsTotal) - 2;
    const x = Math.floor(hash(i + 29) * B.C * 3 + (Math.floor(f.t * 1.5 + i) % 2));
    ctx.fillRect(B.ox + x * q, B.oy + y * q, q, q);
  }
}

/** wake: rows light up one after another, top to bottom, twice. */
function wakeRows(ctx, B, f) {
  if (f.event?.name !== 'wake') return;
  const p = f.event.p;
  const sweep = (p * 2) % 1;
  const cur = Math.floor(sweep * (B.R + 2));
  for (let r = 0; r < B.R; r++) {
    const d = cur - r;
    if (d < 0 || d > 2) continue;
    ctx.globalAlpha = (0.3 - d * 0.1) * (1 - p * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, cy0(B, r), f.w, B.s);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- per-part drawing

function drawTopPart(ctx, B, f, L, age, ice) {
  const happy = f.mood === 'happy';
  const beat = Math.floor(f.t * 4);
  drawPieces(ctx, B, f, L, age, ice, (p) => {
    let dy = 0;
    if (happy && p.group === 'hair' && p.maxR >= 6 && (beat + Math.round(p.mc / 3)) % 3 === 0) dy = 1;
    if (p.group === 'pom') dy = Math.floor(f.t * 2) % 2;
    return { dx: p.group === 'hair' ? nudge(f, p.seed) : 0, dy };
  });
  if (f.mood === 'rainy') {
    const drift = Math.floor(f.t * 0.7) % 5;
    const c0 = B.C - 9 + drift - 2;
    const cloud = ['..###..', '.#####.', '#######'];
    cloud.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') block(ctx, B, c0 + i, 7 + j, C_CLOUD[(i + j) % 2]);
    });
  }
  if (happy) glints(ctx, B, f, L, 4);
}

function drawEarPart(ctx, B, f, L, age, ice, side) {
  const { mood } = f;
  const perk = side * f.gaze.x > 0.35 ? -1 : 0;
  const droop = mood === 'asleep' ? 2 : mood === 'sleepy' ? 1 : 0;
  const hop = mood === 'happy' && Math.floor(f.t * 3) % 2 === 0 ? -1 : 0;
  let wig = 0;
  if (f.event?.name === 'hmm' && f.event.p < 0.9) wig = Math.floor(f.event.p * 8) % 2 ? side : -side;
  drawPieces(ctx, B, f, L, age, ice, (p) => {
    return { dx: wig, dy: perk + droop + hop };
  });
}

function drawCenterPart(ctx, B, f, L, age, ice) {
  const { mood } = f;
  const ev = f.event;
  let lift = 0;
  if (ev && (ev.name === 'wake' || ev.name === 'hmm') && Math.sin(Math.PI * ev.p) > 0.3) lift = -1;
  const eyeNudge = { eyeL: nudge(f, 101), eyeR: nudge(f, 101) };
  const n = Math.round(clamp(f.lid, 0, 1) * EH);
  const settled = settledAt(f);
  const closed = n >= EH && settled;
  drawPieces(ctx, B, f, L, age, ice, (p) => {
    if (p.group === 'brow') return { dx: nudge(f, p.seed), dy: lift };
    if (closed && p.color === C_EYE) return null;
    return { dx: eyeNudge[p.group] ?? 0, dy: 0 };
  });
  if (!settled) return;

  for (const e of L.eyes) {
    const dx = eyeNudge[e.group];
    // pupil: a 2x2 block that steps cell by cell toward the gaze
    const px = e.c0 + Math.round(lerp(1, EW - 3, (clamp(f.gaze.x, -1, 1) + 1) / 2));
    const py = e.r0 + Math.round(lerp(1, EH - 3, (clamp(f.gaze.y, -1, 1) + 1) / 2));
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const c = px + i, r = py + j;
        if (e.set.has(ck(c, r)) && r >= e.r0 + n) block(ctx, B, c + dx, r, C_PUPIL, ice);
      }
    }
    if (n >= EH) {
      // closed: a curved lash line of blocks with the lid's lower edge just above it
      for (let c = e.c0; c < e.c0 + EW; c++) {
        const low = e.low.get(c);
        if (low === undefined) continue;
        block(ctx, B, c + dx, low, C_LASH, ice);
        if (c !== e.c0 && c !== e.c0 + EW - 1) block(ctx, B, c + dx, low - 1, C_LID, ice);
      }
    } else if (n > 0) {
      for (let j = 0; j < n; j++) {
        for (let c = e.c0; c < e.c0 + EW; c++) {
          const r = e.r0 + j;
          if (e.set.has(ck(c, r))) block(ctx, B, c + dx, r, j === n - 1 ? C_LASH : C_LID, ice);
        }
      }
    }
  }
  if (mood === 'rainy') {
    // a tear block steps down from the outer corner of the left eye
    const e = L.eyes[0];
    const v = (f.t * 0.6) % 1;
    const r = e.r0 + EH - 1 + Math.floor(v * (B.R - e.r0 - EH + 2));
    block(ctx, B, e.c0 + 1, r, C_RAIN);
  }
}

function drawMouthPart(ctx, B, f, L, age, ice) {
  const { mood, t } = f;
  const M = L.mouth;
  let open = BASE_OPEN[mood] ?? 0;
  if (mood === 'cold') open = Math.sin(t * 28) > 0 ? 0.17 : 0; // chattering
  if (mood === 'asleep') open = f.breathe > 0.55 ? 0.17 : 0;
  open = Math.max(open, f.mouthOpen);
  const gap = Math.round(open * 6.2);
  const taper = (c) => Math.sqrt(Math.max(0, 1 - ((c - M.cx) / (M.half + 0.8)) ** 2));
  const shift = (p) => {
    const tp = taper(p.mc);
    if (p.group === 'lipU') return -Math.round(gap * 0.4 * tp);
    if (p.group === 'lipL') return Math.round(gap * 0.6 * tp);
    return 0;
  };
  const mdx = nudge(f, 202);
  drawPieces(ctx, B, f, L, age, ice, (p) => ({ dx: mdx, dy: shift(p) }));

  if (gap > 0 && settledAt(f)) {
    const topAt = new Map(), botAt = new Map();
    for (const p of L.pieces) {
      const s = shift(p);
      for (const [c, r] of p.cells) (p.group === 'lipU' ? topAt : botAt).set(c, r + s);
    }
    for (const [c, top] of topAt) {
      const bot = botAt.get(c);
      if (bot === undefined) continue;
      const inner = bot - top - 1;
      const dx = c - M.cx;
      for (let r = top + 1; r < bot; r++) {
        let color = C_MOUTH_IN;
        if (r === top + 1 && inner >= 2 && Math.abs(dx) < M.half - 1) color = C_TEETH[(c + 100) % 2];
        else if (r === bot - 1 && inner >= 3 && Math.abs(dx) <= 2) color = C_TONGUE;
        block(ctx, B, c + mdx, r, color, ice && color !== C_MOUTH_IN);
      }
    }
  }
  if (mood === 'happy') glints(ctx, B, f, L, 2);
}

// ---------------------------------------------------------------- entry

function draw(ctx, f) {
  const dpr = Math.abs(ctx.getTransform().a) || 1;
  const B = boardFor(f, dpr);
  const L = layoutFor(f, B);
  const age = f.themeAge ?? 99;
  const ice = f.mood === 'cold';
  const sleepy = f.mood === 'sleepy' || f.mood === 'asleep';

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(B.bg, 0, 0, f.w, f.h);

  if (ice) ctx.translate(Math.sin(f.t * 47) * B.s * 0.07, 0); // shiver
  if (f.mood === 'rainy') rainPile(ctx, B, f);
  else idleRow(ctx, B, f, ice);

  if (f.part === 'top') drawTopPart(ctx, B, f, L, age, ice);
  else if (f.part === 'left') drawEarPart(ctx, B, f, L, age, ice, -1);
  else if (f.part === 'right') drawEarPart(ctx, B, f, L, age, ice, 1);
  else if (f.part === 'center') drawCenterPart(ctx, B, f, L, age, ice);
  else if (f.part === 'bottom') drawMouthPart(ctx, B, f, L, age, ice);

  if (ice) snow(ctx, B, f, f.part === 'left' || f.part === 'right' ? 26 : 34);
  wakeRows(ctx, B, f);
  if (sleepy) {
    ctx.fillStyle = f.mood === 'asleep' ? 'rgba(4,5,14,0.42)' : 'rgba(4,5,14,0.28)';
    ctx.fillRect(0, 0, f.w, f.h);
    // block-built Zs float above the dimmed board
    if (f.part === 'top') blockZ(ctx, B, f, B.C - 6, B.R - 2);
    else if (f.mood === 'asleep' && (f.part === 'left' || f.part === 'right')) blockZ(ctx, B, f, 1, 5);
    else if (f.mood === 'asleep' && f.part === 'bottom') blockZ(ctx, B, f, L.mouth.cx + L.mouth.half + 2, L.mouth.base);
  }
  ctx.restore();
}

export default { id: 'stacker', name: 'Stacker', draw };
