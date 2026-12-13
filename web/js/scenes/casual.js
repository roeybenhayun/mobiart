// Casual dashboard: time (center), date (top), weather (left), sun & moon / progress (right),
// forecast strip / ticker (bottom). Drawn entirely with the theme's style kit.

import { pad2, fit, rotation, parseLocal, hhmm, WEEKDAYS } from './common.js';
import { moonPhase, moonPhaseName } from './astro.js';

const FACTS = [
  'Light from the Sun takes about 8 minutes and 20 seconds to reach Earth.',
  'Earth travels about 2.5 million km around the Sun every day.',
  'There are more trees on Earth than stars in the Milky Way.',
  'Sharks have been around longer than trees.',
  'Octopuses have three hearts.',
  'A day on Venus is longer than its year.',
  'Bananas are berries, but strawberries are not.',
  'The Eiffel Tower grows about 15 cm taller on hot summer days.',
  'Honey found in ancient Egyptian tombs was still edible.',
  'Your brain uses about 20% of your body\'s energy.',
];

const CONDITION_LABEL = { clear: 'CLEAR', cloudy: 'CLOUDY', fog: 'FOG', rain: 'RAIN', snow: 'SNOW', storm: 'STORM', unknown: '' };

function sunTimes(f) {
  const today = f.data.forecast?.today;
  const rise = parseLocal(today?.sunrise);
  const set = parseLocal(today?.sunset);
  if (rise && set) return { rise, set, known: true };
  const d = f.now;
  return { rise: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6, 30), set: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, 30), known: false };
}

const isNight = (f) => {
  const { rise, set } = sunTimes(f);
  return f.now < rise || f.now > set;
};

// ------------------------------------------------------------------ center: time

function drawTime(ctx, f, kit) {
  const d = f.now;
  const blink = d.getMilliseconds() < 500 ? 1 : 0.35;
  const parts = [pad2(d.getHours()), ':', pad2(d.getMinutes()), ':', pad2(d.getSeconds())];
  const str = parts.join('');
  const size = fit(kit, ctx, f, str, f.w * 0.86, f.h * 0.5);
  let x = f.w / 2 - kit.measure(ctx, f, str, size) / 2;
  for (const [i, p] of parts.entries()) {
    const small = i === 4; // seconds a little smaller and dimmer
    const s = small ? size * 0.75 : size;
    const w = kit.measure(ctx, f, p, size);
    kit.text(ctx, f, p, x + w / 2, f.h * 0.5 + (small ? size * 0.12 : 0), s, {
      key: `time${i}`,
      color: small ? 'accent' : 'fg',
      alpha: p === ':' ? blink : 1,
    });
    x += w;
  }
}

// ------------------------------------------------------------------ top: date

function drawDate(ctx, f, kit) {
  const d = f.now;
  const day = WEEKDAYS[d.getDay()];
  kit.text(ctx, f, day, f.w / 2, f.h * 0.24, fit(kit, ctx, f, day, f.w * 0.6, f.h * 0.13), { color: 'accent', key: 'weekday' });
  const date = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  kit.text(ctx, f, date, f.w / 2, f.h * 0.62, fit(kit, ctx, f, date, f.w * 0.86, f.h * 0.38), { key: 'date' });
}

// ------------------------------------------------------------------ left: weather

function drawWeather(ctx, f, kit) {
  const { w, h } = f;
  const wx = f.data.weather;
  const known = wx && wx.condition !== 'unknown';
  let kind = known ? wx.condition : 'unknown';
  if (kind === 'clear' && isNight(f)) kind = 'clear-night';

  // the city this weather is for, with its flag when known
  const loc = f.data.location;
  if (loc?.name) {
    const city = loc.name.toUpperCase();
    const cs = fit(kit, ctx, f, city, w * (loc.countryCode ? 0.66 : 0.86), w * 0.085);
    const cw = kit.measure(ctx, f, city, cs);
    const flagW = loc.countryCode ? cs * 2.2 : 0;
    const x0 = w / 2 - (cw + flagW) / 2;
    if (loc.countryCode) kit.flag(ctx, f, loc.countryCode, x0 + cs * 0.8, h * 0.065, cs * 1.6);
    kit.text(ctx, f, city, x0 + flagW + cw / 2, h * 0.065, cs, { color: 'fg', key: 'city' });
  }

  kit.icon(ctx, f, kind, w / 2, h * 0.3, w * 0.72);

  const temp = known && wx.temperatureC != null ? `${Math.round(wx.temperatureC)}°` : '--°';
  kit.text(ctx, f, temp, w / 2, h * 0.58, fit(kit, ctx, f, temp, w * 0.85, w * 0.32), { key: 'temp' });

  const label = known ? CONDITION_LABEL[wx.condition] ?? '' : 'SET LOCATION';
  if (label) kit.text(ctx, f, label, w / 2, h * 0.73, fit(kit, ctx, f, label, w * 0.85, w * 0.085), { color: 'accent' });

  const today = f.data.forecast?.today;
  if (today?.maxC != null && today?.minC != null) {
    const s = fit(kit, ctx, f, '↑00° ↓00°', w * 0.8, w * 0.075);
    kit.text(ctx, f, `H ${Math.round(today.maxC)}°`, w * 0.3, h * 0.85, s, { color: 'warm' });
    kit.text(ctx, f, `L ${Math.round(today.minC)}°`, w * 0.7, h * 0.85, s, { color: 'cold' });
  }
}

