// Holder geometry → laser cut files (SVG, 1:1 in mm) and the sticker contour template.
// Convention: red 0.1 mm hairlines are cuts, blue is engraving/labels, black is the sticker contour.
// A service profile can change that (CRE8: blue = cut, red = engrave, no text, 5 mm clear edge).
import { pocketOutline, hatchOutline } from '../../web/js/holder/geometry.js';

/** Laser service file conventions. `sheets` lists which sheets go to that service. */
export const SERVICES = {
  default: { cut: '#ff0000', labels: true, edge: 0, sheets: ['front', 'pocket', 'hatches', 'base', 'sticker'] },
  // https://c-r-e-8.nl/lasersnijden-amsterdam/ontwerprichtlijnen/ — cut RGB 0,0,255; text as outlines; 5 mm from the edge
  cre8: { cut: '#0000ff', labels: false, edge: 5, sheets: ['front', 'pocket', 'hatches', 'base'] },
};

let CUT = 'stroke="#ff0000" stroke-width="0.1" fill="none"';
let EDGE = 0; // clear margin around the full-panel sheets (hatches and base already keep SPACING)
const STICKER = 'stroke="#000000" stroke-width="0.1" fill="none"';
const LABEL = 'fill="#0000ff" font-family="sans-serif"';
const SPACING = 5;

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
let withLabels = true;
const label = (x, y, text, size = 6) => !withLabels ? '' : `<text x="${n(x)}" y="${n(y)}" font-size="${size}" ${LABEL}>${text}</text>`;

const polyPath = (pts, dx = 0, dy = 0) => `M${pts.map(([px, py]) => `${n(px + dx)} ${n(py + dy)}`).join(' L')} Z`;

const outlinePath = (h) => `<path data-cut="outline" d="${roundRect(EDGE, EDGE, h.panel.w, h.panel.h, h.panel.r)}" `;

function frontBody(h, style) {
  const PARTS = Object.keys(h.parts);
  const o = EDGE;
  const out = [`${outlinePath(h)}${style}/>`];
  for (const part of PARTS) {
    const { window: wdw, windowNotches } = h.parts[part];
    const d = windowNotches.length ? polyPath(pocketOutline(wdw, windowNotches), o, o) : roundRect(wdw.x + o, wdw.y + o, wdw.w, wdw.h, 3);
    out.push(`<path data-cut="window" data-part="${part}" d="${d}" ${style}/>`);
    const hole = h.parts[part].cameraHole;
    if (hole) out.push(circle({ ...hole, x: hole.x + o, y: hole.y + o }, style, `data-cut="camera" data-part="${part}"`));
  }
  return out;
}

const draftLabel = (h, x, y) =>
  (h.draft ? [`<text x="${n(x)}" y="${n(y)}" font-size="7" ${LABEL}>DRAFT - unmeasured devices, do not order</text>`] : []);
const DRAFT_BAND = 10; // extra sheet height under the parts for the DRAFT label

const panelSheet = (h, body) => ({
  body: [...body, ...draftLabel(h, 14 + EDGE, h.panel.h - 12 + EDGE)],
  w: h.panel.w + 2 * EDGE, h: h.panel.h + 2 * EDGE,
});

function front(h) {
  return { ...panelSheet(h, frontBody(h, CUT)), parts: [{ name: 'front', w: h.panel.w, h: h.panel.h }] };
}

function sticker(h) {
  return { body: [...frontBody(h, STICKER), ...draftLabel(h, 14, h.panel.h - 12)], w: h.panel.w, h: h.panel.h, parts: [] };
}

function pocket(h) {
  const body = [`${outlinePath(h)}${CUT}/>`];
  for (const [part, p] of Object.entries(h.parts)) {
    body.push(`<path data-cut="pocket" data-part="${part}" d="${polyPath(pocketOutline(p.pocket, p.notches), EDGE, EDGE)}" ${CUT}/>`);
  }
  return { ...panelSheet(h, body), parts: [{ name: 'pocket', w: h.panel.w, h: h.panel.h }] };
}

/** Lays shapes out in rows no wider than maxW (wrapping), each translated to its own origin. */
function arrangeRows(items, maxW) {
  let x = SPACING, y = SPACING, rowH = 0, w = 0;
  const placed = items.map((it) => {
    if (x > SPACING && x + it.w + SPACING > maxW) { x = SPACING; y += rowH + SPACING; rowH = 0; }
    const at = { x, y };
    x += it.w + SPACING;
    w = Math.max(w, x);
    rowH = Math.max(rowH, it.h);
    return { ...it, at };
  });
  return { placed, w, h: y + rowH + SPACING };
}

/** Lays shapes out in a column, each translated to its own origin. */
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

