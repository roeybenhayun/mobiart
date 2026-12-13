// Realistic style kit: physical, tactile dashboards to match the photo-like Realistic face.
// A dark walnut wall under a warm spotlight; keyed display fields are split-flap cards that flip
// over when their value changes (tracked per field with opts.key); the world odometer is a row
// of mechanical counter drums; other labels are brass/ivory lettering inlaid in the wood; body
// text is an elegant serif. Cards, drums, lettering, icons and the wood are rendered once into
// offscreen canvases per size and colour, so a frame is mostly drawImage calls.

import { makeKit } from './base.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const SERIF = "'Noto Serif', 'Droid Serif', 'Liberation Serif', 'Times New Roman', serif";
const CAP = 0.714; // Noto Serif cap height / em
const IVORY = '#f1e8d6';
const INK = '#1d1915';

const base = makeKit({
  colors: {
    bg: '#22160e', fg: IVORY, dim: '#a08c72', accent: '#e0a464', accent2: '#8fbad8',
    warm: '#f2c46d', cold: '#aad4f0', cloud: '#ece9e3', night: '#26303f',
    moon: '#efe8d6', moonShade: 'rgba(20,16,12,0.6)',
  },
  fontFamily: SERIF,
});
const colors = base.colors;
const col = (c) => (c && colors[c]) || c || colors.fg;

// ================================================================= colour + canvas helpers

function rgb(c) {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return [200, 200, 200];
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function mix(c, d, t, a = 1) {
  const A = rgb(c);
  const B = rgb(d);
  const r = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgba(${r[0]},${r[1]},${r[2]},${a})`;
}
const rgba = (c, a) => mix(c, c, 0, a);
const mixHex = (c, d, t) => `#${rgb(c).map((v, i) => Math.round(v + (rgb(d)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;

const dprNow = () => Math.min(3, window.devicePixelRatio || 1);
const sprites = new Map();
function cached(key, make) {
  let c = sprites.get(key);
  if (!c) {
    if (sprites.size > 700) sprites.clear();
    c = make();
    sprites.set(key, c);
  }
  return c;
}
/** An offscreen canvas of w×h css px at device resolution; draw(g) runs in css px. */
function paint(w, h, draw) {
  const px = dprNow();
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * px));
  c.height = Math.max(1, Math.ceil(h * px));
  const g = c.getContext('2d');
  g.scale(px, px);
  draw(g, w, h);
  return { c, w, h, px };
}
const blit = (ctx, s, x, y, w = s.w, h = s.h) => ctx.drawImage(s.c, x, y, w, h);
const qz = (v) => Math.max(1, Math.round(v * 2) / 2);

// ================================================================= metrics

const fontPx = (size, weight = 700) => `${weight} ${size / CAP}px ${SERIF}`;
const advCache = new Map();
let mctx = null;
function glyphW(ch) {
  let w = advCache.get(ch);
  if (w == null) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = fontPx(100);
    w = mctx.measureText(ch).width;
    advCache.set(ch, w);
  }
  return w;
}
/** Advance of one display char at cap height 100 (digits all share the width of '0'). */
function adv(ch) {
  if (ch === ' ') return 45;
  if (ch === ':') return 42;
  if (ch >= '0' && ch <= '9') return glyphW('0') + 22;
  return Math.max(glyphW(ch), 40) + 20;
}

// ================================================================= split-flap cards

const CARD_H = 1.62; // card height / cap height
const FLIP_S = 0.27;

function cardSprite(ch, size, color) {
  const q = qz(size);
  return cached(`card|${ch}|${q}|${color}|${dprNow()}`, () => {
    const w = (adv(ch) * q) / 100 - q * 0.07;
    const h = q * CARD_H;
    return paint(w, h, (g) => {
      const r = q * 0.11;
      g.beginPath();
      g.roundRect(0, 0, w, h, r);
      const body = g.createLinearGradient(0, 0, 0, h);
      body.addColorStop(0, '#3a352f');
      body.addColorStop(0.49, '#2a2622');
      body.addColorStop(0.51, '#211e1a');
      body.addColorStop(1, '#141210');
      g.fillStyle = body;
      g.fill();
      g.save();
      g.clip();
      // glyph, with a faint print shadow
      g.font = fontPx(q);
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillText(ch, w / 2, h / 2 + q / 2 + q * 0.03);
      const ink = g.createLinearGradient(0, h / 2 - q / 2, 0, h / 2 + q / 2);
      ink.addColorStop(0, mix(color, '#ffffff', 0.25));
      ink.addColorStop(1, mix(color, '#000000', 0.12));
      g.fillStyle = ink;
      g.fillText(ch, w / 2, h / 2 + q / 2);
      // top-half gloss and bottom-half shade
      const gl = g.createLinearGradient(0, 0, 0, h / 2);
      gl.addColorStop(0, 'rgba(255,240,220,0.13)');
      gl.addColorStop(1, 'rgba(255,240,220,0.02)');
      g.fillStyle = gl;
      g.fillRect(0, 0, w, h / 2);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(0, h / 2, w, h / 2);
      // hinge gap
      const hl = Math.max(1, q * 0.035);
      g.fillStyle = 'rgba(0,0,0,0.9)';
      g.fillRect(0, h / 2 - hl / 2, w, hl);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(0, h / 2 + hl / 2, w, Math.max(0.5, hl * 0.4));
      g.restore();
      // edge light and hinge pins
      g.beginPath();
      g.roundRect(0.5, 0.5, w - 1, h - 1, r);
      g.strokeStyle = 'rgba(255,235,210,0.08)';
      g.lineWidth = 1;
      g.stroke();
      const pin = g.createLinearGradient(0, h / 2 - q * 0.09, 0, h / 2 + q * 0.09);
      pin.addColorStop(0, '#a49a8c');
      pin.addColorStop(0.5, '#5d564e');
      pin.addColorStop(1, '#2f2b27');
      g.fillStyle = pin;
      for (const x of [0, w - q * 0.05]) g.fillRect(x, h / 2 - q * 0.09, q * 0.05, q * 0.18);
    });
  });
}

/** Soft shadow cast by a card (or drum strip) on the wood. */
function shadowSprite(w, h) {
  const W = qz(w);
  const H = qz(h);
  return cached(`shadow|${W}|${H}|${dprNow()}`, () => {
    const pad = Math.max(4, H * 0.12);
    const s = paint(W + pad * 2, H + pad * 2, (g) => {
      g.shadowColor = 'rgba(0,0,0,0.75)';
      g.shadowBlur = pad * 0.8 * dprNow();
      g.shadowOffsetY = 0;
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.beginPath();
      g.roundRect(pad, pad, W, H, H * 0.07);
      g.fill();
    });
    s.pad = pad;
    return s;
  });
}

/** Card silhouette in black, for darkening a flap as it turns away from the light. */
function shadeSprite(w, h, size) {
  const q = qz(size);
  return cached(`shade|${qz(w)}|${qz(h)}|${q}|${dprNow()}`, () =>
    paint(w, h, (g) => {
      g.beginPath();
      g.roundRect(0, 0, w, h, q * 0.11);
      g.fillStyle = '#000';
      g.fill();
    }));
}

