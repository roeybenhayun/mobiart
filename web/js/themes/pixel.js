// Pixel theme: a chunky 8-bit face on a PICO-8 palette.
// Every part is rasterised into a tiny indexed framebuffer (about 36 cells on the short side),
// then blown up with smoothing off, with a faint LED-grid overlay. See themes/README.md.

import { clamp, hash } from './util.js';

const CELLS = 36; // cells across the short side of every phone

// PICO-8 palette
const PAL = [
  '#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8',
  '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa',
];
const K = 0, NAVY = 1, PLUM = 2, BROWN = 4, GREY = 5, SILVER = 6, WHITE = 7;
const RED = 8, ORANGE = 9, YELLOW = 10, BLUE = 12, LAV = 13, PINK = 14, PEACH = 15;

const LUT = new Uint32Array(PAL.length);
PAL.forEach((hex, i) => {
  const n = parseInt(hex.slice(1), 16);
  LUT[i] = ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; // ABGR, little-endian
});

const Z_FONT = ['#####', '...#.', '..#..', '.#...', '#####'];
const DROP = ['..k..', '.kck.', 'kccck', 'kwcck', 'kccck', '.kkk.'];

// ---------------------------------------------------------------- raster

class Raster {
  constructor() {
    this.cv = document.createElement('canvas');
    this.c2 = this.cv.getContext('2d');
    this.W = this.H = 0;
    this.patternKey = '';
  }

  resize(W, H) {
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.cv.width = W;
    this.cv.height = H;
    this.img = this.c2.createImageData(W, H);
    this.out = new Uint32Array(this.img.data.buffer);
    this.buf = new Uint8Array(W * H);
    this.noise = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) this.noise[i] = (hash(i * 0.731 + 5) * 255) | 0;
  }

  clear(c) {
    this.buf.fill(c);
  }

  px(x, y, c) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.buf[y * this.W + x] = c;
  }

  rect(x, y, w, h, c) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.W, Math.round(x + w));
    const y1 = Math.min(this.H, Math.round(y + h));
    for (let j = y0; j < y1; j++) this.buf.fill(c, j * this.W + x0, j * this.W + Math.max(x0, x1));
  }

  /** Paint every cell in a box whose centre `fn(x, y, i, j)` maps to a palette index (>= 0). */
  shade(x0, y0, x1, y1, fn) {
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(this.W, Math.ceil(x1));
    y1 = Math.min(this.H, Math.ceil(y1));
    for (let j = y0; j < y1; j++) {
      for (let i = x0; i < x1; i++) {
        const c = fn(i + 0.5, j + 0.5, i, j);
        if (c >= 0) this.buf[j * this.W + i] = c;
      }
    }
  }

  /** Filled disc / ellipse with an optional 1-cell outline. */
  blob(cx, cy, rx, ry, c, outline = -1) {
    const o = outline >= 0 ? 1 : 0;
    this.shade(cx - rx - 2, cy - ry - 2, cx + rx + 2, cy + ry + 2, (x, y) => {
      const dx = x - cx, dy = y - cy;
      if ((dx / rx) ** 2 + (dy / ry) ** 2 <= 1) return c;
      if (o && (dx / (rx + 1)) ** 2 + (dy / (ry + 1)) ** 2 <= 1) return outline;
      return -1;
    });
  }

  /** Bitmap sprite: rows of chars, `map` from char to palette index; '.' is transparent. */
  sprite(rows, x, y, map, s = 1) {
    x = Math.round(x);
    y = Math.round(y);
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const c = map[row[i]];
        if (c !== undefined) this.rect(x + i * s, y + j * s, s, s, c);
      }
    }
  }

  /** Copy the indexed buffer to the real canvas, scaled up crisply. */
  present(ctx, cell, reveal) {
    const { W, H, buf, out } = this;
    if (reveal < 1) {
      const th = reveal * 256;
      for (let i = 0; i < buf.length; i++) out[i] = this.noise[i] >= th ? LUT[NAVY] : LUT[buf[i]];
    } else {
      for (let i = 0; i < buf.length; i++) out[i] = LUT[buf[i]];
    }
    this.c2.putImageData(this.img, 0, 0);

    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const dw = W * cell;
    const dh = H * cell;
    const ox = Math.round((cw - dw) / 2);
    const oy = Math.round((ch - dh) / 2);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.cv, ox, oy, dw, dh);

    // LED-matrix grid: a faint dark seam between cells, only when cells are big enough to show it
    if (cell >= 6) {
      const pc = Math.round(cell);
      const key = `${pc}`;
      if (key !== this.patternKey) {
        const p = document.createElement('canvas');
        p.width = p.height = pc;
        const g = p.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,0.13)';
        const seam = Math.max(1, Math.round(pc / 14));
        g.fillRect(pc - seam, 0, seam, pc);
        g.fillRect(0, pc - seam, pc - seam, seam);
        this.pattern = ctx.createPattern(p, 'repeat');
        this.patternKey = key;
      }
      if (Math.abs(pc - cell) < 0.05) {
        ctx.translate(ox, oy);
        ctx.fillStyle = this.pattern;
        ctx.fillRect(-ox, -oy, cw, ch);
      }
    }
    ctx.restore();
  }
}

