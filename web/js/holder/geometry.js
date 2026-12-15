// Holder geometry: params (see params.js) → every shape the cut files, the 3D preview and the wall
// layout need. Pure and shared by the browser and Node. Panel coordinates: millimetres, origin at the
// panel's top-left, x right, y down, as seen from the front.
import { fingerBox } from './box.js';

export const PARTS = ['top', 'left', 'center', 'right', 'bottom'];
const BUTTON_RELIEF = 4; // depth of a side-button notch
const PORT_NOTCH_W = 14; // width of a plug notch along the edge
const MIN_WEB = 3; // thinnest wood allowed anywhere (between pockets, around holes)
const LENS_MARGIN = 2; // a lens closer than this to its window edge is partly behind wood
const HATCH_MARGIN = 6; // hatch overlaps the pocket by this much where nothing is in the way
const HATCH_MIN_RIM = 2; // ...and never less than this
const VENT = { r: 5, pitch: 22, inset: 12 };
const PORT_CUT = { along: 18, inside: 4 }; // U-slot over the plug: 18 wide, from 4 mm inside the device edge to the hatch edge
const POWER_CUT = { along: 14, inside: 4 }; // U-notch at the power button
const TURN = 12; // footprint of a picture-frame turn-button screwed beside a hatch
const CABLE_HOLE = { r: 15, min: 7 }; // mains cable hole in the base's back wall
const FLOOR_VENT = { w: 40, h: 10 }; // slots in the base floor, behind the riser, under the charger
// alignment dowels through the front and pocket plates; one sits off the corner so a layer only fits one way round
const DOWEL = { d: 6, inset: 12, offset: 18 };

const rect = (x, y, w, h) => ({ x, y, w, h });
const EPS = 0.01;
const grow = (r, d) => rect(r.x - d, r.y - d, r.w + 2 * d, r.h + 2 * d);
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const contains = (outer, r) => r.x >= outer.x - EPS && r.y >= outer.y - EPS && r.x + r.w <= outer.x + outer.w + EPS && r.y + r.h <= outer.y + outer.h + EPS;
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Point on a device edge, `at` mm along it (from the top for left/right, from the left for top/bottom). */
function edgePoint(dev, edge, at) {
  switch (edge) {
    case 'top': return { x: dev.x + at, y: dev.y };
    case 'bottom': return { x: dev.x + at, y: dev.y + dev.h };
    case 'left': return { x: dev.x, y: dev.y + at };
    case 'right': return { x: dev.x + dev.w, y: dev.y + at };
    default: throw new Error(`unknown edge ${edge}`);
  }
}

/** A notch on `edge` of `pocket`, spanning [a, b] along the edge (device coords) and `depth` outward. */
function notch(pocket, dev, edge, a, b, depth) {
  const len = b - a;
  switch (edge) {
    case 'top': return rect(dev.x + a, pocket.y - depth, len, depth);
    case 'bottom': return rect(dev.x + a, pocket.y + pocket.h, len, depth);
    case 'left': return rect(pocket.x - depth, dev.y + a, depth, len);
    case 'right': return rect(pocket.x + pocket.w, dev.y + a, depth, len);
    default: throw new Error(`unknown edge ${edge}`);
  }
}

/**
 * A cut open to the hatch's edge: `along` wide, centred `at` along the device edge, from `inside` mm
 * inside the device edge out past the hatch edge (so the cable or finger passes with the hatch closed,
 * and the hatch lifts off over a plugged-in cable).
 */
function edgeCut(dev, hatch, edge, at, { along, inside: inMM }) {
  const p = edgePoint(dev, edge, at);
  const past = 1;
  switch (edge) {
    case 'right': return rect(p.x - inMM, p.y - along / 2, hatch.x + hatch.w + past - (p.x - inMM), along);
    case 'left': return rect(hatch.x - past, p.y - along / 2, p.x + inMM - (hatch.x - past), along);
    case 'top': return rect(p.x - along / 2, hatch.y - past, along, p.y + inMM - (hatch.y - past));
    case 'bottom': return rect(p.x - along / 2, p.y - inMM, along, hatch.y + hatch.h + past - (p.y - inMM));
    default: throw new Error(`unknown edge ${edge}`);
  }
}

