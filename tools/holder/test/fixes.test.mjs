// Review follow-ups: seated windows, exact notch unions, hatch room, sheet layout, base openings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLDER } from '../../../web/js/holder/params.js';
import { layoutHolder, pocketOutline, PARTS } from '../../../web/js/holder/geometry.js';
import { sheets } from '../svg.mjs';

const copy = () => structuredClone(HOLDER);
const sheet = (list, name) => list.find((s) => s.name.startsWith(name));
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('windows and cameras follow the device resting on the pocket floor', () => {
  const h = layoutHolder(HOLDER);
  for (const part of PARTS) {
    const p = HOLDER.parts[part], q = h.parts[part];
    assert.ok(Math.abs(q.window.y - (q.device.y + HOLDER.clearance + p.screen.y)) < 1e-9, part);
    assert.ok(Math.abs(q.window.x - (q.device.x + p.screen.x)) < 1e-9, part);
    assert.ok(Math.abs(q.camera.y - (q.device.y + HOLDER.clearance + p.camera.y)) < 1e-9, part);
  }
});

test('overlapping notches cut their union, not the deepest depth over both', () => {
  const pts = pocketOutline({ x: 0, y: 0, w: 100, h: 50 }, [
    { x: 10, y: -4, w: 20, h: 4 }, // shallow, 10..30
    { x: 25, y: -9, w: 20, h: 9 }, // deep, 25..45
  ]);
  assert.ok(!pts.some(([x, y]) => x < 25 && y < -4), 'the shallow part stays shallow');
  assert.ok(pts.some(([x, y]) => x === 25 && y === -9));
  for (let i = 1; i < pts.length; i++) assert.notDeepEqual(pts[i], pts[i - 1], 'no repeated points');
  // no back-and-forth spike on the shared step line
  const xs25 = pts.filter(([x]) => x === 25).map(([, y]) => y);
  assert.deepEqual(xs25, [-4, -9]);
});

test('hatches never overlap and each has room for two turn-buttons', () => {
  const h = layoutHolder(HOLDER);
  assert.deepEqual(h.problems.filter((p) => p.level === 'error'), []);
  for (const a of PARTS) {
    assert.ok(h.parts[a].hatch.turnSpots.length >= 2, `${a}: ${h.parts[a].hatch.turnSpots.length} spots`);
    for (const b of PARTS) if (a < b) assert.ok(!overlaps(h.parts[a].hatch.rect, h.parts[b].hatch.rect), `${a}/${b}`);
  }
  const tight = copy();
  tight.gap = 5;
  assert.ok(layoutHolder(tight).problems.some((p) => p.level === 'error' && /hatch/.test(p.msg)));
});

test('the panel corner radius comes from params', () => {
  const p = copy();
  p.radius = 20;
  assert.match(sheet(sheets(layoutHolder(p)), 'front').svg, /A20 20/);
});

test('the hatch sheet wraps into rows no wider than the service maximum', () => {
  const h = layoutHolder(HOLDER);
  assert.ok(sheet(sheets(h), 'hatches').w <= 600);
  const narrow = sheet(sheets(h, { sheetW: 420 }), 'hatches');
  assert.ok(narrow.w <= 420, `width ${narrow.w}`);
});

test('the DRAFT label sits below every part', () => {
  const p = copy();
  p.parts.right.measured = false;
  for (const s of sheets(layoutHolder(p)).filter((s) => /hatches|base/.test(s.name))) {
    const y = Number(s.svg.match(/<text x="[\d.]+" y="([\d.]+)"[^>]*>DRAFT/)[1]);
    const bottoms = [...s.svg.matchAll(/data-cut="(?:hatch|base)"[^>]*d="([^"]+)"/g)]
      .flatMap((m) => [...m[1].matchAll(/[\d.]+ ([\d.]+)/g)].map((v) => Number(v[1])));
    assert.ok(y - 7 > Math.max(...bottoms), `${s.name}: label at ${y}, parts reach ${Math.max(...bottoms)}`);
  }
});

test('labels can be left out for services that only take cut paths', () => {
  for (const s of sheets(layoutHolder(HOLDER), { labels: false })) assert.doesNotMatch(s.svg, /<text/, s.name);
});

