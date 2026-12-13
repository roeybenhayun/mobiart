// Holder geometry: params (see params.js) → every shape the cut files, the 3D preview and the wall
// layout need. Pure and shared by the browser and Node. Panel coordinates: millimetres, origin at the
// panel's top-left, x right, y down, as seen from the front.

export const PARTS = ['top', 'left', 'center', 'right', 'bottom'];
const BUTTON_RELIEF = 4; // depth of a side-button notch
const PORT_NOTCH_W = 14; // width of a plug notch along the edge
const MIN_WEB = 3; // thinnest wood allowed between two pockets
const HATCH_MARGIN = 6; // hatch overlaps the pocket by this much on every side
const VENT = { r: 5, pitch: 22, inset: 12 };
const PORT_SLOT = { across: 18, along: 32 };
const POWER_HOLE_R = 7;

const rect = (x, y, w, h) => ({ x, y, w, h });
const EPS = 0.01;
const grow = (r, d) => rect(r.x - d, r.y - d, r.w + 2 * d, r.h + 2 * d);
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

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

/** Slot in the hatch behind a port: centred on the port, reaching inside the device outline. */
function portSlot(dev, edge, at) {
  const p = edgePoint(dev, edge, at);
  const { across, along } = PORT_SLOT;
  if (edge === 'left' || edge === 'right') {
    const cx = edge === 'left' ? p.x + across / 2 - 3 : p.x - across / 2 + 3;
    return rect(cx - across / 2, p.y - along / 2, across, along);
  }
  const cy = edge === 'top' ? p.y + across / 2 - 3 : p.y - across / 2 + 3;
  return rect(p.x - along / 2, cy - across / 2, along, across);
}

function rectGap(a, b) {
  const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
  return Math.hypot(dx, dy);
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
 * @returns {{panel:{w:number,h:number}, parts:Object, base:Object, problems:Array, draft:boolean}}
 */
export function layoutHolder(params) {
  const problems = [];
  const devices = place(params);
  const parts = {};

  for (const part of PARTS) {
    const p = params.parts[part];
    const dev = devices[part];
    const window = rect(dev.x + p.screen.x, dev.y + p.screen.y, p.screen.w, p.screen.h);
    const pocket = grow(dev, params.clearance);
    const camera = { x: dev.x + p.camera.x, y: dev.y + p.camera.y };

    let cameraHole = null;
    if (!inside(camera, window)) {
      if (params.cameraHoles.includes(part)) cameraHole = { ...camera, r: params.cameraHoleD / 2 };
      else problems.push({ level: 'error', part, msg: `${p.device}: front camera is outside the window and has no hole` });
    }

    const notches = [
      ...p.buttons.map((b) => notch(pocket, dev, b.edge, b.from, b.to, BUTTON_RELIEF)),
      ...p.ports.map((q) => notch(pocket, dev, q.edge, q.at - PORT_NOTCH_W / 2, q.at + PORT_NOTCH_W / 2, q.plug)),
    ];

    const vents = [];
    const pbEdge = p.powerButton ? edgePoint(dev, p.powerButton.edge, p.powerButton.at) : null;
    const area = grow(dev, -VENT.inset);
    const cols = Math.max(1, Math.floor(area.w / VENT.pitch) + 1);
    const rows = Math.max(1, Math.floor(area.h / VENT.pitch) + 1);
    const ox = area.x + (area.w - (cols - 1) * VENT.pitch) / 2;
    const oy = area.y + (area.h - (rows - 1) * VENT.pitch) / 2;
    const portSlots = p.ports.map((q) => portSlot(dev, q.edge, q.at));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const v = { x: ox + i * VENT.pitch, y: oy + j * VENT.pitch, r: VENT.r };
        if (portSlots.some((s) => rectGap(s, rect(v.x - v.r, v.y - v.r, 2 * v.r, 2 * v.r)) < 3)) continue;
        if (pbEdge && Math.hypot(v.x - pbEdge.x, v.y - pbEdge.y) < v.r + POWER_HOLE_R + 5) continue;
        vents.push(v);
      }
    }
    const pb = p.powerButton;
    // centred 2 mm inside the device edge, over the button's relief, so it stays clear of the hatch edge
    const inward = { top: [0, 2], bottom: [0, -2], left: [2, 0], right: [-2, 0] };
    const powerHole = pb ? (() => {
      const e = edgePoint(dev, pb.edge, pb.at);
      const [dx, dy] = inward[pb.edge];
      return { x: e.x + dx, y: e.y + dy, r: POWER_HOLE_R };
    })() : null;

    parts[part] = {
      device: dev,
      window,
      pocket,
      notches,
      camera,
      cameraHole,
      hatch: { rect: grow(pocket, HATCH_MARGIN), vents, portSlots, powerHole },
    };
    if (!p.measured) problems.push({ level: 'warn', part, msg: `${p.device}: unmeasured, using published sizes` });
  }

  // wood left between neighbouring pockets once the notches are cut
  for (let i = 0; i < PARTS.length; i++) {
    for (let j = i + 1; j < PARTS.length; j++) {
      const a = PARTS[i], b = PARTS[j];
      const shapesA = [parts[a].pocket, ...parts[a].notches];
      const shapesB = [parts[b].pocket, ...parts[b].notches];
      let web = Infinity;
      for (const ra of shapesA) for (const rb of shapesB) web = Math.min(web, rectGap(ra, rb));
      if (web < MIN_WEB) {
        const msg = `only ${web.toFixed(1)} mm web between the ${a} and ${b} pockets (minimum ${MIN_WEB})`;
        problems.push({ level: 'error', part: a, msg }, { level: 'error', part: b, msg });
      }
    }
  }

  const maxX = Math.max(...PARTS.map((p) => devices[p].x + devices[p].w));
  const maxY = Math.max(...PARTS.map((p) => devices[p].y + devices[p].h));
  const panel = { w: maxX + params.border, h: maxY + params.border };

  // notches must stay inside the panel
  for (const part of PARTS) {
    for (const n of parts[part].notches) {
      if (n.x < MIN_WEB || n.y < MIN_WEB || n.x + n.w > panel.w - MIN_WEB || n.y + n.h > panel.h - MIN_WEB) {
        problems.push({ level: 'error', part, msg: 'a notch reaches the panel edge' });
      }
    }
  }

  const s = params.sheets;
  const base = {
    w: panel.w,
    d: params.base.d,
    h: params.base.h,
    sheet: s.base,
    slot: { w: s.front + s.pocket + s.hatch + 0.4, depth: params.base.insert, z: params.base.front },
  };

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

/** Sorted, merged spans [a, b, depth] along one edge. */
function spans(list) {
  const out = [];
  for (const s of [...list].sort((p, q) => p[0] - q[0])) {
    const last = out[out.length - 1];
    if (last && s[0] <= last[1]) { last[1] = Math.max(last[1], s[1]); last[2] = Math.max(last[2], s[2]); } else out.push([...s]);
  }
  return out;
}

/** The pocket rectangle with every notch walked into its edge, clockwise, as [x, y] points. */
export function pocketOutline(pocket, notches) {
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
  return pts;
}

