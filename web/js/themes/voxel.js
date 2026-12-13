// Voxel theme: a face built from chunky bevelled cubes on a wall of clay tiles.
// Every block is an oblique-projected cube (lit top face, mid front face, shaded side face) with a
// procedural pixel texture. Textures and whole-cube sprites are generated once per block size and
// blitted with one drawImage each; the wall, sky and static hair ledge are cached per canvas size.
// See themes/README.md for the frame contract.

import { clamp, hash } from './util.js';

const T = 10; // texels per block face
const BUILD = 1.5; // seconds of the block build-in after a theme change

// ---------------------------------------------------------------- colour + textures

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

/** Noisy fill: base colour jittered, with weighted fleck colours. */
const speckle = (base, amt, flecks = []) => (x, y, r) => {
  const p = r();
  let acc = 0;
  for (const [col, w] of flecks) {
    acc += w;
    if (p < acc) return col;
  }
  return tone(base, 1 + (r() - 0.5) * amt);
};

// Palette (original): warm clay skin, mossy turf, loam, granite, teal-gold ore.
const C = {
  wall: '#cf8e67', clay: '#ecb58c', clayHi: '#f0c19b', clayLo: '#a9654a', clayCold: '#f2a58e',
  moss: '#5aa845', moss2: '#4a9038', mossHi: '#86c95a', loam: '#7a5035', loamLo: '#5b3923', loamHi: '#93694a',
  granite: '#8d8890', white: '#f3eee4', lash: '#3b2620', lip: '#c4565a', lipLo: '#a24248',
  mouth: '#3e141c', tooth: '#f8f2e2', tongue: '#f597ab', blush: '#f08c8c',
  water: '#3d8be0', snow: '#f3f7fc', ice: '#bfe3f7', wool: '#3aa9b8', woolLo: '#25808e',
  moon: '#efe6b8', sun: '#ffcd3c', cloud: '#f3f6f9', storm: '#9aa5b3', zed: '#c9ccff',
  oreT: '#46e0cc', oreG: '#ffc93a', petalY: '#ffd447', petalP: '#ff7aa5', petalW: '#fbfbfb',
  stem: '#3d7d2e', leaf: '#4f9e3a', bark: '#7d5a3a',
};

let MAT = null;

function turfSide(seed, top, topHi, body) {
  return (sx) => {
    const r0 = rng(seed);
    const drip = Array.from({ length: T }, () => 2 + (r0() < 0.5 ? 1 : 0) + (r0() < 0.18 ? 1 : 0));
    return (x, y, r) => {
      if (y < drip[x]) return tone(y === 0 ? topHi : top, 1 + (r() - 0.5) * 0.18);
      if (y === drip[x] && r() < 0.45) return tone(top, 0.7);
      return body(x, y, r);
    };
  };
}

