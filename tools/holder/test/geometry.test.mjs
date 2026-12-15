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
  near(h.panel.h, 74.8 + 15 + 164.3 + 15 + 73.8 + 70 + HOLDER.base.insert);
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
  near(p.top.window.y, p.top.device.y + HOLDER.clearance + s.y); // the device rests on the pocket floor
  near(p.top.window.w, s.w);
  near(p.top.window.h, s.h);
});

test('camera opening only when the lens is outside the window', () => {
  const p = layoutHolder(HOLDER).parts;
  for (const part of ['bottom', 'center']) assert.ok(p[part].cameraHole || p[part].windowNotches.length, part);
  for (const part of ['top', 'left', 'right']) {
    assert.equal(p[part].cameraHole, null);
    assert.equal(p[part].windowNotches.length, 0);
  }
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
  const draft = copy();
  draft.parts.right.measured = false;
  assert.equal(layoutHolder(draft).draft, true);
  const params = copy();
  for (const p of Object.values(params.parts)) p.measured = true;
  const h = layoutHolder(params);
  assert.equal(h.draft, false);
  assert.ok(!h.problems.some((e) => /unmeasured/.test(e.msg)));
});

test('base slot follows real sheet thickness', () => {
  const params = copy();
  Object.assign(params.sheets, { front: 5.8, pocket: 12.2, hatch: 6.1 });
  near(layoutHolder(params).base.slot.w, 5.8 + 12.2 + 0.4);
});

test('hatch is a frame: one opening over the back, a port slot and a power notch', () => {
  for (const [part, p] of Object.entries(layoutHolder(HOLDER).parts)) {
    assert.ok(p.hatch.portSlots.length >= 1, part);
    assert.ok(p.hatch.powerCut, part);
    assert.equal(p.hatch.vents, undefined, part);
    const o = p.hatch.opening, d = p.device;
    near(o.x - d.x, 6); near(o.y - d.y, 6); near(d.x + d.w - o.x - o.w, 6); near(d.y + d.h - o.y - o.h, 6);
  }
});

test('the frame stays one piece: slots and notches never reach the opening', () => {
  const gap = (a, b) => Math.hypot(Math.max(0, b.x - a.x - a.w, a.x - b.x - b.w), Math.max(0, b.y - a.y - a.h, a.y - b.y - b.h));
  for (const [part, p] of Object.entries(layoutHolder(HOLDER).parts)) {
    for (const c of [...p.hatch.portSlots, p.hatch.powerCut]) assert.ok(gap(c, p.hatch.opening) >= 3, part);
  }
});

// ---------------------------------------------------------------- final-review fixes
const EDGE_OF = { top: 'y', bottom: 'y', left: 'x', right: 'x' };

test('C-1: each port slot opens the hatch edge over the plug', () => {
  for (const [part, p] of Object.entries(layoutHolder(HOLDER).parts)) {
    const dev = p.device, hatch = p.hatch.rect;
    for (const [i, q] of HOLDER.parts[part].ports.entries()) {
      const s = p.hatch.portSlots[i];
      if (q.edge === 'right') { assert.ok(s.x <= dev.x + dev.w + 0.01, part); assert.ok(s.x + s.w > hatch.x + hatch.w, `${part} slot must open the hatch edge`); }
      if (q.edge === 'left') { assert.ok(s.x + s.w >= dev.x - 0.01, part); assert.ok(s.x < hatch.x, part); }
      if (q.edge === 'top') { assert.ok(s.y + s.h >= dev.y - 0.01, part); assert.ok(s.y < hatch.y, part); }
      if (q.edge === 'bottom') { assert.ok(s.y <= dev.y + dev.h + 0.01, part); assert.ok(s.y + s.h > hatch.y + hatch.h, part); }
      const along = EDGE_OF[q.edge] === 'x' ? [s.y, s.y + s.h, dev.y] : [s.x, s.x + s.w, dev.x];
      assert.ok(along[0] <= along[2] + q.at - 7 && along[1] >= along[2] + q.at + 7, `${part} slot covers the plug notch`);
    }
  }
});