function rectGap(a, b) {
  const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
  return Math.hypot(dx, dy);
}
const circleBox = (c) => rect(c.x - c.r, c.y - c.r, 2 * c.r, 2 * c.r);
const pointGap = (p, r) => Math.hypot(Math.max(r.x - p.x, 0, p.x - (r.x + r.w)), Math.max(r.y - p.y, 0, p.y - (r.y + r.h)));

/** First free TURN×TURN spot just outside each side of a hatch: [{side, rect}], at most one per side. */
function turnSpots(h, usable, blocked) {
  const out = [];
  const sides = {
    top: (v) => rect(v, h.y - 0.5 - TURN, TURN, TURN),
    bottom: (v) => rect(v, h.y + h.h + 0.5, TURN, TURN),
    left: (v) => rect(h.x - 0.5 - TURN, v, TURN, TURN),
    right: (v) => rect(h.x + h.w + 0.5, v, TURN, TURN),
  };
  for (const [side, at] of Object.entries(sides)) {
    const [from, len] = side === 'top' || side === 'bottom' ? [h.x, h.w] : [h.y, h.h];
    for (let v = from; v <= from + len - TURN; v += 2) {
      const r = at(v);
      if (contains(usable, r) && !blocked.some((b) => overlaps(b, r))) { out.push({ side, rect: r }); break; }
    }
  }
  return out;
}

/** Two rows of slots in the floor (w wide, d deep, y from the front), behind the panel's riser. */
function floorVents(w, d, behind, t) {
  const ys = [behind + (d - t - behind) / 3, behind + (2 * (d - t - behind)) / 3];
  return ys.flatMap((y) => [-0.3, -0.1, 0.1, 0.3].map((f) => rect(w / 2 + f * w - FLOOR_VENT.w / 2, y - FLOOR_VENT.h / 2, FLOOR_VENT.w, FLOOR_VENT.h)));
}

/**
 * The base box as flat pieces: finger-jointed shell plus the plain riser and cleats glued inside.
 * Each: { name, label, w, h, outline: [[x, y]], holes: [{ c } | { r, cut }] } in the piece's own
 * coordinates, drawn with the engraved (hidden) face up.
 */
function basePieces(base, t) {
  const { w, d, h, slot } = base;
  const box = fingerBox({ w, d, h, t, slotZ: slot.z, slotW: slot.w });
  const lidBack = box.lidB.h;
  const plain = (pw, ph) => [[0, 0], [pw, 0], [pw, ph], [0, ph]];
  const piece = (name, label, key, holes = []) => ({ name, label, w: box[key].w, h: box[key].h, outline: box[key].outline, holes });
  return [
    piece('base front', 'FRONT WALL - INSIDE  ^ TOP', 'front'),
    piece('base floor', 'FLOOR - INSIDE  ^ FRONT', 'floor', base.floorVents.map((r) => ({ r, cut: 'floor-vent' }))),
    piece('base back', 'BACK WALL - INSIDE  ^ TOP', 'back', [
      { c: { x: w / 2, y: h / 2, r: base.cableHole.r }, cut: 'cable' },
      ...[-0.35, -0.2, 0.2, 0.35].map((f) => ({ r: rect(w / 2 + f * w - 20, h / 2 - 5, 40, 10), cut: 'opening' })),
    ]),
    piece('base side L', 'LEFT SIDE - INSIDE  < FRONT  ^ TOP', 'sideL'),
    piece('base side R', 'RIGHT SIDE - INSIDE  FRONT >  ^ TOP', 'sideR'),
    piece('base lid front', 'LID FRONT - UNDERSIDE  ^ FRONT', 'lidF'),
    piece('base lid back', 'LID BACK - UNDERSIDE  ^ FRONT', 'lidB', [
      { r: rect(w / 2 - 60, Math.max(2 * t, (lidBack - 40) / 2), 120, Math.min(40, lidBack - 4 * t)), cut: 'opening' },
    ]),
    { name: 'base riser', label: 'RISER', w: base.riser.w, h: base.riser.h, outline: plain(base.riser.w, base.riser.h), holes: [] },
    { name: 'base cleat front', label: 'CLEAT FRONT', w: base.cleat.w, h: base.cleat.h, outline: plain(base.cleat.w, base.cleat.h), holes: [] },
    { name: 'base cleat back', label: 'CLEAT BACK', w: base.cleat.w, h: base.cleat.h, outline: plain(base.cleat.w, base.cleat.h), holes: [] },
  ];
}

