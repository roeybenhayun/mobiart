// Holder geometry → laser cut files (SVG, 1:1 in mm) and the sticker contour template.
// Convention: red 0.1 mm hairlines are cuts, blue lines are engraving (assembly labels), black is the
// sticker contour. A service profile can change that (CRE8: blue = cut, red = engrave, 5 mm clear edge).
//
// Labels are engraved on the face that ends up hidden: the front plate and the hatches are drawn
// mirrored (seen from behind), so the face the laser engraves is the back face of the front plate
// and the outside of each hatch, readable while assembling from behind. The parts themselves are
// identical; only which face lies up on the laser bed changes.
import { pocketOutline, hatchOutline } from '../../web/js/holder/geometry.js';
import { textPath, textWidth } from './font.mjs';

/** Laser service file conventions. `sheets` lists which sheets go to that service. */
export const SERVICES = {
  default: { cut: '#ff0000', engrave: '#0000ff', edge: 0, sheets: ['front', 'pocket', 'hatches', 'base', 'sticker'] },
  // https://c-r-e-8.nl/lasersnijden-amsterdam/ontwerprichtlijnen/ — cut RGB 0,0,255, line engraving
  // RGB 255,0,0, text as outlines (our labels are stroke paths), 5 mm from the edge
  cre8: { cut: '#0000ff', engrave: '#ff0000', edge: 5, sheets: ['front', 'pocket', 'hatches', 'base'] },
};

const DRAFT_STYLE = 'fill="#0000ff" font-family="sans-serif"';
const SPACING = 5;
const DRAFT_BAND = 10; // extra sheet height under the parts for the DRAFT label
const LABEL_CLEAR = 2.5; // engraving keeps this far from any cut line

const n = (v) => String(Math.round(v * 100) / 100);
const rect = (x, y, w, h) => ({ x, y, w, h });
const grow = (r, d) => rect(r.x - d, r.y - d, r.w + 2 * d, r.h + 2 * d);
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const circleBox = (c) => rect(c.x - c.r, c.y - c.r, 2 * c.r, 2 * c.r);
const svgDoc = (w, h, body) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}">\n${body}\n</svg>\n`;

/**
 * Drawing surface for one sheet: shapes are given in their own coordinates, shifted by (dx, dy) and,
 * when `mirrorW` is set, mirrored left-right within a sheet that wide.
 */
function surface({ cut, engrave, labels, mirrorW = 0 }) {
  const style = (color) => `stroke="${color}" stroke-width="0.1" fill="none"`;
  const X = (x) => (mirrorW ? mirrorW - x : x);
  const sweep = mirrorW ? 0 : 1;
  const out = [];
  const s = {
    out,
    missing: [], // labels that found no room
    roundRect(x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      if (r <= 0) return s.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
      const A = (px, py) => `A${n(r)} ${n(r)} 0 0 ${sweep} ${n(X(px))} ${n(py)}`;
      const P = (c, px, py) => `${c}${n(X(px))} ${n(py)}`;
      return [
        P('M', x + r, y), P('L', x + w - r, y), A(x + w, y + r), P('L', x + w, y + h - r), A(x + w - r, y + h),
        P('L', x + r, y + h), A(x, y + h - r), P('L', x, y + r), A(x + r, y), 'Z',
      ].join(' ');
    },
    poly: (pts, dx = 0, dy = 0) => `M${pts.map(([px, py]) => `${n(X(px + dx))} ${n(py + dy)}`).join(' L')} Z`,
    path: (attrs, d, color = cut) => out.push(`<path ${attrs} d="${d}" ${style(color)}/>`),
    circle: (attrs, c, color = cut) => out.push(`<circle ${attrs} cx="${n(X(c.x))}" cy="${n(c.y)}" r="${n(c.r)}" ${style(color)}/>`),
    /** Engraves `text` in the first free spot of `region` (unmirrored coords), largest size that fits. */
    label(text, region, blocked, sizes = [6, 5, 4, 3]) {
      if (!labels) return true;
      const clear = blocked.map((b) => grow(b, LABEL_CLEAR));
      for (const size of sizes) {
        const w = textWidth(text, size);
        for (let y = region.y; y + size <= region.y + region.h; y += 1) {
          for (let x = region.x; x + w <= region.x + region.w; x += 2) {
            if (clear.some((b) => overlaps(b, rect(x, y, w, size)))) continue;
            const left = mirrorW ? mirrorW - x - w : x; // text always reads normally on the engraved face
            out.push(`<path data-engrave="label" d="${textPath(text, left, y, size)}" ${style(engrave)}/>`);
            return true;
          }
        }
      }
      s.missing.push(text);
      return false;
    },
  };
  return s;
}