test('the base floor has vent slots', () => {
  assert.ok(layoutHolder(HOLDER).base.floorVents.length >= 4);
  assert.match(sheet(sheets(layoutHolder(HOLDER)), 'base').svg, /data-cut="floor-vent"/);
});

test('a low base gets a smaller cable hole that stays inside the back wall', () => {
  const p = copy();
  p.base.h = 40;
  const b = layoutHolder(p).base;
  const wallH = b.h - 2 * b.sheet;
  assert.ok(b.cableHole.r + 3 <= wallH / 2, `r ${b.cableHole.r} in a ${wallH} mm wall`);
  p.base.h = 30;
  p.base.insert = 12;
  assert.ok(layoutHolder(p).problems.some((e) => e.level === 'error' && /cable/.test(e.msg)));
});

test('CRE8 files: blue cut lines, red engraving, no text, 5 mm clear edge, no sticker', () => {
  const h = layoutHolder(HOLDER);
  const list = sheets(h, { service: 'cre8' });
  assert.deepEqual(list.map((s) => s.name), ['front', 'pocket', 'hatches', 'base']);
  for (const s of list) {
    assert.doesNotMatch(s.svg, /<text/, s.name);
    for (const el of s.svg.match(/<(path|circle)\b[^>]*>/g)) {
      assert.match(el, /data-engrave/.test(el) ? /stroke="#ff0000"/ : /stroke="#0000ff"/, `${s.name}: ${el.slice(0, 60)}`);
    }
    const coords = [...s.svg.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].flatMap((m) => [Number(m[1]), Number(m[2])]);
    assert.ok(Math.min(...coords) >= 5 - 1e-9, `${s.name} edge ${Math.min(...coords)}`);
  }
  const front = sheet(list, 'front');
  assert.ok(Math.abs(front.w - (h.panel.w + 10)) < 1e-9);
  // same outline as the default file, shifted by the edge
  const box = (svg) => {
    const d = svg.match(/data-cut="outline" d="([^"]+)"/)[1];
    const v = [...d.matchAll(/[MLA][^A-Z]*?([\d.]+) ([\d.]+)(?= [A-Z]|$)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    return [Math.min(...v.map((p) => p[0])), Math.min(...v.map((p) => p[1]))];
  };
  assert.deepEqual(box(front.svg), box(sheet(sheets(h), 'front').svg).map((v) => v + 5));
  assert.throws(() => sheets(h, { service: 'nope' }), /unknown service/);
});

test('every part gets an engraved assembly label', () => {
  const list = sheets(layoutHolder(HOLDER));
  const labels = (name) => (sheet(list, name).svg.match(/data-engrave="label"/g) || []).length;
  assert.equal(labels('front'), 1);
  assert.equal(labels('pocket'), 1);
  assert.equal(labels('hatches'), 5);
  assert.equal(labels('base'), 10);
  assert.equal(labels('sticker'), 0);
  for (const s of list) assert.deepEqual(s.missing, [], s.name);
  for (const s of sheets(layoutHolder(HOLDER), { labels: false })) assert.doesNotMatch(s.svg, /data-engrave/, s.name);
});

test('the front plate and hatches are drawn from behind, so labels land on the hidden face', () => {
  const h = layoutHolder(HOLDER);
  const list = sheets(h);
  // the Pixel (left) sits on the right of the mirrored front plate, the Redmi (right) on its left
  const x0 = (part) => Number(sheet(list, 'front').svg.match(new RegExp(`data-part="${part}" d="M([\\d.]+)`))[1]);
  assert.ok(x0('left') > h.panel.w / 2 && x0('right') < h.panel.w / 2);
  // the pocket plate is seen from the front, matching the sticker
  const p0 = Number(sheet(list, 'pocket').svg.match(/data-part="left" d="M([\d.]+)/)[1]);
  assert.ok(p0 < h.panel.w / 2);
  // dowels go through front and pocket plates, mirrored on the front plate
  const dowelsX = (name) => [...sheet(list, name).svg.matchAll(/data-cut="dowel" cx="([\d.]+)"/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  assert.equal(dowelsX('pocket').length, 4);
  assert.deepEqual(dowelsX('front'), dowelsX('pocket').map((x) => Math.round((h.panel.w - x) * 100) / 100).sort((a, b) => a - b));
  assert.doesNotMatch(sheet(list, 'sticker').svg, /dowel/);
});
