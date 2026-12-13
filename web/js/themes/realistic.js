// Realistic theme: layered photo-style sprites (sclera, iris, lids, lashes, brows, lips, teeth,
// hair, ear...) that are moved, masked, warped and swapped in code.
//
// Every sprite is first looked up as web/assets/realistic/<name>.png. Until that PNG has loaded
// (or forever, if it is missing) a procedural placeholder is generated into an offscreen canvas,
// sized for the phone and cached. Drop real photo layers into that folder to replace them; the
// names, sizes and anchors are documented in web/assets/realistic/README.md.

import { clamp, lerp, hash, TAU, zzz } from './util.js';

// ================================================================= sprite system

const ASSET_BASE = new URL('../../assets/realistic/', import.meta.url);
const pngs = new Map(); // name -> { img, ok }
const generated = new Map(); // `${name}@${scale}` -> canvas
const derived = new WeakMap(); // source image -> Map(key -> canvas)

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Only sprites listed in manifest.json (a JSON array of names) are requested, so missing photo
// layers don't cause a 404 per sprite on every load.
let available = new Set();
fetch(new URL('manifest.json', ASSET_BASE))
  .then((r) => (r.ok ? r.json() : []))
  .then((names) => (available = new Set(names)))
  .catch(() => {});

function loadPng(name) {
  if (!available.has(name)) return null;
  let e = pngs.get(name);
  if (!e) {
    e = { img: new Image(), ok: false };
    e.img.onload = () => (e.ok = e.img.naturalWidth > 0);
    e.img.onerror = () => {}; // missing PNG: keep the procedural placeholder, quietly
    e.img.src = new URL(`${name}.png`, ASSET_BASE).href;
    pngs.set(name, e);
  }
  return e.ok ? e.img : null;
}

/**
 * The drawable for sprite `name`, suited to being drawn `needPx` device pixels wide.
 * Returns the PNG when it has loaded, otherwise a cached procedural canvas.
 */
function sprite(name, needPx) {
  const png = loadPng(name);
  if (png) return png;
  const def = SPRITES[name];
  const s = clamp(2 ** Math.ceil(Math.log2(Math.max(1, needPx) / def.w)), 1 / 8, 2);
  const key = `${name}@${s}`;
  let c = generated.get(key);
  if (!c) {
    c = makeCanvas(def.w * s, def.h * s);
    const g = c.getContext('2d');
    def.gen(g, c.width, c.height, rng(seedOf(name)));
    generated.set(key, c);
  }
  return c;
}

/** A cached variant of an image (flipped, tinted...), regenerated if the source changes. */
function variant(img, key, make) {
  let m = derived.get(img);
  if (!m) derived.set(img, (m = new Map()));
  let c = m.get(key);
  if (!c) {
    c = makeCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height);
    make(c.getContext('2d'), c.width, c.height);
    m.set(key, c);
  }
  return c;
}

const flipY = (img) =>
  variant(img, 'flipY', (g, w, h) => {
    g.translate(0, h);
    g.scale(1, -1);
    g.drawImage(img, 0, 0, w, h);
  });

/** Paints `color` over the sprite's opaque pixels (wet hair, cold lips, red ears, blush...). */
const tinted = (img, color) =>
  variant(img, `tint:${color}`, (g, w, h) => {
    g.drawImage(img, 0, 0, w, h);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
  });

/** Solid-color silhouette of a sprite (glow blobs in any color). */
const colored = (img, color) =>
  variant(img, `col:${color}`, (g, w, h) => {
    g.drawImage(img, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
  });

/**
 * Draws `img` bent along a curve, in `n` vertical slices. Slice i takes the i-th column band of
 * the image; its anchor row (`anchor` 0 = top .. 1 = bottom) sits on the curve (xAt(t), yAt(t)),
 * t in 0..1, and it is hAt(t) tall. Each slice is sheared to follow the curve's slope.
 * `sy` scales the height around the anchor (negative flips).
 */
function warp(ctx, img, n, xAt, yAt, hAt, anchor = 0, sy = 1, overlap = 0) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const m = ctx.getTransform();
  const { a: A, b: B, c: C, d: D, e: E, f: F } = m;
  let xa = xAt(0);
  let ya = yAt(0);
  for (let i = 0; i < n; i++) {
    const tb = (i + 1) / n;
    const xb = xAt(tb);
    const yb = yAt(tb);
    const dw = xb - xa;
    const H = hAt((i + 0.5) / n);
    if (dw > 1e-3 && H > 0.05) {
      const k = (yb - ya) / dw;
      ctx.setTransform(A + C * k, B + D * k, C * sy, D * sy, A * xa + C * ya + E, B * xa + D * ya + F);
      ctx.drawImage(img, (i / n) * iw, 0, iw / n, ih, 0, -anchor * H, dw + overlap, H);
    }
    xa = xb;
    ya = yb;
  }
  ctx.setTransform(A, B, C, D, E, F);
}

// ================================================================= procedural generation helpers

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);

const CAN_FILTER = (() => {
  try {
    return typeof makeCanvas(1, 1).getContext('2d').filter === 'string';
  } catch {
    return false;
  }
})();

/** Runs `fn` with a blur filter where supported (only used while generating sprites). */
function soft(g, px, fn) {
  if (!CAN_FILTER || px < 0.3) return fn();
  g.save();
  g.filter = `blur(${px}px)`;
  fn();
  g.restore();
}

function grain(g, W, H, amt, r, chroma = 0.3) {
  const id = g.getImageData(0, 0, W, H);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const n = (r() - 0.5) * amt;
    d[i] += n + (r() - 0.5) * amt * chroma;
    d[i + 1] += n;
    d[i + 2] += n + (r() - 0.5) * amt * chroma;
  }
  g.putImageData(id, 0, 0);
}

function spot(g, x, y, rad, inner, outer = 'rgba(0,0,0,0)', sx = 1, sy = 1) {
  g.save();
  g.translate(x, y);
  g.scale(sx, sy);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(-rad, -rad, rad * 2, rad * 2);
  g.restore();
}

function linear(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Tapered stroke (hair, lash): a filled sliver from (x0,y0) through control (cx,cy) to (x1,y1). */
function sliver(g, x0, y0, cx, cy, x1, y1, w0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * w0 * 0.5;
  const ny = (dx / len) * w0 * 0.5;
  g.beginPath();
  g.moveTo(x0 + nx, y0 + ny);
  g.quadraticCurveTo(cx + nx * 0.5, cy + ny * 0.5, x1, y1);
  g.quadraticCurveTo(cx - nx * 0.5, cy - ny * 0.5, x0 - nx, y0 - ny);
  g.closePath();
  g.fill();
}

const SKIN = [226, 174, 146];
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ================================================================= sprite generators

function genSkin(g, W, H, r) {
  g.fillStyle = rgb(SKIN);
  g.fillRect(0, 0, W, H);
  // seamless: everything near an edge is drawn again on the opposite side
  const wrapped = (x, y, rad, fn) => {
    for (const ox of [-W, 0, W])
      for (const oy of [-H, 0, H])
        if (x + ox + rad > 0 && x + ox - rad < W && y + oy + rad > 0 && y + oy - rad < H) fn(x + ox, y + oy);
  };
  const tints = ['205,110,100', '248,206,178', '170,115,85', '215,140,120'];
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = (0.04 + r() * 0.18) * W;
    const c = tints[(r() * tints.length) | 0];
    const a = 0.03 + r() * 0.06;
    wrapped(x, y, rad, (px, py) => spot(g, px, py, rad, `rgba(${c},${a})`, `rgba(${c},0)`));
  }
  const k = W / 512;
  for (let i = 0; i < 3200; i++) {
    const x = r() * W;
    const y = r() * H;
    const pr = (0.5 + r() * 0.9) * k;
    g.fillStyle = `rgba(120,62,45,${0.05 + r() * 0.1})`;
    wrapped(x, y, pr, (px, py) => {
      g.beginPath();
      g.ellipse(px, py, pr, pr * 0.8, r() * 3, 0, TAU);
      g.fill();
    });
  }
  grain(g, W, H, 9, r);
}

function vein(g, r, x, y, ang, len, width, depth) {
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    ang += (r() - 0.5) * 0.7;
    x += Math.cos(ang) * (len / steps);
    y += Math.sin(ang) * (len / steps);
    g.lineTo(x, y);
    if (depth < 2 && r() < 0.12) {
      g.stroke();
      vein(g, r, x, y, ang + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.5, width * 0.6, depth + 1);
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x, y);
    }
  }
  g.stroke();
}

function genSclera(g, W, H, r) {
  // left = inner (nasal) corner, right = outer corner; drawn unmirrored for the viewer's right eye
  g.save();
  g.translate(W * 0.5, H * 0.55);
  g.scale(1, (H / W) * 1.1);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, W * 0.52);
  gr.addColorStop(0, '#f3ece6');
  gr.addColorStop(0.45, '#ebe1d9');
  gr.addColorStop(0.75, '#d9c5bb');
  gr.addColorStop(1, '#b3958a');
  g.fillStyle = gr;
  g.fillRect(-W, -W, W * 2, W * 2);
  g.restore();
  spot(g, W * 0.04, H * 0.58, W * 0.2, 'rgba(205,115,108,0.7)', 'rgba(205,115,108,0)', 1, 1.1);
  spot(g, W * 0.97, H * 0.5, W * 0.14, 'rgba(190,120,110,0.45)', 'rgba(190,120,110,0)');
  // caruncle
  spot(g, W * 0.015, H * 0.6, W * 0.055, 'rgba(196,92,92,0.95)', 'rgba(205,110,105,0)', 1, 1.3);
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const fromLeft = r() < 0.55;
    const x = fromLeft ? r() * W * 0.12 : W - r() * W * 0.12;
    const y = H * (0.2 + r() * 0.7);
    const ang = (fromLeft ? 0 : Math.PI) + (r() - 0.5) * 1.2;
    g.strokeStyle = `rgba(${165 + r() * 30},${40 + r() * 30},${50 + r() * 20},${0.12 + r() * 0.22})`;
    vein(g, r, x, y, ang, W * (0.12 + r() * 0.22), W * (0.002 + r() * 0.003), 0);
  }
  g.fillStyle = linear(g, 0, 0, 0, H, [
    [0, 'rgba(85,50,40,0.55)'],
    [0.38, 'rgba(85,50,40,0)'],
    [0.82, 'rgba(120,80,70,0)'],
    [1, 'rgba(120,80,70,0.3)'],
  ]);
  g.fillRect(0, 0, W, H);
  grain(g, W, H, 5, r, 0.1);
}

