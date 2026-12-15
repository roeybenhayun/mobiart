import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

test('writes the five sheets and the parts list, and only replaces its own files', () => {
  const out = tmp();
  writeFileSync(join(out, 'keep-me.svg'), '<svg/>');
  const { written } = writeSheets(HOLDER, out);
  assert.equal(written.length, 6);
  const list = readFileSync(join(out, 'parts.md'), 'utf8');
  for (const name of ['front', 'pocket', 'hatch center', 'base floor', 'base side L', 'base cleat back']) assert.match(list, new RegExp(`\\| ${name} \\|`));
  assert.match(list, /\| pocket \| [\d.]+ × [\d.]+ \| 12 \| 1 \|/);
  writeSheets(HOLDER, out, { service: 'cre8' });
  assert.match(readFileSync(join(out, 'parts.md'), 'utf8'), /\| pocket \| [\d.]+ × [\d.]+ \| 6 \| 2 \|/);
  assert.ok(readdirSync(out).includes('keep-me.svg'));
});