function buildMaterials() {
  const loamP = speckle(C.loam, 0.16, [[C.loamLo, 0.14], [C.loamHi, 0.1], ['#a39484', 0.025]]);
  const loam2P = speckle('#704a31', 0.16, [[C.loamLo, 0.18], [C.loamHi, 0.06], ['#8a7a6c', 0.03]]);
  const mossTop = speckle(C.moss, 0.2, [[C.moss2, 0.22], [C.mossHi, 0.12], ['#a6d65e', 0.03]]);
  const snowP = speckle(C.snow, 0.05, [['#dce7f3', 0.14], ['#ffffff', 0.1]]);
  const clayP = (base) => speckle(base, 0.07, [[tone(base, 0.9), 0.08], [tone(base, 1.08), 0.06]]);
  const graniteP = speckle(C.granite, 0.14, [['#b48782', 0.08], ['#4a4650', 0.1], ['#c9c5cb', 0.05]]);

  const m = {};
  const def = (name, front, top = front, side = front, extra = {}) => (m[name] = { front, top, side, ...extra });
  const one = (name, seed, p, extra) => {
    const t = tex(seed, p);
    def(name, t, t, t, extra);
  };

  one('loam', 11, loamP);
  one('loam2', 12, loam2P);
  const turfF = tex(13, turfSide(14, C.moss, C.mossHi, loamP)());
  def('turf', turfF, tex(15, mossTop), turfF);
  const frostF = tex(16, turfSide(17, C.snow, '#ffffff', loamP)());
  def('frostTurf', frostF, tex(18, snowP), frostF);
  const browF = tex(19, turfSide(20, C.moss, C.mossHi, loam2P)());
  def('brow', browF, tex(21, mossTop), browF);
  one('snow', 22, snowP);
  one('ice', 23, (x, y, r) => (x === 1 && y < 6 ? '#effaff' : tone(C.ice, 1 + (r() - 0.5) * 0.08)));
  one('granite', 24, graniteP);

  // Ore: granite with clustered glowing gems.
  const oreP = (gem) => {
    const r0 = rng(gem.length * 31 + 7);
    const spots = Array.from({ length: 4 }, () => [1 + Math.floor(r0() * 7), 1 + Math.floor(r0() * 7)]);
    return (x, y, r) => {
      for (const [sx, sy] of spots) {
        if ((x === sx || x === sx + 1) && (y === sy || y === sy + 1)) return x === sx && y === sy ? tone(gem, 1.45) : tone(gem, 1 - r() * 0.15);
      }
      return graniteP(x, y, r);
    };
  };
  one('oreT', 25, oreP(C.oreT), { glow: C.oreT });
  one('oreG', 26, oreP(C.oreG), { glow: C.oreG });

  one('wall', 27, clayP(C.wall), { flat: true });
  one('wall2', 28, clayP('#c98862'), { flat: true });
  one('clay', 29, clayP(C.clay));
  one('clayHi', 30, clayP(C.clayHi));
  one('clayLo', 31, speckle(C.clayLo, 0.1, [['#9c5d43', 0.15]]));
  one('clayCold', 32, clayP(C.clayCold));
  one('white', 33, speckle(C.white, 0.04, [['#e2dccf', 0.1]]));
  one('whiteSh', 34, speckle('#d3ccbf', 0.05, [['#c2baac', 0.12]]));
  one('lash', 35, speckle(C.lash, 0.2, [['#24160f', 0.2]]));
  const lidP = clayP(C.clay);
  one('lid', 57, (x, y, r) => (y >= 6 ? tone(y === 6 ? '#5a3328' : C.lash, 1 + (r() - 0.5) * 0.2) : lidP(x, y, r)));
  one('lip', 36, speckle(C.lip, 0.08, [['#d36d70', 0.1], [C.lipLo, 0.08]]));
  one('lipLo', 37, speckle(C.lipLo, 0.08, [['#8d363d', 0.12]]));
  one('mouth', 38, speckle(C.mouth, 0.2, [['#2b0c12', 0.2]]));
  one('tooth', 39, (x, y, r) => (y === 9 ? '#d8d0bd' : x === 9 ? '#e6dfcc' : tone(C.tooth, 1 + (r() - 0.5) * 0.04)));
  one('tongue', 40, speckle(C.tongue, 0.08, [['#c95a6e', 0.12], ['#f08a9a', 0.08]]));
  one('blush', 41, speckle(C.blush, 0.08, [['#f6a3a3', 0.15]]));
  one('water', 42, (x, y, r) => {
    if ((x === 1 || x === 2) && (y === 1 || y === 2)) return [225, 245, 255, 240];
    const c = tone(C.water, 1 + (r() - 0.5) * 0.2 + (y < 4 ? 0.18 : 0));
    return [c[0], c[1], c[2], 235];
  });
  one('wool', 43, (x, y, r) => tone((x + y * 2) % 5 === 0 || (x * 3 + y) % 7 === 0 ? '#67c9d3' : C.wool, 1 + (r() - 0.5) * 0.1));
  one('woolLo', 44, (x, y, r) => tone((x + y) % 4 === 0 ? '#2f96a4' : C.woolLo, 1 + (r() - 0.5) * 0.1));
  one('moon', 45, (x, y, r) => {
    const crater = (x - 3) ** 2 + (y - 3) ** 2 < 3 || (x - 7) ** 2 + (y - 6) ** 2 < 2 || (x === 3 && y === 7);
    return tone(crater ? '#d6c98c' : C.moon, 1 + (r() - 0.5) * 0.06);
  });
  one('sun', 46, (x, y, r) => tone(x === 0 || y === 0 || x === 9 || y === 9 ? '#ffb22a' : C.sun, 1 + (r() - 0.5) * 0.1));
  one('cloud', 47, speckle(C.cloud, 0.04, [['#e1e7ee', 0.15]]));
  one('storm', 48, speckle(C.storm, 0.08, [['#86919f', 0.18]]));
  one('zed', 49, speckle(C.zed, 0.05, [['#e4e6ff', 0.2]]));
  one('petalY', 50, speckle(C.petalY, 0.1, [['#ffe27a', 0.2]]));
  one('petalP', 51, speckle(C.petalP, 0.1, [['#ff9dbd', 0.2]]));
  one('petalW', 52, speckle(C.petalW, 0.04, [['#e8e8f0', 0.2]]));
  one('fcenter', 53, speckle('#e2902c', 0.12, [['#b8661c', 0.2]]));
  one('stem', 54, speckle(C.stem, 0.12, []));
  one('leaf', 55, speckle(C.leaf, 0.16, [['#6cbd4c', 0.2], ['#3b7a2c', 0.15]]));
  one('bark', 56, (x, y, r) => tone(x % 3 === 0 ? '#5e4129' : C.bark, 1 + (r() - 0.5) * 0.12));

  // Iris: one 2×2-block gem with a square pupil, split into four quadrant textures.
  const irisAt = (X, Y) => {
    const d = Math.max(Math.abs(X - 9.5), Math.abs(Y - 9.5));
    if (X >= 4 && X <= 6 && Y >= 4 && Y <= 6) return X === 4 && Y === 4 ? '#ffffff' : '#e9f6ff';
    if (X >= 13 && X <= 14 && Y >= 13 && Y <= 14) return '#cfe9ff';
    if (d < 3.6) return '#121018';
    if (d < 5.6) return Y < 10 ? '#1f6fb8' : '#2a86d1';
    if (d < 7.6) return Y < 10 ? '#3a9be0' : '#5ab6ee';
    return '#1b4f86';
  };
  for (let q = 0; q < 4; q++) {
    one('iris' + q, 60 + q, (x, y, r) => {
      const c = irisAt(x + (q & 1) * T, y + (q >> 1) * T);
      return tone(c, 1 + (r() - 0.5) * 0.08);
    });
  }
  return m;
}

// ---------------------------------------------------------------- cube sprites

const sprites = new Map();

/** A w×h cube with extrusion `dep` toward the upper right, prerendered (front at (0, dep)). */
function sprite(name, w, h, dep) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  dep = Math.max(0, Math.round(dep));
  const key = `${name}|${w}|${h}|${dep}`;
  let s = sprites.get(key);
  if (s) return s;
  const M = MAT[name];
  s = mk(w + dep, h + dep);
  const g = s.getContext('2d');
  g.imageSmoothingEnabled = Math.min(w, h) < T;
  const sw = h < w ? T : (T * w) / h;
  const sh = h < w ? (T * h) / w : T;
  const line = Math.max(1, Math.round(Math.min(w, h) / 40));
  if (dep > 0) {
    // top face: (u,v) -> (u*w/T + v*dep/T, dep - v*dep/T)
    g.setTransform(w / T, 0, dep / T, -dep / T, 0, dep);
    g.drawImage(M.top, 0, 0, sw, T, 0, 0, T, T);
    g.fillStyle = 'rgba(255,250,235,0.26)';
    g.fillRect(0, 0, T, T);
    // side face: (u,v) -> (w + u*dep/T, dep + v*h/T - u*dep/T)
    g.setTransform(dep / T, -dep / T, 0, h / T, w, dep);
    g.drawImage(M.side, T - sw, 0, sw, sh, 0, 0, T, T);
    g.fillStyle = 'rgba(20,10,30,0.36)';
    g.fillRect(0, 0, T, T);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  g.drawImage(M.front, 0, 0, sw, sh, 0, dep, w, h);
  // bevel: light top/left rim, dark bottom/right rim, thin outline
  const bv = Math.max(1, Math.round(Math.min(w, h) / T));
  const flat = M.flat;
  g.fillStyle = flat ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.2)';
  g.fillRect(0, dep, w, bv);
  g.fillRect(0, dep + bv, bv, h - bv);
  g.fillStyle = flat ? 'rgba(0,0,0,0.07)' : 'rgba(0,0,0,0.2)';
  g.fillRect(0, dep + h - bv, w, bv);
  g.fillRect(w - bv, dep, bv, h - bv);
  g.strokeStyle = flat ? 'rgba(90,40,20,0.13)' : Math.min(w, h) < 16 ? 'rgba(30,15,10,0.22)' : 'rgba(30,15,10,0.45)';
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
  sprites.set(key, s);
  return s;
}