const rasters = new WeakMap();

function rasterFor(ctx, f) {
  let r = rasters.get(ctx);
  if (!r) rasters.set(ctx, (r = new Raster()));
  const cw = ctx.canvas.width || f.w;
  const ch = ctx.canvas.height || f.h;
  const scale = cw / f.w; // device pixels per CSS px
  let cell = (Math.min(f.w, f.h) * scale) / CELLS;
  if (cell > 4) cell = Math.round(cell); // whole device pixels per cell on real phones
  r.resize(Math.max(1, Math.ceil(cw / cell)), Math.max(1, Math.ceil(ch / cell)));
  return { r, cell };
}

// ---------------------------------------------------------------- shared bits

const step = (t, fps) => Math.floor(t * fps);

function drawZ(r, x, y, s, c) {
  r.sprite(Z_FONT, x, y, { '#': c }, s);
}

/** Three white-rimmed Zs drifting from (x, y) by (dx, -dy) cells and growing up to size `s`. */
function zzz(r, x, y, dx, dy, s, t, c) {
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.3 + i / 3) % 1;
    if (p > 0.9) continue;
    const size = Math.max(1, Math.round(p * s + 0.3));
    const zx = Math.round(x + p * dx - size * 2.5 + ((step(t, 2) + i) % 2));
    const zy = Math.round(y - p * dy - size * 2.5);
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawZ(r, zx + ox, zy + oy, size, WHITE);
    drawZ(r, zx, zy, size, c);
  }
}

function rain(r, t, count, seed = 0) {
  const { W, H } = r;
  for (let i = 0; i < count; i++) {
    const sp = 0.8 + hash(i + seed) * 0.5;
    const y = Math.floor(((hash(i + 99 + seed) + t * sp) % 1) * (H + 6)) - 3;
    const x = Math.floor(hash(i + 7 + seed) * (W + 8) - y / 3);
    r.px(x, y, BLUE);
    r.px(x, y + 1, BLUE);
    r.px(x, y - 1, WHITE);
    if (y >= H - 1) {
      r.px(x - 1, H - 1, BLUE);
      r.px(x + 1, H - 1, BLUE);
    }
  }
}

function snow(r, t, count, seed = 0) {
  const { W, H } = r;
  for (let i = 0; i < count; i++) {
    const sp = 0.12 + hash(i + seed) * 0.12;
    const y = Math.floor(((hash(i + 55 + seed) + t * sp) % 1) * (H + 4)) - 2;
    const x = Math.floor(hash(i + 3 + seed) * W + (step(t + hash(i) * 3, 1.5) % 2));
    if (hash(i + 21 + seed) > 0.6) {
      r.px(x, y, WHITE);
      r.px(x - 1, y, WHITE);
      r.px(x + 1, y, WHITE);
      r.px(x, y - 1, WHITE);
      r.px(x, y + 1, WHITE);
      r.px(x, y + 2, SILVER);
    } else {
      r.px(x, y, WHITE);
      r.px(x, y + 1, SILVER);
    }
  }
}