// ------------------------------------------------------------------ right: sun & moon / progress

function drawSunMoon(ctx, f, kit) {
  const { w, h } = f;
  const { rise, set, known } = sunTimes(f);
  const cx = w / 2;
  const cy = h * 0.36;
  const r = w * 0.38;

  // arc
  ctx.save();
  ctx.strokeStyle = kit.colors.dim;
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.setLineDash([w * 0.03, w * 0.03]);
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.15, cy);
  ctx.lineTo(cx + r * 1.15, cy);
  ctx.stroke();
  ctx.restore();

  const night = isNight(f);
  let p;
  if (!night) p = (f.now - rise) / (set - rise);
  else {
    const nextRise = f.now > set ? new Date(rise.getTime() + 86400000) : rise;
    const prevSet = f.now > set ? set : new Date(set.getTime() - 86400000);
    p = (f.now - prevSet) / (nextRise - prevSet);
  }
  const a = Math.PI + Math.max(0, Math.min(1, p)) * Math.PI;
  const bx = cx + Math.cos(a) * r;
  const by = cy + Math.sin(a) * r;
  if (night) kit.icon(ctx, f, 'moon', bx, by, w * 0.3, { phase: moonPhase(f.nowMs) });
  else kit.icon(ctx, f, 'sun', bx, by, w * 0.32);

  const ts = fit(kit, ctx, f, '00:00', w * 0.38, w * 0.09);
  const mark = known ? '' : '~';
  kit.text(ctx, f, `${mark}${hhmm(rise)}`, cx - r * 0.75, cy + ts * 1.6, ts, { color: 'warm' });
  kit.text(ctx, f, `${mark}${hhmm(set)}`, cx + r * 0.75, cy + ts * 1.6, ts, { color: 'accent' });

  const mins = Math.round((set - rise) / 60000);
  const len = `${Math.floor(mins / 60)}H ${pad2(mins % 60)}M DAY`;
  kit.text(ctx, f, len, cx, h * 0.53, fit(kit, ctx, f, len, w * 0.85, w * 0.07), { color: 'dim' });

  const phase = moonPhase(f.nowMs);
  kit.icon(ctx, f, 'moon', cx, h * 0.72, w * 0.42, { phase });
  const name = moonPhaseName(phase);
  kit.text(ctx, f, name, cx, h * 0.9, fit(kit, ctx, f, name, w * 0.9, w * 0.07), { color: 'fg' });
}

function drawProgress(ctx, f, kit) {
  const { w, h } = f;
  const d = f.now;
  const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayP = (d - midnight) / 86400000;
  const weekP = (((d.getDay() + 6) % 7) + dayP) / 7;
  const y0 = new Date(d.getFullYear(), 0, 1);
  const yearP = (d - y0) / (new Date(d.getFullYear() + 1, 0, 1) - y0);
  const rows = [['DAY', dayP, 'warm'], ['WEEK', weekP, 'accent2'], ['YEAR', yearP, 'accent']];

  const ls = fit(kit, ctx, f, 'YEAR 100%', w * 0.8, w * 0.085);
  rows.forEach(([label, p, color], i) => {
    const y = h * (0.12 + i * 0.22);
    kit.text(ctx, f, label, w * 0.1, y, ls, { align: 'left', color: 'dim' });
    kit.text(ctx, f, `${Math.floor(p * 100)}%`, w * 0.9, y, ls, { align: 'right', color });
    kit.bar(ctx, f, w * 0.1, y + ls * 1.2, w * 0.8, Math.max(6, w * 0.06), p, { color });
  });

  const day = d.getDay();
  let msg;
  if (day === 0 || day === 6) msg = ['IT\'S THE', 'WEEKEND!'];
  else {
    const sat = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (6 - day));
    const mins = Math.max(0, Math.floor((sat - d) / 60000));
    msg = ['WEEKEND IN', `${Math.floor(mins / 1440)}D ${Math.floor((mins % 1440) / 60)}H`];
  }
  const ms = fit(kit, ctx, f, 'WEEKEND IN', w * 0.85, w * 0.1);
  kit.text(ctx, f, msg[0], w / 2, h * 0.78, ms, { color: 'dim' });
  kit.text(ctx, f, msg[1], w / 2, h * 0.88, fit(kit, ctx, f, msg[1], w * 0.85, w * 0.14), { color: 'accent' });
}