/** Draw a cube with its front face's top-left at (x, y). */
function put(ctx, name, x, y, w, h, dep) {
  const s = sprite(name, w, h, dep);
  ctx.drawImage(s, Math.round(x), Math.round(y - Math.round(dep)));
}

/** Small free-floating cube (particles): depth scales with size. */
function mini(ctx, name, x, y, s) {
  s = Math.max(2, Math.round(s));
  put(ctx, name, x - s / 2, y - s / 2, s, s, Math.round(s * 0.32));
}

// ---------------------------------------------------------------- geometry + caches

function geom(ctx, f) {
  const cw = ctx.canvas.width || Math.round(f.w);
  const ch = ctx.canvas.height || Math.round(f.h);
  const portrait = f.part === 'left' || f.part === 'right';
  const B = Math.max(4, Math.floor((portrait ? cw : ch) / 9));
  const cols = Math.floor(cw / B);
  const rows = Math.floor(ch / B);
  const ox = Math.round((cw - cols * B) / 2);
  const oy = Math.round((ch - rows * B) / 2);
  const D = Math.max(2, Math.round(B * 0.3));
  return { cw, ch, B, D, cols, rows, ox, oy, cx: cw / 2, cy: ch / 2, Y: (j) => oy + j * B };
}

const SKY = {
  neutral: ['#7cc4f2', '#c9ecff'],
  happy: ['#5cb8f5', '#d8f3ff'],
  sleepy: ['#7c6fb5', '#f6b78a'],
  asleep: ['#121a3c', '#2c3a70'],
  rainy: ['#5d6b7e', '#98a6b6'],
  cold: ['#a9c5de', '#eaf2f9'],
};

/** Sky (top only) or a dark void; the wall tiles go over it. */
function paintBase(g, G, part, mood) {
  if (part === 'top') {
    const [a, b] = SKY[mood] ?? SKY.neutral;
    const grd = g.createLinearGradient(0, 0, 0, G.Y(3));
    grd.addColorStop(0, a);
    grd.addColorStop(1, b);
    g.fillStyle = grd;
    g.fillRect(0, 0, G.cw, G.ch);
    if (mood === 'asleep' || mood === 'sleepy') {
      const s = Math.max(1, Math.round(G.B * 0.07));
      for (let i = 0; i < 26; i++) {
        const x = hash(i + 3) * G.cw;
        const y = hash(i + 50) * G.Y(2.2);
        g.fillStyle = `rgba(255,250,220,${mood === 'asleep' ? 0.35 + hash(i) * 0.5 : 0.15 + hash(i) * 0.2})`;
        g.fillRect(Math.round(x), Math.round(y), s * (hash(i + 9) < 0.3 ? 2 : 1), s * (hash(i + 9) < 0.3 ? 2 : 1));
      }
    }
  } else {
    g.fillStyle = '#2a1d1c';
    g.fillRect(0, 0, G.cw, G.ch);
  }
}

/** Wall tiles: same plane as the back of the feature cubes, so offset by (D, -D). */
function wallTiles(G) {
  const out = [];
  const x0 = G.ox + G.D - Math.ceil((G.ox + G.D) / G.B) * G.B;
  const y0 = G.oy - G.D - Math.ceil((G.oy - G.D) / G.B) * G.B;
  for (let y = y0, j = 0; y < G.ch; y += G.B, j++) {
    for (let x = x0, i = 0; x < G.cw; x += G.B, i++) out.push({ x, y, i, j, m: hash(i * 17.3 + j * 5.1) < 0.35 ? 'wall2' : 'wall' });
  }
  return out;
}

function drawWall(g, G, part, age) {
  const tiles = wallTiles(G);
  const yMin = part === 'top' ? G.Y(2) : -Infinity;
  for (const t of tiles) {
    if (t.y + G.B < yMin) continue;
    if (age === undefined) put(g, t.m, t.x, t.y, G.B, G.B, 0);
    else {
      const p = clamp((age - (t.i + t.j) * 0.022) / 0.22, 0, 1);
      if (p <= 0) continue;
      const s = sprite(t.m, G.B, G.B, 0);
      const k = 0.4 + 0.6 * p;
      g.globalAlpha = p;
      g.drawImage(s, t.x + (G.B * (1 - k)) / 2, t.y + (G.B * (1 - k)) / 2, G.B * k, G.B * k);
      g.globalAlpha = 1;
    }
  }
  // soft vignette for depth
  const v = g.createRadialGradient(G.cx, G.cy, Math.min(G.cw, G.ch) * 0.35, G.cx, G.cy, Math.max(G.cw, G.ch) * 0.7);
  v.addColorStop(0, 'rgba(40,20,10,0)');
  v.addColorStop(1, 'rgba(40,20,10,0.22)');
  g.fillStyle = v;
  g.fillRect(0, 0, G.cw, G.ch);
}