/** Places the devices in the face layout (spec §5.1) and returns their outlines in panel coords. */
function place(params) {
  const { gap, border } = params;
  const o = Object.fromEntries(PARTS.map((p) => [p, params.parts[p].outline]));
  const cx = border + o.left.w + gap;
  const cy = border + o.top.h + gap;
  const dev = {
    center: rect(cx, cy, o.center.w, o.center.h),
    left: rect(border, cy + (o.center.h - o.left.h) / 2, o.left.w, o.left.h),
    right: rect(cx + o.center.w + gap, cy + (o.center.h - o.right.h) / 2, o.right.w, o.right.h),
    top: rect(cx + (o.center.w - o.top.w) / 2, border, o.top.w, o.top.h),
    bottom: rect(cx + (o.center.w - o.bottom.w) / 2, cy + o.center.h + gap, o.bottom.w, o.bottom.h),
  };
  // the ears may be taller than the tablet: shift everything down so nothing crosses the border
  const minY = Math.min(...PARTS.map((p) => dev[p].y));
  if (minY < border) for (const p of PARTS) dev[p].y += border - minY;
  return dev;
}

/**
 * The camera opening in the front plate. A lens inside its window needs nothing. A lens in a bezel
 * gets a round hole, unless that would leave less than MIN_WEB of wood to the window: then the window
 * is extended with a notch around the lens instead (no fragile sliver).
 */
function cameraOpening(camera, window, r) {
  const gap = pointGap(camera, window) - r;
  if (gap >= MIN_WEB) return { hole: { ...camera, r }, notches: [] };
  let n;
  if (camera.x < window.x) n = rect(camera.x - r, camera.y - r, window.x - (camera.x - r), 2 * r);
  else if (camera.x > window.x + window.w) n = rect(window.x + window.w, camera.y - r, camera.x + r - (window.x + window.w), 2 * r);
  else if (camera.y < window.y) n = rect(camera.x - r, camera.y - r, 2 * r, window.y - (camera.y - r));
  else n = rect(camera.x - r, window.y + window.h, 2 * r, camera.y + r - (window.y + window.h));
  return { hole: null, notches: [n] };
}

/**
 * @returns {{panel:{w:number,h:number}, parts:Object, base:Object, problems:Array, draft:boolean}}
 */