function hatches(h, sheetW) {
  const items = Object.entries(h.parts).map(([part, p]) => ({ part, w: p.hatch.rect.w, h: p.hatch.rect.h, hatch: p.hatch }));
  const { placed, w, h: hh } = arrangeRows(items, sheetW);
  const body = [];
  for (const it of placed) {
    const ox = it.at.x - it.hatch.rect.x, oy = it.at.y - it.hatch.rect.y;
    const t = (c) => ({ ...c, x: c.x + ox, y: c.y + oy });
    const cuts = [...it.hatch.portSlots, ...(it.hatch.powerCut ? [it.hatch.powerCut] : [])];
    body.push(`<path data-cut="hatch" data-part="${it.part}" d="${polyPath(hatchOutline(it.hatch.rect, cuts), ox, oy)}" ${CUT}/>`);
    for (const v of it.hatch.vents) body.push(circle(t(v), CUT, 'data-cut="vent"'));
    body.push(label(it.at.x + 6, it.at.y + 10, it.part));
  }
  return { body: [...body, ...draftLabel(h, SPACING, hh + 7)], w, h: hh + (h.draft ? DRAFT_BAND : 0), parts: placed.map((p) => ({ name: `hatch ${p.part}`, w: p.w, h: p.h })) };
}

function baseParts(h) {
  const { w, d, h: bh, sheet: t, slot } = h.base;
  const wallH = bh - 2 * t;
  const lidBack = d - slot.z - slot.w;
  const items = [
    { name: 'base front', w, h: wallH, holes: [] },
    { name: 'base floor', w, h: d, holes: h.base.floorVents.map((r) => ({ r, cut: 'floor-vent' })) },
    {
      name: 'base back', w, h: wallH,
      holes: [
        { c: { x: w / 2, y: wallH / 2, r: h.base.cableHole.r } },
        ...[-0.35, -0.2, 0.2, 0.35].map((f) => ({ r: { x: w / 2 + f * w - 20, y: wallH / 2 - 5, w: 40, h: 10 } })),
      ],
    },
    { name: 'base side L', w: d - 2 * t, h: wallH, holes: [] },
    { name: 'base side R', w: d - 2 * t, h: wallH, holes: [] },
    { name: 'base lid front', w, h: slot.z, holes: [] },
    { name: 'base lid back', w, h: lidBack, holes: [{ r: { x: w / 2 - 60, y: Math.max(t, (lidBack - 40) / 2), w: 120, h: Math.min(40, lidBack - 2 * t) } }] },
    { name: 'base riser', w: h.base.riser.w, h: h.base.riser.h, holes: [] },
    { name: 'base cleat front', w: h.base.cleat.w, h: h.base.cleat.h, holes: [] },
    { name: 'base cleat back', w: h.base.cleat.w, h: h.base.cleat.h, holes: [] },
  ];
  const { placed, w: sw, h: sh } = arrange(items, 'column');
  const body = [];
  for (const it of placed) {
    body.push(`<path data-cut="base" d="${roundRect(it.at.x, it.at.y, it.w, it.h, 0)}" ${CUT}/>`);
    for (const hole of it.holes) {
      if (hole.c) body.push(circle({ x: hole.c.x + it.at.x, y: hole.c.y + it.at.y, r: hole.c.r }, CUT, 'data-cut="cable"'));
      if (hole.r) body.push(`<path data-cut="${hole.cut ?? 'opening'}" d="${roundRect(hole.r.x + it.at.x, hole.r.y + it.at.y, hole.r.w, hole.r.h, 3)}" ${CUT}/>`);
    }
    body.push(label(it.at.x + 4, it.at.y + 8, it.name, 5));
  }
  return { body: [...body, ...draftLabel(h, SPACING, sh + 7)], w: sw, h: sh + (h.draft ? DRAFT_BAND : 0), parts: placed.map((p) => ({ name: p.name, w: p.w, h: p.h })) };
}

/**
 * @param {{sheetW?: number, labels?: boolean, service?: string}} [opts] sheetW: widest sheet row (the
 *   service's maximum part width; default 600). labels: false leaves out the blue name labels (the
 *   DRAFT warning stays) for services that only accept cut paths. service: a key of SERVICES.
 * @returns {{name:string, w:number, h:number, svg:string, parts:{name:string,w:number,h:number}[]}[]}
 */
export function sheets(h, { sheetW = 600, labels = true, service = 'default' } = {}) {
  const profile = SERVICES[service];
  if (!profile) throw new Error(`unknown service "${service}" (known: ${Object.keys(SERVICES).join(', ')})`);
  const suffix = h.draft ? '-DRAFT' : '';
  withLabels = labels && profile.labels;
  CUT = `stroke="${profile.cut}" stroke-width="0.1" fill="none"`;
  EDGE = profile.edge;
  const makers = { front, pocket, hatches: (x) => hatches(x, sheetW), base: baseParts, sticker };
  return profile.sheets.map((name) => [name, makers[name]]).map(([name, make]) => {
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
