import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOLDER } from '../../../web/js/holder/params.js';
import { layoutHolder, wallFromHolder, mountsFromHolder, PARTS } from '../../../web/js/holder/geometry.js';

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const holder = layoutHolder(HOLDER);

test('wall slots are the windows', () => {
  const wall = wallFromHolder(holder);
  near(wall.slots.center.w, 226.6);
  near(wall.slots.left.h, 148.3);
  near(Math.min(...PARTS.map((p) => wall.slots[p].x)), 0);
  near(Math.min(...PARTS.map((p) => wall.slots[p].y)), 0);
  near(wall.width, Math.max(...PARTS.map((p) => wall.slots[p].x + wall.slots[p].w)));
});

test('layout.js uses the holder', async () => {
  const { ARRAY, CAMERA_MOUNTS } = await import('../../../web/js/layout.js');
  near(ARRAY.slots.center.w, 226.6);
  assert.equal(ARRAY.nose, undefined);
  assert.deepEqual(CAMERA_MOUNTS, mountsFromHolder(holder));
});

test('camera mounts match Kotlin', () => {
  const kt = readFileSync(new URL('../../../brain-core/src/main/kotlin/dev/mobiart/core/GazeFusion.kt', import.meta.url), 'utf8');
  const mounts = mountsFromHolder(holder);
  for (const part of PARTS) {
    const m = kt.match(new RegExp(`Position\\.${part.toUpperCase()} -> (-?[\\d.]+) to (-?[\\d.]+)`));
    assert.ok(m, `no Kotlin mount for ${part}`);
    assert.deepEqual([Number(m[1]), Number(m[2])], mounts[part], part);
  }
});

test('aquarium sand sits on the mouth and ledges at the ears', async () => {
  const { SAND_Y, LEDGE_Y } = await import('../../../web/js/scenes/aquarium.js');
  const { slots } = wallFromHolder(holder);
  const b = slots.bottom;
  assert.ok(SAND_Y > b.y + b.h * 0.85 && SAND_Y < b.y + b.h, `SAND_Y ${SAND_Y}`);
  const earBottom = slots.left.y + slots.left.h;
  assert.ok(LEDGE_Y < earBottom && LEDGE_Y > earBottom - 10, `LEDGE_Y ${LEDGE_Y}`);
});