/** Draw a block list: shadows, then cubes back-to-front (bottom rows first, then left to right). */
function drawBlocks(ctx, G, list, age) {
  list.sort((a, b) => (a.z || 0) - (b.z || 0) || b.y + b.h - (a.y + a.h) || a.x - b.x);
  const building = age !== undefined && age < BUILD;
  const span = G.ch + G.B;
  const pop = (b) => {
    if (!building) return 1;
    const delay = 0.3 + ((G.ch - (b.y + b.h)) / span) * 0.55 + hash(b.x * 0.37 + b.y * 0.11) * 0.18 + (b.z || 0) * 0.1;
    return clamp((age - delay) / 0.32, 0, 1);
  };
  // shadows on the wall, one fill so overlaps don't stack
  const so = G.B * 0.16;
  ctx.fillStyle = 'rgba(50,20,10,0.26)';
  ctx.beginPath();
  for (const b of list) {
    if (b.sh === false || pop(b) < 1) continue;
    ctx.rect(Math.round(b.x + so), Math.round(b.y + so * 1.3), Math.round(b.w), Math.round(b.h));
  }
  ctx.fill();
  for (const b of list) {
    const dep = b.d ?? G.D;
    const p = pop(b);
    if (p <= 0) continue;
    if (b.a !== undefined) ctx.globalAlpha = b.a;
    if (p >= 1) put(ctx, b.m, b.x, b.y, b.w, b.h, dep);
    else {
      // drop in from above with a little squash-and-overshoot
      const e = 1 - (1 - p) ** 3;
      const k = p < 0.75 ? 0.6 + 0.55 * (p / 0.75) : 1.15 - 0.15 * ((p - 0.75) / 0.25);
      const s = sprite(b.m, b.w, b.h, dep);
      const w = s.width * k;
      const h = s.height * k;
      const x = b.x + s.width / 2 - w / 2;
      const y = b.y - dep + s.height / 2 - h / 2 - (1 - e) * G.B * 2.2;
      ctx.globalAlpha = (b.a ?? 1) * Math.min(1, p * 2.5);
      ctx.drawImage(s, x, y, w, h);
    }
    ctx.globalAlpha = 1;
  }
}

const state = new WeakMap();
function stateFor(ctx) {
  let s = state.get(ctx);
  if (!s) state.set(ctx, (s = { bgKey: '', bg: null, mouth: null, mouthClock: 0 }));
  return s;
}

/** Cached background: base + wall + static blocks for this part, mood and size. */
function background(ctx, G, f, staticBlocks) {
  const st = stateFor(ctx);
  const key = `${f.part}|${f.mood}|${G.cw}x${G.ch}`;
  if (st.bgKey !== key) {
    const c = st.bg && st.bg.width === G.cw && st.bg.height === G.ch ? st.bg : mk(G.cw, G.ch);
    const g = c.getContext('2d');
    g.clearRect(0, 0, G.cw, G.ch);
    paintBase(g, G, f.part, f.mood);
    drawWall(g, G, f.part);
    if (staticBlocks.length) drawBlocks(g, G, staticBlocks);
    st.bg = c;
    st.bgKey = key;
  }
  return st.bg;
}

// ---------------------------------------------------------------- shared overlays

const ZGLYPH = ['#####', '...#.', '..#..', '.#...', '#####'];

/** Blocky "Z"s made of little cubes, rising and fading. */
function blockZ(ctx, x, y, size, t, count = 3) {
  const base = ctx.globalAlpha;
  for (let i = 0; i < count; i++) {
    const p = (t * 0.28 + i / count) % 1;
    const s = size * (0.5 + p * 0.6);
    const cell = Math.max(2, Math.round(s / 5));
    const zx = x + p * size * 1.4 + Math.sin(p * 5 + i) * size * 0.15;
    const zy = y - p * size * 3;
    ctx.globalAlpha = base * Math.min(1, Math.sin(Math.PI * p) * 1.6);
    for (let r = 4; r >= 0; r--) {
      for (let c = 0; c < 5; c++) {
        if (ZGLYPH[r][c] === '#') put(ctx, 'zed', zx + c * cell, zy + r * cell, cell, cell, Math.round(cell * 0.3));
      }
    }
  }
  ctx.globalAlpha = base;
}

function rainCubes(ctx, G, t, count, seed = 0, x0 = 0, y0 = 0) {
  const s = G.B * 0.3;
  for (let i = 0; i < count; i++) {
    const k = i + seed;
    const sp = 0.7 + hash(k) * 0.5;
    const y = y0 + ((hash(k + 99) + t * sp) % 1) * (G.ch - y0 + s * 2) - s;
    const x = x0 + hash(k + 7) * (G.cw - x0) - (y - y0) * 0.08;
    mini(ctx, 'water', x, y, s * (0.8 + hash(k + 3) * 0.4));
  }
}

function snowCubes(ctx, G, t, count, seed = 0) {
  for (let i = 0; i < count; i++) {
    const k = i + seed;
    const sp = 0.12 + hash(k) * 0.12;
    const y = ((hash(k + 99) + t * sp) % 1) * (G.ch + G.B) - G.B / 2;
    const x = hash(k + 7) * G.cw + Math.sin(t * 1.3 + k) * G.B * 0.3;
    // step the drift in small increments so the flakes move like blocks
    const q = Math.max(1, Math.round(G.B * 0.06));
    mini(ctx, 'snow', Math.round(x / q) * q, Math.round(y / q) * q, G.B * (0.14 + hash(k + 5) * 0.1));
  }
}