test("C-1: no hatch covers another part's pocket or notch, rims stay at least 2 mm", () => {
  const h = layoutHolder(HOLDER);
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const [a, pa] of Object.entries(h.parts)) {
    for (const [b, pb] of Object.entries(h.parts)) {
      if (a === b) continue;
      for (const s of [pb.pocket, ...pb.notches]) assert.ok(!overlap(pa.hatch.rect, s), `hatch ${a} covers ${b}`);
    }
    const r = pa.hatch.rect, k = pa.pocket;
    assert.ok(Math.min(k.x - r.x, k.y - r.y, r.x + r.w - k.x - k.w, r.y + r.h - k.y - k.h) >= 2, `rim of ${a}`);
  }
});

test('I-3: power access opens the hatch edge, no thin sliver', () => {
  for (const [part, p] of Object.entries(layoutHolder(HOLDER).parts)) {
    const c = p.hatch.powerCut, r = p.hatch.rect;
    assert.ok(c, part);
    const opens = c.x < r.x || c.y < r.y || c.x + c.w > r.x + r.w || c.y + c.h > r.y + r.h;
    assert.ok(opens, `${part} power cut must open the hatch edge`);
  }
});

test('I-1: a camera opening never leaves less than 3 mm of wood to its window', () => {
  for (const [part, p] of Object.entries(layoutHolder(HOLDER).parts)) {
    if (!p.cameraHole) continue;
    const w = p.window, c = p.cameraHole;
    const dx = Math.max(w.x - c.x, 0, c.x - (w.x + w.w)), dy = Math.max(w.y - c.y, 0, c.y - (w.y + w.h));
    assert.ok(Math.hypot(dx, dy) - c.r >= 3, part);
  }
  // the defaults put the S9+ and Tab lenses close to their windows: they become window notches
  const p = layoutHolder(HOLDER).parts;
  for (const part of ['bottom', 'center']) {
    assert.equal(p[part].cameraHole, null, part);
    assert.equal(p[part].windowNotches.length, 1, part);
    const n = p[part].windowNotches[0], cam = p[part].camera;
    assert.ok(cam.x >= n.x && cam.x <= n.x + n.w && cam.y >= n.y && cam.y <= n.y + n.h, `${part} notch contains the lens`);
  }
});

test('I-1: a lens inside the window but within 2 mm of its edge is an error', () => {
  const params = copy();
  params.parts.top.camera = { x: params.parts.top.screen.x + 1, y: 37.4 };
  assert.ok(layoutHolder(params).problems.some((e) => e.level === 'error' && e.part === 'top' && /partly/.test(e.msg)));
});

test('I-5: a window or camera outside the device is an error', () => {
  const params = copy();
  params.parts.center.screen = { x: 11.35, y: 11.35, w: 141.6, h: 226.6 }; // landscape/portrait swap mistake
  assert.ok(layoutHolder(params).problems.some((e) => e.level === 'error' && e.part === 'center' && /window/.test(e.msg)));
  const p2 = copy();
  p2.parts.right.camera = { x: 100, y: 10 };
  assert.ok(layoutHolder(p2).problems.some((e) => e.level === 'error' && e.part === 'right' && /outside the device/.test(e.msg)));
});

test('I-4: the base holds the panel', () => {
  const h = layoutHolder(HOLDER);
  const { base } = h, s = HOLDER.sheets, t = base.sheet;
  near(base.slot.w, s.front + s.pocket + 0.4);
  assert.ok(base.w - 2 * t >= h.panel.w + 0.5, 'panel fits between the side walls');
  near(t + base.riser.h + base.slot.depth, base.h); // panel stands on the riser, `insert` deep
  near(base.cleat.h + t, base.slot.depth); // lid + cleat hold it over the full insert
  near(base.riser.w, base.w - 2 * t);
});

test('I-4: the bottom border stays visible above the base', () => {
  const h = layoutHolder(HOLDER);
  const lowest = Math.max(...Object.values(h.parts).map((p) => p.device.y + p.device.h));
  near(h.panel.h - lowest - h.base.slot.depth, HOLDER.border);
});