export function layoutHolder(params) {
  const problems = [];
  const err = (part, msg) => problems.push({ level: 'error', part, msg });
  const devices = place(params);
  const parts = {};

  // front: windows, camera openings, pockets and notches
  for (const part of PARTS) {
    const p = params.parts[part];
    const dev = devices[part];
    // the device rests on the pocket floor, `clearance` lower than the centred outline
    const seated = rect(dev.x, dev.y + params.clearance, dev.w, dev.h);
    const window = rect(seated.x + p.screen.x, seated.y + p.screen.y, p.screen.w, p.screen.h);
    const pocket = grow(dev, params.clearance);
    const camera = { x: seated.x + p.camera.x, y: seated.y + p.camera.y };

    if (!contains(seated, window)) err(part, `${p.device}: the screen window reaches outside the device outline (check screen x/y/w/h; landscape devices swap w and h)`);
    if (!inside(camera, seated)) err(part, `${p.device}: the front camera is outside the device outline`);

    let cameraHole = null, windowNotches = [];
    if (inside(camera, window)) {
      if (pointGap(camera, grow(window, -LENS_MARGIN)) > 0) err(part, `${p.device}: the lens is within ${LENS_MARGIN} mm of its window edge and would be partly covered`);
    } else if (params.cameraHoles.includes(part)) {
      ({ hole: cameraHole, notches: windowNotches } = cameraOpening(camera, window, params.cameraHoleD / 2));
    } else {
      err(part, `${p.device}: front camera is outside the window and has no hole (add it to cameraHoles)`);
    }

    const notches = [
      ...p.buttons.map((b) => notch(pocket, dev, b.edge, b.from, b.to, BUTTON_RELIEF)),
      ...p.ports.map((q) => notch(pocket, dev, q.edge, q.at - PORT_NOTCH_W / 2, q.at + PORT_NOTCH_W / 2, q.plug)),
    ];
    parts[part] = { device: dev, name: p.device, window, windowNotches, pocket, notches, camera, cameraHole };
    if (!p.measured) problems.push({ level: 'warn', part, msg: `${p.device}: unmeasured, using published sizes` });
  }

  // wood left between neighbouring pockets once the notches are cut
  for (let i = 0; i < PARTS.length; i++) {
    for (let j = i + 1; j < PARTS.length; j++) {
      const a = PARTS[i], b = PARTS[j];
      let web = Infinity;
      for (const ra of [parts[a].pocket, ...parts[a].notches]) {
        for (const rb of [parts[b].pocket, ...parts[b].notches]) web = Math.min(web, rectGap(ra, rb));
      }
      if (web < MIN_WEB) {
        const msg = `only ${web.toFixed(1)} mm web between the ${a} and ${b} pockets (minimum ${MIN_WEB})`;
        err(a, msg);
        err(b, msg);
      }
    }
  }

  const insert = params.base.insert;
  const maxX = Math.max(...PARTS.map((p) => devices[p].x + devices[p].w));
  const maxY = Math.max(...PARTS.map((p) => devices[p].y + devices[p].h));
  // the bottom border grows by the part that sits inside the base, so `border` stays visible
  const panel = { w: maxX + params.border, h: maxY + params.border + insert, r: params.radius };

  // hatches: pocket + margin, pulled back on any side where it would cover another part's pocket or notch
  for (const part of PARTS) {
    const p = params.parts[part], q = parts[part], k = q.pocket;
    let [l, t, r, b] = [k.x - HATCH_MARGIN, k.y - HATCH_MARGIN, k.x + k.w + HATCH_MARGIN, k.y + k.h + HATCH_MARGIN];
    for (const other of PARTS) {
      if (other === part) continue;
      for (const s of [parts[other].pocket, ...parts[other].notches]) {
        if (!overlaps(rect(l - 1, t - 1, r - l + 2, b - t + 2), s)) continue;
        if (s.x >= k.x + k.w) r = Math.min(r, s.x - 1);
        else if (s.x + s.w <= k.x) l = Math.max(l, s.x + s.w + 1);
        else if (s.y >= k.y + k.h) b = Math.min(b, s.y - 1);
        else t = Math.max(t, s.y + s.h + 1);
      }
    }
    const hatch = rect(l, t, r - l, b - t);
    const rim = Math.min(k.x - l, k.y - t, r - k.x - k.w, b - k.y - k.h);
    if (rim < HATCH_MIN_RIM) err(part, `the hatch rim is only ${rim.toFixed(1)} mm on one side (minimum ${HATCH_MIN_RIM})`);

    const portSlots = p.ports.map((pt) => edgeCut(q.device, hatch, pt.edge, pt.at, PORT_CUT));
    const pb = p.powerButton;
    const powerCut = pb ? edgeCut(q.device, hatch, pb.edge, pb.at, POWER_CUT) : null;
    const cuts = [...portSlots, ...(powerCut ? [powerCut] : [])];

    const vents = [];
    const area = grow(q.device, -VENT.inset);
    const cols = Math.max(1, Math.floor(area.w / VENT.pitch) + 1);
    const rows = Math.max(1, Math.floor(area.h / VENT.pitch) + 1);
    const ox = area.x + (area.w - (cols - 1) * VENT.pitch) / 2;
    const oy = area.y + (area.h - (rows - 1) * VENT.pitch) / 2;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const v = { x: ox + i * VENT.pitch, y: oy + j * VENT.pitch, r: VENT.r };
        if (cuts.some((c) => rectGap(c, circleBox(v)) < MIN_WEB)) continue;
        vents.push(v);
      }
    }
    q.hatch = { rect: hatch, vents, portSlots, powerCut };
  }

  // hatches must not collide, and each needs wood for two turn-buttons beside it
  for (let i = 0; i < PARTS.length; i++) {
    for (let j = i + 1; j < PARTS.length; j++) {
      if (overlaps(parts[PARTS[i]].hatch.rect, parts[PARTS[j]].hatch.rect)) err(PARTS[i], `the ${PARTS[i]} and ${PARTS[j]} hatches overlap`);
    }
  }
  // dowel holes in the border corners, above the part that sits in the base
  const di = DOWEL.inset, low = panel.h - insert - di;
  panel.dowels = [[di + DOWEL.offset, di], [panel.w - di, di], [di, low], [panel.w - di, low]]
    .map(([x, y]) => ({ x, y, r: DOWEL.d / 2 }));
  for (const c of panel.dowels) {
    const near = PARTS.flatMap((o) => [parts[o].pocket, ...parts[o].notches, parts[o].hatch.rect]);
    if (near.some((r) => rectGap(r, circleBox(c)) < MIN_WEB)) err('panel', `a dowel hole at ${c.x.toFixed(0)}, ${c.y.toFixed(0)} is too close to a pocket or hatch`);
  }

  const usable = rect(MIN_WEB, MIN_WEB, panel.w - 2 * MIN_WEB, panel.h - insert - 2 * MIN_WEB);
  for (const part of PARTS) {
    const hatch = parts[part].hatch;
    const blocked = [
      ...panel.dowels.map(circleBox),
      ...parts[part].notches,
      ...PARTS.filter((o) => o !== part).flatMap((o) => [parts[o].pocket, ...parts[o].notches, parts[o].hatch.rect]),
    ].map((r) => grow(r, 1));
    hatch.turnSpots = turnSpots(hatch.rect, usable, blocked);
    if (hatch.turnSpots.length < 2) err(part, `no room for two turn-buttons beside the ${part} hatch`);
  }

  const s = params.sheets;

  // notches must stay inside the panel
  for (const part of PARTS) {
    for (const n of parts[part].notches) {
      if (n.x < MIN_WEB || n.y < MIN_WEB || n.x + n.w > panel.w - MIN_WEB || n.y + n.h > panel.h - MIN_WEB) err(part, 'a notch reaches the panel edge');
    }
  }

  // base box: the panel drops between the side walls through the lid slot and stands on a riser;
  // two cleats under the lid hold it front and back over the whole insert depth
  const t = s.base;
  const bw = panel.w + 2 * t + 1;
  const slot = { w: s.front + s.pocket + 0.4, depth: insert, z: params.base.front };
  const base = {
    w: bw,
    d: params.base.d,
    h: params.base.h,
    sheet: t,
    slot,
    riser: { w: bw - 2 * t, h: params.base.h - t - insert },
    cleat: { w: bw - 2 * t, h: insert - t },
    cableHole: { r: Math.min(CABLE_HOLE.r, (params.base.h - 2 * t - 2 * MIN_WEB) / 2) },
    floorVents: floorVents(bw, params.base.d, params.base.front + s.front + s.pocket + 0.4, t),
  };
  if (base.cableHole.r < CABLE_HOLE.min) err('base', `the back wall is too low for the mains cable hole (${(2 * base.cableHole.r).toFixed(1)} mm): make the base taller`);
  if (base.riser.h < 10) err('base', `the riser is only ${base.riser.h.toFixed(1)} mm: make the base taller or the insert shallower`);
  if (base.cleat.h < 6) err('base', `the cleats are only ${base.cleat.h.toFixed(1)} mm: make the insert deeper`);
  base.pieces = basePieces(base, t);

  return { panel, parts, base, problems, draft: PARTS.some((p) => !params.parts[p].measured) };
}

