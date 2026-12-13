// World scene: the array as one wall. A giant odometer reads top→bottom across the three
// landscape phones (millions+ / thousands / units), the left ear names the stat, the right ear
// shows its rate or live facts, and the wall behind is shared across all five screens (brain clock
// + wall coordinates): drifting particles, or for live stats a world map with earthquakes, the ISS,
// or aurora curtains.

import { statsFor, estimateFacts } from './world-stats.js';
import { fit, rotation } from './common.js';
import { MAP_W, MAP_H, isLand, project } from './worldmap.js';

const PERIOD_MS = 35000; // not a divisor of an hour, so each hour's world slot shows different stats
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function current(f) {
  const stats = statsFor(f.data.live);
  const r = rotation(f, PERIOD_MS, stats.length, 0, 700);
  const stat = stats[r.index];
  const value = Math.max(0, stat.value(f.now, stat, f.data.live));
  return { r, stat, stats, value };
}

/** Wall units → this phone's pixels. */
function wallToLocal(f) {
  const k = f.w / f.wall.w;
  return { k, X: (x) => (x - f.wall.x) * k, Y: (y) => (y - f.wall.y) * k };
}

// ------------------------------------------------------------------ wall visuals

function particles(ctx, f, kit, stat) {
  const { k, X, Y } = wallToLocal(f);
  const T = f.nowMs / 1000;
  const H = f.wall.H + 40;
  const falling = stat.particle === 'leaf';
  for (let i = 0; i < 70; i++) {
    const speed = 6 + hash(i + 1) * 16;
    const x = hash(i) * f.wall.W + Math.sin(T * 0.6 + i) * 6;
    let y = (((T * speed + hash(i + 2) * H) % H) + H) % H - 20;
    if (!falling) y = f.wall.H - y;
    const lx = X(x);
    const ly = Y(y);
    if (lx < -20 || ly < -20 || lx > f.w + 20 || ly > f.h + 20) continue;
    let alpha = 0.18 + 0.25 * hash(i + 3);
    if (stat.particle === 'spark') alpha *= (T * 3 + i) % 4 < 0.3 ? 3 : 0.6;
    kit.particle(ctx, f, stat.particle, lx, ly, (1.2 + hash(i + 4) * 2.2) * k, Math.min(1, alpha));
  }
}

/** The world map spans the wall's full width, vertically centred. */
const mapRect = (f) => {
  const h = f.wall.W / 2;
  return { x: 0, y: (f.wall.H - h) / 2, w: f.wall.W, h };
};

