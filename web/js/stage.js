// Runs one array position on a canvas: DPR-correct sizing, the animation loop, and theme dispatch.

import { themeFor } from './themes/index.js';
import { whooshSweep } from './themes/util.js';
import { kitFor } from './kits/index.js';
import { SCENES } from './scenes/index.js';
import { ARRAY } from './layout.js';

const DIM = { sleepy: 0.25, asleep: 0.6 }; // dashboards dim instead of closing their eyes

export function createStage(canvas, part, animator, { overlay } = {}) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let last = performance.now() / 1000;
  let stopped = false;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, r.width);
    h = Math.max(1, r.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let lastError = '';
  function frame() {
    if (stopped) return;
    // Schedule the next frame first: one bad frame must never freeze the screen for good.
    requestAnimationFrame(frame);
    try {
      draw();
    } catch (err) {
      ctx.restore?.();
      const msg = `${animator.look.scene}/${animator.look.theme}: ${err.message}`;
      if (msg !== lastError) console.error('frame failed', msg, err);
      lastError = msg;
    }
  }

  function draw() {
    const t = performance.now() / 1000;
    const dt = Math.min(0.1, t - last);
    last = t;
    const f = animator.update(t, dt);
    f.part = part;
    f.w = w;
    f.h = h;
    f.wall = { ...ARRAY.slots[part], W: ARRAY.width, H: ARRAY.height };

    ctx.save();
    const scene = SCENES[animator.look.scene];
    if (animator.look.scene === 'face') {
      themeFor(f.theme).draw(ctx, f);
    } else if (scene) {
      scene.draw(ctx, f, kitFor(f.theme));
      if (DIM[f.mood] && animator.look.scene !== 'measure') {
        ctx.fillStyle = `rgba(0,0,0,${DIM[f.mood]})`;
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#aaa';
      ctx.font = `${Math.min(w, h) * 0.08}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(`scene "${animator.look.scene}" not implemented`, w / 2, h / 2);
    }
    ctx.restore();
    if (f.event?.name === 'whoosh') whooshSweep(ctx, w, h, f.event.p);
    overlay?.(ctx, f);
  }
  requestAnimationFrame(frame);

  return { stop: () => (stopped = true) };
}
