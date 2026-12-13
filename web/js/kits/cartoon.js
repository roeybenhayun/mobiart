// Cartoon style kit: ink outlines on warm paper, matching the cartoon face theme.
import { makeKit } from './base.js';

const PAPER = '#fbf3e4';
const INK = '#2b1d14';

const kit = makeKit({
  colors: {
    bg: PAPER, fg: INK, dim: '#a8927c', accent: '#e0574f', accent2: '#3f7cc9',
    warm: '#f5b82e', cold: '#6fb3f2', cloud: '#ffffff', night: '#3b3f6b',
    moon: '#f5d76e', moonShade: '#4a4f7a',
  },
  outline: INK,
  outlineWidth: 0.045,
  fontFamily: "'Comic Sans MS', 'Chalkboard SE', 'Comic Neue', 'Segoe Print', system-ui, sans-serif",
});

const baseText = kit.text;

export default {
  ...kit,
  background(ctx, f) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, f.w, f.h);
    const g = ctx.createRadialGradient(f.w / 2, f.h / 2, Math.min(f.w, f.h) * 0.3, f.w / 2, f.h / 2, Math.max(f.w, f.h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(120,80,40,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, f.w, f.h);
  },
  // Display text is drawn without the stroke (the fill is the ink); a hand-drawn underline swash
  // goes under big display text.
  text(ctx, f, str, x, y, size, opts = {}) {
    const color = opts.color ?? 'fg';
    if (opts.role === 'body' || size < 30 || str.length < 3) return baseText.call(kit, ctx, f, str, x, y, size, { ...opts, color });
    ctx.save();
    ctx.globalAlpha *= opts.alpha ?? 1;
    const w = kit.measure(ctx, f, str, size, opts);
    const align = opts.align ?? 'center';
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.strokeStyle = kit.colors.accent;
    ctx.lineWidth = size * 0.08;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y + size * 0.72);
    ctx.quadraticCurveTo(x0 + w / 2, y + size * 0.85, x0 + w, y + size * 0.66);
    ctx.stroke();
    ctx.restore();
    baseText.call(kit, ctx, f, str, x, y, size, { ...opts, color });
  },
};