const flaps = new Map(); // `${part}|${key}` -> { str, from: [], t0: [] }

function flapState(f, key, str) {
  const id = `${f.part}|${key}`;
  let s = flaps.get(id);
  if (!s) {
    s = { str, from: [], t0: [] };
    flaps.set(id, s);
    return s;
  }
  if (s.str !== str) {
    const a = [...s.str];
    const b = [...str];
    if (a.length === b.length) {
      b.forEach((ch, i) => {
        if (ch !== a[i]) {
          s.from[i] = a[i];
          s.t0[i] = f.t;
        }
      });
    } else {
      s.from = [];
      s.t0 = [];
    }
    s.str = str;
  }
  return s;
}

/** Draw a half of a sprite (0 top, 1 bottom) into dest rect. */
function half(ctx, s, which, x, y, w, h) {
  const sh = s.c.height / 2;
  if (h < 0.3) return;
  ctx.drawImage(s.c, 0, which * sh, s.c.width, sh, x, y, w, h);
}

function drawCard(ctx, f, ch, from, t0, cx, cy, size, color) {
  const card = cardSprite(ch, size, color);
  const k = size / qz(size);
  const w = card.w * k;
  const h = card.h * k;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const sh = shadowSprite(w, h);
  ctx.save();
  ctx.globalAlpha *= 0.9;
  ctx.drawImage(sh.c, x - sh.pad, y - sh.pad + size * 0.08, sh.w, sh.h);
  ctx.restore();
  const p = from != null && t0 != null ? (f.t - t0) / FLIP_S : 1;
  if (p >= 1 || p < 0) {
    ctx.drawImage(card.c, x, y, w, h);
    return;
  }
  const old = cardSprite(from, size, color);
  const shade = shadeSprite(card.w, card.h, size);
  const hh = h / 2;
  half(ctx, card, 0, x, y, w, hh);
  half(ctx, old, 1, x, y + hh, w, hh);
  const a0 = ctx.globalAlpha;
  if (p < 0.5) {
    // the old top flap falls towards the viewer, shading the lower card as it comes
    const c = Math.cos(p * Math.PI);
    ctx.globalAlpha = a0 * 0.35 * (1 - c);
    half(ctx, shade, 1, x, y + hh, w, hh);
    ctx.globalAlpha = a0;
    half(ctx, old, 0, x, y + hh - hh * c, w, hh * c);
    ctx.globalAlpha = a0 * 0.55 * (1 - c);
    half(ctx, shade, 0, x, y + hh - hh * c, w, hh * c);
  } else {
    // the new bottom flap swings down into place
    const c = -Math.cos(p * Math.PI);
    ctx.globalAlpha = a0;
    half(ctx, card, 1, x, y + hh, w, hh * c);
    ctx.globalAlpha = a0 * 0.45 * (1 - c);
    half(ctx, shade, 1, x, y + hh, w, hh * c);
  }
  ctx.globalAlpha = a0;
}

/** Brass rivet (flip-clock colon dots). */
function rivetSprite(r) {
  const q = qz(r);
  return cached(`rivet|${q}|${dprNow()}`, () =>
    paint(q * 3, q * 3, (g) => {
      const c = q * 1.5;
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.beginPath();
      g.arc(c, c + q * 0.35, q * 1.05, 0, TAU);
      g.fill();
      const gr = g.createRadialGradient(c - q * 0.35, c - q * 0.4, q * 0.1, c, c, q);
      gr.addColorStop(0, '#fff3c8');
      gr.addColorStop(0.35, '#d9a95a');
      gr.addColorStop(1, '#6b4a1e');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(c, c, q, 0, TAU);
      g.fill();
    }));
}

// ================================================================= counter drums

const DRUM_H = 1.7; // matches the world odometer cell (size * 1.7)

function drumSprite(ch, w, size, color, light) {
  const q = qz(size);
  return cached(`drum|${ch}|${qz(w)}|${q}|${color}|${light ? 1 : 0}|${dprNow()}`, () => {
    const h = q * DRUM_H;
    const W = (w * q) / size;
    return paint(W, h, (g) => {
      g.fillStyle = light ? '#e8dfcb' : '#201c18';
      g.fillRect(0, 0, W, h);
      // a little paper/paint texture
      for (let i = 0; i < 40; i++) {
        g.fillStyle = light ? `rgba(120,95,60,${0.03 + 0.04 * hash(i)})` : `rgba(255,240,220,${0.015 + 0.02 * hash(i)})`;
        g.fillRect(hash(i + 1) * W, hash(i + 2) * h, 1 + hash(i + 3) * 2, 1);
      }
      if (ch !== ' ') {
        g.font = fontPx(q);
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.fillStyle = light ? (color === colors.dim ? '#9b917f' : INK) : color;
        g.fillText(ch, W / 2, h / 2 + q / 2);
      }
      // wheel rims: metal edges separating neighbouring drums
      const e = W * 0.07;
      for (const [x0, x1] of [[0, e], [W, W - e]]) {
        const gr = g.createLinearGradient(x0, 0, x1, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0.85)');
        gr.addColorStop(0.35, 'rgba(120,108,92,0.55)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(Math.min(x0, x1), 0, e, h);
      }
    });
  });
}

/** Cylinder shading for a drum window: dark where the drum turns away, a soft specular band. */
function drumShade(w, size) {
  const q = qz(size);
  return cached(`dshade|${qz(w)}|${q}|${dprNow()}`, () => {
    const h = q * DRUM_H;
    const W = (w * q) / size;
    return paint(W, h, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(0,0,0,0.92)');
      gr.addColorStop(0.12, 'rgba(0,0,0,0.55)');
      gr.addColorStop(0.3, 'rgba(0,0,0,0.12)');
      gr.addColorStop(0.4, 'rgba(255,245,225,0.07)');
      gr.addColorStop(0.47, 'rgba(255,245,225,0.0)');
      gr.addColorStop(0.7, 'rgba(0,0,0,0.12)');
      gr.addColorStop(0.88, 'rgba(0,0,0,0.6)');
      gr.addColorStop(1, 'rgba(0,0,0,0.95)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, h);
    });
  });
}

let lastDrum = null; // the keyed odometer digit drawn last, so its rolling companion matches it

function drawDrum(ctx, f, ch, cx, y, w, size, color, light, center) {
  const h = size * DRUM_H;
  const d = drumSprite(ch, w, size, color, light);
  ctx.drawImage(d.c, cx - w / 2, y - h / 2, w, h);
  // shading is fixed to the window, so clip it to this strip of the drum
  const sh = drumShade(w, size);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - w / 2, y - h / 2, w, h);
  ctx.clip();
  ctx.drawImage(sh.c, cx - w / 2, center - h / 2, w, h);
  ctx.restore();
}

// ================================================================= inlaid lettering