function genIris(g, W, H, r) {
  const c = W / 2;
  const R = W / 2;
  const gr = g.createRadialGradient(c, c, 0, c, c, R);
  gr.addColorStop(0, '#2a1a10');
  gr.addColorStop(0.22, '#7a5426');
  gr.addColorStop(0.36, '#a07a3c');
  gr.addColorStop(0.5, '#7f9283');
  gr.addColorStop(0.72, '#6c8a92');
  gr.addColorStop(0.86, '#4c6670');
  gr.addColorStop(0.95, '#1d262b');
  gr.addColorStop(1, 'rgba(29,38,43,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.save();
  g.beginPath();
  g.arc(c, c, R * 0.96, 0, TAU);
  g.clip();
  g.lineCap = 'round';
  const k = W / 256;
  for (let i = 0; i < 1500; i++) {
    const a = r() * TAU;
    const r0 = R * (0.2 + r() * 0.15);
    const r1 = R * (0.5 + r() * 0.45);
    const bend = (r() - 0.5) * 0.25;
    const light = r() < 0.5;
    g.strokeStyle = light
      ? `rgba(${200 + r() * 40},${205 + r() * 30},${180 + r() * 30},${0.06 + r() * 0.12})`
      : `rgba(${15 + r() * 20},${25 + r() * 20},${25 + r() * 15},${0.08 + r() * 0.16})`;
    g.lineWidth = (0.5 + r() * 1.4) * k;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    const am = a + bend;
    const rm = (r0 + r1) / 2;
    g.quadraticCurveTo(c + Math.cos(am) * rm, c + Math.sin(am) * rm, c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    g.stroke();
  }
  // crypts
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU;
    const rr = R * (0.42 + r() * 0.36);
    g.save();
    g.translate(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    g.rotate(a);
    g.fillStyle = `rgba(20,24,22,${0.15 + r() * 0.25})`;
    g.beginPath();
    g.ellipse(0, 0, R * (0.03 + r() * 0.05), R * (0.012 + r() * 0.02), 0, 0, TAU);
    g.fill();
    g.restore();
  }
  // collarette: jagged amber ring
  soft(g, 1.2 * k, () => {
    g.strokeStyle = 'rgba(200,150,80,0.45)';
    g.lineWidth = 3 * k;
    g.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * TAU;
      const rr = R * (0.38 + Math.sin(a * 13) * 0.02 + (r() - 0.5) * 0.04);
      g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
    g.stroke();
  });
  // limbal ring
  soft(g, 3 * k, () => {
    g.strokeStyle = 'rgba(12,18,22,0.75)';
    g.lineWidth = R * 0.12;
    g.beginPath();
    g.arc(c, c, R * 0.92, 0, TAU);
    g.stroke();
  });
  g.restore();
  grain(g, W, H, 14, r, 0.2);
  // soft edge
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(c, c, R * 0.9, c, c, R);
  m.addColorStop(0, 'rgba(0,0,0,1)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
}

function genPupil(g, W, H) {
  spot(g, W / 2, H / 2, W / 2, 'rgba(4,4,6,1)', 'rgba(4,4,6,0)');
  const c = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
  c.addColorStop(0, 'rgba(4,4,6,1)');
  c.addColorStop(0.82, 'rgba(6,6,8,1)');
  c.addColorStop(1, 'rgba(6,6,8,0)');
  g.fillStyle = c;
  g.fillRect(0, 0, W, H);
}

function genHighlight(g, W, H) {
  spot(g, W / 2, H / 2, W * 0.5, 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0)');
  soft(g, W * 0.02, () => {
    g.fillStyle = 'rgba(255,255,255,0.95)';
    roundRectPath(g, W * 0.34, H * 0.3, W * 0.32, H * 0.4, W * 0.07);
    g.fill();
  });
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(W * 0.485, H * 0.28, W * 0.03, H * 0.44);
  g.fillRect(W * 0.32, H * 0.49, W * 0.36, H * 0.03);
  g.globalCompositeOperation = 'source-over';
}

function genLidUpper(g, W, H, r) {
  // top row = lid crease (fades into the face), bottom row = lash line
  g.fillStyle = linear(g, 0, 0, 0, H, [
    [0, 'rgba(196,140,120,0)'],
    [0.22, 'rgba(196,140,120,0.9)'],
    [0.32, 'rgb(198,142,120)'],
    [0.58, 'rgb(212,158,134)'],
    [0.85, 'rgb(196,136,116)'],
    [1, 'rgb(160,98,86)'],
  ]);
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-atop';
  // the crease: a soft fold that fades out before the corners
  soft(g, H * 0.05, () => {
    g.strokeStyle = 'rgba(110,62,52,0.45)';
    g.lineWidth = H * 0.07;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(W * 0.14, H * 0.32);
    g.quadraticCurveTo(W * 0.48, H * 0.12, W * 0.9, H * 0.3);
    g.stroke();
  });
  g.fillStyle = linear(g, 0, 0, W, 0, [
    [0, 'rgba(110,60,55,0.35)'],
    [0.25, 'rgba(110,60,55,0)'],
    [0.8, 'rgba(110,60,55,0)'],
    [1, 'rgba(110,60,55,0.25)'],
  ]);
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120,70,60,0.1)';
  g.lineWidth = W / 400;
  for (let i = 0; i < 26; i++) {
    const y = H * (0.35 + r() * 0.5);
    const x = W * r();
    g.beginPath();
    g.moveTo(x - W * 0.12, y + H * 0.02);
    g.quadraticCurveTo(x, y - H * 0.03, x + W * 0.12, y + H * 0.02);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  grain(g, W, H, 7, r);
}

function genLidShadow(g, W, H) {
  g.fillStyle = linear(g, 0, 0, 0, H, [
    [0, 'rgba(45,22,18,0.7)'],
    [0.35, 'rgba(45,22,18,0.3)'],
    [1, 'rgba(45,22,18,0)'],
  ]);
  g.fillRect(0, 0, W, H);
}

function genLashesUpper(g, W, H, r) {
  // roots on the bottom row; left = inner corner, right = outer corner
  const k = W / 512;
  for (let i = 0; i < 140; i++) {
    const t = r();
    const x = (0.02 + 0.96 * t) * W;
    const len = H * (0.3 + 0.62 * (0.25 + 0.75 * t) * (0.65 + 0.35 * r()));
    const tilt = -0.2 + 0.75 * t + (r() - 0.5) * 0.35;
    const tx = x + Math.sin(tilt) * len * 1.1;
    const ty = H - Math.cos(tilt) * len;
    g.fillStyle = `rgba(${18 + r() * 14},${12 + r() * 8},${10 + r() * 6},${0.7 + r() * 0.3})`;
    sliver(g, x, H, x + Math.sin(tilt * 0.4) * len * 0.3, H - len * 0.75, tx, ty, (2.2 + r() * 1.6) * k);
  }
  g.fillStyle = linear(g, 0, H * 0.82, 0, H, [
    [0, 'rgba(28,16,13,0)'],
    [1, 'rgba(28,16,13,0.9)'],
  ]);
  g.fillRect(0, H * 0.82, W, H * 0.18);
}

function genLashesLower(g, W, H, r) {
  // roots on the top row
  const k = W / 512;
  for (let i = 0; i < 60; i++) {
    const t = 0.15 + 0.85 * r();
    const x = t * W;
    const len = H * (0.3 + 0.6 * t * (0.6 + 0.4 * r()));
    const tilt = 0.2 + 0.5 * t + (r() - 0.5) * 0.3;
    g.fillStyle = `rgba(30,20,16,${0.35 + r() * 0.4})`;
    sliver(g, x, 0, x + len * 0.2, len * 0.6, x + Math.sin(tilt) * len, Math.cos(tilt) * len, (1.4 + r()) * k);
  }
}

function genBrow(g, W, H, r) {
  // left = inner end (near the nose), right = tail; hairs centered on the middle row
  const sm = (a, b, x) => clamp((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * clamp((x - a) / (b - a), 0, 1));
  const th = (t) => H * (0.05 + 0.33 * (1 - t) ** 1.1) * sm(0, 0.1, t) * (1 - sm(0.92, 1, t) * 0.6);
  const yc = (t) => H * (0.52 + 0.06 * t);
  soft(g, H * 0.06, () => {
    g.fillStyle = 'rgba(80,50,35,0.3)';
    g.beginPath();
    for (let i = 0; i <= 40; i++) g.lineTo(W * (0.02 + 0.96 * (i / 40)), yc(i / 40) - th(i / 40) * 0.85);
    for (let i = 40; i >= 0; i--) g.lineTo(W * (0.02 + 0.96 * (i / 40)), yc(i / 40) + th(i / 40) * 0.85);
    g.fill();
  });
  g.lineCap = 'round';
  const k = W / 512;
  const n = 1100;
  for (let i = 0; i < n; i++) {
    const t = 0.02 + 0.9 * r() ** 0.9;
    const v = r() * 2 - 1;
    const x = W * (0.02 + 0.96 * t);
    const y = yc(t) + v * th(t);
    const ang = t < 0.2 ? -1.45 + t * 4.5 + (r() - 0.5) * 0.3 : -0.32 + (t - 0.2) * 0.55 + v * 0.25 + (r() - 0.5) * 0.25;
    const len = W * (0.035 + 0.045 * r()) * (1 - 0.35 * t) * (t < 0.2 ? 0.7 : 1);
    const dark = r() < 0.78;
    g.strokeStyle = dark ? `rgba(${35 + r() * 20},${22 + r() * 12},${16 + r() * 8},${0.35 + r() * 0.45})` : `rgba(110,78,55,${0.25 + r() * 0.3})`;
    g.lineWidth = (1.1 + r() * 1.1) * k;
    g.beginPath();
    g.moveTo(x, y);
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    g.quadraticCurveTo((x + ex) / 2 + Math.sin(ang) * len * 0.12, (y + ey) / 2 - Math.cos(ang) * len * 0.12, ex, ey);
    g.stroke();
  }
}

function lipCreases(g, W, H, r, top) {
  g.lineWidth = W / 500;
  for (let i = 0; i < 90; i++) {
    const x = W * (0.06 + r() * 0.88);
    const lean = (x / W - 0.5) * 0.25;
    g.strokeStyle = r() < 0.6 ? `rgba(105,35,42,${0.1 + r() * 0.15})` : `rgba(255,200,200,${0.05 + r() * 0.08})`;
    const y0 = top ? H * r() * 0.2 : H * (0.1 + r() * 0.2);
    const y1 = y0 + H * (0.35 + r() * 0.5);
    g.beginPath();
    g.moveTo(x, y0);
    g.quadraticCurveTo(x + W * lean * 0.05, (y0 + y1) / 2, x + W * lean * 0.08, y1);
    g.stroke();
  }
}

function lipCorners(g, W, H) {
  g.fillStyle = linear(g, 0, 0, W, 0, [
    [0, 'rgba(95,35,40,0.65)'],
    [0.16, 'rgba(95,35,40,0)'],
    [0.84, 'rgba(95,35,40,0)'],
    [1, 'rgba(95,35,40,0.65)'],
  ]);
  g.fillRect(0, 0, W, H);
}

function genLipUpper(g, W, H, r) {
  // top row = outer edge (vermilion border), bottom row = inner wet edge
  g.fillStyle = linear(g, 0, 0, 0, H, [
    [0, 'rgb(208,135,122)'],
    [0.1, 'rgb(186,98,96)'],
    [0.55, 'rgb(170,78,82)'],
    [0.88, 'rgb(130,52,60)'],
    [1, 'rgb(95,32,42)'],
  ]);
  g.fillRect(0, 0, W, H);
  lipCreases(g, W, H, r, true);
  lipCorners(g, W, H);
  soft(g, H * 0.05, () => {
    g.fillStyle = 'rgba(255,225,215,0.22)';
    g.fillRect(0, 0, W, H * 0.05);
    g.fillStyle = 'rgba(255,240,240,0.16)';
    for (const x of [0.36, 0.64]) {
      g.beginPath();
      g.ellipse(W * x, H * 0.45, W * 0.1, H * 0.1, 0, 0, TAU);
      g.fill();
    }
  });
  grain(g, W, H, 7, r);
}

function genLipLower(g, W, H, r) {
  // top row = inner wet edge, bottom row = outer edge
  g.fillStyle = linear(g, 0, 0, 0, H, [
    [0, 'rgb(105,35,45)'],
    [0.16, 'rgb(170,76,82)'],
    [0.5, 'rgb(196,100,100)'],
    [0.86, 'rgb(192,108,102)'],
    [1, 'rgb(205,138,124)'],
  ]);
  g.fillRect(0, 0, W, H);
  lipCreases(g, W, H, r, false);
  lipCorners(g, W, H);
  soft(g, H * 0.05, () => {
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.beginPath();
    g.ellipse(W * 0.5, H * 0.38, W * 0.2, H * 0.08, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    for (const x of [0.3, 0.7]) {
      g.beginPath();
      g.ellipse(W * x, H * 0.42, W * 0.08, H * 0.06, 0, 0, TAU);
      g.fill();
    }
  });
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.5})`;
    g.beginPath();
    g.arc(W * (0.32 + r() * 0.36), H * (0.32 + r() * 0.12), (W / 512) * (0.6 + r() * 1.2), 0, TAU);
    g.fill();
  }
  g.fillStyle = linear(g, 0, H * 0.8, 0, H, [
    [0, 'rgba(110,50,50,0)'],
    [1, 'rgba(110,50,50,0.25)'],
  ]);
  g.fillRect(0, H * 0.8, W, H * 0.2);
  grain(g, W, H, 7, r);
}

function teethRow(g, W, H, r, widths, heights, upper) {
  const gum = upper ? H * 0.12 : H * 0.88;
  const total = widths.reduce((a, b) => a + b, 0) * 2;
  let x = W * (0.5 - total / 2);
  const list = [...widths].reverse().concat(widths);
  const hs = [...heights].reverse().concat(heights);
  // gum backing
  g.fillStyle = upper
    ? linear(g, 0, 0, 0, gum * 1.6, [
        [0, 'rgb(165,70,82)'],
        [1, 'rgb(200,112,118)'],
      ])
    : linear(g, 0, H, 0, gum - H * 0.3, [
        [0, 'rgb(165,70,82)'],
        [1, 'rgb(200,112,118)'],
      ]);
  if (upper) g.fillRect(0, 0, W, gum * 1.5);
  else g.fillRect(0, gum - H * 0.08, W, H);
  list.forEach((tw, i) => {
    const w = tw * W;
    const gap = W * 0.004;
    const len = hs[i] * (upper ? H - gum : gum);
    const depth = Math.abs(i - (list.length - 1) / 2) / (list.length / 2);
    const x0 = x + gap;
    const x1 = x + w - gap;
    const rr = Math.min(w * 0.3, len * 0.3);
    g.beginPath();
    if (upper) {
      g.moveTo(x0, gum - H * 0.05);
      g.lineTo(x0, gum + len - rr);
      g.quadraticCurveTo(x0, gum + len, x0 + rr, gum + len);
      g.lineTo(x1 - rr, gum + len);
      g.quadraticCurveTo(x1, gum + len, x1, gum + len - rr);
      g.lineTo(x1, gum - H * 0.05);
    } else {
      g.moveTo(x0, gum + H * 0.05);
      g.lineTo(x0, gum - len + rr);
      g.quadraticCurveTo(x0, gum - len, x0 + rr, gum - len);
      g.lineTo(x1 - rr, gum - len);
      g.quadraticCurveTo(x1, gum - len, x1, gum - len + rr);
      g.lineTo(x1, gum + H * 0.05);
    }
    g.closePath();
    const e = upper ? gum + len : gum - len;
    g.fillStyle = linear(g, 0, gum, 0, e, [
      [0, 'rgb(226,214,190)'],
      [0.6, 'rgb(244,239,226)'],
      [0.9, 'rgb(236,234,228)'],
      [1, 'rgb(196,204,212)'],
    ]);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = linear(g, x0, 0, x1, 0, [
      [0, 'rgba(120,95,80,0.45)'],
      [0.3, 'rgba(120,95,80,0)'],
      [0.7, 'rgba(120,95,80,0)'],
      [1, 'rgba(120,95,80,0.45)'],
    ]);
    g.fillRect(x0, 0, x1 - x0, H);
    g.fillStyle = `rgba(60,25,25,${depth * 0.35})`;
    g.fillRect(x0, 0, x1 - x0, H);
    g.restore();
    x += w;
  });
  // scalloped gum line over the tooth roots
  g.fillStyle = 'rgb(192,100,108)';
  x = W * (0.5 - total / 2);
  for (const tw of list) {
    const w = tw * W;
    g.beginPath();
    if (upper) {
      g.moveTo(x, gum + H * 0.06);
      g.quadraticCurveTo(x + w / 2, gum - H * 0.1, x + w, gum + H * 0.06);
      g.lineTo(x + w, 0);
      g.lineTo(x, 0);
    } else {
      g.moveTo(x, gum - H * 0.06);
      g.quadraticCurveTo(x + w / 2, gum + H * 0.1, x + w, gum - H * 0.06);
      g.lineTo(x + w, H);
      g.lineTo(x, H);
    }
    g.fill();
    x += w;
  }
  g.fillStyle = linear(g, 0, 0, W, 0, [
    [0, 'rgba(35,8,12,0.85)'],
    [0.22, 'rgba(35,8,12,0)'],
    [0.78, 'rgba(35,8,12,0)'],
    [1, 'rgba(35,8,12,0.85)'],
  ]);
  g.fillRect(0, 0, W, H);
  grain(g, W, H, 5, r, 0.1);
}

function genTeethUpper(g, W, H, r) {
  teethRow(g, W, H, r, [0.115, 0.09, 0.085, 0.075, 0.07], [0.88, 0.76, 0.84, 0.7, 0.64], true);
}

function genTeethLower(g, W, H, r) {
  teethRow(g, W, H, r, [0.07, 0.072, 0.08, 0.078, 0.075], [0.8, 0.8, 0.85, 0.7, 0.62], false);
}

function genTongue(g, W, H, r) {
  soft(g, W * 0.015, () => {
    g.beginPath();
    g.ellipse(W / 2, H * 0.68, W * 0.47, H * 0.64, 0, 0, TAU);
    const gr = g.createRadialGradient(W / 2, H * 0.35, 0, W / 2, H * 0.55, W * 0.55);
    gr.addColorStop(0, 'rgb(222,120,128)');
    gr.addColorStop(0.6, 'rgb(186,82,96)');
    gr.addColorStop(1, 'rgb(105,35,48)');
    g.fillStyle = gr;
    g.fill();
  });
  g.globalCompositeOperation = 'source-atop';
  soft(g, W * 0.02, () => {
    g.strokeStyle = 'rgba(110,35,48,0.45)';
    g.lineWidth = W * 0.025;
    g.beginPath();
    g.moveTo(W / 2, H * 0.1);
    g.lineTo(W / 2, H * 0.75);
    g.stroke();
  });
  for (let i = 0; i < 500; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,190,195,0.2)' : 'rgba(120,40,55,0.2)';
    g.beginPath();
    g.arc(r() * W, r() * H, (W / 256) * (0.5 + r()), 0, TAU);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

function genCavity(g, W, H) {
  g.fillStyle = 'rgb(24,6,9)';
  g.fillRect(0, 0, W, H);
  spot(g, W / 2, H * 0.6, W * 0.5, 'rgba(92,26,34,1)', 'rgba(24,6,9,0)', 1, 0.7);
}

function genHair(g, W, H, r) {
  // scalp at the top, tips at the bottom; opaque down to ~70%, ragged fringe below
  const k = W / 1024;
  g.fillStyle = linear(g, 0, 0, 0, H, [
    [0, 'rgb(30,20,15)'],
    [0.62, 'rgb(38,26,19)'],
    [0.76, 'rgba(38,26,19,0)'],
  ]);
  g.fillRect(0, 0, W, H);
  const strand = (x0, s0, s1, y1, dx, color, width, phase) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let j = 0; j <= 12; j++) {
      const s = s0 + (s1 - s0) * (j / 12);
      const x = x0 + dx * s ** 1.5 + Math.sin(s * 4 + phase) * W * 0.006;
      const y = -H * 0.05 + (y1 + H * 0.05) * s;
      if (j) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  };
  const strands = [];
  for (let i = 0; i < 3400; i++) {
    const x0 = (-0.1 + r() * 1.2) * W;
    const dir = r() < 0.12 ? -0.4 : 1;
    const y1 = H * (0.66 + 0.32 * r() ** 1.8);
    const dx = dir * W * (0.06 + r() * 0.12);
    strands.push([x0, y1, dx, r() * 6]);
  }
  g.lineCap = 'round';
  for (const [x0, y1, dx, ph] of strands) {
    const v = r();
    const col =
      v < 0.55 ? `rgba(${20 + r() * 15},${13 + r() * 10},${9 + r() * 8},${0.5 + r() * 0.4})` : v < 0.9 ? `rgba(${70 + r() * 30},${46 + r() * 20},${32 + r() * 15},${0.35 + r() * 0.35})` : `rgba(${120 + r() * 40},${88 + r() * 30},${62 + r() * 20},${0.3 + r() * 0.3})`;
    strand(x0, 0, 1, y1, dx, col, (0.7 + r() * 1.5) * k * 1.4, ph);
  }
  // sheen band: light short segments following the same flow
  for (let i = 0; i < 900; i++) {
    const [x0, y1, dx, ph] = strands[(r() * strands.length) | 0];
    const s0 = 0.22 + r() * 0.15;
    strand(x0, s0, s0 + 0.08 + r() * 0.12, y1, dx, `rgba(${190 + r() * 40},${155 + r() * 40},${120 + r() * 30},${0.12 + r() * 0.2})`, (0.6 + r()) * k * 1.4, ph);
  }
  // soft, varied tips
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = linear(g, 0, 0, 0, H, [
    [0, 'rgba(0,0,0,1)'],
    [0.7, 'rgba(0,0,0,1)'],
    [1, 'rgba(0,0,0,0.15)'],
  ]);
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  grain(g, W, H, 10, r);
}

function genBeanie(g, W, H, r) {
  // knit body above, folded rib cuff below; the bottom row is the cuff's lower edge
  const cuff = H * 0.58;
  g.fillStyle = 'rgb(92,22,32)';
  g.fillRect(0, 0, W, H);
  const sw = W / 46;
  const sh = sw * 0.78;
  for (let y = -sh; y < cuff; y += sh) {
    for (let x = 0; x < W + sw; x += sw) {
      for (const s of [-1, 1]) {
        const cx = x + (s * sw) / 4.4;
        const gr = g.createRadialGradient(cx, y - sh * 0.15, 0, cx, y, sw * 0.5);
        const l = 0.85 + r() * 0.3;
        gr.addColorStop(0, `rgb(${178 * l},${58 * l},${64 * l})`);
        gr.addColorStop(1, 'rgba(70,12,22,0.9)');
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(cx, y, sw * 0.27, sh * 0.72, s * 0.55, 0, TAU);
        g.fill();
      }
    }
  }
  // cuff ribs
  const rib = W / 34;
  for (let x = 0; x < W; x += rib) {
    g.fillStyle = linear(g, x, 0, x + rib, 0, [
      [0, 'rgb(70,14,24)'],
      [0.3, 'rgb(160,50,58)'],
      [0.55, 'rgb(182,64,70)'],
      [1, 'rgb(70,14,24)'],
    ]);
    g.fillRect(x, cuff, rib, H - cuff);
    for (let y = cuff; y < H; y += sh * 0.8) {
      g.fillStyle = `rgba(60,10,20,${0.2 + r() * 0.15})`;
      g.fillRect(x + rib * 0.15, y, rib * 0.7, sh * 0.08);
    }
  }
  g.fillStyle = linear(g, 0, cuff - H * 0.06, 0, cuff + H * 0.06, [
    [0, 'rgba(30,5,10,0)'],
    [0.5, 'rgba(30,5,10,0.65)'],
    [0.6, 'rgba(230,140,140,0.15)'],
    [1, 'rgba(30,5,10,0)'],
  ]);
  g.fillRect(0, cuff - H * 0.06, W, H * 0.12);
  g.fillStyle = linear(g, 0, H * 0.9, 0, H, [
    [0, 'rgba(30,5,10,0)'],
    [1, 'rgba(30,5,10,0.5)'],
  ]);
  g.fillRect(0, H * 0.9, W, H * 0.1);
  grain(g, W, H, 16, r);
}

function genEar(g, W, H, r) {
  // ear seen from the side, opening toward the right (the face). Pivot ~ (0.8W, 0.46H).
  const P = (u, v) => [u * W, v * H];
  const outline = () => {
    g.beginPath();
    g.moveTo(...P(0.74, 0.13));
    g.bezierCurveTo(...P(0.64, 0.02), ...P(0.3, 0.0), ...P(0.15, 0.13));
    g.bezierCurveTo(...P(0.02, 0.26), ...P(0.05, 0.5), ...P(0.2, 0.64));
    g.bezierCurveTo(...P(0.3, 0.73), ...P(0.22, 0.86), ...P(0.37, 0.93));
    g.bezierCurveTo(...P(0.52, 1.0), ...P(0.71, 0.95), ...P(0.7, 0.82));
    g.bezierCurveTo(...P(0.7, 0.74), ...P(0.74, 0.7), ...P(0.8, 0.64));
    g.bezierCurveTo(...P(0.88, 0.56), ...P(0.86, 0.44), ...P(0.8, 0.38));
    g.bezierCurveTo(...P(0.82, 0.3), ...P(0.82, 0.2), ...P(0.74, 0.13));
    g.closePath();
  };
  const path = (pts) => {
    g.beginPath();
    g.moveTo(...P(...pts[0]));
    for (let i = 1; i + 2 < pts.length; i += 3) g.bezierCurveTo(...P(...pts[i]), ...P(...pts[i + 1]), ...P(...pts[i + 2]));
  };
  const stroke = (pts, color, width, blur) =>
    soft(g, blur * W, () => {
      path(pts);
      g.strokeStyle = color;
      g.lineWidth = width * W;
      g.lineCap = 'round';
      g.stroke();
    });
  // drop shadow onto the head
  soft(g, W * 0.045, () => {
    g.save();
    g.translate(W * 0.05, H * 0.025);
    outline();
    g.fillStyle = 'rgba(70,35,25,0.45)';
    g.fill();
    g.restore();
  });
  outline();
  const base = g.createRadialGradient(...P(0.4, 0.4), 0, ...P(0.45, 0.5), W * 0.9);
  base.addColorStop(0, 'rgb(234,182,154)');
  base.addColorStop(0.6, 'rgb(222,160,136)');
  base.addColorStop(1, 'rgb(196,124,106)');
  g.fillStyle = base;
  g.fill();
  g.save();
  outline();
  g.clip();
  // translucent, slightly red rim
  soft(g, W * 0.035, () => {
    outline();
    g.strokeStyle = 'rgba(185,85,75,0.5)';
    g.lineWidth = W * 0.07;
    g.stroke();
  });
  const helixRim = [[0.72, 0.16], [0.6, 0.06], [0.32, 0.05], [0.2, 0.15], [0.08, 0.27], [0.1, 0.48], [0.24, 0.62]];
  const scapha = [[0.66, 0.2], [0.56, 0.11], [0.34, 0.11], [0.25, 0.19], [0.16, 0.29], [0.18, 0.46], [0.3, 0.6]];
  const antihelix = [[0.36, 0.66], [0.26, 0.52], [0.28, 0.32], [0.4, 0.22], [0.48, 0.17], [0.56, 0.17], [0.62, 0.2]];
  const crusLow = [[0.31, 0.3], [0.4, 0.31], [0.5, 0.29], [0.62, 0.27]];
  // scapha groove inside the rolled rim, then the lit rim itself
  stroke(scapha, 'rgba(120,52,45,0.55)', 0.09, 0.03);
  stroke(helixRim, 'rgba(252,214,190,0.55)', 0.045, 0.014);
  // triangular fossa between the antihelix crura
  spot(g, ...P(0.47, 0.25), W * 0.1, 'rgba(130,60,50,0.4)', 'rgba(130,60,50,0)', 1.2, 0.6);
  // concha: the bowl, deepest at the canal behind the tragus
  soft(g, W * 0.05, () => {
    g.beginPath();
    g.moveTo(...P(0.4, 0.36));
    g.bezierCurveTo(...P(0.56, 0.32), ...P(0.76, 0.36), ...P(0.76, 0.48));
    g.bezierCurveTo(...P(0.76, 0.6), ...P(0.62, 0.7), ...P(0.46, 0.66));
    g.bezierCurveTo(...P(0.36, 0.6), ...P(0.33, 0.44), ...P(0.4, 0.36));
    g.fillStyle = 'rgba(140,62,52,0.55)';
    g.fill();
  });
  spot(g, ...P(0.68, 0.5), W * 0.12, 'rgba(70,22,20,0.55)', 'rgba(90,30,25,0)', 0.8, 1.25);
  // antihelix ridge (lit) with its shadow falling into the concha
  stroke(antihelix.map(([u, v]) => [u + 0.03, v + 0.015]), 'rgba(120,50,42,0.45)', 0.06, 0.03);
  stroke(antihelix, 'rgba(250,206,182,0.65)', 0.075, 0.025);
  stroke(crusLow, 'rgba(250,206,182,0.45)', 0.045, 0.02);
  // crus of the helix entering the concha
  stroke([[0.8, 0.3], [0.7, 0.34], [0.6, 0.38], [0.52, 0.42]], 'rgba(245,200,175,0.45)', 0.05, 0.02);
  // tragus flap and antitragus
  spot(g, ...P(0.83, 0.5), W * 0.11, 'rgba(242,192,166,0.9)', 'rgba(242,192,166,0)', 0.7, 1.3);
  spot(g, ...P(0.79, 0.5), W * 0.05, 'rgba(110,45,40,0.35)', 'rgba(110,45,40,0)', 0.6, 1.6);
  spot(g, ...P(0.5, 0.7), W * 0.1, 'rgba(240,195,170,0.6)', 'rgba(240,195,170,0)', 1.3, 0.8);
  // lobe: fleshy, a touch pinker, with a soft shadow above it
  spot(g, ...P(0.5, 0.86), W * 0.18, 'rgba(228,140,124,0.4)', 'rgba(228,140,124,0)', 1, 0.9);
  g.restore();
  grain(g, W, H, 7, r);
}

function genEarmuff(g, W, H, r) {
  const c = W / 2;
  const R = W * 0.43;
  soft(g, W * 0.04, () => {
    g.fillStyle = 'rgba(40,30,30,0.5)';
    g.beginPath();
    g.arc(c + W * 0.03, c + W * 0.05, R, 0, TAU);
    g.fill();
  });
  g.fillStyle = 'rgb(205,196,188)';
  g.beginPath();
  g.arc(c, c, R, 0, TAU);
  g.fill();
  g.lineCap = 'round';
  const k = W / 256;
  for (let i = 0; i < 5200; i++) {
    const a = r() * TAU;
    const rim = i > 4000;
    const rr = rim ? R * (0.92 + r() * 0.1) : R * Math.sqrt(r());
    const x = c + Math.cos(a) * rr;
    const y = c + Math.sin(a) * rr;
    const dir = rim ? a + (r() - 0.5) * 0.9 : r() * TAU;
    const len = W * (rim ? 0.025 + r() * 0.03 : 0.012 + r() * 0.022);
    const l = 0.75 + r() * 0.3;
    g.strokeStyle = r() < 0.75 ? `rgba(${250 * l},${244 * l},${236 * l},0.55)` : 'rgba(120,108,100,0.4)';
    g.lineWidth = (0.8 + r() * 1.2) * k;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len);
    g.stroke();
  }
  // round, plush volume: lit from the upper left
  g.globalCompositeOperation = 'source-atop';
  const sh = g.createRadialGradient(c - R * 0.35, c - R * 0.4, 0, c, c, R * 1.15);
  sh.addColorStop(0, 'rgba(255,255,255,0.25)');
  sh.addColorStop(0.55, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(60,45,40,0.55)');
  g.fillStyle = sh;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
}

function genDroplet(g, W, H) {
  const c = W / 2;
  const gr = g.createRadialGradient(c, c * 0.9, 0, c, c, W * 0.46);
  gr.addColorStop(0, 'rgba(255,255,255,0.08)');
  gr.addColorStop(0.65, 'rgba(20,25,35,0.06)');
  gr.addColorStop(0.92, 'rgba(15,20,30,0.4)');
  gr.addColorStop(1, 'rgba(15,20,30,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = W * 0.05;
  g.beginPath();
  g.arc(c, c, W * 0.34, 0.3, Math.PI - 0.3);
  g.stroke();
  spot(g, c - W * 0.13, c - W * 0.15, W * 0.1, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');
}

function genGlow(g, W, H) {
  const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
}

/** Sprite catalogue: nominal size (procedural size at scale 1) and generator. See README. */
const SPRITES = {
  skin: { w: 512, h: 512, gen: genSkin },
  sclera: { w: 512, h: 256, gen: genSclera },
  iris: { w: 256, h: 256, gen: genIris },
  pupil: { w: 128, h: 128, gen: genPupil },
  highlight: { w: 128, h: 128, gen: genHighlight },
  lid_upper: { w: 512, h: 192, gen: genLidUpper },
  lid_shadow: { w: 256, h: 64, gen: genLidShadow },
  lashes_upper: { w: 512, h: 112, gen: genLashesUpper },
  lashes_lower: { w: 512, h: 48, gen: genLashesLower },
  brow: { w: 512, h: 112, gen: genBrow },
  lip_upper: { w: 512, h: 128, gen: genLipUpper },
  lip_lower: { w: 512, h: 160, gen: genLipLower },
  teeth_upper: { w: 512, h: 128, gen: genTeethUpper },
  teeth_lower: { w: 512, h: 96, gen: genTeethLower },
  tongue: { w: 256, h: 160, gen: genTongue },
  mouth_cavity: { w: 256, h: 128, gen: genCavity },
  hair: { w: 1024, h: 384, gen: genHair },
  beanie: { w: 1024, h: 384, gen: genBeanie },
  ear: { w: 256, h: 448, gen: genEar },
  earmuff: { w: 256, h: 256, gen: genEarmuff },
  droplet: { w: 64, h: 64, gen: genDroplet },
  glow: { w: 64, h: 64, gen: genGlow },
};

// ================================================================= per-phone state, background

const MOOD = {
  neutral: { smile: 0.3, open: 0, lift: 0, inner: 0, cheek: 0.15, warm: 0, dim: 0, blue: 0, cold: 0, dilate: 0.2, lower: 0.1 },
  happy: { smile: 1, open: 0.3, lift: 0.3, inner: 0, cheek: 1, warm: 1, dim: 0, blue: 0, cold: 0, dilate: 1, lower: 1 },
  sleepy: { smile: 0.05, open: 0, lift: -0.35, inner: 0.15, cheek: 0, warm: 0, dim: 0.3, blue: 0, cold: 0, dilate: 0.7, lower: 0 },
  asleep: { smile: 0, open: 0.04, lift: -0.45, inner: 0, cheek: 0, warm: 0, dim: 0.5, blue: 0, cold: 0, dilate: 1, lower: 0 },
  rainy: { smile: -0.75, open: 0, lift: -0.1, inner: 1, cheek: 0.2, warm: 0, dim: 0.12, blue: 1, cold: 0, dilate: 0.4, lower: 0.2 },
  cold: { smile: -0.2, open: 0, lift: 0.1, inner: 0.55, cheek: 0.9, warm: 0, dim: 0, blue: 0, cold: 1, dilate: 0.1, lower: 0.1 },
};
const states = new WeakMap();

/** Mood parameters eased per phone, so mood changes blend instead of snapping. */
function moodState(ctx, f) {
  const target = MOOD[f.mood] ?? MOOD.neutral;
  let s = states.get(ctx.canvas);
  if (!s) {
    s = { ...target };
    states.set(ctx.canvas, s);
  }
  const k = 1 - Math.exp(-(f.dt || 0.016) * 3);
  for (const key in target) s[key] += (target[key] - s[key]) * k;
  return s;
}

const bgCache = new Map();

/** Static per-phone backdrop (tiled skin + part-specific shading), cached at device resolution. */
function background(ctx, f, px) {
  const W = Math.round(f.w * px);
  const H = Math.round(f.h * px);
  const skin = sprite('skin', 320 * px);
  const key = `${f.part}|${W}|${H}`;
  let e = bgCache.get(key);
  if (!e || e.skin !== skin) {
    if (bgCache.size > 16) bgCache.clear();
    const c = makeCanvas(W, H);
    const g = c.getContext('2d');
    g.scale(px, px);
    const tile = 320;
    const sw = skin.naturalWidth || skin.width;
    const sh = skin.naturalHeight || skin.height;
    const th = (tile * sh) / sw;
    for (let y = 0; y < f.h; y += th) for (let x = 0; x < f.w; x += tile) g.drawImage(skin, x, y, tile, th);
    SHADING[f.part]?.(g, f.w, f.h);
    // window vignette
    const v = g.createRadialGradient(f.w / 2, f.h / 2, Math.min(f.w, f.h) * 0.35, f.w / 2, f.h / 2, Math.hypot(f.w, f.h) * 0.6);
    v.addColorStop(0, 'rgba(40,15,10,0)');
    v.addColorStop(1, 'rgba(40,15,10,0.38)');
    g.fillStyle = v;
    g.fillRect(0, 0, f.w, f.h);
    e = { canvas: c, skin };
    bgCache.set(key, e);
  }
  ctx.drawImage(e.canvas, 0, 0, f.w, f.h);
}

const SHADING = {
  center(g, w, h) {
    const L = eyeLayout(w, h);
    for (const { cx } of L.eyes) {
      spot(g, cx, L.cy - L.ry * 0.2, L.rx * 1.5, 'rgba(110,55,55,0.32)', 'rgba(110,55,55,0)', 1, 0.7);
      spot(g, cx, L.cy - L.ry * 3.4, L.rx * 1.3, 'rgba(255,225,200,0.18)', 'rgba(255,225,200,0)', 1, 0.35);
      spot(g, cx, L.cy + L.ry * 1.6, L.rx * 1.1, 'rgba(120,70,80,0.18)', 'rgba(120,70,80,0)', 1, 0.35);
    }
    // nose bridge: light ridge between the eyes
    spot(g, w / 2, h * 0.75, w * 0.07, 'rgba(255,230,210,0.2)', 'rgba(255,230,210,0)', 0.8, 3);
  },
  bottom(g, w, h) {
    // philtrum ridges, chin hollow, cheek sides
    for (const s of [-1, 1]) spot(g, w / 2 + s * w * 0.035, h * 0.12, w * 0.05, 'rgba(255,225,205,0.25)', 'rgba(255,225,205,0)', 0.5, 2.2);
    spot(g, w / 2, h * 0.12, w * 0.03, 'rgba(140,75,60,0.2)', 'rgba(140,75,60,0)', 0.6, 2.4);
    spot(g, w / 2, h * 0.86, w * 0.3, 'rgba(120,65,50,0.22)', 'rgba(120,65,50,0)', 1, 0.2);
    spot(g, w / 2, h * 1.02, w * 0.25, 'rgba(255,225,200,0.22)', 'rgba(255,225,200,0)', 1, 0.3);
    g.fillStyle = linear(g, 0, 0, w, 0, [
      [0, 'rgba(120,60,50,0.2)'],
      [0.25, 'rgba(120,60,50,0)'],
      [0.75, 'rgba(120,60,50,0)'],
      [1, 'rgba(120,60,50,0.2)'],
    ]);
    g.fillRect(0, 0, w, h);
  },
  top(g, w, h) {
    spot(g, w / 2, h * 0.95, w * 0.45, 'rgba(255,228,205,0.25)', 'rgba(255,228,205,0)', 1, 0.35);
  },
  left(g, w, h) {
    g.fillStyle = linear(g, 0, 0, w, 0, [
      [0, 'rgba(90,45,35,0.3)'],
      [1, 'rgba(255,220,200,0.08)'],
    ]);
    g.fillRect(0, 0, w, h);
  },
  right(g, w, h) {
    g.fillStyle = linear(g, w, 0, 0, 0, [
      [0, 'rgba(90,45,35,0.3)'],
      [1, 'rgba(255,220,200,0.08)'],
    ]);
    g.fillRect(0, 0, w, h);
  },
};

/** Soft colored blob from the glow sprite. */
function blob(ctx, px, color, x, y, rx, ry, alpha) {
  if (alpha <= 0.005) return;
  const img = colored(sprite('glow', rx * 2 * px), color);
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(img, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = 1;
}

/** Global light (warmth, cold, rain-blue, dimness, the theme's fade-in) merged into one fill. */
function lighting(ctx, f, s) {
  const layers = [
    [255, 160, 90, 0.07 * s.warm],
    [170, 205, 240, 0.1 * s.cold],
    [50, 80, 130, 0.14 * s.blue],
    [8, 10, 28, s.dim],
    [0, 0, 0, f.themeAge < 0.9 ? 1 - clamp(f.themeAge / 0.9, 0, 1) : 0],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  let A = 0;
  for (const [lr, lg, lb, la] of layers) {
    if (la <= 0.003) continue;
    r = lr * la + r * (1 - la);
    g = lg * la + g * (1 - la);
    b = lb * la + b * (1 - la);
    A = la + A * (1 - la);
  }
  if (A <= 0.003) return;
  ctx.fillStyle = `rgba(${(r / A) | 0},${(g / A) | 0},${(b / A) | 0},${A.toFixed(3)})`;
  ctx.fillRect(0, 0, f.w, f.h);
}

/** Tint strength rounded to steps, so mood blends reuse a handful of cached tinted sprites. */
const step = (v) => Math.round(v * 20) / 20;

// ================================================================= weather on the glass

function raindrops(ctx, f, px, count, seed) {
  const { w, h, t } = f;
  const img = sprite('droplet', Math.min(w, h) * 0.08 * px);
  for (let i = 0; i < count; i++) {
    const r = Math.min(w, h) * (0.012 + hash(i + seed) * 0.03);
    const slides = hash(i + seed + 50) > 0.7;
    const x = hash(i + seed + 7) * w;
    let y = hash(i + seed + 13) * h;
    if (slides) {
      const p = (t * (0.08 + hash(i + seed + 3) * 0.1) + hash(i + seed + 9)) % 1;
      y = -r + p * (h + r * 4);
      ctx.strokeStyle = 'rgba(220,230,245,0.12)';
      ctx.lineWidth = r * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + Math.sin(i) * r * 0.3, Math.max(0, y - h * 0.35));
      ctx.stroke();
    }
    ctx.drawImage(img, x - r, y - r * (slides ? 1.25 : 1), r * 2, r * (slides ? 2.5 : 2));
  }
  // fine rain beyond the glass
  ctx.strokeStyle = 'rgba(210,220,235,0.18)';
  ctx.lineWidth = Math.max(0.6, Math.min(w, h) * 0.004);
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const y = ((hash(i + 99) + t * (1.2 + hash(i) * 0.6)) % 1) * (h + 40) - 20;
    const x = hash(i + seed + 1) * w - y * 0.1;
    ctx.moveTo(x, y);
    ctx.lineTo(x - h * 0.01, y + h * 0.06);
  }
  ctx.stroke();
}

function snow(ctx, f, px, count, seed) {
  const { w, h, t } = f;
  const m = Math.min(w, h);
  const img = sprite('glow', m * 0.05 * px);
  for (let i = 0; i < count; i++) {
    const near = hash(i + seed + 5) > 0.85;
    const r = m * (near ? 0.03 + hash(i) * 0.02 : 0.006 + hash(i + seed) * 0.01);
    const speed = (near ? 0.25 : 0.1) + hash(i + 2) * 0.1;
    const y = ((hash(i + seed + 11) + t * speed) % 1) * (h + r * 4) - r * 2;
    const x = hash(i + seed + 17) * w + Math.sin(t * 1.3 + i) * m * 0.03;
    ctx.globalAlpha = near ? 0.35 : 0.85;
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  // frost creeping in at the edges of the glass (edge strips only, to keep fill cost down)
  const d = m * 0.22;
  const frost = (x0, y0, x1, y1, rx, ry, rw, rh) => {
    ctx.fillStyle = linear(ctx, x0, y0, x1, y1, [
      [0, 'rgba(225,240,255,0.32)'],
      [1, 'rgba(225,240,255,0)'],
    ]);
    ctx.fillRect(rx, ry, rw, rh);
  };
  frost(0, 0, 0, d, 0, 0, w, d);
  frost(0, h, 0, h - d, 0, h - d, w, d);
  frost(0, 0, d, 0, 0, 0, d, h);
  frost(w, 0, w - d, 0, w - d, 0, d, h);
}

function sleepZ(ctx, f, x, y, size) {
  zzz(ctx, x, y, size, f.t, 'rgba(225,232,255,0.55)', '300');
}

// ================================================================= top: hair

function drawTop(ctx, f, s, px) {
  const { w, h, t } = f;
  background(ctx, f, px);

  const hairW = w * 1.14;
  const hair = sprite('hair', hairW * px);
  const iw = hair.naturalWidth || hair.width;
  const ih = hair.naturalHeight || hair.height;
  const sleepy = 1 - clamp(1 - s.dim * 2, 0, 1);
  const bounce = s.warm * 0.025 * Math.abs(Math.sin(t * 4));
  const tipY = h * (0.95 + 0.04 * sleepy - bounce);
  const hairH = Math.max((hairW * ih) / iw, tipY + h * 0.06);
  const ev = f.event;
  let sway = Math.sin(t * 0.7) * 0.02 + f.gaze.x * 0.025 + s.warm * Math.sin(t * 3) * 0.02;
  if (ev?.name === 'whoosh') sway += Math.sin(ev.p * Math.PI * 5) * 0.12 * (1 - ev.p);

  // shadow the hair casts on the forehead
  const shY = tipY - hairH * 0.25;
  ctx.fillStyle = linear(ctx, 0, shY, 0, shY + h * 0.25, [
    [0, 'rgba(70,35,25,0)'],
    [0.35, 'rgba(70,35,25,0.4)'],
    [1, 'rgba(70,35,25,0)'],
  ]);
  ctx.fillRect(0, shY, w, h * 0.25);

  // forehead lines when worried or surprised
  const worry = clamp(s.inner * 0.8 + (ev?.name === 'wake' || ev?.name === 'hmm' ? Math.sin(Math.PI * ev.p) : 0), 0, 1);
  if (worry > 0.02) {
    ctx.strokeStyle = `rgba(120,60,50,${0.16 * worry})`;
    ctx.lineWidth = h * 0.012;
    for (let i = 0; i < 3; i++) {
      const y = h * (0.8 + i * 0.065);
      ctx.beginPath();
      ctx.moveTo(w * (0.3 + i * 0.03), y);
      ctx.quadraticCurveTo(w * 0.5, y - h * 0.04, w * (0.7 - i * 0.03), y);
      ctx.stroke();
    }
  }

  const img = s.blue > 0.3 ? tinted(hair, 'rgba(5,8,15,0.35)') : hair;
  ctx.save();
  // shear about the scalp: tips swing more than roots
  ctx.transform(1, 0, sway, 1, -sway * (tipY - hairH), 0);
  ctx.drawImage(img, (w - hairW) / 2, tipY - hairH, hairW, hairH);
  ctx.restore();

  if (s.cold > 0.5) {
    const bw = w * 1.1;
    const beanie = sprite('beanie', bw * px);
    const bh = h * 0.62;
    const by = h * 0.58;
    warp(ctx, beanie, 12, (u) => (w - bw) / 2 + bw * u, (u) => by - h * 0.06 * Math.sin(Math.PI * u), () => bh, 1);
    ctx.fillStyle = linear(ctx, 0, by - h * 0.02, 0, by + h * 0.12, [
      [0, 'rgba(50,20,15,0.45)'],
      [1, 'rgba(50,20,15,0)'],
    ]);
    ctx.fillRect(0, by - h * 0.02, w, h * 0.14);
  }

  lighting(ctx, f, s);
  if (s.blue > 0.5) raindrops(ctx, f, px, 10, 1);
  if (s.cold > 0.5) snow(ctx, f, px, 26, 1);
  if (f.mood === 'sleepy' || f.mood === 'asleep') sleepZ(ctx, f, w * 0.84, h * 0.75, h * 0.13);
}

// ================================================================= left/right: ears

function drawEar(ctx, f, s, px, side) {
  const { w, h, t } = f;
  background(ctx, f, px);

  // hair above the ear
  const hairW = w * 1.6;
  const hair = sprite('hair', hairW * px);
  const hairH = (hairW * (hair.naturalHeight || hair.height)) / (hair.naturalWidth || hair.width);
  ctx.save();
  if (side > 0) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(s.blue > 0.3 ? tinted(hair, 'rgba(5,8,15,0.35)') : hair, -w * 0.5, h * 0.2 - hairH, hairW, hairH);
  ctx.restore();

  const ev = f.event;
  const perk = 1 + 0.06 * clamp(side * f.gaze.x, 0, 1);
  const wiggle = ev?.name === 'hmm' ? Math.sin(ev.p * Math.PI * 8) * 0.07 * (1 - ev.p) : s.warm * Math.sin(t * 5) * 0.02;
  const droop = 0.16 * clamp((s.dim - 0.3) * 5, 0, 1) + (f.mood === 'sleepy' ? 0.05 : 0);
  const shiver = s.cold * Math.sin(t * 40) * w * 0.004;

  const ew = w * 0.78;
  const ear = sprite('ear', ew * px);
  const eh = (ew * (ear.naturalHeight || ear.height)) / (ear.naturalWidth || ear.width);
  const pivotX = 0.8;
  const pivotY = 0.46;
  ctx.save();
  ctx.translate(w / 2 + side * w * 0.1 + shiver, h * 0.54 + droop * h * 0.1);
  ctx.scale(-side, 1); // sprite opening faces right (toward the face) on the left phone
  ctx.translate(ew * (pivotX - 0.5), eh * (pivotY - 0.5));
  ctx.rotate(-droop + wiggle);
  ctx.scale(perk, perk);
  const red = step(s.cold * 0.3 + s.warm * 0.08);
  ctx.drawImage(red > 0.05 ? tinted(ear, `rgba(225,70,70,${red.toFixed(2)})`) : ear, -ew * pivotX, -eh * pivotY, ew, eh);
  ctx.restore();

  if (s.cold > 0.5) {
    const mx = w / 2 + side * w * 0.06;
    const my = h * 0.54;
    const r = w * 0.48;
    // headband over the top of the head, toward the face side
    ctx.lineCap = 'round';
    ctx.lineWidth = w * 0.11;
    ctx.strokeStyle = linear(ctx, mx - w * 0.3, 0, mx + w * 0.3, 0, [
      [0, '#2b2830'],
      [0.5, '#5a5560'],
      [1, '#2b2830'],
    ]);
    ctx.beginPath();
    ctx.moveTo(mx, my - r * 0.6);
    ctx.quadraticCurveTo(mx - side * w * 0.05, h * 0.15, mx - side * w * 0.3, -h * 0.05);
    ctx.stroke();
    ctx.drawImage(sprite('earmuff', r * 2 * px), mx - r, my - r, r * 2, r * 2);
  }

  lighting(ctx, f, s);
  if (s.blue > 0.5) raindrops(ctx, f, px, 8, 20 + side);
  if (s.cold > 0.5) snow(ctx, f, px, 14, 30 + side);
  if (f.mood === 'asleep') sleepZ(ctx, f, w * 0.45, h * 0.2, w * 0.13);
}

// ================================================================= center: eyes + brows

function eyeLayout(w, h) {
  const rx = Math.min(w * 0.145, h * 0.36);
  return {
    rx,
    ry: rx * 0.42,
    cy: h * 0.6,
    eyes: [
      { cx: w * 0.27, side: -1 },
      { cx: w * 0.73, side: 1 },
    ],
  };
}

const N = 24;
const U = Array.from({ length: N + 1 }, (_, i) => -1 + (2 * i) / N);
const bump = (u, p, e) => {
  const v = u < p ? (u - p) / (1 + p) : (u - p) / (1 - p);
  return Math.max(0, 1 - v * v) ** e;
};
/** Linear lookup into a curve sampled over u = -1..1. */
const at = (arr, u) => {
  const x = clamp((u + 1) / 2, 0, 1) * N;
  const i = Math.min(N - 1, x | 0);
  return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
};

function drawEyes(ctx, f, s, px) {
  const { w, h, t } = f;
  background(ctx, f, px);
  const L = eyeLayout(w, h);
  const shiver = s.cold * Math.sin(t * 40) * w * 0.002;

  // cheeks: blush and the smile's push under the eyes
  for (const { cx, side } of L.eyes) {
    blob(ctx, px, 'rgb(225,90,90)', cx + side * L.rx * 0.5, L.cy + L.ry * 2.6, L.rx * 1.1, L.ry * 1.4, 0.22 * s.cheek);
    blob(ctx, px, 'rgb(255,225,205)', cx + side * L.rx * 0.2, L.cy + L.ry * 2.1, L.rx * 0.9, L.ry * 0.7, 0.25 * s.lower);
  }

  for (const e of L.eyes) eye(ctx, f, s, px, e.cx + shiver, L.cy, L.rx, L.ry, e.side);

  if (s.blue > 0.5) tear(ctx, f, px, L.eyes[0].cx + shiver, L.cy, L.rx, L.ry);

  lighting(ctx, f, s);
  if (s.blue > 0.5) raindrops(ctx, f, px, 10, 40);
  if (s.cold > 0.5) snow(ctx, f, px, 18, 50);
}

function eye(ctx, f, s, px, cx, cy, rx, ry, side) {
  const { gaze, t } = f;
  const ev = f.event;
  const lgx = gaze.x * side; // gaze in the eye's local frame (x points away from the nose)
  const surprise = ev?.name === 'wake' ? Math.sin(Math.PI * ev.p) : 0;
  const lidE = clamp(0.06 + f.lid * 0.94 + Math.max(0, gaze.y) * 0.22 - surprise * 0.1, -0.08, 1);
  const lowerLift = s.lower * 0.45;

  const lin = (u) => ry * (0.04 - 0.11 * u);
  const upO = U.map((u) => lin(u) - ry * bump(u, -0.12, 0.72));
  const lo = U.map((u) => lin(u) + ry * (0.8 - lowerLift) * bump(u, 0.18, 0.85));
  const closed = U.map((u, i) => lin(u) + ry * 0.62 * bump(u, 0.1, 0.85) * (1 - lowerLift * 0.5) - ry * 0.02 * (lo[i] < 0));
  const up = U.map((u, i) => Math.min(lerp(upO[i], closed[i], lidE), lo[i] - 0.3));
  const crease = U.map((u, i) => upO[i] - ry * 0.5 * bump(u, -0.05, 0.55) - ry * 0.06);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(side, 1);
  const xAt = (u0, u1) => (t) => (u0 + (u1 - u0) * t) * rx;
  const yAt = (arr, u0, u1) => (t) => at(arr, u0 + (u1 - u0) * t);

  // ---- eyeball, masked by the current lid opening
  const openH = Math.max(...lo.map((v, i) => v - up[i]));
  if (openH > 0.4) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= N; i++) ctx.lineTo(U[i] * rx, up[i]);
    for (let i = N; i >= 0; i--) ctx.lineTo(U[i] * rx, lo[i]);
    ctx.closePath();
    ctx.clip();

    const top = Math.min(...upO);
    ctx.drawImage(sprite('sclera', rx * 2 * px), -rx * 1.02, top - ry * 0.05, rx * 2.04, ry * 2.05);

    const ir = rx * 0.4;
    const ix = lgx * rx * 0.5;
    const iy = gaze.y * ry * 0.45 - ry * 0.02;
    const fx = 1 - 0.2 * Math.abs(lgx);
    const fy = 1 - 0.15 * Math.abs(gaze.y);
    // soft shadow ring of the cornea bulge
    blob(ctx, px, 'rgb(90,60,55)', ix, iy, ir * 1.25 * fx, ir * 1.25 * fy, 0.25);
    ctx.drawImage(sprite('iris', ir * 2 * px), ix - ir * fx, iy - ir * fy, ir * 2 * fx, ir * 2 * fy);
    const pr = ir * (0.3 + 0.13 * s.dilate + 0.012 * Math.sin(t * 0.9) - 0.06 * surprise);
    ctx.drawImage(sprite('pupil', pr * 2 * px), ix - pr * fx, iy - pr * fy, pr * 2 * fx, pr * 2 * fy);

    // shadow of the upper lid and lashes on the eyeball
    warp(ctx, sprite('lid_shadow', rx * 2 * px), 12, xAt(-1, 1), yAt(up, -1, 1), () => ry * 0.75, 0.15);

    // specular: a window reflection fixed to the light (upper left on screen) riding the cornea
    const hl = ir * 0.62;
    const hx = ix * 0.75 - side * ir * 0.32;
    const hy = iy * 0.75 - ir * 0.32;
    ctx.globalAlpha = 0.85;
    ctx.drawImage(sprite('highlight', hl * 2 * px), hx - hl, hy - hl, hl * 2, hl * 2);
    ctx.globalAlpha = 0.35;
    ctx.drawImage(sprite('highlight', hl * px), ix * 0.7 + side * ir * 0.45 - hl * 0.25, iy * 0.7 + ir * 0.4 - hl * 0.25, hl * 0.5, hl * 0.5);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---- upper lid: skin between the crease and the moving lash line
  warp(ctx, sprite('lid_upper', rx * 2 * px), N, xAt(-1.02, 1.02), yAt(crease, -1, 1), (tt) => Math.max(0, at(up, -1 + 2 * tt) - at(crease, -1 + 2 * tt)) + ry * 0.06, 0, 1, 0.4);

  // lash line + lashes; lashes swing from up-and-out to down as the lid closes
  ctx.strokeStyle = 'rgba(38,20,16,0.85)';
  ctx.lineWidth = ry * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 1; i < N; i++) ctx.lineTo(U[i] * rx, up[i]);
  ctx.stroke();
  const swing = 1 - 1.7 * clamp((lidE - 0.45) / 0.55, 0, 1);
  const lashes = sprite('lashes_upper', rx * 2 * px);
  warp(ctx, swing >= 0 ? lashes : flipY(lashes), 16, xAt(-0.82, 1.04), yAt(up, -0.82, 1.04), () => ry * 0.62 * Math.max(0.05, Math.abs(swing)), swing >= 0 ? 1 : 0);

  // ---- lower lid: wet waterline, a glint of tear film, sparse lashes
  if (lidE < 0.97) {
    ctx.strokeStyle = 'rgba(175,95,92,0.55)';
    ctx.lineWidth = ry * 0.09;
    ctx.beginPath();
    for (let i = 2; i < N - 1; i++) ctx.lineTo(U[i] * rx, lo[i] + ry * 0.02);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.3 * s.blue})`;
    ctx.lineWidth = ry * 0.03;
    ctx.beginPath();
    for (let i = 5; i < N - 3; i++) ctx.lineTo(U[i] * rx, lo[i] - ry * 0.03);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.75;
  warp(ctx, sprite('lashes_lower', rx * 2 * px), 12, xAt(-0.6, 0.98), yAt(lo, -0.6, 0.98), () => ry * 0.26, 0);
  ctx.globalAlpha = 1;
  // lower lid fold and smile crinkles
  if (s.lower > 0.05) {
    ctx.strokeStyle = `rgba(130,70,60,${0.12 * s.lower})`;
    ctx.lineWidth = ry * 0.09;
    ctx.beginPath();
    for (let i = 3; i < N - 2; i++) ctx.lineTo(U[i] * rx, lo[i] + ry * 0.4);
    ctx.stroke();
    ctx.strokeStyle = `rgba(130,70,60,${0.08 * s.lower})`;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(rx * 1.14, k * ry * 0.3);
      ctx.quadraticCurveTo(rx * 1.26, k * ry * 0.38, rx * 1.34, k * ry * 0.6);
      ctx.stroke();
    }
  }

  // ---- brow
  const hmm = ev?.name === 'hmm' && side > 0 ? Math.sin(Math.PI * ev.p) : 0;
  const lift = ry * (0.45 * s.lift + 0.7 * surprise + 0.7 * hmm - 0.18 * gaze.y);
  const browY = (tt) => {
    const b = bump(tt * 2 - 1, 0.25, 1);
    return -ry * 2.05 - lift - ry * 0.5 * b + ry * 0.2 * tt - ry * 0.75 * s.inner * (1 - tt) ** 2 + ry * 0.3 * s.inner * tt * tt + ry * 0.25 * (1 - tt) * clamp(-s.lift, 0, 1);
  };
  warp(ctx, sprite('brow', rx * 2.4 * px), 22, xAt(-1.12, 1.22), browY, () => ry * 0.95, 0.5);

  ctx.restore();
}

function tear(ctx, f, px, cx, cy, rx, ry) {
  const p = (f.t * 0.22) % 1;
  const x = cx + rx * 0.2;
  const y0 = cy + ry * 0.7;
  const y = y0 + p * (f.h - y0 + ry);
  const r = ry * 0.16;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = r * 0.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.quadraticCurveTo(x - rx * 0.03, (y0 + y) / 2, x, y - r);
  ctx.stroke();
  ctx.globalAlpha = 1 - p * 0.5;
  ctx.drawImage(sprite('droplet', r * 4 * px), x - r, y - r * 1.5, r * 2, r * 2.8);
  ctx.globalAlpha = 1;
}

// ================================================================= bottom: mouth

const M = 32;
const MU = Array.from({ length: M + 1 }, (_, i) => -1 + (2 * i) / M);

function drawMouth(ctx, f, s, px) {
  const { w, h, t } = f;
  background(ctx, f, px);

  let open = s.open;
  if (s.cold > 0.5) open = Math.max(open, Math.sin(t * 28) > 0 ? 0.09 : 0.02); // chattering
  if (f.mood === 'asleep') open = 0.03 + f.breathe * 0.05;
  open = Math.max(open, f.mouthOpen);
  const smile = s.smile;
  const shiver = s.cold * Math.sin(t * 40) * w * 0.003;

  const cx = w / 2 + shiver;
  const cy = h * 0.46;
  const hw = w * 0.21 * (1 + 0.1 * Math.max(0, smile) - 0.3 * open);
  const gap = open * h * 0.48;
  const cornerY = cy - smile * h * (smile > 0 ? 0.075 : 0.1) + gap * 0.15;
  const sTop = cy - gap * 0.3 + Math.max(0, smile) * h * 0.012;
  const sBot = sTop + gap;
  const uh = h * 0.095 * (1 - 0.25 * Math.max(0, smile) - 0.15 * open);
  const lh = h * 0.13 * (1 - 0.15 * open + 0.1 * Math.max(0, -smile));

  const inTop = MU.map((u) => cornerY + (sTop - cornerY) * (1 - Math.abs(u) ** 2.2));
  const inBot = MU.map((u) => cornerY + (sBot - cornerY) * (1 - Math.abs(u) ** (1.7 + open)));
  const cupid = (u) => (1 - 0.2 * Math.exp(-((u / 0.09) ** 2)) + 0.07 * Math.exp(-(((Math.abs(u) - 0.2) / 0.1) ** 2))) * (1 - Math.abs(u) ** 2.4) ** 0.6;
  const outTop = MU.map((u, i) => inTop[i] - uh * cupid(u));
  const outBot = MU.map((u, i) => inBot[i] + lh * (1 - Math.abs(u) ** 2.2) ** 0.7);
  const X = (u) => cx + u * hw;
  const atM = (arr, u) => {
    const x = clamp((u + 1) / 2, 0, 1) * M;
    const i = Math.min(M - 1, x | 0);
    return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
  };
  const xs = (u0, u1) => (tt) => X(u0 + (u1 - u0) * tt);
  const ys = (arr, u0, u1) => (tt) => atM(arr, u0 + (u1 - u0) * tt);
  const poly = (a, b) => {
    ctx.beginPath();
    for (let i = 0; i <= M; i++) ctx.lineTo(X(MU[i]), a[i]);
    for (let i = M; i >= 0; i--) ctx.lineTo(X(MU[i]), b[i]);
    ctx.closePath();
  };

  // soft shading around the lips: under-lip shadow, philtrum, smile folds
  blob(ctx, px, 'rgb(95,45,35)', cx, atM(outBot, 0) + h * 0.05, hw * 0.7, h * 0.09, 0.45);
  blob(ctx, px, 'rgb(110,55,45)', cx, atM(outTop, 0) - h * 0.02, hw * 0.25, h * 0.06, 0.3);
  for (const sd of [-1, 1]) {
    blob(ctx, px, 'rgb(90,40,35)', cx + sd * hw * 1.04, cornerY, h * 0.05, h * 0.06, 0.4);
    blob(ctx, px, 'rgb(225,90,90)', cx + sd * w * 0.4, h * 0.45, w * 0.13, h * 0.35, 0.25 * s.cheek);
    // smile folds: soft shadow arcs with a lit cheek bulge beside them
    const fold = clamp((smile - 0.4) / 0.6, 0, 1);
    for (let i = 0; fold > 0 && i < 6; i++) {
      const p = i / 5;
      const fx = cx + sd * hw * (1.12 + 0.22 * Math.sin(Math.PI * (0.25 + p * 0.6)));
      const fy = cornerY - h * 0.35 + p * h * 0.6;
      blob(ctx, px, 'rgb(120,60,50)', fx, fy, h * 0.05, h * 0.09, 0.1 * fold);
      blob(ctx, px, 'rgb(255,225,205)', fx + sd * h * 0.09, fy, h * 0.07, h * 0.1, 0.1 * fold);
    }
  }

  // ---- inside the mouth
  if (gap > 0.6) {
    ctx.save();
    poly(inTop, inBot);
    ctx.clip();
    const yTop = Math.min(...inTop);
    ctx.drawImage(sprite('mouth_cavity', hw * 2 * px), cx - hw, yTop, hw * 2, sBot - yTop + 1);
    const tw = w * 0.19;
    if (gap > h * 0.05) {
      const tgw = hw * 1.25;
      const tgh = gap * 0.75;
      ctx.drawImage(sprite('tongue', tgw * px), cx - tgw / 2, sBot - gap * 0.38, tgw, tgh);
    }
    // lower teeth ride on the jaw, upper teeth are fixed to the skull
    const lowT = sprite('teeth_lower', tw * 2 * px);
    warp(ctx, lowT, 10, (tt) => cx - tw * 0.9 + tw * 1.8 * tt, (tt) => sBot - h * 0.035 + h * 0.03 * (2 * tt - 1) ** 2, () => h * 0.085, 0);
    const upT = sprite('teeth_upper', tw * 2 * px);
    warp(ctx, upT, 12, (tt) => cx - tw + tw * 2 * tt, (tt) => sTop - h * 0.035 - h * 0.02 * (2 * tt - 1) ** 2, () => h * 0.12, 0);
    // the upper lip shades the teeth
    warp(ctx, sprite('lid_shadow', hw * 2 * px), 12, xs(-1, 1), ys(inTop, -1, 1), () => Math.min(gap * 0.6, h * 0.06), 0.1);
    ctx.restore();
  }

  // ---- lips, each sprite bent between its outer and inner edge
  const cold = step(0.25 * s.cold) > 0 ? `rgba(95,100,165,${step(0.25 * s.cold)})` : null;
  let upper = sprite('lip_upper', hw * 2 * px);
  let lower = sprite('lip_lower', hw * 2 * px);
  if (cold) {
    upper = tinted(upper, cold);
    lower = tinted(lower, cold);
  }
  ctx.save();
  poly(outTop, inTop);
  ctx.clip();
  warp(ctx, upper, M, xs(-1, 1), ys(outTop, -1, 1), (tt) => atM(inTop, -1 + 2 * tt) - atM(outTop, -1 + 2 * tt) + 1, 0, 1, 0.5);
  ctx.restore();
  ctx.save();
  poly(inBot, outBot);
  ctx.clip();
  warp(ctx, lower, M, xs(-1, 1), ys(inBot, -1, 1), (tt) => atM(outBot, -1 + 2 * tt) - atM(inBot, -1 + 2 * tt) + 1, 0, 1, 0.5);
  ctx.restore();

  // where the lips meet
  ctx.strokeStyle = `rgba(55,18,24,${gap > 1 ? 0.5 : 0.85})`;
  ctx.lineWidth = Math.max(1, h * 0.012);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 1; i < M; i++) ctx.lineTo(X(MU[i]), inTop[i]);
  ctx.stroke();

  // breath in the cold
  if (s.cold > 0.5) {
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.3 + i / 3) % 1;
      const r = h * (0.08 + p * 0.3);
      blob(ctx, px, 'rgb(240,246,255)', cx + w * (0.05 + p * 0.25) * (i % 2 ? 1 : -0.6), sBot - p * h * 0.4, r * 1.4, r, 0.28 * Math.sin(Math.PI * p));
    }
  }

  lighting(ctx, f, s);
  if (s.blue > 0.5) raindrops(ctx, f, px, 10, 60);
  if (s.cold > 0.5) snow(ctx, f, px, 18, 70);
  if (f.mood === 'asleep') sleepZ(ctx, f, cx + hw + w * 0.05, cornerY - h * 0.08, h * 0.12);
}

// ================================================================= theme

export default {
  id: 'realistic',
  name: 'Realistic',
  draw(ctx, f) {
    ctx.save();
    const px = ctx.getTransform().a || 1;
    const s = moodState(ctx, f);
    if (f.part === 'top') drawTop(ctx, f, s, px);
    else if (f.part === 'left') drawEar(ctx, f, s, px, -1);
    else if (f.part === 'right') drawEar(ctx, f, s, px, 1);
    else if (f.part === 'center') drawEyes(ctx, f, s, px);
    else if (f.part === 'bottom') drawMouth(ctx, f, s, px);
    else background(ctx, f, px);
    ctx.restore();
  },
};
