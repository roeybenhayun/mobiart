#!/usr/bin/env node
// Writes the holder's laser cut files and sticker template from web/js/holder/params.js.
//   node tools/holder/generate.mjs [--out holder-out]
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { HOLDER } from '../../web/js/holder/params.js';
import { layoutHolder } from '../../web/js/holder/geometry.js';
import { sheets, oversize } from './svg.mjs';

const i = process.argv.indexOf('--out');
const out = i > 0 ? process.argv[i + 1] : 'holder-out';
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (f.endsWith('.svg')) rmSync(join(out, f));

const holder = layoutHolder(HOLDER);
const list = sheets(holder);
for (const s of list) writeFileSync(join(out, `${s.name}.svg`), s.svg);

const problems = [...holder.problems, ...oversize(list, HOLDER.service.maxPart)];
console.log(`panel ${holder.panel.w.toFixed(1)} × ${holder.panel.h.toFixed(1)} mm · base ${holder.base.w.toFixed(1)} × ${holder.base.d} × ${holder.base.h} mm`);
console.log(`wrote ${list.map((s) => `${s.name}.svg`).join(', ')} to ${out}/`);
for (const p of problems) console.log(`${p.level === 'error' ? 'ERROR' : 'warn '} ${p.part}: ${p.msg}`);
if (holder.draft) console.log('DRAFT: measure every device (docs/holder/measuring.md) before ordering.');
process.exit(problems.some((p) => p.level === 'error') ? 1 : 0);