/** A display string as brass/ivory lettering set into the wood (cached per string). */
function letterSprite(str, size, color) {
  const q = qz(size);
  return cached(`let|${str}|${q}|${color}|${dprNow()}`, () => {
    let u = 0;
    for (const ch of str) u += adv(ch);
    const w = (u * q) / 100;
    const pad = q * 0.4;
    const s = paint(w + pad * 2, q * 2, (g) => {
      g.font = fontPx(q);
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      const by = q + q / 2;
      const face = g.createLinearGradient(0, q / 2, 0, by);
      face.addColorStop(0, mix(color, '#fff6e6', 0.45));
      face.addColorStop(0.55, color);
      face.addColorStop(1, mix(color, '#000000', 0.25));
      const passes = [
        ['rgba(0,0,0,0.6)', 0, q * 0.06],
        ['rgba(0,0,0,0.3)', q * 0.02, q * 0.1],
        ['rgba(255,230,200,0.18)', 0, -q * 0.025],
        [face, 0, 0],
      ];
      for (const [style, dx, dy] of passes) {
        g.fillStyle = style;
        let x = pad;
        for (const ch of str) {
          const a = (adv(ch) * q) / 100;
          if (ch !== ' ') g.fillText(ch, x + a / 2 + dx, by + dy);
          x += a;
        }
      }
    });
    s.pad = pad;
    return s;
  });
}

// ================================================================= body text

const bodyFont = (size) => `400 ${size / CAP}px ${SERIF}`;

function bodySprite(ctx, str, size, color) {
  const q = qz(size);
  return cached(`body|${str}|${q}|${color}|${dprNow()}`, () => {
    ctx.save();
    ctx.font = bodyFont(q);
    const w = ctx.measureText(str).width;
    ctx.restore();
    if (w * dprNow() > 8000) return null;
    const s = paint(w + q, q * 2.6, (g) => drawBody(g, str, q / 2, q * 1.3, q, color));
    s.pad = q / 2;
    return s;
  });
}
function drawBody(g, str, x, y, size, color) {
  g.font = bodyFont(size);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillText(str, x, y + Math.max(1, size * 0.06));
  g.fillStyle = color;
  g.fillText(str, x, y);
}

// ================================================================= icons

function sphere(ctx, x, y, r, hi, mid, lo) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.05);
  g.addColorStop(0, hi);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, lo);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** Soft radial blob sprite (glows, smoke, dust), tinted. */