/** Ore nuggets floating upward with pixel-cross glints. */
function oreSparkles(ctx, G, t, count, seed = 0) {
  for (let i = 0; i < count; i++) {
    const k = i + seed;
    const p = (t * (0.12 + hash(k) * 0.08) + hash(k + 1)) % 1;
    const x = (0.06 + hash(k + 10) * 0.88) * G.cw + Math.sin(t * 1.4 + k) * G.B * 0.25;
    const y = G.ch * (1.05 - p * 1.1);
    const s = G.B * (0.38 + hash(k + 4) * 0.2);
    const m = hash(k + 2) < 0.5 ? 'oreG' : 'oreT';
    const a = Math.sin(Math.PI * p);
    ctx.globalAlpha = a * 0.4;
    ctx.fillStyle = MAT[m].glow;
    ctx.fillRect(Math.round(x - s), Math.round(y - s), Math.round(s * 2), Math.round(s * 2));
    ctx.globalAlpha = a;
    mini(ctx, m, x, y, s);
    const tw = Math.sin(t * 5 + k * 2.1);
    if (tw > 0.3) {
      const u = Math.max(1, Math.round(s * 0.22));
      const L = Math.round(s * 0.5 * tw) + u;
      const gx = Math.round(x + s * 0.55);
      const gy = Math.round(y - s * 0.6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - L, gy, L * 2 + u, u);
      ctx.fillRect(gx, gy - L, u, L * 2 + u);
    }
  }
  ctx.globalAlpha = 1;
}

/** Overlays fade in once the build-in is done. */
const overlayAlpha = (age) => clamp((age - (BUILD - 0.4)) / 0.4, 0, 1);

// ---------------------------------------------------------------- top: turf-ledge hair

function hairColumns(G) {
  const n = Math.ceil(G.cw / 2 / G.B) + 1;
  const cols = [];
  for (let i = -n; i < n; i++) {
    const x = G.cx + i * G.B;
    if (x > G.cw || x + G.B < 0) continue;
    const edge = Math.min(x + G.B, G.cw - x) < G.B * 2.2;
    const fr = (hash(i * 3.1 + 1) < 0.45 ? 1 : 0) + (hash(i * 7.7 + 2) < 0.22 ? 1 : 0) + (edge ? 1 : 0);
    cols.push({ i, x, bottom: 4 + fr });
  }
  return cols;
}

function topStatic(G, mood) {
  const B = G.B;
  const list = [];
  for (const c of hairColumns(G)) {
    list.push({ m: mood === 'cold' ? 'frostTurf' : 'turf', x: c.x, y: G.Y(2), w: B, h: B });
    for (let j = 3; j <= c.bottom; j++) {
      const r = hash(c.i * 13.7 + j * 3.3);
      list.push({ m: r < 0.04 ? 'granite' : r < 0.45 ? 'loam2' : 'loam', x: c.x, y: G.Y(j), w: B, h: B });
    }
    if (mood === 'cold') {
      const sh = B * (0.35 + (hash(c.i + 40) < 0.4 ? 0.12 : 0));
      list.push({ m: 'snow', x: c.x, y: G.Y(2) - sh, w: B, h: sh, sh: false });
      if (hash(c.i * 2.3 + 8) < 0.5) {
        const iw = B * 0.28;
        list.push({ m: 'ice', x: c.x + B * (0.2 + hash(c.i) * 0.4), y: G.Y(c.bottom + 1), w: iw, h: B * (0.3 + hash(c.i + 3) * 0.35), d: Math.round(iw * 0.4), z: 1 });
      }
    }
  }
  return list;
}

const PLANTS = [
  { i: -8.6, kind: 'flower', m: 'petalY' },
  { i: -6.1, kind: 'sapling' },
  { i: -3.4, kind: 'flower', m: 'petalP' },
  { i: -0.6, kind: 'flower', m: 'petalW' },
  { i: 2.3, kind: 'sapling' },
  { i: 4.9, kind: 'flower', m: 'petalY' },
  { i: 7.6, kind: 'flower', m: 'petalP' },
  { i: 9.4, kind: 'sapling' },
];

function plants(G, f) {
  const { B } = G;
  const { mood, t } = f;
  const list = [];
  const ground = G.Y(2) - (mood === 'cold' ? B * 0.4 : 0);
  const closed = mood === 'sleepy' || mood === 'asleep';
  const whoosh = f.event?.name === 'whoosh' ? Math.sin(f.event.p * Math.PI) : 0;
  PLANTS.forEach((p, n) => {
    const bx = G.cx + p.i * B + G.D * 0.5;
    if (bx < -B || bx > G.cw + B) return;
    const by = ground - G.D * 0.5;
    const bob = mood === 'happy' ? -Math.abs(Math.sin(t * 4 + n)) * B * 0.14 : 0;
    const sway = (f.gaze.x * 0.06 + Math.sin(t * 1.2 + n) * 0.03 + whoosh * 0.25) * B;
    if (p.kind === 'sapling') {
      const sw = B * 0.18;
      const sh = B * 0.55;
      list.push({ m: 'bark', x: bx - sw / 2, y: by - sh, w: sw, h: sh, d: Math.round(sw * 0.5), sh: false, z: 2 });
      const l = B * 0.32;
      const top = by - sh - l * 0.6 + bob * 0.5;
      for (const [dx, dy] of [[-0.9, 0], [0.9, 0], [0, -0.9], [0, 0]]) {
        list.push({ m: 'leaf', x: bx + sway + dx * l - l / 2, y: top + dy * l - l / 2, w: l, h: l, d: Math.round(l * 0.35), sh: false, z: 2 });
      }
      if (mood === 'cold') list.push({ m: 'snow', x: bx + sway - l * 0.6, y: top - l * 1.6, w: l * 1.2, h: l * 0.4, d: Math.round(l * 0.35), sh: false, z: 3 });
      return;
    }
    if (mood === 'cold') return; // buried in snow
    const sw = B * 0.13;
    const sh = B * (closed ? 0.6 : 0.9);
    list.push({ m: 'stem', x: bx - sw / 2, y: by - sh + bob, w: sw, h: sh - bob, d: Math.round(sw * 0.5), sh: false, z: 2 });
    const hx = bx + sway + (closed ? B * 0.08 : 0);
    const hy = by - sh + bob;
    const c = B * 0.3;
    if (closed) {
      list.push({ m: p.m, x: hx - c / 2, y: hy - c * 0.6, w: c, h: c * 1.1, d: Math.round(c * 0.35), sh: false, z: 2 });
      return;
    }
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      list.push({ m: p.m, x: hx + dx * c - c / 2, y: hy + dy * c - c / 2, w: c, h: c, d: Math.round(c * 0.35), sh: false, z: 2 });
    }
    list.push({ m: 'fcenter', x: hx - c / 2, y: hy - c / 2, w: c, h: c, d: Math.round(c * 0.35), sh: false, z: 3 });
  });
  return list;
}

