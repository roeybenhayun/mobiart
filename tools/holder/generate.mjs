#!/usr/bin/env node
// Writes the holder's laser cut files and sticker template from web/js/holder/params.js.
//   node tools/holder/generate.mjs [--out holder-out] [--no-labels] [--service cre8]
// --no-labels: leave out the blue name labels, for services that only accept cut paths.
// --service cre8: CRE8's file rules (blue cut lines, no text, 5 mm edge, no sticker); default out holder-out/cre8.
// Nothing is written while the geometry has errors, so an unbuildable file can never be ordered.
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOLDER } from '../../web/js/holder/params.js';
import { layoutHolder } from '../../web/js/holder/geometry.js';
import { sheets, oversize, SERVICES } from './svg.mjs';

const SHEETS = ['front', 'pocket', 'hatches', 'base', 'sticker'];

/** @returns {{holder:Object, problems:Array, written:string[]}} */
export function writeSheets(params, out, { labels = true, service = 'default' } = {}) {
  const holder = layoutHolder(params);
  const list = sheets(holder, { sheetW: params.service.maxPart?.w ?? 600, labels, service });
  const problems = [
    ...holder.problems,
    ...oversize(list, params.service.maxPart),
    ...list.flatMap((s) => s.missing.map((text) => ({ level: 'warn', part: s.name, msg: `no room to engrave "${text}"` }))),
  ];
  mkdirSync(out, { recursive: true });
  // remove only our own previous files (final and draft names), never anything else in the folder
  for (const name of SHEETS) {
    for (const f of [`${name}.svg`, `${name}-DRAFT.svg`]) if (existsSync(join(out, f))) rmSync(join(out, f));
  }
  if (problems.some((p) => p.level === 'error')) return { holder, problems, written: [] };
  const written = list.map((s) => {
    writeFileSync(join(out, `${s.name}.svg`), s.svg);
    return `${s.name}.svg`;
  });
  return { holder, problems, written };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const service = arg('--service') ?? 'default';
  if (!SERVICES[service]) { console.error(`unknown service "${service}" (known: ${Object.keys(SERVICES).join(', ')})`); process.exit(2); }
  const out = arg('--out') ?? (service === 'default' ? 'holder-out' : join('holder-out', service));
  const { holder, problems, written } = writeSheets(HOLDER, out, { labels: !process.argv.includes('--no-labels'), service });
  console.log(`panel ${holder.panel.w.toFixed(1)} × ${holder.panel.h.toFixed(1)} mm · base ${holder.base.w.toFixed(1)} × ${holder.base.d} × ${holder.base.h} mm`);
  for (const p of problems) console.log(`${p.level === 'error' ? 'ERROR' : 'warn '} ${p.part}: ${p.msg}`);
  if (written.length) console.log(`wrote ${written.join(', ')} to ${out}/`);
  else console.log('nothing written: fix the errors above first.');
  if (service === 'cre8' && written.length) {
    console.log(`CRE8: material "populieren multiplex"; their stock goes up to 9 mm, so for the ${HOLDER.sheets.pocket} mm pocket layer order pocket.svg ${Math.ceil(HOLDER.sheets.pocket / HOLDER.sheets.front)}× in ${HOLDER.sheets.front} mm and glue the copies.`);
  }
  if (holder.draft) console.log('DRAFT: measure every device (docs/holder/measuring.md) before ordering.');
  process.exit(written.length ? 0 : 1);
}