function blobSprite(color, soft = 0) {
  return cached(`blob|${color}|${soft}|${dprNow()}`, () =>
    paint(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      if (soft) {
        gr.addColorStop(0, rgba(color, 0.9));
        gr.addColorStop(0.5, rgba(color, 0.35));
        gr.addColorStop(1, rgba(color, 0));
      } else {
        gr.addColorStop(0, rgba(color, 1));
        gr.addColorStop(0.2, rgba(color, 0.6));
        gr.addColorStop(0.5, rgba(color, 0.14));
        gr.addColorStop(1, rgba(color, 0));
      }
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    }));
}
function blob(ctx, color, x, y, r, a = 1, soft = 0) {
  if (a <= 0.01) return;
  const s = blobSprite(color, soft);
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * Math.min(1, a);
  ctx.drawImage(s.c, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = a0;
}
/** Contact shadow under an object. */
function groundShadow(ctx, x, y, rx, ry, a = 0.5) {
  const s = blobSprite('#000000', 1);
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * a;
  ctx.drawImage(s.c, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = a0;
}

const PUFFS = [[-0.24, 0.06, 0.17], [-0.04, -0.09, 0.24], [0.2, 0.0, 0.19], [0.06, 0.07, 0.2], [-0.15, 0.1, 0.15]];

/** Puffy shaded cloud sprite of nominal size s (cloud spans ~0.85 s). */
function cloudSprite(s, dark) {
  const q = Math.max(8, Math.round(s / 4) * 4);
  return cached(`cloud|${q}|${dark ? 1 : 0}|${dprNow()}`, () =>
    paint(q * 1.2, q * 0.9, (g) => {
      const cx = q * 0.6;
      const cy = q * 0.42;
      const shape = () => {
        g.beginPath();
        for (const [x, y, r] of PUFFS) {
          g.moveTo(cx + x * q + r * q, cy + y * q);
          g.arc(cx + x * q, cy + y * q, r * q, 0, TAU);
        }
        g.roundRect(cx - q * 0.38, cy + q * 0.02, q * 0.76, q * 0.2, q * 0.1);
      };
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.5)';
      g.shadowBlur = q * 0.08 * dprNow();
      g.shadowOffsetY = q * 0.05 * dprNow();
      shape();
      const body = g.createLinearGradient(0, cy - q * 0.33, 0, cy + q * 0.22);
      body.addColorStop(0, dark ? '#a9afba' : '#ffffff');
      body.addColorStop(0.55, dark ? '#6e7482' : '#e4e6ea');
      body.addColorStop(1, dark ? '#3a3e48' : '#9aa2ae');
      g.fillStyle = body;
      g.fill();
      g.restore();
      // light on top of each puff
      g.save();
      shape();
      g.clip();
      for (const [x, y, r] of PUFFS) {
        const gr = g.createRadialGradient(cx + (x - r * 0.3) * q, cy + (y - r * 0.45) * q, 0, cx + x * q, cy + y * q, r * q * 1.1);
        gr.addColorStop(0, dark ? 'rgba(220,225,235,0.35)' : 'rgba(255,255,255,0.9)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, q * 1.2, q * 0.9);
        const sh = g.createRadialGradient(cx + x * q, cy + (y + r * 0.9) * q, 0, cx + x * q, cy + (y + r * 0.9) * q, r * q);
        sh.addColorStop(0, 'rgba(60,70,90,0.18)');
        sh.addColorStop(1, 'rgba(60,70,90,0)');
        g.fillStyle = sh;
        g.fillRect(0, 0, q * 1.2, q * 0.9);
      }
      g.restore();
    }));
}
function cloud(ctx, cx, cy, s, dark = false, a = 1) {
  const sp = cloudSprite(s, dark);
  const k = s / Math.max(8, Math.round(s / 4) * 4);
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * a;
  ctx.drawImage(sp.c, cx - sp.w * 0.5 * k, cy - sp.h * (0.42 / 0.9) * k, sp.w * k, sp.h * k);
  ctx.globalAlpha = a0;
}

function sunSprite(r) {
  const q = Math.max(4, Math.round(r));
  return cached(`sun|${q}|${dprNow()}`, () =>
    paint(q * 2, q * 2, (g) => {
      const gr = g.createRadialGradient(q * 0.8, q * 0.75, 0, q, q, q);
      gr.addColorStop(0, '#fffdf0');
      gr.addColorStop(0.35, '#fff0b0');
      gr.addColorStop(0.8, '#ffc24a');
      gr.addColorStop(1, '#f39a2a');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(q, q, q, 0, TAU);
      g.fill();
      // granulation
      for (let i = 0; i < 60; i++) {
        const a = hash(i) * TAU;
        const d = Math.sqrt(hash(i + 9)) * q * 0.9;
        g.fillStyle = `rgba(255,${200 + 50 * hash(i + 4)},120,0.18)`;
        g.beginPath();
        g.arc(q + Math.cos(a) * d, q + Math.sin(a) * d, q * (0.04 + 0.05 * hash(i + 2)), 0, TAU);
        g.fill();
      }
    }));
}
function sun(ctx, f, cx, cy, s) {
  const pulse = 1 + 0.06 * Math.sin(f.t * 1.6);
  blob(ctx, '#ffb347', cx, cy, s * 0.55 * pulse, 0.55);
  blob(ctx, '#fff1b8', cx, cy, s * 0.34, 0.5);
  const sp = sunSprite(s * 0.21);
  const r = s * 0.21;
  ctx.drawImage(sp.c, cx - r, cy - r, r * 2, r * 2);
}

function moonSprite(r, phase) {
  const q = Math.max(4, Math.round(r));
  const ph = Math.round(phase * 48) / 48;
  return cached(`moon|${q}|${ph}|${dprNow()}`, () =>
    paint(q * 2 + 4, q * 2 + 4, (g) => {
      const c = q + 2;
      const gr = g.createRadialGradient(c - q * 0.3, c - q * 0.35, 0, c, c, q);
      gr.addColorStop(0, '#fbf6e8');
      gr.addColorStop(0.7, '#ddd5c2');
      gr.addColorStop(1, '#a9a191');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(c, c, q, 0, TAU);
      g.fill();
      g.save();
      g.clip();
      // maria and craters
      const maria = [[-0.3, -0.25, 0.32], [0.15, -0.3, 0.22], [0.25, 0.15, 0.28], [-0.2, 0.3, 0.18]];
      for (const [x, y, rr] of maria) {
        const m = g.createRadialGradient(c + x * q, c + y * q, 0, c + x * q, c + y * q, rr * q);
        m.addColorStop(0, 'rgba(120,112,100,0.45)');
        m.addColorStop(1, 'rgba(120,112,100,0)');
        g.fillStyle = m;
        g.fillRect(0, 0, c * 2, c * 2);
      }
      for (let i = 0; i < 9; i++) {
        const x = c + (hash(i + 30) - 0.5) * q * 1.5;
        const y = c + (hash(i + 40) - 0.5) * q * 1.5;
        const rr = q * (0.04 + 0.06 * hash(i + 50));
        g.fillStyle = 'rgba(90,84,76,0.35)';
        g.beginPath();
        g.arc(x, y, rr, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.beginPath();
        g.arc(x + rr * 0.25, y + rr * 0.25, rr * 0.7, 0, TAU);
        g.fill();
      }
      // night side: everything that is not the lit shape, with a soft terminator
      const k = Math.cos(ph * TAU);
      const waning = ph > 0.5;
      const tmp = document.createElement('canvas');
      tmp.width = g.canvas.width;
      tmp.height = g.canvas.height;
      const t = tmp.getContext('2d');
      t.setTransform(g.getTransform());
      t.fillStyle = 'rgba(16,16,26,0.8)';
      t.beginPath();
      t.arc(c, c, q + 1, 0, TAU);
      t.fill();
      t.globalCompositeOperation = 'destination-out';
      t.translate(c, c);
      if (waning) t.scale(-1, 1);
      t.filter = `blur(${Math.max(0.6, q * 0.04)}px)`;
      t.beginPath();
      t.arc(0, 0, q, -Math.PI / 2, Math.PI / 2, false);
      t.ellipse(0, 0, Math.max(0.01, Math.abs(k) * q), q, 0, Math.PI / 2, -Math.PI / 2, k > 0);
      t.fill();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(tmp, 0, 0);
      g.restore();
    }));
}
function moon(ctx, cx, cy, r, phase) {
  const lit = 0.5 - 0.5 * Math.cos(phase * TAU);
  blob(ctx, '#fff4d8', cx, cy, r * 2.1, 0.12 + 0.2 * lit);
  const sp = moonSprite(r, phase);
  const k = r / Math.max(4, Math.round(r));
  ctx.drawImage(sp.c, cx - sp.w / 2 * k, cy - sp.h / 2 * k, sp.w * k, sp.h * k);
}

function starSprite() {
  return cached(`star|${dprNow()}`, () =>
    paint(32, 32, (g) => {
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,250,235,1)');
      gr.addColorStop(0.15, 'rgba(255,240,210,0.7)');
      gr.addColorStop(1, 'rgba(255,240,210,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 32, 32);
      g.fillStyle = 'rgba(255,250,235,0.6)';
      g.fillRect(15.5, 2, 1, 28);
      g.fillRect(2, 15.5, 28, 1);
    }));
}
function star(ctx, x, y, r, a) {
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * a;
  ctx.drawImage(starSprite().c, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = a0;
}

function dropSprite() {
  return cached(`drop|${dprNow()}`, () =>
    paint(12, 20, (g) => {
      g.beginPath();
      g.moveTo(6, 1);
      g.bezierCurveTo(7, 6, 11, 10, 11, 14);
      g.arc(6, 14, 5, 0, Math.PI);
      g.bezierCurveTo(1, 10, 5, 6, 6, 1);
      const gr = g.createLinearGradient(1, 0, 11, 0);
      gr.addColorStop(0, 'rgba(200,230,255,0.95)');
      gr.addColorStop(0.5, 'rgba(110,160,215,0.9)');
      gr.addColorStop(1, 'rgba(50,90,150,0.9)');
      g.fillStyle = gr;
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath();
      g.ellipse(4.3, 13, 1.1, 2.2, 0.3, 0, TAU);
      g.fill();
    }));
}

function flakeSprite() {
  return cached(`flake|${dprNow()}`, () =>
    paint(24, 24, (g) => {
      const gr = g.createRadialGradient(12, 12, 0, 12, 12, 12);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(240,246,255,0.8)');
      gr.addColorStop(1, 'rgba(220,235,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 24, 24);
    }));
}

function boltPath(ctx, cx, cy, h) {
  ctx.beginPath();
  ctx.moveTo(cx + h * 0.1, cy - h * 0.5);
  ctx.lineTo(cx - h * 0.2, cy + h * 0.06);
  ctx.lineTo(cx - h * 0.01, cy + h * 0.06);
  ctx.lineTo(cx - h * 0.12, cy + h * 0.5);
  ctx.lineTo(cx + h * 0.22, cy - h * 0.08);
  ctx.lineTo(cx + h * 0.03, cy - h * 0.08);
  ctx.closePath();
}
function bolt(ctx, cx, cy, h, a = 1) {
  if (a <= 0.02) return;
  const a0 = ctx.globalAlpha;
  blob(ctx, '#ffe9a0', cx, cy, h * 0.6, 0.5 * a);
  ctx.globalAlpha = a0 * a;
  boltPath(ctx, cx, cy, h);
  const gr = ctx.createLinearGradient(cx - h * 0.2, 0, cx + h * 0.2, 0);
  gr.addColorStop(0, '#fffbe8');
  gr.addColorStop(0.6, '#ffd84a');
  gr.addColorStop(1, '#e09a1a');
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.globalAlpha = a0;
}

/** A small shaded figurine: sphere head, rounded torso. */
function figure(ctx, x, y, h, hi, mid, lo) {
  const tr = ctx.createLinearGradient(x - h * 0.3, y - h * 0.42, x + h * 0.3, y);
  tr.addColorStop(0, hi);
  tr.addColorStop(0.45, mid);
  tr.addColorStop(1, lo);
  ctx.fillStyle = tr;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.3, y);
  ctx.lineTo(x - h * 0.3, y - h * 0.16);
  ctx.quadraticCurveTo(x - h * 0.3, y - h * 0.44, x, y - h * 0.44);
  ctx.quadraticCurveTo(x + h * 0.3, y - h * 0.44, x + h * 0.3, y - h * 0.16);
  ctx.lineTo(x + h * 0.3, y);
  ctx.closePath();
  ctx.fill();
  sphere(ctx, x, y - h * 0.66, h * 0.18, hi, mid, lo);
}

function puff(ctx, x, y, r, a) {
  blob(ctx, '#8d8f94', x, y, r, a, 1);
  blob(ctx, '#d9dadd', x - r * 0.2, y - r * 0.25, r * 0.6, a * 0.5, 1);
}

function horizon(ctx, f, cx, cy, s, dir) {
  const hy = cy + s * 0.12;
  const lift = Math.sin(f.t * 0.8) * s * 0.03 * dir;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - s * 0.5, cy - s * 0.5, s, hy - (cy - s * 0.5));
  ctx.clip();
  blob(ctx, dir > 0 ? '#ffb070' : '#ff7a50', cx, hy, s * 0.5, 0.55, 1);
  sun(ctx, f, cx, hy + s * 0.05 - lift, s * 0.85);
  ctx.restore();
  const ln = ctx.createLinearGradient(cx - s * 0.45, 0, cx + s * 0.45, 0);
  ln.addColorStop(0, 'rgba(225,190,130,0)');
  ln.addColorStop(0.5, 'rgba(240,210,150,0.95)');
  ln.addColorStop(1, 'rgba(225,190,130,0)');
  ctx.fillStyle = ln;
  ctx.fillRect(cx - s * 0.45, hy - 1, s * 0.9, Math.max(1.5, s * 0.025));
  // small brass arrow
  const ay = cy + s * 0.32;
  ctx.fillStyle = '#d9a95a';
  ctx.beginPath();
  ctx.moveTo(cx, ay - dir * s * 0.1);
  ctx.lineTo(cx + s * 0.08, ay + dir * s * 0.01);
  ctx.lineTo(cx + s * 0.025, ay + dir * s * 0.01);
  ctx.lineTo(cx + s * 0.025, ay + dir * s * 0.09);
  ctx.lineTo(cx - s * 0.025, ay + dir * s * 0.09);
  ctx.lineTo(cx - s * 0.025, ay + dir * s * 0.01);
  ctx.lineTo(cx - s * 0.08, ay + dir * s * 0.01);
  ctx.closePath();
  ctx.fill();
}

function leafSprite() {
  return cached(`leaf|${dprNow()}`, () =>
    paint(32, 20, (g) => {
      g.beginPath();
      g.moveTo(2, 10);
      g.quadraticCurveTo(14, -2, 30, 10);
      g.quadraticCurveTo(14, 22, 2, 10);
      const gr = g.createLinearGradient(0, 0, 0, 20);
      gr.addColorStop(0, '#c9d65a');
      gr.addColorStop(0.5, '#7fa33a');
      gr.addColorStop(1, '#3f5e1e');
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = 'rgba(240,250,190,0.6)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(3, 10);
      g.lineTo(28, 10);
      g.stroke();
    }));
}

const ICONS = {
  clear: (ctx, f, cx, cy, s) => sun(ctx, f, cx, cy, s),
  sun: (ctx, f, cx, cy, s) => sun(ctx, f, cx, cy, s),
  'clear-night': (ctx, f, cx, cy, s) => {
    moon(ctx, cx - s * 0.06, cy + s * 0.04, s * 0.27, 0.2);
    for (let i = 0; i < 3; i++) {
      star(ctx, cx + s * (0.22 + 0.09 * i), cy - s * (0.3 - 0.17 * i), s * 0.07, 0.5 + 0.5 * Math.abs(Math.sin(f.t * 1.3 + i * 2)));
    }
  },
  moon: (ctx, f, cx, cy, s, o) => moon(ctx, cx, cy, s * 0.36, o.phase ?? 0.5),
  cloudy: (ctx, f, cx, cy, s) => {
    cloud(ctx, cx + s * 0.14 + Math.sin(f.t * 0.5) * s * 0.03, cy - s * 0.14, s * 0.68, true, 0.95);
    cloud(ctx, cx - s * 0.04 + Math.sin(f.t * 0.4 + 1) * s * 0.04, cy + s * 0.05, s);
  },
  fog: (ctx, f, cx, cy, s) => {
    for (let i = 0; i < 4; i++) {
      const off = Math.sin(f.t * 0.6 + i * 1.3) * s * 0.08;
      const y = cy - s * 0.27 + i * s * 0.18;
      const gr = ctx.createLinearGradient(cx - s * 0.45, 0, cx + s * 0.45, 0);
      gr.addColorStop(0, 'rgba(230,232,236,0)');
      gr.addColorStop(0.5, `rgba(230,232,236,${0.4 + 0.1 * i})`);
      gr.addColorStop(1, 'rgba(230,232,236,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.roundRect(cx - s * 0.45 + off, y - s * 0.045, s * 0.9, s * 0.09, s * 0.045);
      ctx.fill();
    }
  },
  rain: (ctx, f, cx, cy, s) => {
    const d = dropSprite();
    for (let i = 0; i < 6; i++) {
      const p = (f.t * 1.3 + hash(i)) % 1;
      const x = cx - s * 0.25 + i * s * 0.1 - p * s * 0.04;
      const y = cy + s * 0.12 + p * s * 0.32;
      ctx.globalAlpha = 1 - p * p;
      ctx.drawImage(d.c, x - s * 0.025, y, s * 0.05, s * 0.085);
    }
    ctx.globalAlpha = 1;
    cloud(ctx, cx, cy - s * 0.1, s, true);
  },
  snow: (ctx, f, cx, cy, s) => {
    const fl = flakeSprite();
    for (let i = 0; i < 7; i++) {
      const p = (f.t * 0.35 + hash(i + 3)) % 1;
      const r = s * (0.035 + 0.02 * hash(i + 8));
      ctx.globalAlpha = 1 - p * p;
      ctx.drawImage(fl.c, cx - s * 0.3 + i * s * 0.1 + Math.sin(f.t * 2 + i) * s * 0.03 - r, cy + s * 0.12 + p * s * 0.32 - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    cloud(ctx, cx, cy - s * 0.1, s);
  },
  storm: (ctx, f, cx, cy, s) => {
    const ph = f.t % 2.3;
    const flash = ph < 0.18 ? 1 - ph / 0.18 : 0;
    bolt(ctx, cx + s * 0.03, cy + s * 0.25, s * 0.42, flash > 0 ? 1 : 0.0);
    cloud(ctx, cx, cy - s * 0.1, s, true);
    if (flash) blob(ctx, '#fff6d8', cx, cy - s * 0.05, s * 0.5, flash * 0.6, 1);
  },
  unknown: (ctx, f, cx, cy, s) => {
    cloud(ctx, cx, cy, s, true);
    ctx.font = fontPx(s * 0.24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(30,26,22,0.8)';
    ctx.fillText('?', cx, cy + s * 0.15);
  },
  sunrise: (ctx, f, cx, cy, s) => horizon(ctx, f, cx, cy, s, 1),
  sunset: (ctx, f, cx, cy, s) => horizon(ctx, f, cx, cy, s, -1),
  people: (ctx, f, cx, cy, s) => {
    const bob = (i) => Math.sin(f.t * 3 + i * 1.7) * s * 0.015;
    groundShadow(ctx, cx, cy + s * 0.39, s * 0.48, s * 0.06, 0.6);
    figure(ctx, cx - s * 0.26, cy + s * 0.32 + bob(0), s * 0.55, '#d6e2ec', '#7f9bb3', '#33465a');
    figure(ctx, cx + s * 0.26, cy + s * 0.32 + bob(1), s * 0.55, '#d6e2ec', '#7f9bb3', '#33465a');
    figure(ctx, cx, cy + s * 0.39 + bob(2), s * 0.72, '#fff0d0', '#d59a52', '#6b3f17');
  },
  baby: (ctx, f, cx, cy, s) => {
    const rock = Math.sin(f.t * 2) * 0.1;
    groundShadow(ctx, cx, cy + s * 0.43, s * 0.3, s * 0.05, 0.6);
    ctx.save();
    ctx.translate(cx, cy + s * 0.05);
    ctx.rotate(rock);
    const bl = ctx.createLinearGradient(-s * 0.22, -s * 0.1, s * 0.22, s * 0.4);
    bl.addColorStop(0, '#dfeaf5');
    bl.addColorStop(0.5, '#8fb3d6');
    bl.addColorStop(1, '#3d5f86');
    ctx.fillStyle = bl;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.13, s * 0.22, s * 0.29, 0, 0, TAU);
    ctx.fill();
    // blanket fold
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = s * 0.02;
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.0);
    ctx.quadraticCurveTo(0, s * 0.1, s * 0.2, -s * 0.0);
    ctx.stroke();
    sphere(ctx, 0, -s * 0.18, s * 0.17, '#ffe8d6', '#efb995', '#a86a4a');
    ctx.fillStyle = 'rgba(230,120,110,0.35)';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sx * s * 0.08, -s * 0.13, s * 0.035, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(90,50,35,0.8)';
    ctx.lineWidth = Math.max(1, s * 0.012);
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sx * s * 0.055, -s * 0.2, s * 0.025, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
    ctx.restore();
    const hb = 0.85 + 0.15 * Math.sin(f.t * 4);
    const hx = cx + s * 0.3;
    const hy = cy - s * 0.3;
    const r = s * 0.065 * hb;
    ctx.beginPath();
    ctx.moveTo(hx, hy + r * 1.4);
    ctx.bezierCurveTo(hx - r * 2, hy, hx - r, hy - r * 1.4, hx, hy - r * 0.4);
    ctx.bezierCurveTo(hx + r, hy - r * 1.4, hx + r * 2, hy, hx, hy + r * 1.4);
    const hg = ctx.createRadialGradient(hx - r * 0.5, hy - r * 0.5, 0, hx, hy, r * 1.6);
    hg.addColorStop(0, '#ffb2a8');
    hg.addColorStop(0.5, '#e0574f');
    hg.addColorStop(1, '#7d1f1c');
    ctx.fillStyle = hg;
    ctx.fill();
  },
  smoke: (ctx, f, cx, cy, s) => {
    for (let i = 0; i < 5; i++) {
      const p = (f.t * 0.3 + i / 5) % 1;
      puff(ctx, cx + s * 0.1 + p * s * 0.18 + Math.sin(p * 5 + i) * s * 0.03, cy - s * 0.12 - p * s * 0.32, s * (0.08 + p * 0.14), 0.9 * Math.sin(Math.PI * Math.min(1, p * 1.3)));
    }
    groundShadow(ctx, cx - s * 0.1, cy + s * 0.38, s * 0.42, s * 0.05, 0.6);
    // brick chimney and factory roof
    const bk = ctx.createLinearGradient(cx + s * 0.02, 0, cx + s * 0.2, 0);
    bk.addColorStop(0, '#c87a5a');
    bk.addColorStop(0.5, '#9c4f35');
    bk.addColorStop(1, '#5a2a1c');
    ctx.fillStyle = bk;
    ctx.fillRect(cx + s * 0.03, cy - s * 0.12, s * 0.15, s * 0.5);
    ctx.fillStyle = '#3d1f15';
    ctx.fillRect(cx + s * 0.01, cy - s * 0.14, s * 0.19, s * 0.04);
    ctx.strokeStyle = 'rgba(40,20,12,0.45)';
    ctx.lineWidth = Math.max(0.6, s * 0.006);
    for (let k = 0; k < 9; k++) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.03, cy - s * 0.08 + k * s * 0.05);
      ctx.lineTo(cx + s * 0.18, cy - s * 0.08 + k * s * 0.05);
      ctx.stroke();
    }
    const rf = ctx.createLinearGradient(0, cy + s * 0.05, 0, cy + s * 0.38);
    rf.addColorStop(0, '#8c8a86');
    rf.addColorStop(1, '#3b3936');
    ctx.fillStyle = rf;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.42, cy + s * 0.38);
    ctx.lineTo(cx - s * 0.42, cy + s * 0.08);
    ctx.lineTo(cx - s * 0.22, cy + s * 0.18);
    ctx.lineTo(cx - s * 0.22, cy + s * 0.08);
    ctx.lineTo(cx - s * 0.02, cy + s * 0.18);
    ctx.lineTo(cx + s * 0.03, cy + s * 0.18);
    ctx.lineTo(cx + s * 0.03, cy + s * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,200,110,0.75)';
    for (let k = 0; k < 3; k++) ctx.fillRect(cx - s * 0.37 + k * s * 0.13, cy + s * 0.25, s * 0.06, s * 0.05);
  },
  tree: (ctx, f, cx, cy, s) => {
    groundShadow(ctx, cx, cy + s * 0.42, s * 0.34, s * 0.05, 0.65);
    const tr = ctx.createLinearGradient(cx - s * 0.05, 0, cx + s * 0.05, 0);
    tr.addColorStop(0, '#9a6a45');
    tr.addColorStop(1, '#4a2e1a');
    ctx.fillStyle = tr;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.06, cy + s * 0.42);
    ctx.lineTo(cx - s * 0.035, cy + s * 0.02);
    ctx.lineTo(cx + s * 0.035, cy + s * 0.02);
    ctx.lineTo(cx + s * 0.06, cy + s * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.translate(cx, cy + s * 0.12);
    ctx.rotate(Math.sin(f.t * 1.2) * 0.04);
    const balls = [[-0.17, -0.18, 0.17], [0.17, -0.2, 0.17], [0, -0.36, 0.2], [-0.05, -0.15, 0.18], [0.12, -0.33, 0.13]];
    for (const [x, y, r] of balls) sphere(ctx, x * s, y * s, r * s, '#b5d77a', '#4f8a3a', '#1f3b1a');
    ctx.restore();
  },
  orbit: (ctx, f, cx, cy, s) => {
    const a = f.t * 0.8;
    const ex = Math.cos(a) * s * 0.4;
    const ey = Math.sin(a) * s * 0.17;
    const back = ey < 0;
    ctx.strokeStyle = 'rgba(230,200,150,0.45)';
    ctx.lineWidth = Math.max(1, s * 0.012);
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.4, s * 0.17, 0, 0, TAU);
    ctx.stroke();
    const earth = () => {
      const r = s * 0.075 * (back ? 0.9 : 1.05);
      sphere(ctx, cx + ex, cy + ey, r, '#cfe8ff', '#3f7fc0', '#0e2846');
      ctx.fillStyle = 'rgba(90,150,70,0.6)';
      ctx.beginPath();
      ctx.ellipse(cx + ex - r * 0.2, cy + ey - r * 0.1, r * 0.4, r * 0.28, 0.6, 0, TAU);
      ctx.fill();
    };
    if (back) earth();
    sun(ctx, f, cx, cy, s * 0.7);
    if (!back) earth();
  },
  bolt: (ctx, f, cx, cy, s) => {
    const flash = (f.t % 1.7) < 0.12;
    blob(ctx, '#ffd36a', cx, cy, s * 0.5, flash ? 0.7 : 0.3);
    groundShadow(ctx, cx + s * 0.05, cy + s * 0.05, s * 0.3, s * 0.45, 0.35);
    bolt(ctx, cx, cy, s * 0.85, flash ? 1 : 0.92);
  },
};

// ================================================================= backdrop

const bgCache = new Map();

/** Walnut grain + warm spotlight, generated in wall coordinates so it runs across all phones. */
function woodBackdrop(f) {
  const px = dprNow();
  const wall = f.wall ?? { x: 0, y: 0, w: f.w, h: f.h, W: f.w, H: f.h };
  const key = `${f.part}|${Math.round(f.w)}|${Math.round(f.h)}|${px}`;
  let c = bgCache.get(key);
  if (c) return c;
  if (bgCache.size > 12) bgCache.clear();
  c = paint(f.w, f.h, (g, w, h) => {
    g.fillStyle = '#2a1a10';
    g.fillRect(0, 0, w, h);
    g.save();
    g.scale(w / wall.w, h / wall.h); // px per wall unit (screens are not exactly slot-shaped)
    g.translate(-wall.x, -wall.y);
    const X0 = wall.x;
    const X1 = wall.x + wall.w;
    g.fillStyle = '#2a1a10';
    g.fillRect(X0, wall.y, wall.w, wall.h);
    // broad colour streaks along the grain
    for (let i = 0; i < 26; i++) {
      const y = hash(i + 500) * wall.H;
      const tone = hash(i + 600);
      g.strokeStyle = tone > 0.5 ? `rgba(120,72,40,${0.12 + 0.1 * hash(i + 700)})` : `rgba(10,5,2,${0.15 + 0.15 * hash(i + 700)})`;
      g.lineWidth = 4 + hash(i + 800) * 14;
      g.beginPath();
      for (let X = X0 - 4; X <= X1 + 4; X += 4) {
        const yy = y + Math.sin(X * 0.011 + i) * 7 + Math.sin(X * 0.031 + i * 2) * 2;
        if (X === X0 - 4) g.moveTo(X, yy);
        else g.lineTo(X, yy);
      }
      g.stroke();
    }
    // fine grain lines
    const N = 300;
    for (let i = 0; i < N; i++) {
      const y = (i / N) * (wall.H + 20) - 10 + hash(i) * 0.8;
      if (y < wall.y - 14 || y > wall.y + wall.h + 14) continue;
      const dark = hash(i + 7) > 0.35;
      g.strokeStyle = dark ? `rgba(8,4,2,${0.1 + 0.25 * hash(i + 3)})` : `rgba(170,110,60,${0.05 + 0.1 * hash(i + 3)})`;
      g.lineWidth = 0.25 + hash(i + 11) * 0.7;
      g.beginPath();
      const ph = hash(i + 13) * TAU;
      for (let X = X0 - 3; X <= X1 + 3; X += 3) {
        // a knot pulls the grain around it
        const kx = X - 250;
        const ky = y - 150;
        const knot = 9 * Math.exp(-(kx * kx) / 900 - (ky * ky) / 500) * Math.sign(ky || 1);
        const yy = y + Math.sin(X * 0.013 + ph * 0.3 + y * 0.02) * 5 + Math.sin(X * 0.07 + ph) * 0.6 + knot;
        if (X === X0 - 3) g.moveTo(X, yy);
        else g.lineTo(X, yy);
      }
      g.stroke();
    }
    // the knot itself
    const kg = g.createRadialGradient(250, 150, 0, 250, 150, 9);
    kg.addColorStop(0, 'rgba(15,6,2,0.7)');
    kg.addColorStop(1, 'rgba(15,6,2,0)');
    g.fillStyle = kg;
    g.beginPath();
    g.ellipse(250, 150, 12, 6, 0, 0, TAU);
    g.fill();
    // warm spotlight from above, falling off towards the wall's edges
    const L = g.createRadialGradient(wall.W * 0.45, wall.H * 0.3, 0, wall.W * 0.45, wall.H * 0.3, wall.W * 0.75);
    L.addColorStop(0, 'rgba(255,190,120,0.16)');
    L.addColorStop(0.5, 'rgba(255,170,100,0.05)');
    L.addColorStop(1, 'rgba(0,0,0,0.4)');
    g.fillStyle = L;
    g.fillRect(X0, wall.y, wall.w, wall.h);
    g.restore();
    // lacquer: a faint sheen at the top of each panel and a soft glass vignette
    const sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,225,190,0.06)');
    sh.addColorStop(0.4, 'rgba(255,225,190,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = sh;
    g.fillRect(0, 0, w, h);
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  });
  bgCache.set(key, c);
  return c;
}

// ================================================================= kit

const kit = {
  ...base,

  background(ctx, f) {
    const c = woodBackdrop(f);
    ctx.drawImage(c.c, 0, 0, f.w, f.h);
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
    for (const ch of str) u += adv(ch);
    return (u * size) / 100;
  },

  text(ctx, f, str, x, y, size, opts = {}) {
    if (!str || size <= 0.5) return;
    const align = opts.align ?? 'center';
    const color = col(opts.color);
    const w = kit.measure(ctx, f, str, size, opts);
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.save();
    ctx.globalAlpha *= opts.alpha ?? 1;
    const key = opts.key;
    if (opts.role === 'body') {
      const s = bodySprite(ctx, str, size, color);
      if (s) ctx.drawImage(s.c, x0 - s.pad * (size / qz(size)), y - (s.h / 2) * (size / qz(size)), s.w * (size / qz(size)), s.h * (size / qz(size)));
      else drawBody(ctx, str, x0, y, size, color);
      ctx.restore();
      return;
    }
    // odometer: counter drums (the rolling companion digit comes unkeyed right after its keyed one)
    const companion = !key && lastDrum && lastDrum.t === f.t && lastDrum.part === f.part && lastDrum.x === x && lastDrum.size === size && /^\d$/.test(str);
    if ((key && key.startsWith('odo')) || companion) {
      const light = companion ? lastDrum.light : key === 'odo0';
      const dw = (adv('0') * size) / 100;
      const center = Math.abs(y - f.h / 2) <= size * DRUM_H ? f.h / 2 : y;
      if (!companion) lastDrum = { t: f.t, part: f.part, x, size, light };
      let cx = x0;
      for (const ch of str) {
        const a = (adv(ch) * size) / 100;
        if (ch !== ' ') drawDrum(ctx, f, ch, cx + a / 2, y, dw, size, color, light, key === 'odoTop' ? y : center);
        cx += a;
      }
      ctx.restore();
      return;
    }
    if (key) {
      // split-flap cards
      const st = flapState(f, key, str);
      let cx = x0;
      let i = 0;
      for (const ch of str) {
        const a = (adv(ch) * size) / 100;
        if (ch === ':') {
          const rv = rivetSprite(size * 0.09);
          const r = size * 0.09;
          for (const dy of [-0.3, 0.3]) ctx.drawImage(rv.c, cx + a / 2 - r * 1.5, y + dy * size - r * 1.5, r * 3, r * 3);
        } else if (ch !== ' ') {
          drawCard(ctx, f, ch, st.from[i], st.t0[i], cx + a / 2, y, size, color);
        }
        cx += a;
        i++;
      }
      ctx.restore();
      return;
    }
    // inlaid lettering
    const s = letterSprite(str, size, color);
    const k = size / qz(size);
    ctx.drawImage(s.c, x0 - s.pad * k, y - s.h / 2 * k, s.w * k, s.h * k);
    ctx.restore();
  },

  icon(ctx, f, kind, cx, cy, size, opts = {}) {
    ctx.save();
    (ICONS[kind] ?? ICONS.unknown)(ctx, f, cx, cy, size, opts);
    ctx.restore();
  },

  bar(ctx, f, x, y, w, h, frac, opts = {}) {
    const color = col(opts.color ?? 'accent');
    const r = h / 2;
    ctx.save();
    // routed groove in the wood
    ctx.beginPath();
    ctx.roundRect(x - 1, y - 1, w + 2, h + 2, r + 1);
    const gr = ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.45)');
    gr.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,180,0.12)';
    ctx.fillRect(x + r, y + h + 1, w - h, 1);
    // polished rod
    const fw = Math.max(h, w * clamp(frac, 0, 1));
    ctx.beginPath();
    ctx.roundRect(x, y, fw, h, r);
    const rod = ctx.createLinearGradient(0, y, 0, y + h);
    rod.addColorStop(0, mix(color, '#ffffff', 0.55));
    rod.addColorStop(0.35, color);
    rod.addColorStop(1, mix(color, '#000000', 0.45));
    ctx.fillStyle = rod;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.roundRect(x + r * 0.6, y + h * 0.18, Math.max(0, fw - r * 1.2), Math.max(1, h * 0.16), h * 0.08);
    ctx.fill();
    // a brass end cap
    sphere(ctx, x + fw - r, y + r, r * 1.05, '#fff3c8', '#d9a95a', '#5d3f17');
    ctx.restore();
  },

  chart(ctx, f, values, x, y, w, h, opts = {}) {
    if (!values.length) return;
    const step = w / Math.max(1, values.length - 1);
    const px = (i) => x + i * step;
    const py = (v) => y + h - clamp(v, 0, 1) * h;
    const color = col(opts.color ?? 'warm');
    ctx.save();
    if (opts.bars) {
      const bc = col(opts.barColor ?? 'accent2');
      const bw = step * 0.5;
      opts.bars.forEach((b, i) => {
        if (b <= 0.01) return;
        const bh = b * h * 0.6;
        const bx = px(i) - bw / 2;
        const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        g.addColorStop(0, rgba(bc, 0.25 + 0.3 * b));
        g.addColorStop(0.3, rgba(mixHex(bc, '#ffffff', 0.4), 0.45 + 0.3 * b));
        g.addColorStop(1, rgba(bc, 0.15 + 0.25 * b));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(bx, y + h - bh, bw, bh, [bw * 0.25, bw * 0.25, 0, 0]);
        ctx.fill();
      });
    }
    const line = new Path2D();
    values.forEach((v, i) => (i ? line.lineTo(px(i), py(v)) : line.moveTo(px(i), py(v))));
    const area = new Path2D(line);
    area.lineTo(px(values.length - 1), y + h);
    area.lineTo(px(0), y + h);
    area.closePath();
    const ag = ctx.createLinearGradient(0, y, 0, y + h);
    ag.addColorStop(0, rgba(color, 0.22));
    ag.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = ag;
    ctx.fill(area);
    const lw = Math.max(2, h * 0.03);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.save();
    ctx.translate(0, lw * 0.9);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = lw * 1.3;
    ctx.stroke(line);
    ctx.restore();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke(line);
    ctx.strokeStyle = 'rgba(255,250,235,0.45)';
    ctx.lineWidth = lw * 0.35;
    ctx.translate(0, -lw * 0.2);
    ctx.stroke(line);
    ctx.translate(0, lw * 0.2);
    const r = Math.max(2.2, h * 0.04);
    values.forEach((v, i) => sphere(ctx, px(i), py(v), r, '#fff3c8', '#d9a95a', '#5d3f17'));
    ctx.restore();
  },

  particle(ctx, f, kind, x, y, size, alpha) {
    ctx.save();
    if (kind === 'leaf') {
      const s = leafSprite();
      ctx.globalAlpha = Math.min(1, alpha * 2.2);
      ctx.translate(x, y);
      ctx.rotate(f.t * (0.6 + (x % 7) * 0.1) + x);
      ctx.scale(1, 0.6 + 0.4 * Math.sin(f.t * 2 + y * 0.05));
      ctx.drawImage(s.c, -size * 1.6, -size, size * 3.2, size * 2);
    } else if (kind === 'puff') {
      puff(ctx, x, y, size * 2.6, alpha * 0.9);
    } else if (kind === 'spark') {
      blob(ctx, '#ff9a3a', x, y, size * 2.2, alpha * 1.5);
      blob(ctx, '#fff0c0', x, y, size * 0.7, alpha * 2);
    } else if (kind === 'star') {
      star(ctx, x, y, size * 2.4, Math.min(1, alpha * 2.2 * (0.6 + 0.4 * Math.sin(f.t * 2.5 + x))));
    } else {
      // dust motes drifting through the spotlight
      blob(ctx, '#ffe2b0', x, y, size * 1.6, alpha * 1.4, 1);
    }
    ctx.restore();
  },
};

export default kit;