const CLOUD = ['.##..', '#####', '.###.'];
const STORM = ['..###...', '.######.', '########', '.######.'];

function cloudBlocks(ctx, G, x, y, shape, m, cell) {
  for (let r = shape.length - 1; r >= 0; r--) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c] === '#') put(ctx, m, x + c * cell, y + r * cell, cell, cell, Math.round(cell * 0.35));
    }
  }
}

function drawTop(ctx, G, f, age) {
  const { B } = G;
  const { mood, t } = f;
  const stat = topStatic(G, mood);
  if (age < BUILD) {
    paintBase(ctx, G, 'top', mood);
    drawWall(ctx, G, 'top', age);
    drawBlocks(ctx, G, stat.concat(plants(G, f)), age);
  } else {
    ctx.drawImage(background(ctx, G, f, stat), 0, 0);
    drawBlocks(ctx, G, plants(G, f));
  }

  const oa = overlayAlpha(age);
  if (oa <= 0) return;
  ctx.globalAlpha = oa;
  const skyH = G.Y(2);
  if (mood === 'neutral' || mood === 'happy') {
    const cell = Math.round(B * 0.32);
    const x = ((t * B * 0.25 + G.cw * 0.55) % (G.cw + cell * 8)) - cell * 5;
    cloudBlocks(ctx, G, x, skyH * 0.18, CLOUD, 'cloud', cell);
  }
  if (mood === 'happy') {
    const s = Math.round(B * 1.1);
    const x = G.cx - G.cw * 0.36;
    const y = skyH * 0.22;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.fillStyle = `rgba(255,214,90,${0.18 + pulse * 0.12})`;
    const g1 = s * (0.35 + pulse * 0.1);
    ctx.fillRect(Math.round(x - g1), Math.round(y - g1), Math.round(s + g1 * 2), Math.round(s + g1 * 2));
    put(ctx, 'sun', x, y, s, s, Math.round(s * 0.25));
    ctx.globalAlpha = 1;
    oreSparkles(ctx, G, t, 7);
  }
  if (mood === 'asleep') {
    const s = Math.round(B * 1.15);
    const x = G.cx + G.cw * 0.3;
    const y = skyH * 0.2;
    for (let k = 3; k >= 1; k--) {
      const g1 = s * 0.18 * k;
      ctx.fillStyle = `rgba(240,230,170,${0.07})`;
      ctx.fillRect(Math.round(x - g1), Math.round(y - g1), Math.round(s + g1 * 2), Math.round(s + g1 * 2));
    }
    put(ctx, 'moon', x, y, s, s, Math.round(s * 0.25));
    // twinkling square stars
    const u = Math.max(1, Math.round(B * 0.08));
    for (let i = 0; i < 6; i++) {
      const tw = Math.sin(t * 2 + i * 1.7);
      if (tw < 0.2) continue;
      const sx = Math.round(hash(i + 70) * G.cw);
      const sy = Math.round(hash(i + 80) * skyH * 0.8);
      ctx.fillStyle = '#fff6d0';
      ctx.fillRect(sx - u, sy, u * 3, u);
      ctx.fillRect(sx, sy - u, u, u * 3);
    }
    blockZ(ctx, G.cx + G.cw * 0.1, G.Y(5.6), B * 1.7, t, 2);
  }
  if (mood === 'sleepy') blockZ(ctx, G.cx + G.cw * 0.3, G.Y(6.4), B * 1.2, t, 1);
  if (mood === 'rainy') {
    const cell = Math.round(B * 0.34);
    const drift = Math.sin(t * 0.3) * G.cw * 0.05;
    cloudBlocks(ctx, G, G.cx + G.cw * 0.18 + drift, skyH * 0.05, STORM, 'storm', cell);
    cloudBlocks(ctx, G, G.cx - G.cw * 0.42 - drift, skyH * 0.12, CLOUD, 'storm', cell);
    rainCubes(ctx, G, t, 26);
  }
  if (mood === 'cold') snowCubes(ctx, G, t, 26);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- left/right: stepped ears

// Left-phone ear (opening faces right, toward the face). O rim, H highlight rim, I inner bowl, R ridge.
const EAR = [
  '..OOOO..',
  '.OHHHHO.',
  'OHOOOOOO',
  'OHOIIIIO',
  'OHRRIIIO',
  'OHORIIIO',
  'OHORIII.',
  '.OHORIIO',
  '.OOORIIO',
  '..OOOROO',
  '..OOOOO.',
  '...OOO..',
  '...OO...',
];

function drawEar(ctx, G, f, side, age) {
  const { B } = G;
  const { mood, t } = f;
  if (age < BUILD) {
    paintBase(ctx, G, f.part, mood);
    drawWall(ctx, G, f.part, age);
  } else ctx.drawImage(background(ctx, G, f, []), 0, 0);

  const perk = clamp(side * f.gaze.x, 0, 1);
  const hmm = f.event?.name === 'hmm' ? Math.sin(f.event.p * Math.PI * 8) : 0;
  const droop = mood === 'asleep' ? 1 : mood === 'sleepy' ? 0.5 : 0;
  const wig = mood === 'happy' ? Math.sin(t * 5) * 0.08 : 0;
  const W = EAR[0].length;
  const H = EAR.length;
  const x0 = G.cx - (W * B) / 2 + (hmm * 0.3 + wig) * B * side;
  const y0 = G.cy - (H * B) / 2 - perk * B * 0.7 + droop * B * 0.8;
  const rim = mood === 'cold' ? 'clayCold' : 'clay';
  const list = [];
  for (let r = 0; r < H; r++) {
    // top rows fold outward when drooping; perk lifts the tip a bit more
    const fold = r < 3 && droop > 0.7 ? B * 0.5 : 0;
    for (let c = 0; c < W; c++) {
      const ch = EAR[r][c];
      if (ch === '.') continue;
      const cc = side < 0 ? c : W - 1 - c; // mirror the pattern for the right phone
      const m = ch === 'I' ? 'clayLo' : ch === 'H' ? 'clayHi' : ch === 'R' ? 'clayHi' : rim;
      list.push({ m, x: x0 + cc * B + side * fold, y: y0 + r * B - (r < 2 ? perk * B * 0.25 : 0), w: B, h: B, d: ch === 'I' ? G.D : Math.round(G.D * 1.5) });
    }
  }
  if (mood === 'cold') {
    // earmuff: a puff of wool cubes and a stepped band over the head
    const pcx = x0 + (W * B) / 2;
    const pcy = y0 + H * B * 0.45;
    const R = 3.7;
    for (let r = -4; r <= 4; r++) {
      for (let c = -4; c <= 4; c++) {
        if ((c + 0.5) ** 2 + (r + 0.5) ** 2 > R * R + 0.3) continue;
        list.push({ m: hash(c * 3.7 + r * 1.3) < 0.3 ? 'woolLo' : 'wool', x: pcx + c * B, y: pcy + r * B, w: B, h: B, z: 1 });
      }
    }
    const towardHead = -side; // the head is on the far side from the phone
    for (let k = 0; k < 12; k++) {
      const bx = pcx + towardHead * Math.floor(k / 2) * B;
      const by = pcy - 5 * B - k * B;
      if (by + B < -B) break;
      list.push({ m: 'woolLo', x: bx, y: by, w: B, h: B, z: 1 });
    }
  }
  drawBlocks(ctx, G, list, age);

  const oa = overlayAlpha(age);
  if (oa <= 0) return;
  ctx.globalAlpha = oa;
  if (mood === 'rainy') rainCubes(ctx, G, t, 12, side > 0 ? 40 : 0);
  if (mood === 'cold') snowCubes(ctx, G, t, 12, side > 0 ? 40 : 0);
  if (mood === 'happy') oreSparkles(ctx, G, t, 3, side > 0 ? 20 : 30);
  if (mood === 'asleep') blockZ(ctx, G.cx - B * 1.6, G.Y(4.5), B * 2, t + side, 2);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- center: cube eyes + turf brows

const EYE_W = 6;
const EYE_H = 4;
const inEye = (c, r) => !((r === 0 || r === EYE_H - 1) && (c === 0 || c === EYE_W - 1));

// brow rows (relative to row 1) from the outer end to the inner end
const BROW = {
  neutral: [1, 0, 0, 0, 0, 1],
  happy: [1, 0, -1, -1, 0, 0],
  sleepy: [1, 1, 1, 1, 1, 1],
  asleep: [1, 1, 1, 1, 1, 1],
  rainy: [1, 1, 0, 0, -1, -1],
  cold: [0, 0, 0, 1, 1, 1],
};

function drawEyes(ctx, G, f, age) {
  const { B } = G;
  const { mood, t } = f;
  if (age < BUILD) {
    paintBase(ctx, G, f.part, mood);
    drawWall(ctx, G, f.part, age);
  } else ctx.drawImage(background(ctx, G, f, []), 0, 0);

  const shiver = mood === 'cold' ? Math.round(Math.sin(t * 40) * B * 0.05) : 0;
  const k = Math.round(clamp(f.lid, 0, 1) * EYE_H);
  // pupils slide in whole-block steps
  const px = clamp(Math.round((f.gaze.x + 1) * 2), 0, EYE_W - 2);
  const py = clamp(Math.round(f.gaze.y + 1), 0, EYE_H - 2);
  const list = [];
  const ev = f.event;
  for (const side of [-1, 1]) {
    const x0 = G.cx + (side < 0 ? -7 : 1) * B + shiver;
    const y0 = G.Y(2.6);
    for (let c = 0; c < EYE_W; c++) {
      let lowest = -1;
      for (let r = 0; r < EYE_H; r++) if (inEye(c, r) && r < k) lowest = r;
      for (let r = 0; r < EYE_H; r++) {
        if (!inEye(c, r)) continue;
        let m;
        if (r < k) m = r === lowest ? 'lid' : 'clay';
        else if (mood === 'happy' && r === EYE_H - 1) m = 'clay';
        else if (c >= px && c < px + 2 && r >= py && r < py + 2) m = 'iris' + ((c - px) + (r - py) * 2);
        else m = r === lowest + 1 && lowest >= 0 ? 'whiteSh' : 'white';
        list.push({ m, x: x0 + c * B, y: y0 + r * B, w: B, h: B });
      }
    }
    // brows
    const shape = BROW[mood] ?? BROW.neutral;
    let lift = f.gaze.y * B * 0.12;
    if (ev && (ev.name === 'wake' || (ev.name === 'hmm' && side > 0))) lift -= Math.sin(Math.PI * ev.p) * B * 0.8;
    for (let c = 0; c < EYE_W; c++) {
      const outer = side < 0 ? c : EYE_W - 1 - c;
      const by = y0 - 2 * B + shape[outer] * B * 0.5 + lift;
      list.push({ m: 'brow', x: x0 + c * B, y: by, w: B, h: B * 0.75, d: Math.round(G.D * 1.2) });
      if (mood === 'cold') list.push({ m: 'snow', x: x0 + c * B, y: by - B * 0.3, w: B, h: B * 0.3, d: Math.round(G.D * 1.2), sh: false });
    }
    if (mood === 'happy') {
      for (let c = 0; c < 2; c++) {
        const cc = side < 0 ? c : EYE_W - 1 - c;
        list.push({ m: 'blush', x: x0 + cc * B, y: y0 + (EYE_H + 0.6) * B, w: B, h: B * 0.6, d: Math.round(G.D * 0.6) });
      }
    }
  }
  drawBlocks(ctx, G, list, age);

  const oa = overlayAlpha(age);
  if (oa > 0 && mood === 'rainy') {
    // a water-cube tear from the outer corner of the viewer's left eye
    const p = (t * 0.45) % 1;
    ctx.globalAlpha = oa * (1 - p);
    const tx = G.cx - 6.6 * B;
    const ty = G.Y(2.6) + EYE_H * B + p * (G.ch - G.Y(2.6) - EYE_H * B);
    mini(ctx, 'water', tx, Math.round(ty / (B * 0.25)) * B * 0.25, B * 0.55);
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- bottom: block mouth

// Per-mood shape: half-width in blocks, corner rise (+ smile, - frown), open rows, teeth, tongue.
const MOUTH = {
  neutral: { hw: 4, rise: 1, open: 0 },
  happy: { hw: 5, rise: 1, open: 3, teeth: true, tongue: true },
  sleepy: { hw: 3, rise: 0, open: 0 },
  asleep: { hw: 2, rise: 0, open: 0 },
  rainy: { hw: 4, rise: -2, open: 0 },
  cold: { hw: 4, rise: -1, open: 0, teeth: true },
};
const MAXW = 7;

function mouthTarget(f) {
  const base = MOUTH[f.mood] ?? MOUTH.neutral;
  let { hw, rise, open } = base;
  let teeth = !!base.teeth;
  let tongue = !!base.tongue;
  if (f.mood === 'cold') open = Math.sin(f.t * 28) > 0 ? 1 : 0; // chattering teeth
  if (f.mood === 'asleep') open = f.breathe > 0.55 ? 1 : 0;
  const ev = Math.round(clamp(f.mouthOpen, 0, 1) * 4);
  if (ev > open) {
    open = ev;
    const name = f.event?.name;
    if (name === 'yawn' || name === 'wake') {
      hw = ev >= 3 ? 3 : Math.min(hw, 4);
      rise = 0;
      teeth = false;
      tongue = true;
    } else if (name === 'talk') teeth = open >= 2;
  }
  const cols = [];
  for (let i = -MAXW; i <= MAXW; i++) {
    if (Math.abs(i) > hw) {
      cols.push(null);
      continue;
    }
    const u = Math.abs(i) / hw;
    const lift = Math.round(rise * u ** (open > 0 ? 6 : 2));
    const od = Math.round(open * (1 - u ** 2.5));
    cols.push({ top: 4 - lift - Math.floor(open / 2), od });
  }
  return { cols, teeth, tongue, hw };
}

/** Step the displayed mouth one block at a time toward the target, so blocks visibly rearrange. */
function stepMouth(st, target, t) {
  if (!st.mouth) {
    st.mouth = target.cols.map((c) => (c ? { ...c } : null));
    st.mouthClock = t;
    return;
  }
  if (t - st.mouthClock > 1) st.mouthClock = t - 0.05;
  while (t - st.mouthClock >= 0.04) {
    st.mouthClock += 0.04;
    st.mouth = st.mouth.map((cur, i) => {
      const tg = target.cols[i];
      if (!tg) {
        if (!cur) return null;
        if (cur.od > 0) return { top: cur.top, od: cur.od - 1 };
        return null;
      }
      if (!cur) return { top: tg.top, od: 0 };
      return { top: cur.top + Math.sign(tg.top - cur.top), od: cur.od + Math.sign(tg.od - cur.od) };
    });
  }
}

function drawMouth(ctx, G, f, age) {
  const { B } = G;
  const { mood, t } = f;
  if (age < BUILD) {
    paintBase(ctx, G, f.part, mood);
    drawWall(ctx, G, f.part, age);
  } else ctx.drawImage(background(ctx, G, f, []), 0, 0);

  const st = stateFor(ctx);
  const target = mouthTarget(f);
  stepMouth(st, target, t);
  const shiver = mood === 'cold' ? Math.round(Math.sin(t * 40) * B * 0.04) : 0;
  const list = [];
  let lo = Infinity;
  let hi = -Infinity;
  st.mouth.forEach((c, n) => {
    if (!c) return;
    const i = n - MAXW;
    lo = Math.min(lo, i);
    hi = Math.max(hi, i);
    const x = G.cx + (i - 0.5) * B + shiver;
    const edge = !st.mouth[n - 1] || !st.mouth[n + 1];
    list.push({ m: edge ? 'lipLo' : 'lip', x, y: G.Y(c.top), w: B, h: B });
    for (let r = 1; r <= c.od; r++) {
      let m = 'mouth';
      if (r === 1 && target.teeth) m = 'tooth';
      else if (r === c.od && c.od >= 2 && target.tongue && Math.abs(i) <= Math.max(1, target.hw - 3)) m = 'tongue';
      list.push({ m, x, y: G.Y(c.top + r), w: B, h: B, d: Math.round(G.D * 0.4), sh: false });
    }
    if (c.od > 0) list.push({ m: 'lip', x, y: G.Y(c.top + c.od + 1), w: B, h: B });
  });
  if (mood === 'happy' && lo < hi) {
    for (const s of [-1, 1]) {
      const i = s < 0 ? lo - 1.6 : hi + 1.6;
      list.push({ m: 'blush', x: G.cx + (i - 0.5) * B, y: G.Y(2.2), w: B, h: B * 0.6, d: Math.round(G.D * 0.6) });
    }
  }
  drawBlocks(ctx, G, list, age);

  const oa = overlayAlpha(age);
  if (oa > 0 && mood === 'asleep') {
    ctx.globalAlpha = oa;
    blockZ(ctx, G.cx + (hi + 1) * B, G.Y(3.8), B * 1.4, t, 2);
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- theme

export default {
  id: 'voxel',
  name: 'Voxel',
  draw(ctx, f) {
    if (!MAT) MAT = buildMaterials();
    const G = geom(ctx, f);
    const age = f.themeAge ?? 10;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (f.part === 'top') drawTop(ctx, G, f, age);
    else if (f.part === 'left') drawEar(ctx, G, f, -1, age);
    else if (f.part === 'right') drawEar(ctx, G, f, 1, age);
    else if (f.part === 'center') drawEyes(ctx, G, f, age);
    else drawMouth(ctx, G, f, age);
    ctx.restore();
  },
};