/** Twinkling 4-point star; frame 0..4. */
function sparkle(r, x, y, frame, c = YELLOW) {
  const k = [0, 1, 2, 1, 0][frame] ?? 0;
  r.px(x, y, k === 2 ? WHITE : c);
  for (let d = 1; d <= k + (k === 2 ? 1 : 0); d++) {
    r.px(x - d, y, c);
    r.px(x + d, y, c);
    r.px(x, y - d, c);
    r.px(x, y + d, c);
  }
}

// ---------------------------------------------------------------- top: hair

function drawTop(r, f) {
  const { t, mood } = f;
  const { W, H } = r;
  const sleepy = mood === 'sleepy' || mood === 'asleep';
  r.clear(PEACH);

  const fps = mood === 'happy' ? 6 : sleepy ? 1 : 2;
  const frame = step(t, fps);
  const whoosh = f.event?.name === 'whoosh' ? f.event.p : 0;
  const bounce = mood === 'happy' ? frame % 2 : 0;
  const base = Math.round(H * (0.38 + (sleepy ? 0.07 : 0))) - bounce;
  const P = Math.max(8, Math.round(W / 5.5)); // tuft width
  const A = H * (mood === 'happy' ? 0.34 : 0.3); // tuft length
  const phase = Math.round(f.gaze.x * 2 + whoosh * P * 4);
  const pk = clamp(0.68 + f.gaze.x * 0.12, 0.5, 0.85); // tips sweep toward the gaze

  // swept bangs: each tuft rises slowly and snaps back at a pointed tip
  const tuft = (x) => {
    const xs = x + phase;
    const k = Math.floor(xs / P);
    const u = (xs - k * P + 0.5) / P;
    const len = A * (k % 2 ? 0.78 : 1) + ((k + frame) % 2 === 0 ? 1 : 0) - (sleepy ? 1 : 0);
    const prof = u < pk ? (u / pk) ** 0.75 : ((1 - u) / (1 - pk)) ** 1.4;
    return [u, Math.round(base + len * prof)];
  };
  const edge = new Int16Array(W + 2);
  const us = new Float32Array(W + 2);
  for (let x = -1; x <= W; x++) [us[x + 1], edge[x + 1]] = tuft(x);
  const E = (x) => edge[clamp(x, -1, W) + 1];

  for (let x = 0; x < W; x++) {
    const u = us[x + 1];
    const e = E(x);
    const halo = Math.round(H * 0.12 + ((x + 0.5) / W - 0.5) ** 2 * H * 0.3);
    for (let y = 0; y < e; y++) {
      const toTip = e - y;
      let c = BROWN;
      if (toTip <= 1) c = PLUM;
      else if (toTip <= 3 && u < pk - 0.05 && y >= base) c = toTip === 2 ? ORANGE : BROWN;
      else if ((u < 0.06 || u > 0.97) && y > base - 4) c = PLUM; // parting between tufts
      else if (y === halo || y === halo + 1) {
        c = y === halo || (x + frame) % 2 ? ORANGE : BROWN;
        if (y === halo && u > 0.3 && u < 0.4) c = WHITE;
      }
      r.buf[y * W + x] = c;
    }
    // outline below the tuft and up its steep sides
    const lo = Math.max(e + 1, E(x - 1), E(x + 1));
    r.rect(x, e, 1, lo - e, K);
    // dithered shadow on the forehead
    if ((x + e) % 2) r.px(x, lo, ORANGE);
  }

  if (mood === 'cold') beanie(r, f);
  if (mood === 'rainy') {
    cloud(r, W * 0.72 + Math.round(Math.sin(t * 0.3) * W * 0.06), H * 0.12, H * 0.13);
    rain(r, t, 26);
  }
  if (mood === 'cold') snow(r, t, 22);
  if (mood === 'happy') {
    for (let i = 0; i < 6; i++) {
      const p = (t * 0.7 + hash(i)) % 1;
      const x = Math.floor(W * (0.06 + hash(i + 10) * 0.88));
      const y = Math.floor(H * (0.72 + hash(i + 20) * 0.22));
      sparkle(r, x, y, Math.floor(p * 5));
    }
  }
  if (sleepy) zzz(r, W * 0.82, H * 0.82, W * 0.1, H * 0.6, mood === 'asleep' ? 2 : 1, t, NAVY);
}

