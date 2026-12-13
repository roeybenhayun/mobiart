import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HOLDER } from '../../../web/js/holder/params.js';
import { writeSheets } from '../generate.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'holder-'));

test('I-2: nothing is written when the geometry has errors', () => {
  const params = structuredClone(HOLDER);
  for (const p of Object.values(params.parts)) p.measured = true;
  params.parts.top.camera = { x: 1, y: 1 };
  const out = tmp();
  const { problems, written } = writeSheets(params, out);
  assert.ok(problems.some((p) => p.level === 'error'));
  assert.deepEqual(written, []);
  assert.deepEqual(readdirSync(out), []);
});

test('writes the five sheets and only replaces its own files', () => {
  const out = tmp();
  writeFileSync(join(out, 'keep-me.svg'), '<svg/>');
  const { written } = writeSheets(HOLDER, out);
  assert.equal(written.length, 5);
  assert.ok(readdirSync(out).includes('keep-me.svg'));
});
