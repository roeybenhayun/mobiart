// Small drawing helpers shared by themes.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

/** Deterministic pseudo-random in [0,1) from an integer seed (stable sprinkles, stars, drops). */
export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
}

/** Quadratic curve that passes through (midX, midY) at its middle. */
export function curveThrough(ctx, x0, y0, midX, midY, x1, y1) {
  ctx.quadraticCurveTo(2 * midX - (x0 + x1) / 2, 2 * midY - (y0 + y1) / 2, x1, y1);
}

/** Floating "Z z z" rising from (x, y). */
export function zzz(ctx, x, y, size, t, color, font = 'bold') {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.35 + i / 3) % 1;
    ctx.globalAlpha = Math.sin(Math.PI * p);
    ctx.font = `${font} ${size * (0.6 + p * 0.8)}px system-ui, sans-serif`;
    ctx.fillText('Z', x + p * size * 1.8 + Math.sin(p * 6 + i) * size * 0.2, y - p * size * 3);
  }
  ctx.restore();
}

/** Falling particles (rain or snow) over the whole canvas. */
export function precipitation(ctx, w, h, t, { kind = 'rain', count = 40, color = '#5b8fd9', scale = 1 } = {}) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const speed = kind === 'rain' ? 0.9 + hash(i) * 0.6 : 0.15 + hash(i) * 0.15;
    const y = ((hash(i + 99) + t * speed) % 1) * (h + 40) - 20;
    const x = hash(i + 7) * w + (kind === 'snow' ? Math.sin(t * 1.5 + i) * 10 * scale : -y * 0.15);
    if (kind === 'rain') {
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3 * scale, y + 12 * scale);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, (2 + hash(i + 3) * 3) * scale, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Extra visual signal for events, e.g. a sweep on theme change. Shared so every theme gets it. */
export function whooshSweep(ctx, w, h, p, color = 'rgba(255,255,255,0.6)') {
  ctx.save();
  const x = -w * 0.3 + p * w * 1.6;
  const g = ctx.createLinearGradient(x - w * 0.2, 0, x + w * 0.2, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