function beanie(r, f) {
  const { W, H } = r;
  const t = f.t;
  const bh = Math.round(H * 0.44);
  const cx = W / 2;
  const rx = W * 0.47;
  const ry = bh + H * 0.25;
  r.shade(0, 0, W, bh, (x, y, i) => {
    const dx = (x - cx) / rx;
    const dy = (y - bh) / ry;
    const e = dx * dx + dy * dy;
    if (e > 1 + 2.4 / rx) return -1;
    if (e > 1) return K;
    return i % 4 === 0 || i % 4 === 1 && y < bh * 0.4 ? PLUM : RED;
  });
  // brim
  const by = bh - 2;
  r.rect(cx - rx - 2, by - 1, rx * 2 + 4, 7, K);
  r.shade(cx - rx - 1, by, cx + rx + 1, by + 5, (x, y, i, j) => ((i + (j > by + 1 ? 1 : 0)) % 2 ? SILVER : WHITE));
  // pompom
  const px = cx + (step(t, 3) % 2 ? 1 : -1);
  r.blob(px, 2.5, 4, 3.6, WHITE, K);
  r.px(px + 1, 3, SILVER);
  r.px(px - 2, 4, SILVER);
  r.px(px + 2, 1, SILVER);
}

function cloud(r, cx, cy, s) {
  const bumps = [[-1.1, 0.25, 0.75], [0, -0.15, 1], [1.1, 0.25, 0.75], [0.5, 0.4, 0.7], [-0.5, 0.4, 0.7]];
  const inside = (x, y) => bumps.some(([bx, by, br]) => (x - cx - bx * s) ** 2 + (y - cy - by * s) ** 2 <= (br * s) ** 2);
  r.shade(cx - s * 2.2, cy - s * 1.5, cx + s * 2.2, cy + s * 1.5, (x, y) => {
    if (inside(x, y)) return y > cy + s * 0.55 ? SILVER : WHITE;
    if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) return GREY;
    return -1;
  });
}

// ---------------------------------------------------------------- left/right: ears

function egg(u, v, rx, ry) {
  const k = v > 0 ? 1 - 0.32 * (v / ry) : 1;
  const uu = u - (v > 0 ? 0.18 * rx * (v / ry) : 0);
  return (uu / (rx * k)) ** 2 + (v / ry) ** 2;
}