// ------------------------------------------------------------------ bottom: forecast / ticker

function drawForecast(ctx, f, kit) {
  const { w, h } = f;
  const hours = f.data.forecast?.hours ?? [];
  if (!hours.length) {
    const msg = 'Set your location in the controller for the forecast';
    kit.text(ctx, f, msg, w / 2, h / 2, fit(kit, ctx, f, msg, w * 0.9, h * 0.08, { role: 'body' }), { role: 'body', color: 'dim' });
    return;
  }
  const temps = hours.map((x) => x.temperatureC);
  const lo = Math.min(...temps) - 1;
  const hi = Math.max(...temps) + 1;
  const x0 = w * 0.07;
  const cw = w * 0.86;
  const cy0 = h * 0.36;
  const ch = h * 0.34;
  kit.chart(ctx, f, temps.map((t) => (t - lo) / (hi - lo)), x0, cy0, cw, ch, {
    bars: hours.map((x) => x.precipProbability / 100),
  });
  const step = cw / Math.max(1, hours.length - 1);
  const ls = fit(kit, ctx, f, '00°', step * 1.6, h * 0.075);
  hours.forEach((x, i) => {
    if (i % 3) return;
    const px = x0 + i * step;
    const t = parseLocal(x.time);
    const night = t.getHours() < 6 || t.getHours() >= 19;
    kit.icon(ctx, f, x.condition === 'clear' && night ? 'clear-night' : x.condition, px, h * 0.15, h * 0.22);
    const py = cy0 + ch - ((x.temperatureC - lo) / (hi - lo)) * ch;
    kit.text(ctx, f, `${Math.round(x.temperatureC)}°`, px, py - ls * 1.5, ls, { color: 'fg' });
    kit.text(ctx, f, pad2(t.getHours()), px, h * 0.86, ls, { color: 'dim' });
  });
}

function drawTicker(ctx, f, kit, slot) {
  const { w, h } = f;
  const items = [...(f.data.ticker ?? []), ...FACTS];
  const item = items[Math.floor(slot.n / 2) % items.length];
  const size = h * 0.16;
  const tw = kit.measure(ctx, f, item, size, { role: 'body' });
  const x = w - ((w + tw) * slot.local) / (TICKER_MS - 600);
  kit.text(ctx, f, item, x, h * 0.5, size, { role: 'body', align: 'left', key: 'ticker' });
  // soften the edges into the backdrop colour
  const clear = transparent(kit.colors.bg);
  for (const [gx, from, to] of [[0, kit.colors.bg, clear], [w * 0.92, clear, kit.colors.bg]]) {
    const g = ctx.createLinearGradient(gx, 0, gx + w * 0.08, 0);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
    ctx.fillRect(gx, h * 0.5 - size * 1.2, w * 0.08, size * 2.4); // only over the text band
  }
}

const TICKER_MS = 20000;

/** The same colour at zero alpha, so gradients fade without going grey. */
function transparent(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 'rgba(0,0,0,0)';
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0)`;
}

// ------------------------------------------------------------------ dispatch

function withFade(ctx, fade, draw) {
  ctx.save();
  ctx.globalAlpha *= fade;
  draw();
  ctx.restore();
}

export default {
  id: 'casual',
  draw(ctx, f, kit) {
    kit.background(ctx, f);
    if (f.part === 'center') drawTime(ctx, f, kit);
    else if (f.part === 'top') drawDate(ctx, f, kit);
    else if (f.part === 'left') drawWeather(ctx, f, kit);
    else if (f.part === 'right') {
      const r = rotation(f, 20000, 2, 10000);
      withFade(ctx, r.fade, () => (r.index ? drawProgress : drawSunMoon)(ctx, f, kit));
    } else if (f.part === 'bottom') {
      const r = rotation(f, TICKER_MS, 2);
      withFade(ctx, r.fade, () => (r.index ? drawTicker(ctx, f, kit, r) : drawForecast(ctx, f, kit)));
    }
  },
};
