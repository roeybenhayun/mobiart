// Base style kit: every drawing primitive the dashboard scenes need, in a neutral vector style.
// Theme kits call makeKit({...}) with their palette/font and override whichever primitives they
// want to restyle (see kits/README.md). Everything is animated from f.t / f.nowMs.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const CAP = 0.72; // cap height / font size for typical sans fonts

export const ICON_KINDS = [
  'clear', 'clear-night', 'cloudy', 'fog', 'rain', 'snow', 'storm', 'unknown',
  'sun', 'moon', 'sunrise', 'sunset',
  'people', 'baby', 'smoke', 'tree', 'orbit', 'bolt',
  'candle', 'drop', 'ice', 'bottle', 'galaxy', 'meteor', 'globe', 'coffee', 'heart',
  'mail', 'phone', 'plug', 'panel', 'quake', 'iss', 'astronaut', 'aurora', 'wiki',
];

export function makeKit(style = {}) {
  const colors = {
    bg: '#111116', fg: '#f3f3f6', dim: '#6d6d7a', accent: '#ff7a59', accent2: '#5ec8ff',
    warm: '#ffc94a', cold: '#8fd3ff', cloud: '#dfe5ee', night: '#2a3350',
    moon: '#f4f1de', moonShade: 'rgba(120,130,160,0.3)',
    ...style.colors,
  };
  const col = (c) => (c && colors[c]) || c || colors.fg;
  const family = style.fontFamily ?? "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const outline = style.outline ?? null; // e.g. '#2b1d14' for an inked look
  const lw = (size) => Math.max(1, size * (style.outlineWidth ?? 0.05));

  function fillShape(ctx, size, fill, build) {
    ctx.beginPath();
    build();
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = lw(size);
      ctx.strokeStyle = outline;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  function cloud(ctx, cx, cy, s, fill = colors.cloud) {
    fillShape(ctx, s, fill, () => {
      ctx.arc(cx - s * 0.22, cy + s * 0.05, s * 0.2, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(cx - s * 0.02, cy - s * 0.1, s * 0.25, Math.PI * 1.05, Math.PI * 1.95);
      ctx.arc(cx + s * 0.22, cy + s * 0.02, s * 0.18, Math.PI * 1.4, Math.PI * 0.5);
      ctx.closePath();
    });
  }

  function sunDisc(ctx, f, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(f.t * 0.25);
    ctx.strokeStyle = colors.warm;
    ctx.lineWidth = s * 0.06;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r0 = s * 0.3;
      const r1 = s * (0.42 + 0.04 * Math.sin(f.t * 3 + i));
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
    fillShape(ctx, s, colors.warm, () => ctx.arc(cx, cy, s * 0.22, 0, TAU));
  }

  /** phase: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  function moonDisc(ctx, cx, cy, r, phase, light = colors.moon, dark = colors.moonShade) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = dark;
    ctx.fill();
    const waning = phase > 0.5;
    const k = Math.cos(phase * TAU); // 1 new, -1 full
    ctx.translate(cx, cy);
    if (waning) ctx.scale(-1, 1);
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    ctx.fillStyle = light;
    ctx.fill();
    ctx.restore();
    if (outline) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.lineWidth = lw(r * 2);
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
  }

  function person(ctx, s, x, y, h, fill) {
    fillShape(ctx, s, fill, () => {
      ctx.arc(x, y - h * 0.62, h * 0.18, 0, TAU);
    });
    fillShape(ctx, s, fill, () => {
      ctx.moveTo(x - h * 0.3, y);
      ctx.quadraticCurveTo(x - h * 0.3, y - h * 0.4, x, y - h * 0.4);
      ctx.quadraticCurveTo(x + h * 0.3, y - h * 0.4, x + h * 0.3, y);
      ctx.closePath();
    });
  }

  function bolt(ctx, s, cx, cy, h, fill) {
    fillShape(ctx, s, fill, () => {
      ctx.moveTo(cx + h * 0.08, cy - h * 0.5);
      ctx.lineTo(cx - h * 0.2, cy + h * 0.05);
      ctx.lineTo(cx, cy + h * 0.05);
      ctx.lineTo(cx - h * 0.1, cy + h * 0.5);
      ctx.lineTo(cx + h * 0.22, cy - h * 0.08);
      ctx.lineTo(cx + h * 0.02, cy - h * 0.08);
      ctx.closePath();
    });
  }

  function strokePath(ctx, color, width, build) {
    ctx.beginPath();
    build();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  /** Thick stroked line with the ink outline underneath when the kit has one. */
  function inkLine(ctx, s, color, width, build) {
    if (outline) strokePath(ctx, outline, width + lw(s) * 2, build);
    strokePath(ctx, color, width, build);
  }

  /** Teardrop pointing up; round bottom centred at (x, by) with radius r. */
  function dropShape(ctx, s, x, by, r, fill) {
    const tipY = by - r * 2.1;
    fillShape(ctx, s, fill, () => {
      ctx.moveTo(x, tipY);
      ctx.bezierCurveTo(x + r * 0.3, tipY + r * 0.8, x + r, by - r * 0.6, x + r, by);
      ctx.arc(x, by, r, 0, Math.PI);
      ctx.bezierCurveTo(x - r, by - r * 0.6, x - r * 0.3, tipY + r * 0.8, x, tipY);
      ctx.closePath();
    });
  }

  /** Candle-flame teardrop: round bottom at (bx, by), tip h above, leaning by tipDx. */
  function flame(ctx, s, bx, by, w, h, tipDx, fill) {
    fillShape(ctx, s, fill, () => {
      ctx.moveTo(bx + tipDx, by - h);
      ctx.bezierCurveTo(bx + w * 0.9, by - h * 0.45, bx + w, by, bx, by);
      ctx.bezierCurveTo(bx - w, by, bx - w * 0.9, by - h * 0.45, bx + tipDx, by - h);
      ctx.closePath();
    });
  }

  function heartPath(ctx, x, y, h) {
    ctx.moveTo(x, y + h * 0.38);
    ctx.bezierCurveTo(x - h * 0.52, y + h * 0.02, x - h * 0.5, y - h * 0.4, x - h * 0.25, y - h * 0.4);
    ctx.bezierCurveTo(x - h * 0.1, y - h * 0.4, x, y - h * 0.3, x, y - h * 0.18);
    ctx.bezierCurveTo(x, y - h * 0.3, x + h * 0.1, y - h * 0.4, x + h * 0.25, y - h * 0.4);
    ctx.bezierCurveTo(x + h * 0.5, y - h * 0.4, x + h * 0.52, y + h * 0.02, x, y + h * 0.38);
    ctx.closePath();
  }

  /** A few twinkling background stars inside the icon box. */
  function stars(ctx, f, cx, cy, s, n, seed) {
    ctx.fillStyle = colors.fg;
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(f.t * 1.3 + i * 2.1));
      ctx.beginPath();
      ctx.arc(cx + (hash(i + seed) - 0.5) * s * 0.9, cy + (hash(i + seed + 40) - 0.5) * s * 0.9, s * 0.018, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const ICONS = {
    clear:(ctx, f, cx, cy, s) => sunDisc(ctx, f, cx, cy, s),
    sun: (ctx, f, cx, cy, s) => sunDisc(ctx, f, cx, cy, s),
    'clear-night': (ctx, f, cx, cy, s) => {
      moonDisc(ctx, cx - s * 0.05, cy, s * 0.3, 0.2);
      ctx.fillStyle = colors.warm;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(f.t * 1.5 + i * 2));
        ctx.beginPath();
        ctx.arc(cx + s * (0.25 + 0.1 * i), cy - s * (0.3 - 0.2 * i), s * 0.03, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    moon: (ctx, f, cx, cy, s, o) => moonDisc(ctx, cx, cy, s * 0.4, o.phase ?? 0.5),
    cloudy: (ctx, f, cx, cy, s) => {
      cloud(ctx, cx + s * 0.12 + Math.sin(f.t * 0.5) * s * 0.03, cy - s * 0.12, s * 0.7, colors.dim);
      cloud(ctx, cx - s * 0.05 + Math.sin(f.t * 0.4 + 1) * s * 0.04, cy + s * 0.05, s);
    },
    fog: (ctx, f, cx, cy, s) => {
      ctx.strokeStyle = colors.cloud;
      ctx.lineCap = 'round';
      ctx.lineWidth = s * 0.07;
      for (let i = 0; i < 4; i++) {
        const off = Math.sin(f.t * 0.8 + i) * s * 0.08;
        ctx.globalAlpha = 0.5 + 0.12 * i;
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.38 + off, cy - s * 0.25 + i * s * 0.17);
        ctx.lineTo(cx + s * 0.38 + off, cy - s * 0.25 + i * s * 0.17);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    rain: (ctx, f, cx, cy, s) => {
      ctx.strokeStyle = colors.accent2;
      ctx.lineWidth = s * 0.05;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const p = (f.t * 1.4 + hash(i)) % 1;
        const x = cx - s * 0.25 + i * s * 0.12 - p * s * 0.05;
        const y = cy + s * 0.1 + p * s * 0.35;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - s * 0.03, y + s * 0.09);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      cloud(ctx, cx, cy - s * 0.08, s);
    },
    snow: (ctx, f, cx, cy, s) => {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 6; i++) {
        const p = (f.t * 0.4 + hash(i + 3)) % 1;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.arc(cx - s * 0.28 + i * s * 0.11 + Math.sin(f.t * 2 + i) * s * 0.03, cy + s * 0.1 + p * s * 0.35, s * 0.035, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      cloud(ctx, cx, cy - s * 0.08, s);
    },
    storm: (ctx, f, cx, cy, s) => {
      const flash = (f.t % 2.3) < 0.15;
      if (flash) bolt(ctx, s, cx + s * 0.02, cy + s * 0.25, s * 0.45, colors.warm);
      cloud(ctx, cx, cy - s * 0.08, s, flash ? '#ffffff' : colors.dim);
    },
    unknown: (ctx, f, cx, cy, s) => {
      cloud(ctx, cx, cy, s, colors.dim);
      ctx.fillStyle = colors.bg;
      ctx.font = `700 ${s * 0.4}px ${family}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + s * 0.04);
    },
    sunrise: (ctx, f, cx, cy, s) => horizon(ctx, f, cx, cy, s, 1),
    sunset: (ctx, f, cx, cy, s) => horizon(ctx, f, cx, cy, s, -1),
    people: (ctx, f, cx, cy, s) => {
      const bob = (i) => Math.sin(f.t * 3 + i * 1.7) * s * 0.02;
      person(ctx, s, cx - s * 0.26, cy + s * 0.32 + bob(0), s * 0.55, colors.accent2);
      person(ctx, s, cx + s * 0.26, cy + s * 0.32 + bob(1), s * 0.55, colors.warm);
      person(ctx, s, cx, cy + s * 0.38 + bob(2), s * 0.7, colors.accent);
    },
    baby: (ctx, f, cx, cy, s) => {
      const rock = Math.sin(f.t * 2) * 0.12;
      ctx.save();
      ctx.translate(cx, cy + s * 0.05);
      ctx.rotate(rock);
      fillShape(ctx, s, colors.accent2, () => ctx.ellipse(0, s * 0.12, s * 0.22, s * 0.3, 0, 0, TAU));
      fillShape(ctx, s, '#f6c7a3', () => ctx.arc(0, -s * 0.2, s * 0.18, 0, TAU));
      ctx.restore();
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(f.t * 4);
      ctx.beginPath();
      const hx = cx + s * 0.3;
      const hy = cy - s * 0.3;
      const r = s * 0.06;
      ctx.moveTo(hx, hy + r * 1.4);
      ctx.bezierCurveTo(hx - r * 2, hy, hx - r, hy - r * 1.4, hx, hy - r * 0.4);
      ctx.bezierCurveTo(hx + r, hy - r * 1.4, hx + r * 2, hy, hx, hy + r * 1.4);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    smoke: (ctx, f, cx, cy, s) => {
      for (let i = 0; i < 4; i++) {
        const p = (f.t * 0.35 + i / 4) % 1;
        ctx.globalAlpha = 0.7 * (1 - p);
        fillShape(ctx, s, colors.dim, () =>
          ctx.arc(cx + s * 0.12 + p * s * 0.15, cy - s * 0.05 - p * s * 0.4, s * (0.08 + p * 0.12), 0, TAU));
      }
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.fg, () => {
        ctx.rect(cx + s * 0.05, cy - s * 0.05, s * 0.12, s * 0.3);
        ctx.rect(cx - s * 0.35, cy + s * 0.1, s * 0.6, s * 0.25);
      });
    },
    tree: (ctx, f, cx, cy, s) => {
      fillShape(ctx, s, '#8a5a3b', () => ctx.rect(cx - s * 0.05, cy + s * 0.05, s * 0.1, s * 0.35));
      ctx.save();
      ctx.translate(cx, cy + s * 0.1);
      ctx.rotate(Math.sin(f.t * 1.2) * 0.05);
      fillShape(ctx, s, '#4caf6a', () => ctx.arc(0, -s * 0.22, s * 0.3, 0, TAU));
      ctx.restore();
    },
    orbit: (ctx, f, cx, cy, s) => {
      ctx.strokeStyle = colors.dim;
      ctx.lineWidth = s * 0.02;
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 0.42, s * 0.22, 0, 0, TAU);
      ctx.stroke();
      fillShape(ctx, s, colors.warm, () => ctx.arc(cx, cy, s * 0.1, 0, TAU));
      const a = f.t * 0.8;
      fillShape(ctx, s, colors.accent2, () => ctx.arc(cx + Math.cos(a) * s * 0.42, cy + Math.sin(a) * s * 0.22, s * 0.07, 0, TAU));
    },
    bolt: (ctx, f, cx, cy, s) => {
      ctx.globalAlpha = (f.t % 1.7) < 0.12 ? 1 : 0.75;
      bolt(ctx, s, cx, cy, s * 0.9, colors.warm);
      ctx.globalAlpha = 1;
    },
    candle: (ctx, f, cx, cy, s) => {
      const t = f.t;
      const fy = cy - s * 0.13;
      const glow = 0.16 + 0.05 * Math.sin(t * 3.1) + 0.03 * Math.sin(t * 7.7);
      ctx.fillStyle = colors.warm;
      ctx.globalAlpha = glow;
      ctx.beginPath();
      ctx.arc(cx, fy - s * 0.1, s * 0.27, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, fy - s * 0.1, s * 0.17, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.dim, () => ctx.ellipse(cx, cy + s * 0.4, s * 0.27, s * 0.065, 0, 0, TAU));
      fillShape(ctx, s, colors.cloud, () => {
        ctx.moveTo(cx - s * 0.13, cy + s * 0.4);
        ctx.lineTo(cx - s * 0.13, cy - s * 0.04);
        ctx.quadraticCurveTo(cx - s * 0.13, cy - s * 0.07, cx - s * 0.1, cy - s * 0.07);
        ctx.lineTo(cx + s * 0.1, cy - s * 0.07);
        ctx.quadraticCurveTo(cx + s * 0.13, cy - s * 0.07, cx + s * 0.13, cy - s * 0.04);
        ctx.lineTo(cx + s * 0.13, cy + s * 0.4);
        ctx.closePath();
      });
      ctx.fillStyle = colors.dim;
      ctx.globalAlpha = 0.3;
      ctx.fillRect(cx + s * 0.05, cy - s * 0.05, s * 0.05, s * 0.44);
      ctx.globalAlpha = 1;
      strokePath(ctx, colors.dim, s * 0.025, () => {
        ctx.moveTo(cx, cy - s * 0.07);
        ctx.lineTo(cx, fy + s * 0.01);
      });
      const sway = Math.sin(t * 2.3) * s * 0.02 + Math.sin(t * 5.1) * s * 0.01;
      const h = s * (0.25 + 0.02 * Math.sin(t * 4.3) + 0.012 * Math.sin(t * 9.7));
      flame(ctx, s, cx, fy, s * 0.085, h, sway, colors.accent);
      ctx.beginPath();
      ctx.moveTo(cx + sway * 0.5, fy - h * 0.55);
      ctx.bezierCurveTo(cx + s * 0.04, fy - h * 0.25, cx + s * 0.045, fy - s * 0.005, cx, fy - s * 0.005);
      ctx.bezierCurveTo(cx - s * 0.045, fy - s * 0.005, cx - s * 0.04, fy - h * 0.25, cx + sway * 0.5, fy - h * 0.55);
      ctx.fillStyle = colors.warm;
      ctx.fill();
    },
    drop: (ctx, f, cx, cy, s) => {
      const p = (f.t * 0.5) % 1;
      const ry = cy + s * 0.37;
      ctx.strokeStyle = colors.accent2;
      ctx.lineWidth = s * 0.03;
      for (let i = 0; i < 2; i++) {
        const q = (p + i * 0.5) % 1;
        ctx.globalAlpha = 1 - q;
        ctx.beginPath();
        ctx.ellipse(cx, ry, s * (0.08 + 0.34 * q), s * (0.025 + 0.08 * q), 0, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const r = s * 0.19;
      const by = cy + s * 0.03 + Math.sin(f.t * 2) * s * 0.03;
      dropShape(ctx, s, cx, by, r, colors.accent2);
      ctx.fillStyle = colors.cloud;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.45, by - r * 0.2, r * 0.13, r * 0.28, 0.35, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    ice: (ctx, f, cx, cy, s) => {
      const t = f.t;
      const pul = 1 + 0.06 * Math.sin(t * 1.3);
      ctx.globalAlpha = 0.6;
      fillShape(ctx, s, colors.accent2, () => ctx.ellipse(cx + s * 0.02, cy + s * 0.37, s * 0.42 * pul, s * 0.07 * pul, 0, 0, TAU));
      ctx.globalAlpha = 1;
      const x0 = cx - s * 0.27, y0 = cy - s * 0.17, w = s * 0.4, d = s * 0.14;
      fillShape(ctx, s, colors.cloud, () => {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + d, y0 - d);
        ctx.lineTo(x0 + w + d, y0 - d);
        ctx.lineTo(x0 + w, y0);
        ctx.closePath();
      });
      fillShape(ctx, s, colors.accent2, () => {
        ctx.moveTo(x0 + w, y0);
        ctx.lineTo(x0 + w + d, y0 - d);
        ctx.lineTo(x0 + w + d, y0 + w - d * 1.3);
        ctx.quadraticCurveTo(x0 + w + d * 0.5, y0 + w - d * 0.2, x0 + w, y0 + w);
        ctx.closePath();
      });
      const yb = y0 + w;
      fillShape(ctx, s, colors.cold, () => {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + w, y0);
        ctx.lineTo(x0 + w, yb);
        ctx.quadraticCurveTo(x0 + w * 0.85, yb + s * 0.035, x0 + w * 0.7, yb + s * 0.03);
        ctx.quadraticCurveTo(x0 + w * 0.5, yb - s * 0.02, x0 + w * 0.3, yb + s * 0.04);
        ctx.quadraticCurveTo(x0 + w * 0.12, yb + s * 0.06, x0, yb - s * 0.01);
        ctx.closePath();
      });
      strokePath(ctx, colors.cloud, s * 0.03, () => {
        ctx.moveTo(x0 + s * 0.06, y0 + s * 0.16);
        ctx.lineTo(x0 + s * 0.06, y0 + s * 0.06);
        ctx.lineTo(x0 + s * 0.16, y0 + s * 0.06);
      });
      const p = (t * 0.45) % 1;
      const dx = x0 + w * 0.7;
      if (p < 0.6) {
        dropShape(ctx, s, dx, yb + s * 0.03 + p * s * 0.02, s * (0.012 + 0.022 * (p / 0.6)), colors.cold);
      } else {
        const q = (p - 0.6) / 0.4;
        ctx.globalAlpha = 1 - q * 0.6;
        dropShape(ctx, s, dx, yb + s * 0.05 + q * q * s * 0.09, s * 0.034, colors.cold);
        ctx.globalAlpha = 1;
      }
    },
    bottle: (ctx, f, cx, cy, s) => {
      ctx.translate(cx, cy + s * 0.4);
      ctx.rotate(Math.sin(f.t * 1.4) * 0.05);
      ctx.translate(0, -s * 0.4);
      const u = s;
      fillShape(ctx, s, colors.cold, () => {
        ctx.moveTo(-u * 0.07, -u * 0.33);
        ctx.lineTo(-u * 0.07, -u * 0.28);
        ctx.quadraticCurveTo(-u * 0.18, -u * 0.22, -u * 0.18, -u * 0.1);
        ctx.lineTo(-u * 0.18, u * 0.35);
        ctx.quadraticCurveTo(-u * 0.18, u * 0.4, -u * 0.13, u * 0.4);
        ctx.lineTo(u * 0.13, u * 0.4);
        ctx.quadraticCurveTo(u * 0.18, u * 0.4, u * 0.18, u * 0.35);
        ctx.lineTo(u * 0.18, -u * 0.1);
        ctx.quadraticCurveTo(u * 0.18, -u * 0.22, u * 0.07, -u * 0.28);
        ctx.lineTo(u * 0.07, -u * 0.33);
        ctx.closePath();
      });
      ctx.fillStyle = colors.cloud;
      for (let i = 0; i < 3; i++) {
        const q = (f.t * 0.35 + i / 3) % 1;
        ctx.globalAlpha = 0.7 * (1 - q);
        ctx.beginPath();
        ctx.arc(Math.sin(q * 6 + i) * u * 0.05 + (i - 1) * u * 0.05, u * (0.34 - q * 0.42), u * 0.022, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.accent, () => ctx.rect(-u * 0.18, u * 0.0, u * 0.36, u * 0.17));
      fillShape(ctx, s, colors.accent2, () => ctx.roundRect(-u * 0.09, -u * 0.43, u * 0.18, u * 0.1, u * 0.025));
      ctx.globalAlpha = 0.6;
      strokePath(ctx, colors.cloud, u * 0.035, () => {
        ctx.moveTo(-u * 0.11, -u * 0.12);
        ctx.lineTo(-u * 0.11, -u * 0.04);
        ctx.moveTo(-u * 0.11, u * 0.22);
        ctx.lineTo(-u * 0.11, u * 0.33);
      });
      ctx.globalAlpha = 1;
    },
    galaxy: (ctx, f, cx, cy, s) => {
      ctx.translate(cx, cy);
      ctx.scale(1, 0.8);
      ctx.rotate(-f.t * 0.25);
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 2; arm++) {
        const pt = (k) => {
          const a = arm * Math.PI + k * 3.8;
          const r = s * (0.05 + k * 0.44);
          return [Math.cos(a) * r, Math.sin(a) * r];
        };
        ctx.strokeStyle = colors.accent2;
        for (let seg = 0; seg < 14; seg++) {
          const k0 = seg / 14;
          ctx.globalAlpha = 0.65 * (1 - k0 * 0.75);
          ctx.lineWidth = s * (0.16 - k0 * 0.1);
          ctx.beginPath();
          ctx.moveTo(...pt(k0));
          ctx.lineTo(...pt((seg + 1) / 14));
          ctx.stroke();
        }
        ctx.fillStyle = colors.fg;
        for (let i = 0; i < 9; i++) {
          const [x, y] = pt((i + 0.6) / 9);
          ctx.globalAlpha = 0.45 + 0.45 * Math.abs(Math.sin(f.t * 1.7 + i + arm * 3));
          ctx.beginPath();
          ctx.arc(x + (hash(i + arm * 9) - 0.5) * s * 0.06, y + (hash(i + arm * 9 + 20) - 0.5) * s * 0.06, s * 0.018, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = colors.warm;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.17, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.warm, () => ctx.arc(0, 0, s * 0.09, 0, TAU));
    },
    meteor: (ctx, f, cx, cy, s) => {
      stars(ctx, f, cx, cy, s, 5, 7);
      const hx = cx + s * 0.22 + Math.sin(f.t * 1.5) * s * 0.02;
      const hy = cy + s * 0.18 + Math.sin(f.t * 1.5) * s * 0.014;
      ctx.translate(hx, hy);
      ctx.rotate(0.62);
      const L = s * (0.74 + 0.05 * Math.sin(f.t * 8));
      const w = s * 0.13;
      for (const [c, k, a] of [[colors.accent, 1, 0.5], [colors.warm, 0.7, 0.85]]) {
        ctx.globalAlpha = a;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(0, -w * k);
        ctx.lineTo(-L * k, 0);
        ctx.lineTo(0, w * k);
        ctx.arc(0, 0, w * k, Math.PI / 2, -Math.PI / 2, true);
        ctx.fill();
      }
      ctx.fillStyle = colors.warm;
      for (let i = 0; i < 5; i++) {
        const q = (f.t * 1.5 + hash(i + 2)) % 1;
        ctx.globalAlpha = 1 - q;
        ctx.beginPath();
        ctx.arc(-s * 0.1 - q * L * 0.7, (hash(i + 9) - 0.5) * w * 2.4 * q, s * 0.02, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.warm, () => ctx.arc(0, 0, w * 0.85, 0, TAU));
      ctx.fillStyle = colors.cloud;
      ctx.beginPath();
      ctx.arc(w * 0.12, -w * 0.1, w * 0.4, 0, TAU);
      ctx.fill();
    },
    globe: (ctx, f, cx, cy, s) => {
      const r = s * 0.4;
      const spin = f.t * 0.5;
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      ctx.translate(cx, cy);
      ctx.rotate(-0.35);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = colors.accent2;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#4caf6a';
      const lands = [
        [0, 0.5, 0.32, 0.2], [0.25, 0.2, 0.22, 0.3], [-0.1, -0.35, 0.16, 0.25],
        [2.2, 0.35, 0.4, 0.22], [2.6, -0.15, 0.18, 0.3], [4.2, 0.15, 0.28, 0.38], [4.4, -0.55, 0.2, 0.16],
      ];
      for (const [lon, lat, rx, ry] of lands) {
        const l = wrap(lon + spin);
        const c = Math.cos(l);
        if (c < 0.05) continue;
        ctx.beginPath();
        ctx.ellipse(r * Math.sin(l) * Math.cos(lat), -r * Math.sin(lat), rx * r * c, ry * r, 0, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = colors.cloud;
      ctx.lineWidth = s * 0.018;
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 6; i++) {
        const l = wrap(i * Math.PI / 3 + spin);
        if (Math.cos(l) <= 0) continue;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * Math.abs(Math.sin(l)), r, 0, -Math.PI / 2, Math.PI / 2, Math.sin(l) < 0);
        ctx.stroke();
      }
      ctx.beginPath();
      for (const lat of [-0.55, 0.55]) {
        const y = -r * Math.sin(lat);
        const hw = r * Math.cos(lat);
        ctx.moveTo(-hw, y);
        ctx.lineTo(hw, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
      strokePath(ctx, colors.warm, s * 0.03, () => {
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
      });
      const ml = wrap(spin * 1.0 + 0.8);
      if (Math.cos(ml) > 0) fillShape(ctx, s, colors.warm, () => ctx.arc(r * Math.sin(ml), 0, s * 0.045, 0, TAU));
      if (outline) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.lineWidth = lw(s);
        ctx.strokeStyle = outline;
        ctx.stroke();
      }
    },
    coffee: (ctx, f, cx, cy, s) => {
      for (let i = 0; i < 3; i++) {
        const x0 = cx + (i - 1) * s * 0.12;
        ctx.globalAlpha = 0.55 + 0.3 * Math.sin(f.t * 1.5 + i * 2);
        strokePath(ctx, colors.dim, s * 0.035, () => {
          for (let j = 0; j <= 10; j++) {
            const k = j / 10;
            const y = cy - s * 0.1 - k * s * 0.32;
            const x = x0 + Math.sin(k * 7 - f.t * 3 + i * 2) * s * 0.035 * (0.4 + k);
            if (j === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        });
      }
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.cloud, () => ctx.ellipse(cx, cy + s * 0.35, s * 0.38, s * 0.07, 0, 0, TAU));
      inkLine(ctx, s, colors.accent, s * 0.06, () => {
        ctx.arc(cx + s * 0.25, cy + s * 0.12, s * 0.09, -Math.PI * 0.55, Math.PI * 0.55);
      });
      fillShape(ctx, s, colors.accent, () => {
        ctx.moveTo(cx - s * 0.25, cy);
        ctx.lineTo(cx + s * 0.25, cy);
        ctx.lineTo(cx + s * 0.2, cy + s * 0.28);
        ctx.quadraticCurveTo(cx + s * 0.19, cy + s * 0.34, cx + s * 0.13, cy + s * 0.34);
        ctx.lineTo(cx - s * 0.13, cy + s * 0.34);
        ctx.quadraticCurveTo(cx - s * 0.19, cy + s * 0.34, cx - s * 0.2, cy + s * 0.28);
        ctx.closePath();
      });
      fillShape(ctx, s, colors.cloud, () => ctx.ellipse(cx, cy, s * 0.25, s * 0.06, 0, 0, TAU));
      ctx.fillStyle = '#7a4a2a';
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.008, s * 0.21, s * 0.042, 0, 0, TAU);
      ctx.fill();
    },
    heart: (ctx, f, cx, cy, s) => {
      const b = (f.t * 1.1) % 1;
      const pulse = Math.exp(-(((b - 0.1) / 0.06) ** 2)) + 0.6 * Math.exp(-(((b - 0.3) / 0.06) ** 2));
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = s * 0.025;
      ctx.globalAlpha = 0.5 * (1 - b);
      ctx.beginPath();
      heartPath(ctx, cx, cy + s * 0.04, s * (0.85 + b * 0.25));
      ctx.stroke();
      ctx.globalAlpha = 1;
      const h = s * 0.8 * (1 + 0.12 * pulse);
      fillShape(ctx, s, colors.accent, () => heartPath(ctx, cx, cy + s * 0.04, h));
      ctx.fillStyle = colors.cloud;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.ellipse(cx - h * 0.25, cy - h * 0.18, h * 0.06, h * 0.1, 0.6, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    mail: (ctx, f, cx, cy, s) => {
      const bob = Math.sin(f.t * 2) * s * 0.03;
      const W = s * 0.64, H = s * 0.42;
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < 3; i++) {
        const len = s * (0.1 + 0.06 * Math.sin(f.t * 4 + i * 2));
        const y = cy + bob + (i - 1) * s * 0.11;
        strokePath(ctx, colors.dim, s * 0.03, () => {
          ctx.moveTo(cx - W / 2 - s * 0.04, y);
          ctx.lineTo(cx - W / 2 - s * 0.04 - len, y);
        });
      }
      ctx.globalAlpha = 1;
      ctx.translate(cx + s * 0.06, cy + bob);
      ctx.rotate(Math.sin(f.t * 1.6) * 0.06);
      const l = -W / 2, top = -H / 2;
      const k = clamp(Math.sin(f.t * 1.1) * 1.8, -1, 1);
      const flap = () => {
        ctx.moveTo(l, top);
        ctx.lineTo(-l, top);
        ctx.lineTo(0, top + k * H * 0.6);
        ctx.closePath();
      };
      if (k < 0) {
        fillShape(ctx, s, colors.cold, flap);
        const lift = -k * H * 0.4;
        fillShape(ctx, s, '#ffffff', () => ctx.rect(-W * 0.36, top + H * 0.08 - lift, W * 0.72, H * 0.6));
        strokePath(ctx, colors.dim, s * 0.02, () => {
          for (let i = 0; i < 2; i++) {
            ctx.moveTo(-W * 0.26, top + H * (0.22 + i * 0.16) - lift);
            ctx.lineTo(W * 0.26, top + H * (0.22 + i * 0.16) - lift);
          }
        });
      }
      fillShape(ctx, s, colors.cloud, () => ctx.roundRect(l, top, W, H, s * 0.03));
      strokePath(ctx, colors.dim, s * 0.022, () => {
        ctx.moveTo(l + s * 0.02, H / 2 - s * 0.02);
        ctx.lineTo(0, H * 0.02);
        ctx.lineTo(-l - s * 0.02, H / 2 - s * 0.02);
      });
      if (k >= 0) fillShape(ctx, s, colors.cold, flap);
    },
    phone: (ctx, f, cx, cy, s) => {
      const g = 0.5 + 0.5 * Math.sin(f.t * 1.8);
      ctx.fillStyle = colors.accent2;
      ctx.globalAlpha = 0.12 + 0.12 * g;
      ctx.beginPath();
      ctx.roundRect(cx - s * 0.3, cy - s * 0.48, s * 0.6, s * 0.96, s * 0.12);
      ctx.fill();
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.dim, () => ctx.roundRect(cx - s * 0.22, cy - s * 0.4, s * 0.44, s * 0.8, s * 0.07));
      fillShape(ctx, s, colors.accent2, () => ctx.roundRect(cx - s * 0.18, cy - s * 0.33, s * 0.36, s * 0.62, s * 0.03));
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.1 + 0.15 * g;
      ctx.fillRect(cx - s * 0.18, cy - s * 0.32, s * 0.36, s * 0.6);
      ctx.globalAlpha = 1;
      const appCols = [colors.warm, colors.accent, colors.cloud];
      for (let i = 0; i < 9; i++) {
        const c = i % 3, r = Math.floor(i / 3);
        const hop = i === Math.floor(f.t * 1.5) % 9 ? s * 0.015 : 0;
        ctx.fillStyle = appCols[(i + r) % 3];
        ctx.beginPath();
        ctx.roundRect(cx - s * 0.135 + c * s * 0.1, cy - s * 0.25 + r * s * 0.11 - hop, s * 0.07, s * 0.07, s * 0.018);
        ctx.fill();
      }
      strokePath(ctx, colors.bg, s * 0.025, () => {
        ctx.moveTo(cx - s * 0.04, cy - s * 0.365);
        ctx.lineTo(cx + s * 0.04, cy - s * 0.365);
      });
      strokePath(ctx, colors.bg, s * 0.02, () => {
        ctx.moveTo(cx - s * 0.06, cy + s * 0.345);
        ctx.lineTo(cx + s * 0.06, cy + s * 0.345);
      });
    },
    plug: (ctx, f, cx, cy, s) => {
      inkLine(ctx, s, colors.dim, s * 0.07, () => {
        ctx.moveTo(cx, cy + s * 0.22);
        ctx.bezierCurveTo(cx, cy + s * 0.42, cx + s * 0.3, cy + s * 0.3, cx + s * 0.36, cy + s * 0.46);
      });
      for (const sx of [-1, 1]) {
        fillShape(ctx, s, colors.warm, () => ctx.roundRect(cx + sx * s * 0.085 - s * 0.03, cy - s * 0.31, s * 0.06, s * 0.22, s * 0.015));
      }
      fillShape(ctx, s, colors.cloud, () => {
        ctx.roundRect(cx - s * 0.18, cy - s * 0.13, s * 0.36, s * 0.26, s * 0.06);
      });
      fillShape(ctx, s, colors.cloud, () => {
        ctx.moveTo(cx - s * 0.11, cy + s * 0.12);
        ctx.lineTo(cx + s * 0.11, cy + s * 0.12);
        ctx.lineTo(cx + s * 0.05, cy + s * 0.24);
        ctx.lineTo(cx - s * 0.05, cy + s * 0.24);
        ctx.closePath();
      });
      ctx.globalAlpha = 0.5;
      strokePath(ctx, colors.dim, s * 0.025, () => {
        ctx.moveTo(cx - s * 0.08, cy + s * 0.02);
        ctx.lineTo(cx + s * 0.08, cy + s * 0.02);
        ctx.moveTo(cx - s * 0.08, cy + s * 0.07);
        ctx.lineTo(cx + s * 0.08, cy + s * 0.07);
      });
      const fl = (f.t * 1.3) % 1;
      if (fl < 0.45) {
        ctx.globalAlpha = 1 - fl / 0.45;
        bolt(ctx, s, cx, cy - s * 0.4, s * 0.22, colors.warm);
        for (let i = 0; i < 4; i++) {
          const a = -Math.PI / 2 + (i - 1.5) * 0.7;
          const r0 = s * (0.15 + fl * 0.1);
          strokePath(ctx, colors.accent, s * 0.025, () => {
            ctx.moveTo(cx + Math.cos(a) * r0, cy - s * 0.4 + Math.sin(a) * r0 * 0.7);
            ctx.lineTo(cx + Math.cos(a) * (r0 + s * 0.06), cy - s * 0.4 + Math.sin(a) * (r0 + s * 0.06) * 0.7);
          });
        }
      }
      ctx.globalAlpha = 1;
    },
    panel: (ctx, f, cx, cy, s) => {
      sunDisc(ctx, f, cx + s * 0.28, cy - s * 0.3, s * 0.42);
      strokePath(ctx, colors.dim, s * 0.05, () => {
        ctx.moveTo(cx - s * 0.06, cy + s * 0.2);
        ctx.lineTo(cx - s * 0.06, cy + s * 0.42);
        ctx.moveTo(cx - s * 0.2, cy + s * 0.42);
        ctx.lineTo(cx + s * 0.08, cy + s * 0.42);
      });
      const A = [cx - s * 0.46, cy + s * 0.24], B = [cx + s * 0.32, cy + s * 0.24];
      const C = [cx + s * 0.2, cy - s * 0.1], D = [cx - s * 0.36, cy - s * 0.1];
      const P = (u, v) => {
        const bx = A[0] + (B[0] - A[0]) * u, by = A[1] + (B[1] - A[1]) * u;
        const tx = D[0] + (C[0] - D[0]) * u, ty = D[1] + (C[1] - D[1]) * u;
        return [bx + (tx - bx) * v, by + (ty - by) * v];
      };
      const quad = (u0, v0, u1, v1) => {
        ctx.moveTo(...P(u0, v0));
        ctx.lineTo(...P(u1, v0));
        ctx.lineTo(...P(u1, v1));
        ctx.lineTo(...P(u0, v1));
        ctx.closePath();
      };
      fillShape(ctx, s, colors.dim, () => quad(0, 0, 1, 1));
      ctx.fillStyle = colors.accent2;
      ctx.beginPath();
      const g = 0.03;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) quad(i / 4 + g, j / 2 + g * 1.5, (i + 1) / 4 - g, (j + 1) / 2 - g * 1.5);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      quad(0, 0, 1, 1);
      ctx.clip();
      const u = ((f.t * 0.4) % 1.6) - 0.3;
      ctx.globalAlpha = 0.7;
      strokePath(ctx, '#ffffff', s * 0.07, () => {
        ctx.moveTo(...P(u, 0));
        ctx.lineTo(...P(u + 0.2, 1));
      });
      ctx.restore();
    },
    quake: (ctx, f, cx, cy, s) => {
      const x0 = cx - s * 0.44, x1 = cx + s * 0.44, y0 = cy - s * 0.3, y1 = cy + s * 0.3;
      fillShape(ctx, s, colors.cloud, () => ctx.roundRect(x0, y0, x1 - x0, y1 - y0, s * 0.04));
      ctx.globalAlpha = 0.35;
      strokePath(ctx, colors.dim, s * 0.012, () => {
        for (let i = 1; i < 4; i++) {
          ctx.moveTo(x0 + s * 0.02, y0 + (i / 4) * (y1 - y0));
          ctx.lineTo(x1 - s * 0.02, y0 + (i / 4) * (y1 - y0));
        }
      });
      ctx.globalAlpha = 1;
      const N = 44, rate = 18;
      const step = (x1 - x0 - s * 0.12) / N;
      const k0 = Math.floor(f.t * rate);
      const frac = (f.t * rate) % 1;
      const amp = (k) => 0.05 + 0.95 * Math.max(0, Math.sin(k * 0.07)) ** 6;
      const yAt = (k) => cy + (hash(k) - 0.5) * 2 * amp(k) * s * 0.25;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 + s * 0.03, y0, x1 - x0 - s * 0.06, y1 - y0);
      ctx.clip();
      strokePath(ctx, colors.accent, s * 0.028, () => {
        for (let i = 0; i <= N; i++) {
          const x = x0 + s * 0.04 + (i - frac) * step;
          if (i === 0) ctx.moveTo(x, yAt(k0 + i));
          else ctx.lineTo(x, yAt(k0 + i));
        }
      });
      ctx.restore();
      const px = x0 + s * 0.04 + (N - frac) * step, py = yAt(k0 + N);
      strokePath(ctx, colors.dim, s * 0.02, () => {
        ctx.moveTo(x1 - s * 0.02, y0 + s * 0.04);
        ctx.lineTo(px, py);
      });
      fillShape(ctx, s, colors.accent, () => ctx.arc(px, py, s * 0.03, 0, TAU));
    },
    iss: (ctx, f, cx, cy, s) => {
      stars(ctx, f, cx, cy, s, 5, 3);
      ctx.translate(cx + Math.sin(f.t * 0.5) * s * 0.03, cy + Math.sin(f.t * 0.7) * s * 0.03);
      ctx.rotate(Math.sin(f.t * 0.4) * 0.08 - 0.12);
      for (const x of [-0.38, -0.25, 0.25, 0.38]) {
        for (const y of [-0.34, 0.04]) {
          fillShape(ctx, s, colors.warm, () => ctx.rect((x - 0.05) * s, y * s, 0.1 * s, 0.3 * s));
          ctx.globalAlpha = 0.45;
          strokePath(ctx, colors.accent, s * 0.012, () => {
            ctx.moveTo(x * s, y * s);
            ctx.lineTo(x * s, (y + 0.3) * s);
            for (let j = 1; j < 4; j++) {
              ctx.moveTo((x - 0.05) * s, (y + j * 0.075) * s);
              ctx.lineTo((x + 0.05) * s, (y + j * 0.075) * s);
            }
          });
          ctx.globalAlpha = 1;
        }
      }
      fillShape(ctx, s, colors.cloud, () => ctx.rect(-0.46 * s, -0.025 * s, 0.92 * s, 0.05 * s));
      fillShape(ctx, s, colors.dim, () => {
        ctx.rect(-0.15 * s, -0.16 * s, 0.05 * s, 0.1 * s);
        ctx.rect(0.1 * s, -0.16 * s, 0.05 * s, 0.1 * s);
      });
      fillShape(ctx, s, colors.cloud, () => ctx.roundRect(-0.06 * s, -0.17 * s, 0.12 * s, 0.38 * s, 0.03 * s));
      fillShape(ctx, s, colors.cloud, () => ctx.roundRect(-0.15 * s, 0.08 * s, 0.3 * s, 0.08 * s, 0.03 * s));
    },
    astronaut: (ctx, f, cx, cy, s) => {
      stars(ctx, f, cx, cy, s, 5, 11);
      ctx.translate(cx + Math.sin(f.t * 0.6) * s * 0.03, cy + Math.sin(f.t * 0.9) * s * 0.04);
      ctx.rotate(Math.sin(f.t * 0.6) * 0.15);
      const u = s * 1.15;
      fillShape(ctx, s, colors.dim, () => ctx.roundRect(-u * 0.19, -u * 0.08, u * 0.38, u * 0.3, u * 0.05));
      fillShape(ctx, s, colors.cloud, () => {
        ctx.roundRect(-u * 0.14, u * 0.14, u * 0.11, u * 0.24, u * 0.05);
        ctx.roundRect(u * 0.03, u * 0.14, u * 0.11, u * 0.24, u * 0.05);
      });
      const arm = (x, y, a) => {
        ctx.save();
        ctx.translate(x * u, y * u);
        ctx.rotate(a);
        fillShape(ctx, s, colors.cloud, () => ctx.roundRect(0, -u * 0.05, u * 0.22, u * 0.1, u * 0.05));
        ctx.restore();
      };
      arm(0.1, 0.02, -0.7 + Math.sin(f.t * 1.8) * 0.25);
      arm(-0.1, 0.02, Math.PI - 0.4);
      fillShape(ctx, s, colors.cloud, () => ctx.roundRect(-u * 0.15, -u * 0.05, u * 0.3, u * 0.25, u * 0.07));
      fillShape(ctx, s, colors.accent, () => ctx.rect(-u * 0.07, u * 0.03, u * 0.14, u * 0.08));
      fillShape(ctx, s, colors.cloud, () => ctx.arc(0, -u * 0.2, u * 0.17, 0, TAU));
      fillShape(ctx, s, colors.night, () => ctx.ellipse(0, -u * 0.19, u * 0.12, u * 0.09, 0, 0, TAU));
      ctx.globalAlpha = 0.7;
      strokePath(ctx, '#ffffff', u * 0.025, () => ctx.arc(0, -u * 0.19, u * 0.08, Math.PI * 1.1, Math.PI * 1.45));
      ctx.globalAlpha = 1;
    },
    aurora: (ctx, f, cx, cy, s) => {
      stars(ctx, f, cx, cy - s * 0.15, s * 0.9, 6, 21);
      const N = 16;
      const xs = (i) => cx - s * 0.46 + (i / N) * s * 0.92;
      const layers = [[colors.accent, 0.34, -0.02, 0.7], ['#5fe39a', 0.24, 0.1, 1]];
      layers.forEach(([c, len, base, sp], L) => {
        const yb = (i) => cy + s * base + Math.sin(i * 0.55 + f.t * 0.8 * sp + L * 2) * s * 0.07;
        const yt = (i) => yb(i) - s * (len + 0.08 * Math.sin(i * 0.7 - f.t * 1.1 + L));
        ctx.fillStyle = c;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.moveTo(xs(0), yb(0));
        for (let i = 1; i <= N; i++) ctx.lineTo(xs(i), yb(i));
        for (let i = N; i >= 0; i--) ctx.lineTo(xs(i), yt(i));
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = c;
        ctx.lineWidth = s * 0.02;
        ctx.lineCap = 'round';
        for (let i = 0; i <= N; i++) {
          ctx.globalAlpha = 0.3 + 0.4 * Math.sin(i * 1.3 + f.t * 1.5 + L) ** 2;
          ctx.beginPath();
          ctx.moveTo(xs(i), yb(i));
          ctx.lineTo(xs(i), yt(i) + s * 0.04);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.9;
        strokePath(ctx, c, s * 0.03, () => {
          ctx.moveTo(xs(0), yb(0));
          for (let i = 1; i <= N; i++) ctx.lineTo(xs(i), yb(i));
        });
      });
      ctx.globalAlpha = 1;
      fillShape(ctx, s, colors.dim, () => {
        ctx.moveTo(cx - s * 0.48, cy + s * 0.42);
        ctx.lineTo(cx - s * 0.48, cy + s * 0.24);
        ctx.quadraticCurveTo(cx - s * 0.3, cy + s * 0.12, cx - s * 0.12, cy + s * 0.24);
        ctx.quadraticCurveTo(cx + s * 0.1, cy + s * 0.16, cx + s * 0.22, cy + s * 0.22);
        ctx.quadraticCurveTo(cx + s * 0.36, cy + s * 0.14, cx + s * 0.48, cy + s * 0.22);
        ctx.lineTo(cx + s * 0.48, cy + s * 0.42);
        ctx.closePath();
      });
    },
    wiki: (ctx, f, cx, cy, s) => {
      fillShape(ctx, s, colors.accent2, () => ctx.roundRect(cx - s * 0.47, cy - s * 0.24, s * 0.94, s * 0.56, s * 0.04));
      for (const d of [-1, 1]) {
        fillShape(ctx, s, colors.cloud, () => {
          ctx.moveTo(cx, cy - s * 0.2);
          ctx.quadraticCurveTo(cx + d * s * 0.2, cy - s * 0.3, cx + d * s * 0.43, cy - s * 0.27);
          ctx.lineTo(cx + d * s * 0.43, cy + s * 0.24);
          ctx.quadraticCurveTo(cx + d * s * 0.2, cy + s * 0.2, cx, cy + s * 0.29);
          ctx.closePath();
        });
      }
      strokePath(ctx, colors.night, s * 0.035, () => {
        ctx.moveTo(cx - s * 0.34, cy - s * 0.12);
        ctx.lineTo(cx - s * 0.29, cy + s * 0.08);
        ctx.lineTo(cx - s * 0.23, cy - s * 0.06);
        ctx.lineTo(cx - s * 0.17, cy + s * 0.08);
        ctx.lineTo(cx - s * 0.12, cy - s * 0.12);
      });
      strokePath(ctx, colors.dim, s * 0.022, () => {
        ctx.moveTo(cx - s * 0.33, cy + s * 0.16);
        ctx.lineTo(cx - s * 0.1, cy + s * 0.16);
      });
      const p = ((f.t * 0.35) % 1) * 4.8;
      const lx = cx + s * 0.08, len = s * 0.27;
      let px = lx, py = cy - s * 0.12;
      strokePath(ctx, colors.dim, s * 0.022, () => {
        for (let i = 0; i < 4; i++) {
          const k = clamp(p - i, 0, 1);
          if (k <= 0) break;
          const y = cy - s * 0.12 + i * s * 0.09;
          ctx.moveTo(lx, y);
          ctx.lineTo(lx + len * k, y);
          px = lx + len * k;
          py = y;
        }
      });
      ctx.translate(px, py + Math.sin(f.t * 18) * s * 0.008);
      ctx.rotate(0.5);
      fillShape(ctx, s, colors.warm, () => ctx.rect(-s * 0.022, -s * 0.22, s * 0.044, s * 0.16));
      fillShape(ctx, s, colors.accent, () => ctx.rect(-s * 0.022, -s * 0.26, s * 0.044, s * 0.04));
      fillShape(ctx, s, colors.cloud, () => {
        ctx.moveTo(-s * 0.022, -s * 0.06);
        ctx.lineTo(s * 0.022, -s * 0.06);
        ctx.lineTo(0, 0);
        ctx.closePath();
      });
    },
  };

  function horizon(ctx, f, cx, cy, s, dir) {
    const lift = Math.sin(f.t * 0.8) * s * 0.03 * dir;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - s * 0.5, cy - s * 0.5, s, s * 0.6);
    ctx.clip();
    sunDisc(ctx, f, cx, cy + s * 0.1 - lift, s * 0.9);
    ctx.restore();
    ctx.strokeStyle = colors.fg;
    ctx.lineWidth = s * 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.42, cy + s * 0.1);
    ctx.lineTo(cx + s * 0.42, cy + s * 0.1);
    ctx.stroke();
    ctx.beginPath();
    const ay = cy + s * 0.3;
    ctx.moveTo(cx, ay - dir * s * 0.08);
    ctx.lineTo(cx, ay + dir * s * 0.08);
    ctx.moveTo(cx - s * 0.06, ay - dir * s * 0.02);
    ctx.lineTo(cx, ay - dir * s * 0.09);
    ctx.lineTo(cx + s * 0.06, ay - dir * s * 0.02);
    ctx.stroke();
  }

  const kit = {
    colors,

    /** Fill the whole canvas with the theme's backdrop. */
    background(ctx, f) {
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, f.w, f.h);
    },

    font(size, role = 'display') {
      return `${role === 'body' ? 500 : 750} ${size / CAP}px ${family}`;
    },

    /** Width in px of `str` drawn at cap height `size`. */
    measure(ctx, f, str, size, opts = {}) {
      ctx.save();
      ctx.font = kit.font(size, opts.role);
      let w;
      if (opts.role === 'body') w = ctx.measureText(str).width;
      else {
        const dw = ctx.measureText('0').width;
        w = 0;
        for (const ch of str) w += /[0-9]/.test(ch) ? dw : ctx.measureText(ch).width;
      }
      ctx.restore();
      return w;
    },

    /**
     * Draw text with its vertical middle at y. size = cap height in px.
     * opts: align 'left'|'center'|'right', color (palette key or css), role 'display' (digits,
     * short labels; fixed-width digits) | 'body' (sentences), alpha.
     */
    text(ctx, f, str, x, y, size, opts = {}) {
      const align = opts.align ?? 'center';
      const w = kit.measure(ctx, f, str, size, opts);
      let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      ctx.save();
      ctx.font = kit.font(size, opts.role);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = col(opts.color);
      ctx.globalAlpha *= opts.alpha ?? 1;
      if (outline) {
        ctx.strokeStyle = outline;
        ctx.lineWidth = lw(size) * 1.6;
        ctx.lineJoin = 'round';
      }
      if (opts.role === 'body') {
        if (outline) ctx.strokeText(str, cx, y);
        ctx.fillText(str, cx, y);
      } else {
        const dw = ctx.measureText('0').width;
        for (const ch of str) {
          const cw = /[0-9]/.test(ch) ? dw : ctx.measureText(ch).width;
          const ox = (cw - ctx.measureText(ch).width) / 2;
          if (outline) ctx.strokeText(ch, cx + ox, y);
          ctx.fillText(ch, cx + ox, y);
          cx += cw;
        }
      }
      ctx.restore();
    },

    /** Animated icon centred at (cx, cy) inside a size×size box. opts.phase for 'moon'. */
    icon(ctx, f, kind, cx, cy, size, opts = {}) {
      ctx.save();
      (ICONS[kind] ?? ICONS.unknown)(ctx, f, cx, cy, size, opts);
      ctx.restore();
    },

    /** Horizontal progress bar; frac 0..1. */
    bar(ctx, f, x, y, w, h, frac, opts = {}) {
      ctx.save();
      const r = h / 2;
      ctx.fillStyle = colors.dim;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col(opts.color ?? 'accent');
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, r);
      ctx.fill();
      if (outline) {
        ctx.strokeStyle = outline;
        ctx.lineWidth = lw(h * 2);
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.stroke();
      }
      ctx.restore();
    },

    /**
     * Line/area chart. values: numbers 0..1 (scene normalizes). opts.bars: 0..1 per point drawn as
     * columns (e.g. rain chance), opts.color, opts.barColor.
     */
    chart(ctx, f, values, x, y, w, h, opts = {}) {
      if (!values.length) return;
      const step = w / Math.max(1, values.length - 1);
      const px = (i) => x + i * step;
      const py = (v) => y + h - clamp(v, 0, 1) * h;
      ctx.save();
      if (opts.bars) {
        ctx.fillStyle = col(opts.barColor ?? 'accent2');
        const bw = step * 0.5;
        opts.bars.forEach((b, i) => {
          ctx.globalAlpha = 0.25 + 0.5 * b;
          ctx.fillRect(px(i) - bw / 2, y + h - b * h * 0.6, bw, b * h * 0.6);
        });
        ctx.globalAlpha = 1;
      }
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, col(opts.color ?? 'warm'));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.beginPath();
      ctx.moveTo(px(0), y + h);
      values.forEach((v, i) => ctx.lineTo(px(i), py(v)));
      ctx.lineTo(px(values.length - 1), y + h);
      ctx.closePath();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      values.forEach((v, i) => (i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v))));
      ctx.strokeStyle = col(opts.color ?? 'warm');
      ctx.lineWidth = Math.max(2, h * 0.035);
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.fillStyle = col(opts.color ?? 'warm');
      values.forEach((v, i) => {
        ctx.beginPath();
        ctx.arc(px(i), py(v), Math.max(2, h * 0.035), 0, TAU);
        ctx.fill();
      });
      ctx.restore();
    },

    /**
     * One ambient particle for wall-spanning animations. kind: 'dot' | 'puff' | 'leaf' | 'spark' |
     * 'star'. size in px, alpha 0..1.
     */
    particle(ctx, f, kind, x, y, size, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const c = { dot: colors.accent2, puff: colors.dim, leaf: '#4caf6a', spark: colors.warm, star: colors.fg }[kind] ?? colors.fg;
      ctx.fillStyle = c;
      ctx.beginPath();
      if (kind === 'leaf') ctx.ellipse(x, y, size, size * 0.5, f.t + x, 0, TAU);
      else ctx.arc(x, y, size, 0, TAU);
      ctx.fill();
      ctx.restore();
    },

    /**
     * A country flag (ISO code, e.g. 'GB') centred at (x, y), `h` px tall. The base kit uses the
     * system's flag emoji; kits may restyle it (e.g. pixelate).
     */
    flag(ctx, f, code, x, y, h) {
      const cc = String(code || '').toUpperCase();
      if (!/^[A-Z]{2}$/.test(cc)) return;
      const emoji = String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
      ctx.save();
      ctx.font = `${h}px 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, x, y);
      ctx.restore();
    },

    /**
     * Sea life for the aquarium screensaver, centred at (x, y), roughly `size` px long. kinds:
     * 'fish' (opts.dir ±1, opts.color, opts.variant 0 round | 1 tall angelfish | 2 slim, opts.phase),
     * 'jelly', 'crab', 'seaweed' (rooted at (x, y), size = height), 'bubble', 'rock', 'starfish'.
     */
    creature(ctx, f, kind, x, y, size, opts = {}) {
      const s = size;
      const ph = opts.phase ?? 0;
      ctx.save();
      if (kind === 'fish') {
        const dir = opts.dir ?? 1;
        const v = opts.variant ?? 0;
        const color = opts.color ?? colors.accent;
        ctx.translate(x, y);
        ctx.scale(dir, 1);
        const bh = s * [0.32, 0.5, 0.2][v];
        const wag = Math.sin(f.t * 8 + ph) * 0.35;
        fillShape(ctx, s, color, () => {
          // tail
          ctx.moveTo(-s * 0.38, 0);
          ctx.lineTo(-s * 0.62, -bh * 0.9 + wag * bh);
          ctx.lineTo(-s * 0.62, bh * 0.9 + wag * bh);
          ctx.closePath();
        });
        if (v === 1) {
          fillShape(ctx, s, color, () => {
            ctx.moveTo(-s * 0.1, -bh * 0.6);
            ctx.quadraticCurveTo(0, -bh * 1.9, s * 0.18, -bh * 0.7);
            ctx.closePath();
            ctx.moveTo(-s * 0.1, bh * 0.6);
            ctx.quadraticCurveTo(0, bh * 1.9, s * 0.18, bh * 0.7);
            ctx.closePath();
          });
        }
        fillShape(ctx, s, color, () => ctx.ellipse(0, 0, s * 0.42, bh, 0, 0, TAU));
        if (v === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(-s * 0.08, -bh * 0.95, s * 0.07, bh * 1.9);
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s * 0.24, -bh * 0.2, Math.max(1, s * 0.06), 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#111111';
        ctx.beginPath();
        ctx.arc(s * 0.255, -bh * 0.2, Math.max(0.6, s * 0.032), 0, TAU);
        ctx.fill();
      } else if (kind === 'jelly') {
        const pulse = 1 + 0.12 * Math.sin(f.t * 2.4 + ph);
        ctx.globalAlpha *= 0.8;
        ctx.strokeStyle = opts.color ?? colors.cold;
        ctx.lineWidth = Math.max(1, s * 0.035);
        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const tx = x + (i - 2) * s * 0.11;
          ctx.beginPath();
          ctx.moveTo(tx, y);
          for (let k = 1; k <= 6; k++) {
            ctx.lineTo(tx + Math.sin(f.t * 2 + ph + i + k * 0.9) * s * 0.06, y + k * s * 0.13);
          }
          ctx.stroke();
        }
        fillShape(ctx, s, opts.color ?? colors.cold, () => {
          ctx.ellipse(x, y, s * 0.32 * pulse, s * 0.26 / pulse, 0, Math.PI, 0);
          ctx.closePath();
        });
      } else if (kind === 'crab') {
        const color = opts.color ?? colors.accent;
        const step = Math.sin(f.t * 10 + ph);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, s * 0.06);
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(x + side * s * 0.2, y + s * 0.05);
            ctx.lineTo(x + side * s * (0.42 + i * 0.05), y + s * (0.22 + 0.04 * step * (i % 2 ? 1 : -1)));
            ctx.stroke();
          }
          fillShape(ctx, s, color, () => ctx.arc(x + side * s * 0.42, y - s * 0.25, s * 0.12, 0, TAU));
        }
        fillShape(ctx, s, color, () => ctx.ellipse(x, y, s * 0.32, s * 0.2, 0, 0, TAU));
        ctx.fillStyle = '#111111';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + side * s * 0.08, y - s * 0.2, Math.max(1, s * 0.04), 0, TAU);
          ctx.fill();
        }
      } else if (kind === 'seaweed') {
        ctx.strokeStyle = opts.color ?? '#3aa76d';
        ctx.lineWidth = Math.max(2, s * 0.07);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        const segs = 8;
        for (let i = 1; i <= segs; i++) {
          const k = i / segs;
          ctx.lineTo(x + Math.sin(f.t * 1.1 + ph + k * 3) * s * 0.12 * k, y - k * s);
        }
        ctx.stroke();
        if (outline) {
          ctx.strokeStyle = outline;
          ctx.lineWidth = Math.max(1, s * 0.015);
          ctx.stroke();
        }
      } else if (kind === 'bubble') {
        ctx.globalAlpha *= 0.7;
        ctx.strokeStyle = colors.cloud;
        ctx.lineWidth = Math.max(1, s * 0.12);
        ctx.beginPath();
        ctx.arc(x, y, s / 2, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x - s * 0.15, y - s * 0.15, Math.max(0.5, s * 0.1), 0, TAU);
        ctx.fill();
      } else if (kind === 'rock') {
        fillShape(ctx, s, opts.color ?? colors.dim, () => {
          ctx.moveTo(x - s * 0.5, y);
          ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.45, x - s * 0.05, y - s * 0.5);
          ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.45, x + s * 0.5, y);
          ctx.closePath();
        });
      } else if (kind === 'starfish') {
        fillShape(ctx, s, opts.color ?? colors.warm, () => {
          for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 5 + ph;
            const r = i % 2 ? s * 0.18 : s * 0.5;
            ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          }
          ctx.closePath();
        });
      }
      ctx.restore();
    },
  };
  return kit;
}