function drawEar(r, f, side) {
  // side: -1 = viewer's left phone, +1 = right phone. The opening faces the face.
  const { t, mood } = f;
  const { W, H } = r;
  r.clear(PEACH);

  const perk = 1 + 0.08 * clamp(side * f.gaze.x, 0, 1);
  let ang = 0;
  if (f.event?.name === 'hmm') ang = (step(f.event.p, 10) % 2 ? 1 : -1) * 0.12;
  else if (mood === 'happy') ang = (step(t, 4) % 2 ? 1 : -1) * 0.05;
  const droop = mood === 'asleep' ? 0.22 : mood === 'sleepy' ? 0.1 : 0;
  ang -= droop;
  const hop = mood === 'happy' && step(t, 4) % 2 ? -1 : 0;
  const lift = -Math.round(clamp(side * f.gaze.x, 0, 1) * 2) + Math.round(droop * 12);

  const ca = Math.cos(-ang), sa = Math.sin(-ang);
  const cx = W / 2, cy = H / 2 + hop + lift;
  const s = W / perk;
  const rx = s * 0.33, ry = s * 0.62;
  const sh = PEACH;

  const toLocal = (x, y) => {
    const px = -side * (x - cx);
    const py = y - cy;
    return [px * ca - py * sa, px * sa + py * ca];
  };
  const inOuter = (x, y) => {
    const [u, v] = toLocal(x, y);
    return egg(u, v, rx, ry) <= 1;
  };

  r.shade(0, 0, W, H, (x, y) => {
    const [u, v] = toLocal(x, y);
    if (egg(u, v, rx, ry) > 1) {
      return inOuter(x + 1, y) || inOuter(x - 1, y) || inOuter(x, y + 1) || inOuter(x, y - 1) ? K : -1;
    }
    const e = egg(u, v, rx, ry);
    // canal, with the tragus bump in front of it
    if (((u - s * 0.2) / (s * 0.05)) ** 2 + ((v - s * 0.1) / (s * 0.08)) ** 2 <= 1) return u > s * 0.215 ? sh : PLUM;
    // concha bowl
    const bowl = ((u - s * 0.12) / (s * 0.13)) ** 2 + ((v - s * 0.05) / (s * 0.2)) ** 2;
    if (bowl <= 1) return bowl > 0.62 && u < s * 0.12 ? ORANGE : PINK;
    // helix fold: a C-shaped crease following the rim, open toward the face
    if (e > 0.5 && e < 0.66 && (u < s * 0.06 || v < -ry * 0.45) && v < ry * 0.55) return ORANGE;
    if (e > 0.42 && e <= 0.5 && (u < s * 0.04 || v < -ry * 0.5) && v < ry * 0.5) return PINK;
    // lobe blush
    // shine on the rim
    if (e > 0.74 && e < 0.9 && u < -s * 0.08 && v < -ry * 0.15 && v > -ry * 0.8) return WHITE;
    return sh;
  });

  if (mood === 'cold') earmuff(r, f, side);
  if (mood === 'rainy') rain(r, t, 16, side * 13);
  if (mood === 'cold') snow(r, t, 10, side * 7);
  if (mood === 'happy') {
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.6 + hash(i + side * 4)) % 1;
      sparkle(r, Math.floor(W * (0.15 + hash(i + 40 + side) * 0.7)), Math.floor(H * (0.08 + hash(i + 50 + side) * 0.15)), Math.floor(p * 5));
    }
  }
  if (mood === 'asleep') zzz(r, W * 0.5 - side * W * 0.18, H * 0.3, side * W * 0.3, H * 0.2, 2, t + side, NAVY);
}

function earmuff(r, f, side) {
  const { W, H } = r;
  const cx = W / 2, cy = H / 2;
  const rx = W * 0.42, ry = W * 0.5;
  // headband arcing up toward the top of the head (the face side)
  const top = cy - ry * 0.8;
  for (let y = -1; y < top; y++) {
    const p = 1 - y / top;
    const x = cx - side * Math.round(W * 0.55 * p * p);
    r.rect(x - 3, y, 7, 1, K);
    r.rect(x - 2, y, 5, 1, RED);
    r.px(x - side, y, PINK);
  }
  const wob = step(f.t, 3) % 2;
  r.shade(cx - rx - 3, cy - ry - 3, cx + rx + 3, cy + ry + 3, (x, y, i, j) => {
    const a = Math.atan2(y - cy, x - cx);
    const fuzz = 0.95 + 0.05 * Math.sin(a * 12 + wob * 0.8);
    const e = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2) / fuzz;
    if (e > 1 + 1.2 / rx) return -1;
    if (e > 1) return K;
    const lx = (x - cx) / rx, ly = (y - cy) / ry;
    const hl = lx * 0.6 + ly;
    const sx = lx + 0.25, sy = ly + 0.25;
    if (sx * sx + sy * sy > 0.8 && hl > 0) return hash(i * 31 + j) > 0.8 ? WHITE : SILVER;
    return hash(i * 31 + j) > 0.85 ? SILVER : WHITE;
  });
}

