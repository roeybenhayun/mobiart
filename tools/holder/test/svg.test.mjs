import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLDER } from '../../../web/js/holder/params.js';
import { layoutHolder } from '../../../web/js/holder/geometry.js';
import { sheets, oversize } from '../svg.mjs';

const r2 = (n) => Math.round(n * 100) / 100;
const byName = (list, base) => list.find((s) => s.name.replace(/-DRAFT$/, '') === base);
const measuredParams = () => {
  const p = structuredClone(HOLDER);
  for (const part of Object.values(p.parts)) part.measured = true;
  return p;
};

test('front sheet is 1:1 mm', () => {
  const h = layoutHolder(HOLDER);
  const front = byName(sheets(h), 'front');
  assert.match(front.svg, new RegExp(`width="${r2(h.panel.w)}mm"`));
  assert.match(front.svg, new RegExp(`viewBox="0 0 ${r2(h.panel.w)} ${r2(h.panel.h)}"`));
});

test('cut lines are red hairlines', () => {
  const front = byName(sheets(layoutHolder(HOLDER)), 'front');
  const shapes = front.svg.match(/<(path|circle)\b[^>]*data-cut[^>]*>/g);
  assert.ok(shapes.length > 0);
  for (const s of shapes) {
    assert.match(s, /stroke="#ff0000"/);
    assert.match(s, /stroke-width="0.1"/);
    assert.match(s, /fill="none"/);
  }
});

test('front has 5 windows and an opening for each bezel camera', () => {
  const h = layoutHolder(HOLDER);
  const front = byName(sheets(h), 'front');
  assert.equal(front.svg.match(/data-cut="window"/g).length, 5);
  for (const part of ['bottom', 'center']) {
    const hole = new RegExp(`data-cut="camera" data-part="${part}"`).test(front.svg);
    const d = front.svg.match(new RegExp(`data-cut="window" data-part="${part}" d="([^"]+)"`))[1];
    assert.ok(hole || (d.match(/L/g) || []).length > 4, `${part} has no camera opening`);
  }
});

test('I-4: base sheet has the riser and two cleats', () => {
  const base = byName(sheets(layoutHolder(HOLDER)), 'base');
  for (const name of ['base riser', 'base cleat front', 'base cleat back']) assert.ok(base.parts.some((p) => p.name === name), name);
});

test('C-1: hatch outlines are open where the cable and finger pass', () => {
  const hatches = byName(sheets(layoutHolder(HOLDER)), 'hatches');
  const outlines = hatches.svg.match(/<path data-cut="hatch"[^>]*d="([^"]+)"/g);
  assert.equal(outlines.length, 5);
  for (const o of outlines) assert.ok((o.match(/L/g) || []).length >= 11, 'each hatch outline has its U-cuts walked in');
  assert.doesNotMatch(hatches.svg, /data-cut="port"|data-cut="power"/);
});

test('pocket notches are part of the pocket path', () => {
  const pocket = byName(sheets(layoutHolder(HOLDER)), 'pocket');
  assert.equal(pocket.svg.match(/data-cut="pocket"/g).length, 5);
  assert.doesNotMatch(pocket.svg, /data-cut="notch"/);
  // the S9+ has a button relief and a port notch: its path has more than the 4 corners of a rect
  const s9 = pocket.svg.match(/<path data-cut="pocket" data-part="bottom" d="([^"]+)"/)[1];
  assert.ok((s9.match(/L/g) || []).length > 8, s9);
});

test('draft label until measured', () => {
  const draft = structuredClone(HOLDER);
  draft.parts.right.measured = false;
  for (const s of sheets(layoutHolder(draft))) {
    assert.match(s.name, /-DRAFT$/);
    assert.match(s.svg, /DRAFT/);
  }
  for (const s of sheets(layoutHolder(measuredParams()))) {
    assert.doesNotMatch(s.name, /DRAFT/);
    assert.doesNotMatch(s.svg, /DRAFT/);
  }
});

test('oversize parts are reported', () => {
  const list = sheets(layoutHolder(HOLDER));
  const problems = oversize(list, { w: 400, h: 400 });
  assert.ok(problems.every((p) => p.level === 'warn'));
  const names = problems.map((p) => p.part);
  assert.ok(names.includes('front') && names.includes('pocket'), JSON.stringify(names));
  assert.deepEqual(oversize(list, null), []);
});

test('all five sheets are produced, the sticker in black', () => {
  const list = sheets(layoutHolder(HOLDER));
  assert.deepEqual(list.map((s) => s.name.replace(/-DRAFT$/, '')).sort(), ['base', 'front', 'hatches', 'pocket', 'sticker']);
  const sticker = byName(list, 'sticker');
  assert.doesNotMatch(sticker.svg, /#ff0000/);
  assert.equal(sticker.svg.match(/data-cut="window"/g).length, 5);
});
