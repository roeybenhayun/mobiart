// Holder geometry → laser cut files (SVG, 1:1 in mm) and the sticker contour template.
// Convention: red 0.1 mm hairlines are cuts, blue is engraving/labels, black is the sticker contour.

const CUT = 'stroke="#ff0000" stroke-width="0.1" fill="none"';
const STICKER = 'stroke="#000000" stroke-width="0.1" fill="none"';
const LABEL = 'fill="#0000ff" font-family="sans-serif"';
const SPACING = 5;
const EPS = 0.01;

const n = (v) => String(Math.round(v * 100) / 100);
const svgDoc = (w, h, body) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}">\n${body}\n</svg>\n`;

function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0) return `M${n(x)} ${n(y)} L${n(x + w)} ${n(y)} L${n(x + w)} ${n(y + h)} L${n(x)} ${n(y + h)} Z`;
  return [
    `M${n(x + r)} ${n(y)}`, `L${n(x + w - r)} ${n(y)}`, `A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}`,
    `L${n(x + w)} ${n(y + h - r)}`, `A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}`,
    `L${n(x + r)} ${n(y + h)}`, `A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}`,
    `L${n(x)} ${n(y + r)}`, `A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}`, 'Z',
  ].join(' ');
}

const circle = (c, style, attrs = '') => `<circle ${attrs} cx="${n(c.x)}" cy="${n(c.y)}" r="${n(c.r)}" ${style}/>`;
const label = (x, y, text, size = 6) => `<text x="${n(x)}" y="${n(y)}" font-size="${size}" ${LABEL}>${text}</text>`;

/** Which edge of `pocket` a notch rect sits on. */
function edgeOf(r, pocket) {
  if (r.y + r.h <= pocket.y + EPS) return 'top';
  if (r.y >= pocket.y + pocket.h - EPS) return 'bottom';
  if (r.x + r.w <= pocket.x + EPS) return 'left';
  return 'right';
}

/** Sorted, merged spans [a, b, depth] along one edge. */
function spans(list) {
  const out = [];
  for (const s of [...list].sort((p, q) => p[0] - q[0])) {
    const last = out[out.length - 1];
    if (last && s[0] <= last[1]) { last[1] = Math.max(last[1], s[1]); last[2] = Math.max(last[2], s[2]); } else out.push([...s]);
  }
  return out;
}

/** One closed outline: the pocket rectangle with every notch walked into its edge, clockwise. */
export function pocketPath(pocket, notches) {
  const { x, y, w, h } = pocket;
  const by = { top: [], right: [], bottom: [], left: [] };
  for (const r of notches) {
    const e = edgeOf(r, pocket);
    if (e === 'top' || e === 'bottom') by[e].push([Math.max(x, r.x), Math.min(x + w, r.x + r.w), r.h]);
    else by[e].push([Math.max(y, r.y), Math.min(y + h, r.y + r.h), r.w]);
  }
  const pts = [[x, y]];
  for (const [a, b, d] of spans(by.top)) pts.push([a, y], [a, y - d], [b, y - d], [b, y]);
  pts.push([x + w, y]);
  for (const [a, b, d] of spans(by.right)) pts.push([x + w, a], [x + w + d, a], [x + w + d, b], [x + w, b]);
  pts.push([x + w, y + h]);
  for (const [a, b, d] of spans(by.bottom).reverse()) pts.push([b, y + h], [b, y + h + d], [a, y + h + d], [a, y + h]);
  pts.push([x, y + h]);
  for (const [a, b, d] of spans(by.left).reverse()) pts.push([x, b], [x - d, b], [x - d, a], [x, a]);
  return `M${pts.map(([px, py]) => `${n(px)} ${n(py)}`).join(' L')} Z`;
}

function frontBody(h, style) {
  const PARTS = Object.keys(h.parts);
  const out = [`<path data-cut="outline" d="${roundRect(0, 0, h.panel.w, h.panel.h, 10)}" ${style}/>`];
  for (const part of PARTS) {
    const wdw = h.parts[part].window;
    out.push(`<path data-cut="window" data-part="${part}" d="${roundRect(wdw.x, wdw.y, wdw.w, wdw.h, 3)}" ${style}/>`);
    const hole = h.parts[part].cameraHole;
    if (hole) out.push(circle(hole, style, `data-cut="camera" data-part="${part}"`));
  }
  return out;
}

const draftLabel = (h, x, y) => (h.draft ? [label(x, y, 'DRAFT - unmeasured devices, do not order', 7)] : []);

function front(h) {
  return { body: [...frontBody(h, CUT), ...draftLabel(h, 14, h.panel.h - 12)], w: h.panel.w, h: h.panel.h, parts: [{ name: 'front', w: h.panel.w, h: h.panel.h }] };
}

function sticker(h) {
  return { body: [...frontBody(h, STICKER), ...draftLabel(h, 14, h.panel.h - 12)], w: h.panel.w, h: h.panel.h, parts: [] };
}

function pocket(h) {
  const body = [`<path data-cut="outline" d="${roundRect(0, 0, h.panel.w, h.panel.h, 10)}" ${CUT}/>`];
  for (const [part, p] of Object.entries(h.parts)) {
    body.push(`<path data-cut="pocket" data-part="${part}" d="${pocketPath(p.pocket, p.notches)}" ${CUT}/>`);
  }
  return { body: [...body, ...draftLabel(h, 14, h.panel.h - 12)], w: h.panel.w, h: h.panel.h, parts: [{ name: 'pocket', w: h.panel.w, h: h.panel.h }] };
}