// ---------------------------------------------------------------- center: eyes + brows

function drawEyes(r, f) {
  const { t, mood } = f;
  const { W, H } = r;
  r.clear(PEACH);

  const shiver = mood === 'cold' ? (step(t, 14) % 2 ? 1 : 0) : 0;
  const rx = Math.min(W * 0.15, H * 0.3);
  const ry = H * 0.31;
  const cy = Math.round(H * 0.6) + 0.5;
  for (const side of [-1, 1]) {
    const cx = Math.round(W / 2 + side * W * 0.21) + 0.5 + shiver;
    eye(r, f, cx, cy, rx, ry, side);
    brow(r, f, cx, cy - ry - H * 0.13, rx, side);
  }
  if (mood === 'rainy') {
    const p = (t * 0.5) % 1;
    const x = W / 2 - W * 0.21 - rx - 4;
    r.sprite(DROP, x, cy - 2 + p * (H - cy + 2), { c: BLUE, w: WHITE, k: K }, 1);
  }
  if (mood === 'cold') snow(r, t, 8, 3);
}

function eye(r, f, cx, cy, rx, ry, side) {
  const { gaze, mood } = f;
  const lid = f.lid;
  const closed = lid > 0.94;
  const ir = ry * 0.56;
  const ix = Math.round(cx + gaze.x * (rx - ir * 0.75) * 0.95 - side * rx * 0.05);
  const iy = Math.round(cy + gaze.y * (ry - ir * 0.75) * 0.8);
  const pr = ir * 0.5;
  const lidBase = cy - ry + 2 * ry * Math.min(lid, 0.82);
  const lidLine = (dx) => lidBase + ry * (0.22 * (1 - lid) + (closed ? 0.3 : 0)) * (1 - (dx / rx) ** 2);
  const happy = mood === 'happy';
  const cheek = (dx) => cy + ry * (0.78 - 0.3 * (1 - (dx / rx) ** 2));
  const hasLid = lid > 0.16;

  const ins = (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  r.shade(cx - rx - 2, cy - ry - 2, cx + rx + 2, cy + ry + 2, (x, y) => {
    const dx = x - cx;
    const ll = lidLine(dx);
    if (closed) {
      return Math.abs(dx) <= rx + 0.5 && y >= ll - 1 && y < ll + 1 ? K : -1;
    }
    const inside = ins(x, y);
    if (!inside) {
      const edge = ins(x + 1, y) || ins(x - 1, y) || ins(x, y + 1) || ins(x, y - 1);
      if (!edge) return -1;
      if (hasLid && y < ll - 1) return -1;
      if (happy && y > cheek(dx) + 1) return -1;
      return K;
    }
    if (hasLid && y < ll - 1) return PEACH;
    if (hasLid && y < ll + 1) return K;
    if (happy) {
      const c = cheek(dx);
      if (y > c + 1) return PEACH;
      if (y > c - 1) return K;
    }
    // iris, pupil, glint
    const ddx = x - ix - 0.5, ddy = y - iy - 0.5;
    const d2 = ddx * ddx + ddy * ddy;
    const g = pr * 0.75;
    if (ddx >= -g - 1 && ddx < -g + 1 && ddy >= -g - 1 && ddy < -g + 1) return WHITE;
    if (d2 <= pr * pr) return K;
    if (d2 <= ir * ir) return ddy > ir * 0.35 ? LAV : BLUE;
    if (mood === 'rainy' && ((x - cx) / rx) ** 2 + ((y - cy + 1.5) / ry) ** 2 > 1) return BLUE;
    // shadow just under the lid / top of the eye
    if (y < (hasLid ? ll + 2 : cy - ry + 2.2)) return SILVER;
    return WHITE;
  });

  // lashes at the outer corner
  if (closed) {
    const ll = lidLine(rx * 0.75);
    for (const k of [0.15, 0.5, 0.85]) {
      const x = cx + side * rx * k;
      r.px(x, lidLine(rx * k) + 1, K);
      r.px(x + side * (k > 0.5 ? 1 : 0), lidLine(rx * k) + 2, K);
    }
    r.px(cx + side * (rx + 1), ll - 1, K);
  } else {
    const ax = rx * 0.82;
    const ay = hasLid ? lidLine(ax) - 1 : cy - ry * Math.sqrt(1 - 0.82 * 0.82) - 1;
    const bx = cx + side * ax;
    r.px(bx + side, ay, K);
    r.px(bx + side * 2, ay - 1, K);
    r.px(bx + side * 2, ay + 1, K);
    r.px(bx + side * 3, ay, K);
    r.px(bx + side * 3, ay + 1, K);
  }
}

function brow(r, f, cx, cy, rx, side) {
  const { mood } = f;
  const H = r.H;
  let lift = 0;
  let innerLift = 0;
  if (mood === 'happy') lift = H * 0.05;
  if (mood === 'rainy') innerLift = H * 0.12;
  if (mood === 'cold') innerLift = -H * 0.06;
  if (mood === 'sleepy' || mood === 'asleep') lift = -H * 0.04;
  if (f.event?.name === 'wake' || f.event?.name === 'hmm') lift += H * 0.08 * Math.sin(Math.PI * f.event.p);
  lift += -f.gaze.y * H * 0.03;

  const yi = cy - lift - innerLift;
  const ym = cy - lift - H * 0.07;
  const yo = cy - lift + H * 0.03;
  const half = rx * 0.95;
  const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
  const thick = 3;
  const ys = [];
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    const sx = clamp(((x + 0.5 - cx) / half) * -side, -1, 1); // -1 outer .. +1 inner
    const sIn = -sx; // quadratic through inner(-1), mid(0), outer(+1)
    const y = ym + ((yo - yi) / 2) * sIn + ((yi + yo) / 2 - ym) * sIn * sIn;
    ys.push([x, Math.round(y)]);
  }
  for (const [x, y] of ys) r.rect(x, y - 1, 1, thick + 2, K);
  for (const [x, y] of ys.slice(1, -1)) {
    r.rect(x, y, 1, thick, BROWN);
    r.px(x, y, ORANGE);
  }
}