const mapCache = new Map(); // `${part}|${w}x${h}|${color}` → canvas
function drawMap(ctx, f, kit) {
  const key = `${f.part}|${Math.round(f.w)}x${Math.round(f.h)}|${kit.colors.dim}`;
  let c = mapCache.get(key);
  if (!c) {
    const dpr = window.devicePixelRatio || 1;
    c = document.createElement('canvas');
    c.width = Math.ceil(f.w * dpr);
    c.height = Math.ceil(f.h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const { k, X, Y } = wallToLocal(f);
    const m = mapRect(f);
    const cell = m.w / MAP_W;
    g.fillStyle = kit.colors.dim;
    for (let row = 0; row < MAP_H; row++) {
      const y = Y(m.y + row * cell);
      if (y < -cell * k || y > f.h) continue;
      for (let col = 0; col < MAP_W; col++) {
        if (!isLand(col, row)) continue;
        const x = X(m.x + col * cell);
        if (x < -cell * k || x > f.w) continue;
        g.beginPath();
        g.arc(x + (cell * k) / 2, y + (cell * k) / 2, cell * k * 0.36, 0, Math.PI * 2);
        g.fill();
      }
    }
    mapCache.set(key, c);
    if (mapCache.size > 24) mapCache.delete(mapCache.keys().next().value);
  }
  ctx.save();
  ctx.globalAlpha *= 0.45;
  ctx.drawImage(c, 0, 0, f.w, f.h);
  ctx.restore();
}

function toWall(f, lon, lat) {
  const m = mapRect(f);
  const [u, v] = project(lon, lat);
  return [m.x + u * m.w, m.y + v * m.h];
}

function quakeRings(ctx, f, kit, L) {
  const { k, X, Y } = wallToLocal(f);
  const T = f.nowMs / 1000;
  const newest = L.quakes.recent[0]?.timeMs ?? 0;
  const biggest = L.quakes.biggest;
  ctx.save();
  for (const [i, q] of L.quakes.recent.entries()) {
    const [wx, wy] = toWall(f, q.lon, q.lat);
    const x = X(wx);
    const y = Y(wy);
    const r = (0.6 + (q.mag - 2.5) * 0.9) * k * 3.5;
    if (x < -r * 3 || y < -r * 3 || x > f.w + r * 3 || y > f.h + r * 3) continue;
    const fresh = Math.max(0.25, 1 - (newest - q.timeMs) / 86400000);
    const isBiggest = biggest && q.timeMs === biggest.timeMs && q.mag === biggest.mag;
    ctx.fillStyle = isBiggest ? kit.colors.warm : kit.colors.accent;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.globalAlpha = 0.85 * fresh;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.5, r * 0.35), 0, Math.PI * 2);
    ctx.fill();
    const p = (T * 0.5 + hash(i)) % 1; // expanding ripple
    ctx.globalAlpha = 0.6 * fresh * (1 - p);
    ctx.lineWidth = Math.max(1, k * 0.5);
    ctx.beginPath();
    ctx.arc(x, y, r * (0.5 + p * 1.8), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

const issTrail = []; // positions seen by this phone, oldest first
function issMarker(ctx, f, kit, L) {
  const iss = L.iss;
  if (!issTrail.length || issTrail[issTrail.length - 1].atMs !== iss.atMs) {
    issTrail.push({ lat: iss.lat, lon: iss.lon, atMs: iss.atMs });
    if (issTrail.length > 400) issTrail.shift();
  }
  // Between 15 s updates, drift east at the ground-track rate (~3.6°/min net of Earth's spin).
  const ageMin = Math.min(1, Math.max(0, (Date.now() - iss.atMs) / 60000));
  const lon = ((iss.lon + ageMin * 3.6 + 540) % 360) - 180;
  const { k, X, Y } = wallToLocal(f);
  ctx.save();
  ctx.fillStyle = kit.colors.warm;
  for (const [i, p] of issTrail.entries()) {
    const [wx, wy] = toWall(f, p.lon, p.lat);
    ctx.globalAlpha = 0.15 + 0.5 * (i / issTrail.length);
    ctx.beginPath();
    ctx.arc(X(wx), Y(wy), Math.max(1, k * 0.7), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  const [wx, wy] = toWall(f, lon, iss.lat);
  const x = X(wx);
  const y = Y(wy);
  if (x > -60 && y > -60 && x < f.w + 60 && y < f.h + 60) {
    const pulse = 0.5 + 0.5 * Math.sin((f.nowMs / 1000) * 3);
    ctx.save();
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = kit.colors.warm;
    ctx.beginPath();
    ctx.arc(x, y, k * 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    kit.icon(ctx, f, 'iss', x, y, k * 16);
  }
}

function aurora(ctx, f, kit, L) {
  const { X, Y, k } = wallToLocal(f);
  const T = f.nowMs / 1000;
  const kp = L.space.kp ?? 2;
  const strength = Math.min(1, 0.25 + kp / 7);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let band = 0; band < 3; band++) {
    const color = [kit.colors.accent2, kit.colors.cold, kit.colors.accent][band];
    for (let x = f.wall.x - 6; x <= f.wall.x + f.wall.w + 6; x += 3) {
      const wave = Math.sin(x * 0.035 + T * (0.4 + band * 0.15) + band * 2) * 14 + Math.sin(x * 0.011 - T * 0.2) * 20;
      const y0 = 20 + band * 18 + wave;
      const len = (60 + 50 * strength) * (0.6 + 0.4 * Math.sin(x * 0.05 + T + band));
      if (Y(y0 + len) < 0 || Y(y0) > f.h) continue;
      const g = ctx.createLinearGradient(0, Y(y0), 0, Y(y0 + len));
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.3, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.08 * strength;
      ctx.fillStyle = g;
      ctx.fillRect(X(x), Y(y0), 3 * k + 1, len * k);
    }
  }
  ctx.restore();
  // solar wind streaming past, left → right, faster when the wind is faster
  const speed = (L.space.solarWindKms ?? 400) / 8;
  const W = f.wall.W + 40;
  for (let i = 0; i < 40; i++) {
    const x = (((T * speed * (0.7 + hash(i) * 0.6) + hash(i + 5) * W) % W) + W) % W - 20;
    const lx = X(x);
    const ly = Y(hash(i + 9) * f.wall.H);
    if (lx < -10 || ly < -10 || lx > f.w + 10 || ly > f.h + 10) continue;
    kit.particle(ctx, f, 'dot', lx, ly, (0.8 + hash(i + 3)) * k, 0.3);
  }
}

function wall(ctx, f, kit, stat) {
  const L = f.data.live;
  if (stat.visual === 'quakes') {
    drawMap(ctx, f, kit);
    quakeRings(ctx, f, kit, L);
  } else if (stat.visual === 'iss') {
    drawMap(ctx, f, kit);
    issMarker(ctx, f, kit, L);
  } else if (stat.visual === 'aurora') {
    aurora(ctx, f, kit, L);
  } else {
    particles(ctx, f, kit, stat);
  }
}

// ------------------------------------------------------------------ odometer digits

/** Rolling digit wheels for one 3-digit group; `place0` is the power of ten of its last digit. */
function odometer(ctx, f, kit, value, rate, place0, alpha) {
  const size = fit(kit, ctx, f, '000', f.w * 0.8, f.h * 0.62);
  const cw = kit.measure(ctx, f, '0', size);
  const cellH = size * 1.7;
  const x0 = f.w / 2 - (cw * 3) / 2;
  const y = f.h / 2;
  // Like a mechanical counter: each wheel snaps over in the last quarter of a count, and a higher
  // wheel turns only while every wheel below it is on 9.
  const unitsRoll = Math.max(0, Math.min(1, (value - Math.floor(value) - 0.75) / 0.25));
  for (let j = 0; j < 3; j++) {
    const P = place0 + 2 - j;
    const unit = 10 ** P;
    const whole = Math.floor(value / unit);
    const d = whole % 10;
    const carrying = Math.floor(value) % unit === unit - 1;
    // kits with their own value-change animation (e.g. Stacker's drop-in) can opt out of rolling
    const roll = rate / unit > 4 || !carrying || kit.odometerRoll === false ? 0 : unitsRoll;
    const leading = Math.floor(value / unit) === 0 && P > 0;
    const cx = x0 + cw * (j + 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - cw / 2, y - cellH / 2, cw, cellH);
    ctx.clip();
    const color = leading ? 'dim' : 'fg';
    const cell = { x: cx - cw / 2, y: y - cellH / 2, w: cw, h: cellH };
    kit.text(ctx, f, String(d), cx, y - roll * cellH, size, { color, alpha, key: `odo${P}`, cell, roll });
    if (roll > 0) kit.text(ctx, f, String((d + 1) % 10), cx, y + (1 - roll) * cellH, size, { color, alpha, cell, roll, incoming: true });
    ctx.restore();
  }
}

function topGroup(ctx, f, kit, value, alpha) {
  const millions = Math.floor(value / 1e6);
  const str = millions.toLocaleString('en-US').replace(/,/g, ' ');
  kit.text(ctx, f, str, f.w / 2, f.h / 2, fit(kit, ctx, f, str, f.w * 0.86, f.h * 0.62), {
    color: millions ? 'fg' : 'dim', alpha, key: 'odoTop',
  });
}

// ------------------------------------------------------------------ ears

function drawLabel(ctx, f, kit, stat, alpha) {
  const { w, h } = f;
  ctx.save();
  ctx.globalAlpha *= alpha;
  kit.icon(ctx, f, stat.icon, w / 2, h * 0.25, w * 0.72);
  const size = Math.min(...stat.title.map((l) => fit(kit, ctx, f, l, w * 0.86, w * 0.16)));
  stat.title.forEach((line, i) => kit.text(ctx, f, line, w / 2, h * 0.53 + i * size * 1.9, size, { color: i === 1 ? 'accent' : 'fg' }));
  const notes = stat.note.split(' · ');
  const ns = Math.min(...notes.map((n) => fit(kit, ctx, f, n, w * 0.9, w * 0.055, { role: 'body' })));
  notes.forEach((n, i) => kit.text(ctx, f, n, w / 2, h * 0.88 + i * ns * 1.8, ns, { role: 'body', color: 'dim' }));
  ctx.restore();
}

function drawFacts(ctx, f, kit, stat, r, count) {
  const { w, h } = f;
  const L = f.data.live;
  const live = stat.kind === 'live';
  ctx.save();
  ctx.globalAlpha *= r.fade;

  // LIVE / ESTIMATE badge
  const badge = live ? 'LIVE' : 'ESTIMATE';
  const bs = fit(kit, ctx, f, 'ESTIMATE', w * 0.7, w * 0.06);
  if (live) {
    ctx.save();
    ctx.globalAlpha *= 0.5 + 0.5 * Math.sin((f.nowMs / 1000) * 4);
    ctx.fillStyle = kit.colors.accent;
    ctx.beginPath();
    ctx.arc(w / 2 - kit.measure(ctx, f, badge, bs) / 2 - bs, h * 0.06, bs * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  kit.text(ctx, f, badge, w / 2, h * 0.06, bs, { color: live ? 'accent' : 'dim' });

  const facts = live ? stat.facts(L) : estimateFacts(stat);
  const rowH = facts.length > 2 ? 0.17 : 0.22;
  facts.forEach(([big, small], i) => {
    const y = h * (0.17 + i * rowH);
    kit.text(ctx, f, big, w / 2, y, fit(kit, ctx, f, big, w * 0.85, w * (i ? 0.17 : 0.22)), { color: i ? 'fg' : 'accent' });
    kit.text(ctx, f, small, w / 2, y + w * 0.17, fit(kit, ctx, f, small, w * 0.88, w * 0.065), { color: 'dim' });
  });

  const lines = live ? stat.lines(L) : [];
  if (lines.length) {
    const y0 = h * (0.2 + facts.length * rowH);
    const ls = w * 0.05;
    lines.forEach((line, i) => {
      let text = line;
      while (text.length > 4 && kit.measure(ctx, f, text, ls, { role: 'body' }) > w * 0.9) text = `${text.slice(0, -2)}…`;
      kit.text(ctx, f, text, w / 2, y0 + i * ls * 2, ls, { role: 'body', color: i ? 'dim' : 'fg' });
    });
  }
  ctx.restore();

  // position in the rotation, and time to the next stat
  const label = `${r.index + 1} / ${count}`;
  kit.text(ctx, f, label, w / 2, h * 0.86, fit(kit, ctx, f, label, w * 0.5, w * 0.06), { color: 'dim' });
  kit.bar(ctx, f, w * 0.15, h * 0.91, w * 0.7, Math.max(5, w * 0.035), r.local / PERIOD_MS, { color: 'accent2' });
}

export default {
  id: 'world',
  draw(ctx, f, kit) {
    kit.background(ctx, f);
    const { r, stat, stats, value } = current(f);
    wall(ctx, f, kit, stat);
    const a = r.fade;
    if (f.part === 'top') topGroup(ctx, f, kit, value, a);
    else if (f.part === 'center') odometer(ctx, f, kit, value, stat.rate, 3, a);
    else if (f.part === 'bottom') odometer(ctx, f, kit, value, stat.rate, 0, a);
    else if (f.part === 'left') drawLabel(ctx, f, kit, stat, a);
    else if (f.part === 'right') drawFacts(ctx, f, kit, stat, r, stats.length);
  },
};