/** Lays shapes out in a row (hatches) or a column (base parts), each translated to its own origin. */
function arrange(items, direction) {
  let cursor = SPACING;
  const placed = items.map((it) => {
    const at = direction === 'row' ? { x: cursor, y: SPACING } : { x: SPACING, y: cursor };
    cursor += (direction === 'row' ? it.w : it.h) + SPACING;
    return { ...it, at };
  });
  const w = direction === 'row' ? cursor : Math.max(...items.map((i) => i.w)) + 2 * SPACING;
  const hgt = direction === 'row' ? Math.max(...items.map((i) => i.h)) + 2 * SPACING : cursor;
  return { placed, w, h: hgt };
}

function hatches(h) {
  const items = Object.entries(h.parts).map(([part, p]) => ({ part, w: p.hatch.rect.w, h: p.hatch.rect.h, hatch: p.hatch }));
  const { placed, w, h: hh } = arrange(items, 'row');
  const body = [];
  for (const it of placed) {
    const ox = it.at.x - it.hatch.rect.x, oy = it.at.y - it.hatch.rect.y;
    const t = (c) => ({ ...c, x: c.x + ox, y: c.y + oy });
    body.push(`<path data-cut="hatch" data-part="${it.part}" d="${roundRect(it.at.x, it.at.y, it.w, it.h, 4)}" ${CUT}/>`);
    for (const v of it.hatch.vents) body.push(circle(t(v), CUT, 'data-cut="vent"'));
    for (const s of it.hatch.portSlots) body.push(`<path data-cut="port" d="${roundRect(s.x + ox, s.y + oy, s.w, s.h, 4)}" ${CUT}/>`);
    if (it.hatch.powerHole) body.push(circle(t(it.hatch.powerHole), CUT, 'data-cut="power"'));
    body.push(label(it.at.x + 6, it.at.y + 10, it.part));
  }
  return { body: [...body, ...draftLabel(h, SPACING, hh - 1)], w, h: hh + (h.draft ? 8 : 0), parts: placed.map((p) => ({ name: `hatch ${p.part}`, w: p.w, h: p.h })) };
}

function baseParts(h) {
  const { w, d, h: bh, sheet: t, slot } = h.base;
  const wallH = bh - 2 * t;
  const lidBack = d - slot.z - slot.w;
  const items = [
    { name: 'base floor', w, h: d, holes: [] },
    { name: 'base front', w, h: wallH, holes: [] },
    {
      name: 'base back', w, h: wallH,
      holes: [
        { c: { x: w / 2, y: wallH / 2, r: 15 } },
        ...[-0.35, -0.2, 0.2, 0.35].map((f) => ({ r: { x: w / 2 + f * w - 20, y: wallH / 2 - 5, w: 40, h: 10 } })),
      ],
    },
    { name: 'base side L', w: d - 2 * t, h: wallH, holes: [] },
    { name: 'base side R', w: d - 2 * t, h: wallH, holes: [] },
    { name: 'base lid front', w, h: slot.z, holes: [] },
    { name: 'base lid back', w, h: lidBack, holes: [{ r: { x: w / 2 - 60, y: Math.max(t, (lidBack - 40) / 2), w: 120, h: Math.min(40, lidBack - 2 * t) } }] },
  ];
  const { placed, w: sw, h: sh } = arrange(items, 'column');
  const body = [];
  for (const it of placed) {
    body.push(`<path data-cut="base" d="${roundRect(it.at.x, it.at.y, it.w, it.h, 0)}" ${CUT}/>`);
    for (const hole of it.holes) {
      if (hole.c) body.push(circle({ x: hole.c.x + it.at.x, y: hole.c.y + it.at.y, r: hole.c.r }, CUT, 'data-cut="cable"'));
      if (hole.r) body.push(`<path data-cut="opening" d="${roundRect(hole.r.x + it.at.x, hole.r.y + it.at.y, hole.r.w, hole.r.h, 3)}" ${CUT}/>`);
    }
    body.push(label(it.at.x + 4, it.at.y + 8, it.name, 5));
  }
  return { body: [...body, ...draftLabel(h, sw / 2, sh - 1)], w: sw, h: sh + (h.draft ? 8 : 0), parts: placed.map((p) => ({ name: p.name, w: p.w, h: p.h })) };
}

/**
 * @returns {{name:string, w:number, h:number, svg:string, parts:{name:string,w:number,h:number}[]}[]}
 */
export function sheets(h) {
  const suffix = h.draft ? '-DRAFT' : '';
  return Object.entries({ front, pocket, hatches, base: baseParts, sticker }).map(([name, make]) => {
    const s = make(h);
    return { name: name + suffix, w: s.w, h: s.h, parts: s.parts, svg: svgDoc(s.w, s.h, s.body.join('\n')) };
  });
}

/** Parts bigger than the service's maximum (either orientation). */
export function oversize(list, maxPart) {
  if (!maxPart) return [];
  const fits = (p) => (p.w <= maxPart.w && p.h <= maxPart.h) || (p.h <= maxPart.w && p.w <= maxPart.h);
  return list.flatMap((s) => s.parts.filter((p) => !fits(p)).map((p) => ({
    level: 'warn',
    part: p.name,
    msg: `${n(p.w)} × ${n(p.h)} mm is larger than the service maximum ${maxPart.w} × ${maxPart.h} mm`,
  })));
}
