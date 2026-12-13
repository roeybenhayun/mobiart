// News scene: every phone shows a different headline with its topic, and the flag + country of the
// Google News edition it came from. Each phone moves on every `news.intervalSeconds`, staggered
// so the array changes one phone at a time.

import { fit } from './common.js';

const PARTS = ['top', 'left', 'center', 'right', 'bottom'];

export const COUNTRY_NAMES = {
  US: 'United States', GB: 'United Kingdom', IN: 'India', AU: 'Australia', CA: 'Canada',
  ZA: 'South Africa', NG: 'Nigeria', IE: 'Ireland', NZ: 'New Zealand', SG: 'Singapore',
  KE: 'Kenya', PH: 'Philippines', IL: 'Israel', PK: 'Pakistan', MY: 'Malaysia', GH: 'Ghana',
  UG: 'Uganda', TZ: 'Tanzania', ZW: 'Zimbabwe', NA: 'Namibia', BW: 'Botswana', ET: 'Ethiopia',
};
export const NEWS_TOPICS = ['world', 'politics', 'business', 'technology', 'science', 'sports', 'health', 'entertainment'];

// The headline a phone shows is chosen when its slot starts and kept until the next one, so a
// refreshed pool from the brain never swaps text mid-read.
const chosen = new Map(); // part → { slot, headline }

/**
 * One global sequence: every interval/5 the next headline in the pool lands on the next phone in
 * turn. Phone i shows the headline of the latest tick that belongs to it, so the five phones always
 * show five consecutive (distinct) headlines.
 */
function slotFor(f) {
  const interval = Math.max(5, f.data.newsSettings?.intervalSeconds ?? 45) * 1000;
  const step = interval / PARTS.length;
  const i = PARTS.indexOf(f.part);
  const tick = Math.floor(f.nowMs / step);
  const slot = tick - ((((tick - i) % PARTS.length) + PARTS.length) % PARTS.length);
  return { slot, local: f.nowMs - slot * step, interval };
}

function headlineFor(f, pool, s) {
  const c = chosen.get(f.part);
  if (c && c.slot === s.slot) return c.headline;
  const headline = pool[((s.slot % pool.length) + pool.length) % pool.length];
  chosen.set(f.part, { slot: s.slot, headline });
  return headline;
}

/** Greedy word wrap at cap size `size`. */
function wrap(kit, ctx, f, text, size, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && kit.measure(ctx, f, next, size, { role: 'body' }) > maxW) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest size (≤ maxSize) at which the wrapped text fits the box. */
function fitWrapped(kit, ctx, f, text, maxW, maxH, maxSize) {
  for (let size = maxSize; size > 6; size *= 0.92) {
    const lines = wrap(kit, ctx, f, text, size, maxW);
    if (lines.length * size * 1.55 <= maxH && lines.every((l) => kit.measure(ctx, f, l, size, { role: 'body' }) <= maxW)) {
      return { size, lines };
    }
  }
  const size = 6;
  return { size, lines: wrap(kit, ctx, f, text, size, maxW) };
}

export default {
  id: 'news',
  draw(ctx, f, kit) {
    kit.background(ctx, f);
    const { w, h } = f;
    const portrait = h > w;
    const pool = f.data.live?.news ?? [];
    if (!pool.length) {
      const msg = 'Fetching headlines…';
      kit.text(ctx, f, msg, w / 2, h / 2, fit(kit, ctx, f, msg, w * 0.8, Math.min(w, h) * 0.07, { role: 'body' }), { role: 'body', color: 'dim' });
      return;
    }
    const s = slotFor(f);
    const item = headlineFor(f, pool, s);
    const fade = Math.min(1, s.local / 500, (s.interval - s.local) / 500);
    ctx.save();
    ctx.globalAlpha *= fade;

    const m = Math.min(w, h) * 0.08;
    // topic tag
    const topic = item.topic.toUpperCase();
    kit.text(ctx, f, topic, portrait ? w / 2 : m, portrait ? h * 0.07 : h * 0.13, fit(kit, ctx, f, topic, w * 0.6, Math.min(w, h) * 0.08), {
      align: portrait ? 'center' : 'left', color: 'accent',
    });

    // headline
    const box = portrait ? { x: m, y: h * 0.13, w: w - 2 * m, h: h * 0.6 } : { x: m, y: h * 0.24, w: w - 2 * m, h: h * 0.5 };
    const { size, lines } = fitWrapped(kit, ctx, f, item.title, box.w, box.h, portrait ? w * 0.11 : h * 0.13);
    const lh = size * 1.55;
    const y0 = box.y + (box.h - lines.length * lh) / 2 + lh / 2;
    lines.forEach((line, i) => kit.text(ctx, f, line, portrait ? w / 2 : box.x, y0 + i * lh, size, {
      role: 'body', align: portrait ? 'center' : 'left', key: `news${i}`,
    }));

    // flag, country and source
    const name = (COUNTRY_NAMES[item.country] ?? item.country).toUpperCase();
    if (portrait) {
      kit.flag(ctx, f, item.country, w / 2, h * 0.8, w * 0.2);
      kit.text(ctx, f, name, w / 2, h * 0.89, fit(kit, ctx, f, name, w * 0.88, w * 0.07), { color: 'fg' });
      if (item.source) kit.text(ctx, f, item.source, w / 2, h * 0.94, fit(kit, ctx, f, item.source, w * 0.88, w * 0.045, { role: 'body' }), { role: 'body', color: 'dim' });
    } else {
      const fh = h * 0.14;
      kit.flag(ctx, f, item.country, m + fh * 0.7, h * 0.86, fh);
      const ns = fit(kit, ctx, f, name, w * 0.45, h * 0.065);
      kit.text(ctx, f, name, m + fh * 1.6, h * 0.86, ns, { align: 'left', color: 'fg' });
      if (item.source) {
        kit.text(ctx, f, item.source, w - m, h * 0.86, fit(kit, ctx, f, item.source, w * 0.35, h * 0.05, { role: 'body' }), { role: 'body', align: 'right', color: 'dim' });
      }
    }
    ctx.restore();

    // time until this phone's next headline
    kit.bar(ctx, f, 0, h - Math.max(3, h * 0.012), w, Math.max(3, h * 0.012), s.local / s.interval, { color: 'dim' });
  },
};
