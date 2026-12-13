import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLDER } from '../../../web/js/holder/params.js';
import { layoutHolder } from '../../../web/js/holder/geometry.js';

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const copy = () => structuredClone(HOLDER);
const right = (r) => r.x + r.w;
const bottom = (r) => r.y + r.h;

test('panel size from published defaults', () => {
  const h = layoutHolder(HOLDER);
  near(h.panel.w, 77.2 + 15 + 249.3 + 15 + 74.8 + 70);
  near(h.panel.h, 74.8 + 15 + 164.3 + 15 + 73.8 + 70);
});

test('gaps are 15 between device outlines', () => {
  const p = layoutHolder(HOLDER).parts;
  near(right(p.left.device) + 15, p.center.device.x);
  near(right(p.center.device) + 15, p.right.device.x);
  near(bottom(p.top.device) + 15, p.center.device.y);
  near(bottom(p.center.device) + 15, p.bottom.device.y);
});

test('window is the screen area', () => {
  const p = layoutHolder(HOLDER).parts;
  const s = HOLDER.parts.top.screen;
  near(p.top.window.x, p.top.device.x + s.x);
  near(p.top.window.y, p.top.device.y + s.y);
  near(p.top.window.w, s.w);
  near(p.top.window.h, s.h);
});

test('camera hole only when the lens is outside the window', () => {
  const p = layoutHolder(HOLDER).parts;
  for (const part of ['bottom', 'center']) {
    assert.ok(p[part].cameraHole, `${part} should have a hole`);
    near(p[part].cameraHole.r, 3);
  }
  for (const part of ['top', 'left', 'right']) assert.equal(p[part].cameraHole, null);
});

test('error when a camera is covered', () => {
  const params = copy();
  params.parts.top.camera = { x: 1, y: 1 };
  const errs = layoutHolder(params).problems.filter((e) => e.level === 'error');
  assert.ok(errs.some((e) => e.part === 'top'), JSON.stringify(errs));
});

test('error when a pocket web is thinner than 3 mm', () => {
  const params = copy();
  params.parts.center.ports = [{ edge: 'right', at: 82, plug: 14 }];
  const errs = layoutHolder(params).problems.filter((e) => e.level === 'error');
  assert.ok(errs.some((e) => e.part === 'center' && /web/.test(e.msg)), JSON.stringify(errs));
});

test('defaults build without errors', () => {
  const errs = layoutHolder(HOLDER).problems.filter((e) => e.level === 'error');
  assert.deepEqual(errs, []);
});

test('draft until all measured', () => {
  assert.equal(layoutHolder(HOLDER).draft, true);
  const params = copy();
  for (const p of Object.values(params.parts)) p.measured = true;
  const h = layoutHolder(params);
  assert.equal(h.draft, false);
  assert.ok(!h.problems.some((e) => /unmeasured/.test(e.msg)));
});

test('base slot follows real sheet thickness', () => {
  const params = copy();
  Object.assign(params.sheets, { front: 5.8, pocket: 12.2, hatch: 6.1 });
  near(layoutHolder(params).base.slot.w, 5.8 + 12.2 + 6.1 + 0.4);
});

test('hatch has a port slot and a power hole per device', () => {
  for (const [part, p] of Object.entries(layoutHolder(HOLDER).parts)) {
    assert.ok(p.hatch.portSlots.length >= 1, part);
    assert.ok(p.hatch.powerHole, part);
    assert.ok(p.hatch.vents.length > 0, part);
  }
});
