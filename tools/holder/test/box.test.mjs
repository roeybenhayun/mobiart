import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerBox, fingers, notchedOutline } from '../../../web/js/holder/box.js';
import { HOLDER } from '../../../web/js/holder/params.js';
import { layoutHolder } from '../../../web/js/holder/geometry.js';

/** Point in a rectilinear polygon (even-odd ray cast). */
function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < xj + ((y - yi) * (xi - xj)) / (yj - yi)) inside = !inside;
  }
  return inside;
}

test('fingers: odd count, equal, alternating, ends owned by the first piece', () => {
  for (const len of [38, 64, 168, 502]) {
    const f = fingers(6, 6 + len);
    assert.equal(f.length % 2, 1);
    assert.ok(f.length >= 3);
    assert.ok(f[0][2] && f[f.length - 1][2]);
    assert.ok(Math.abs(f[f.length - 1][1] - (6 + len)) < 1e-9);
  }
});

test('notchedOutline handles a notched corner and neighbouring notches', () => {
  const pts = notchedOutline(100, 50, [{ x: 0, y: 0, w: 6, h: 6 }, { x: 6, y: 0, w: 20, h: 6 }, { x: 40, y: 44, w: 20, h: 6 }]);
  assert.ok(inPoly(pts, 50, 25));
  assert.ok(!inPoly(pts, 3, 3) && !inPoly(pts, 20, 3) && !inPoly(pts, 50, 47));
  assert.ok(inPoly(pts, 30, 3) && inPoly(pts, 3, 10));
});

test('the base box pieces fill every joint exactly once', () => {
  const h = layoutHolder(HOLDER);
  const { w, d, h: bh, sheet: t, slot } = h.base;
  const box = fingerBox({ w, d, h: bh, t, slotZ: slot.z, slotW: slot.w });
  const owners = (X, Y, Z) => Object.entries(box).filter(([, p]) => {
    const [u, v, dep] = p.place(X, Y, Z);
    return dep > 0 && dep < t && u > 0 && u < p.w && v > 0 && v < p.h && inPoly(p.outline, u, v);
  }).map(([k]) => k);
  const inSlot = (X, Y, Z) => Z > bh - t && Y > slot.z && Y < slot.z + slot.w && X > t && X < w - t;
  const step = 0.97, off = 0.31; // never on a finger boundary
  let checked = 0;
  for (let X = off; X < w; X += step) {
    for (let Y = off; Y < d; Y += step) {
      for (let Z = off; Z < bh; Z += step) {
        const faces = (X < t || X > w - t) + (Y < t || Y > d - t) + (Z < t || Z > bh - t);
        if (faces < 2 || inSlot(X, Y, Z)) continue; // only the joints: within t of two faces
        const o = owners(X, Y, Z);
        assert.equal(o.length, 1, `${X.toFixed(2)},${Y.toFixed(2)},${Z.toFixed(2)} → ${o.join('+') || 'nothing'}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 10000, `${checked} points`);
});

test('base pieces carry labels and keep their holes clear of the fingers', () => {
  const { base } = layoutHolder(HOLDER);
  assert.equal(base.pieces.length, 10);
  const t = base.sheet;
  for (const p of base.pieces) {
    assert.ok(p.label, p.name);
    for (const hole of p.holes) {
      const r = hole.r ?? { x: hole.c.x - hole.c.r, y: hole.c.y - hole.c.r, w: 2 * hole.c.r, h: 2 * hole.c.r };
      assert.ok(r.x >= t + 3 && r.y >= t + 3 && r.x + r.w <= p.w - t - 3 && r.y + r.h <= p.h - t - 3, `${p.name} hole ${JSON.stringify(r)}`);
    }
  }
});

test('four dowel holes, one off the corner so a layer fits only one way round', () => {
  const { panel, parts } = layoutHolder(HOLDER);
  assert.equal(panel.dowels.length, 4);
  const mirrorX = panel.dowels.map((c) => `${(panel.w - c.x).toFixed(2)},${c.y.toFixed(2)}`);
  const own = new Set(panel.dowels.map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`));
  assert.ok(mirrorX.some((k) => !own.has(k)), 'not symmetric left-right');
  for (const c of panel.dowels) {
    for (const p of Object.values(parts)) {
      const k = p.pocket;
      const dx = Math.max(k.x - c.x, 0, c.x - (k.x + k.w)), dy = Math.max(k.y - c.y, 0, c.y - (k.y + k.h));
      assert.ok(Math.hypot(dx, dy) - c.r >= 3);
    }
  }
});