const draftLabel = (h, x, y) =>
  (h.draft ? [`<text x="${n(x)}" y="${n(y)}" font-size="7" ${DRAFT_STYLE}>DRAFT - unmeasured devices, do not order</text>`] : []);

/** Window and camera cuts of the front plate (also the sticker contour), panel coords + o. */
function windows(h, s, o, color) {
  const blocked = [];
  for (const part of Object.keys(h.parts)) {
    const { window: wdw, windowNotches, cameraHole } = h.parts[part];
    const d = windowNotches.length ? s.poly(pocketOutline(wdw, windowNotches), o, o) : s.roundRect(wdw.x + o, wdw.y + o, wdw.w, wdw.h, 3);
    s.path(`data-cut="window" data-part="${part}"`, d, color);
    blocked.push(rect(wdw.x + o, wdw.y + o, wdw.w, wdw.h), ...windowNotches.map((r) => rect(r.x + o, r.y + o, r.w, r.h)));
    if (cameraHole) {
      s.circle(`data-cut="camera" data-part="${part}"`, { ...cameraHole, x: cameraHole.x + o, y: cameraHole.y + o }, color);
      blocked.push(circleBox({ ...cameraHole, x: cameraHole.x + o, y: cameraHole.y + o }));
    }
  }
  return blocked;
}

function dowels(h, s, o) {
  return h.panel.dowels.map((c) => {
    const at = { ...c, x: c.x + o, y: c.y + o };
    s.circle('data-cut="dowel"', at);
    return circleBox(at);
  });
}

function panelSheet(h, profile, name, draw) {
  const o = profile.edge, W = h.panel.w + 2 * o, H = h.panel.h + 2 * o;
  const s = draw(o, W);
  return {
    body: [...s.out, ...draftLabel(h, 14 + o, h.panel.h - 12 + o)],
    w: W, h: H, missing: s.missing,
    parts: name ? [{ name, w: h.panel.w, h: h.panel.h }] : [],
  };
}

// the label goes in the top border, between the corner dowels
const borderRegion = (h, o) => rect(o + 40, o + 4, h.panel.w - 80, h.panel.h - h.base.slot.depth - 8);

function front(h, profile) {
  return panelSheet(h, profile, 'front', (o, W) => {
    const s = surface({ ...profile, mirrorW: W });
    s.path('data-cut="outline"', s.roundRect(o, o, h.panel.w, h.panel.h, h.panel.r));
    const blocked = [...windows(h, s, o, profile.cut), ...dowels(h, s, o)];
    s.label('A - FRONT PLATE - BACK SIDE - GLUE B HERE  ^ TOP', borderRegion(h, o), blocked);
    return s;
  });
}

function pocket(h, profile) {
  return panelSheet(h, profile, 'pocket', (o) => {
    const s = surface(profile);
    s.path('data-cut="outline"', s.roundRect(o, o, h.panel.w, h.panel.h, h.panel.r));
    const blocked = dowels(h, s, o);
    for (const [part, p] of Object.entries(h.parts)) {
      s.path(`data-cut="pocket" data-part="${part}"`, s.poly(pocketOutline(p.pocket, p.notches), o, o));
      blocked.push(...[p.pocket, ...p.notches].map((r) => rect(r.x + o, r.y + o, r.w, r.h)));
    }
    s.label('B - POCKET LAYER X2 - THIS SIDE TOWARDS A  ^ TOP', borderRegion(h, o), blocked);
    return s;
  });
}

function sticker(h) {
  const s = surface({ cut: '#000000', engrave: '#000000', labels: false });
  s.path('data-cut="outline"', s.roundRect(0, 0, h.panel.w, h.panel.h, h.panel.r), '#000000');
  windows(h, s, 0, '#000000');
  return { body: [...s.out, ...draftLabel(h, 14, h.panel.h - 12)], w: h.panel.w, h: h.panel.h, parts: [] };
}

/** Lays shapes out in rows no wider than maxW (wrapping): each gets `at`, its sheet origin. */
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