// ---------------------------------------------------------------- bottom: mouth

const SMILE = { neutral: 0.35, happy: 1, sleepy: 0.1, asleep: 0.05, rainy: -0.7, cold: -0.15 };
const BASE_OPEN = { neutral: 0.08, happy: 0.4, sleepy: 0, asleep: 0.05, rainy: 0, cold: 0.12 };

function drawMouth(r, f) {
  const { t, mood } = f;
  const { W, H } = r;
  r.clear(PEACH);

  const smile = SMILE[mood] ?? 0.3;
  let open = BASE_OPEN[mood] ?? 0.05;
  if (mood === 'cold') open = step(t, 9) % 2 ? 0.2 : 0.06; // chattering
  if (mood === 'asleep') open = 0.05 + f.breathe * 0.12;
  if (mood === 'rainy') open = step(t, 3) % 3 === 0 ? 0.02 : 0; // quivering lip
  open = Math.max(open, f.mouthOpen);

  const cx = W / 2;
  const cy = H * 0.46;
  const half = W * (0.3 - open * 0.15 + Math.max(0, smile) * 0.03);
  const cornerY = cy - smile * H * 0.16 + (mood === 'rainy' ? step(t, 3) % 2 : 0);
  const topY = cy - open * H * 0.12 + smile * H * 0.03;
  const botY = cy + open * H * 0.42 + smile * H * 0.1;
  const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
  const gap = botY - topY;

  // rosy cheeks
  if (mood === 'happy' || mood === 'cold') {
    for (const s of [-1, 1]) {
      r.shade(0, 0, W, H, (x, y, i, j) => {
        const e = ((x - (cx + s * (half + W * 0.1))) / (W * 0.07)) ** 2 + ((y - (cornerY - H * 0.12)) / (H * 0.09)) ** 2;
        return e <= 1 && (e < 0.45 || (i + j) % 2 === 0) ? PINK : -1;
      });
    }
  }

  const curve = (x, yMid) => {
    const u = (x + 0.5 - cx) / half;
    return cornerY + (yMid - cornerY) * (1 - u * u);
  };

  if (gap < 2.2) {
    // closed mouth: a 2-cell line following the curve
    const mid = (topY + botY) / 2;
    const zig = mood === 'cold';
    for (let x = x0; x <= x1; x++) r.rect(x, Math.round(curve(x, mid) - 1) + (zig && (x + step(t, 8)) % 4 < 2 ? 1 : 0), 1, 2, K);
  } else {
    const cols = [];
    for (let x = x0; x <= x1; x++) cols.push([x, Math.round(curve(x, topY)), Math.round(curve(x, botY))]);
    for (const [x, a, b] of cols) r.rect(x, a - 1, 1, b - a + 2, K);
    const th = mood === 'asleep' && f.mouthOpen < 0.2 ? 0 : Math.min(Math.floor(gap * 0.38), 4);
    const tongueTop = botY - gap * 0.4;
    for (const [x, a, b] of cols.slice(1, -1)) {
      for (let y = a; y < b; y++) {
        const u = (x + 0.5 - cx) / half;
        let c = PLUM;
        if (y < a + th) c = (x - Math.round(cx)) % 4 === 0 ? SILVER : WHITE;
        else if (y > tongueTop + Math.abs(u) * gap * 0.5 && Math.abs(u) < 0.55) c = y === b - 1 ? RED : PINK;
        r.buf[y * W + x] = c;
      }
    }
  }

  // dimples
  for (const s of [-1, 1]) {
    const x = s < 0 ? x0 - 2 : x1 + 2;
    const y = Math.round(cornerY);
    r.px(x, y - 1, ORANGE);
    r.px(x, y, ORANGE);
    r.px(x + s, y + 1, ORANGE);
  }

  if (mood === 'asleep') {
    // snot bubble breathing at the corner
    const br = 1.5 + f.breathe * 3.5;
    const bx = x1 + 3 + br, by = Math.round(cornerY) - br + 1;
    r.shade(bx - br - 2, by - br - 2, bx + br + 2, by + br + 2, (x, y) => {
      const d = Math.hypot(x - bx, y - by);
      if (d > br + 0.5) return -1;
      if (d > br - 0.6) return BLUE;
      return -1;
    });
    r.px(bx - br * 0.4, by - br * 0.4, WHITE);
  }
  if (mood === 'cold') {
    // frosty breath puffs drifting off
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.35 + i * 0.5) % 1;
      const px = x1 + 4 + p * W * 0.14;
      const py = cornerY - p * H * 0.35;
      const pr = 1 + p * 2.5;
      if (p < 0.85) r.blob(px, py, pr, pr * 0.8, p > 0.6 ? SILVER : WHITE);
    }
    snow(r, t, 10, 9);
  }
  if (mood === 'happy') {
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.6 + hash(i + 70)) % 1;
      sparkle(r, Math.floor(W * (0.05 + hash(i + 71) * 0.9)), Math.floor(H * (0.75 + hash(i + 72) * 0.2)), Math.floor(p * 5));
    }
  }
  if (mood === 'sleepy') zzz(r, W * 0.82, H * 0.7, W * 0.08, H * 0.5, 1, t, NAVY);
}

// ---------------------------------------------------------------- theme

export default {
  id: 'pixel',
  name: 'Pixel',
  draw(ctx, f) {
    const { r, cell } = rasterFor(ctx, f);
    if (f.part === 'top') drawTop(r, f);
    else if (f.part === 'left') drawEar(r, f, -1);
    else if (f.part === 'right') drawEar(r, f, 1);
    else if (f.part === 'center') drawEyes(r, f);
    else drawMouth(r, f);
    const age = f.themeAge ?? 10;
    r.present(ctx, cell, age >= 0 && age < 0.6 ? age / 0.6 : 1);
  },
};