/**
 * The software's wall: each part's slot is its visible window, in mm, translated so the windows'
 * bounding box starts at (0, 0). Scenes that span the array draw in these coordinates.
 * @returns {{width:number, height:number, slots:Object<string,{x:number,y:number,w:number,h:number}>}}
 */
export function wallFromHolder(holder) {
  const wins = PARTS.map((p) => holder.parts[p].window);
  const x0 = Math.min(...wins.map((r) => r.x));
  const y0 = Math.min(...wins.map((r) => r.y));
  const slots = Object.fromEntries(PARTS.map((p) => {
    const r = holder.parts[p].window;
    return [p, rect(r.x - x0, r.y - y0, r.w, r.h)];
  }));
  return {
    width: Math.max(...wins.map((r) => r.x + r.w)) - x0,
    height: Math.max(...wins.map((r) => r.y + r.h)) - y0,
    slots,
  };
}

/**
 * Where each camera sits relative to the eyes' window centre, in room units (half the wall width).
 * Only the horizontal offset is used: a person centred in any camera is at roughly eye height, and a
 * vertical offset would make the eyes look up or down at someone straight ahead.
 * Must match GazeFusion.mount() in brain-core; a test checks both.
 * @returns {Object<string,[number,number]>}
 */
export function mountsFromHolder(holder) {
  const unit = wallFromHolder(holder).width / 2;
  const c = holder.parts.center.window;
  const cx = c.x + c.w / 2;
  const r2 = (v) => Math.round(v * 100) / 100 + 0; // + 0 turns -0 into 0
  return Object.fromEntries(PARTS.map((p) => {
    const cam = holder.parts[p].camera;
    return [p, [r2((cam.x - cx) / unit), 0]];
  }));
}