function hatches(h, profile, sheetW) {
  const items = Object.entries(h.parts).map(([part, p]) => ({ part, w: p.hatch.rect.w, h: p.hatch.rect.h, hatch: p.hatch }));
  const { placed, w, h: hh } = arrangeRows(items, sheetW);
  const s = surface({ ...profile, mirrorW: w }); // seen from behind: the engraved face is the outside
  for (const it of placed) {
    const r = it.hatch.rect, ox = it.at.x - r.x, oy = it.at.y - r.y;
    const t = (c) => ({ ...c, x: c.x + ox, y: c.y + oy });
    const cuts = [...it.hatch.portSlots, ...(it.hatch.powerCut ? [it.hatch.powerCut] : [])];
    s.path(`data-cut="hatch" data-part="${it.part}"`, s.poly(hatchOutline(r, cuts), ox, oy));
    const op = t(it.hatch.opening);
    s.path(`data-cut="opening" data-part="${it.part}"`, s.roundRect(op.x, op.y, op.w, op.h, 3));
    const blocked = [op, ...cuts.map((c) => t(c))];
    s.label(`${it.part} - ${h.parts[it.part].name}  ^`, rect(it.at.x + 3, it.at.y + 3, it.w - 6, it.h - 6), blocked, [4, 3.5, 3]);
  }
  return { body: [...s.out, ...draftLabel(h, SPACING, hh + 7)], w, h: hh + (h.draft ? DRAFT_BAND : 0), parts: placed.map((p) => ({ name: `hatch ${p.part}`, w: p.w, h: p.h })), missing: s.missing };
}

function baseParts(h, profile, sheetW) {
  const t = h.base.sheet;
  const { placed, w: sw, h: sh } = arrangeRows(h.base.pieces, sheetW);
  const s = surface(profile);
  for (const it of placed) {
    const { x: ox, y: oy } = it.at;
    s.path(`data-cut="base" data-part="${it.name}"`, s.poly(it.outline, ox, oy));
    const blocked = [];
    for (const hole of it.holes) {
      if (hole.c) { s.circle(`data-cut="${hole.cut}"`, { ...hole.c, x: hole.c.x + ox, y: hole.c.y + oy }); blocked.push(circleBox({ ...hole.c, x: hole.c.x + ox, y: hole.c.y + oy })); }
      if (hole.r) { s.path(`data-cut="${hole.cut}"`, s.roundRect(hole.r.x + ox, hole.r.y + oy, hole.r.w, hole.r.h, 3)); blocked.push(rect(hole.r.x + ox, hole.r.y + oy, hole.r.w, hole.r.h)); }
    }
    const inset = it.outline.length > 4 ? t + 1 : 2; // stay off the fingers
    s.label(it.label, rect(ox + inset, oy + inset, it.w - 2 * inset, it.h - 2 * inset), blocked, [5, 4, 3]);
  }
  return { body: [...s.out, ...draftLabel(h, SPACING, sh + 7)], w: sw, h: sh + (h.draft ? DRAFT_BAND : 0), parts: placed.map((p) => ({ name: p.name, w: p.w, h: p.h })), missing: s.missing };
}

/**
 * @param {{sheetW?: number, labels?: boolean, service?: string}} [opts] sheetW: widest sheet row (the
 *   service's maximum part width; default 600). labels: false leaves out the engraved assembly labels
 *   (the DRAFT warning stays). service: a key of SERVICES.
 * @returns {{name:string, w:number, h:number, svg:string, parts:{name:string,w:number,h:number}[], missing:string[]}[]}
 *   missing: labels that found no free spot on their part.
 */
export function sheets(h, { sheetW = 600, labels = true, service = 'default' } = {}) {
  const base = SERVICES[service];
  if (!base) throw new Error(`unknown service "${service}" (known: ${Object.keys(SERVICES).join(', ')})`);
  const profile = { ...base, labels };
  const suffix = h.draft ? '-DRAFT' : '';
  const makers = {
    front: () => front(h, profile),
    pocket: () => pocket(h, profile),
    hatches: () => hatches(h, profile, sheetW),
    base: () => baseParts(h, profile, sheetW),
    sticker: () => sticker(h),
  };
  return profile.sheets.map((name) => {
    const s = makers[name]();
    return { name: name + suffix, w: s.w, h: s.h, parts: s.parts, missing: s.missing ?? [], svg: svgDoc(s.w, s.h, s.body.join('\n')) };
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