/** Which edge of `pocket` a notch rect sits on. */
function edgeOf(r, pocket) {
  if (r.y + r.h <= pocket.y + EPS) return 'top';
  if (r.y >= pocket.y + pocket.h - EPS) return 'bottom';
  if (r.x + r.w <= pocket.x + EPS) return 'left';
  return 'right';
}

/**
 * The union of spans [a, b, depth] along one edge as non-overlapping [a, b, depth] segments, in
 * order: where spans overlap the deeper one wins only over the stretch it actually covers.
 */
function profile(list) {
  const cuts = [...new Set(list.flatMap(([a, b]) => [a, b]))].sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    const d = Math.max(0, ...list.filter((s) => s[0] <= a + EPS && s[1] >= b - EPS).map((s) => s[2]));
    if (d <= 0) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[1] - a) < EPS && Math.abs(last[2] - d) < EPS) last[1] = b;
    else out.push([a, b, d]);
  }
  return out;
}
const reversed = (segs) => segs.slice().reverse().map(([a, b, d]) => [b, a, d]);

/** Points walking `segs` (in walking order) along an edge; pt(along, depth) maps to panel coords. */
function walkEdge(segs, pt) {
  const out = [];
  segs.forEach(([a, b, d], i) => {
    if (!(i > 0 && Math.abs(segs[i - 1][1] - a) < EPS)) out.push(pt(a, 0));
    out.push(pt(a, d), pt(b, d));
    if (!(i < segs.length - 1 && Math.abs(segs[i + 1][0] - b) < EPS)) out.push(pt(b, 0));
  });
  return out;
}
const dedupe = (pts) => pts.filter((p, i) => i === 0 || Math.abs(p[0] - pts[i - 1][0]) > EPS || Math.abs(p[1] - pts[i - 1][1]) > EPS);

/** The pocket rectangle with every notch walked into its edge, clockwise, as [x, y] points. */
export function pocketOutline(pocket, notches) {
  const { x, y, w, h } = pocket;
  const by = { top: [], right: [], bottom: [], left: [] };
  for (const r of notches) {
    const e = edgeOf(r, pocket);
    if (e === 'top' || e === 'bottom') by[e].push([Math.max(x, r.x), Math.min(x + w, r.x + r.w), r.h]);
    else by[e].push([Math.max(y, r.y), Math.min(y + h, r.y + r.h), r.w]);
  }
  return dedupe([
    [x, y], ...walkEdge(profile(by.top), (s, d) => [s, y - d]),
    [x + w, y], ...walkEdge(profile(by.right), (s, d) => [x + w + d, s]),
    [x + w, y + h], ...walkEdge(reversed(profile(by.bottom)), (s, d) => [s, y + h + d]),
    [x, y + h], ...walkEdge(reversed(profile(by.left)), (s, d) => [x - d, s]),
  ]);
}


/**
 * The hatch outline with its U-cuts (port slots, power notch) walked inward from the edges they
 * open, clockwise, as [x, y] points. Each cut crosses exactly one hatch edge.
 */
export function hatchOutline(r, cuts) {
  const { x, y, w, h } = r;
  const by = { top: [], right: [], bottom: [], left: [] };
  for (const c of cuts) {
    if (c.x + c.w > x + w) by.right.push([Math.max(y, c.y), Math.min(y + h, c.y + c.h), x + w - c.x]);
    else if (c.x < x) by.left.push([Math.max(y, c.y), Math.min(y + h, c.y + c.h), c.x + c.w - x]);
    else if (c.y < y) by.top.push([Math.max(x, c.x), Math.min(x + w, c.x + c.w), c.y + c.h - y]);
    else by.bottom.push([Math.max(x, c.x), Math.min(x + w, c.x + c.w), y + h - c.y]);
  }
  return dedupe([
    [x, y], ...walkEdge(profile(by.top), (s, d) => [s, y + d]),
    [x + w, y], ...walkEdge(profile(by.right), (s, d) => [x + w - d, s]),
    [x + w, y + h], ...walkEdge(reversed(profile(by.bottom)), (s, d) => [s, y + h - d]),
    [x, y + h], ...walkEdge(reversed(profile(by.left)), (s, d) => [x + d, s]),
  ]);
}
