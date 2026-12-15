// The base box as finger-jointed flat pieces, so it slots together square and needs no jig.
//
// Box coordinates: X across (0 = left), Y depth (0 = front), Z up (0 = floor), outer size w × d × h,
// sheet thickness t. Every piece is drawn at the full outer size of its face; along each shared edge
// the t × t strip is split into an odd number of fingers that alternate between the two pieces, and
// the piece that does not own a finger gets a t-deep notch there. The front and back walls own the
// eight corner cubes. The lid is two pieces with the panel slot between them.
//
// Each piece is drawn with its engraved face up, and that face is always the hidden one (inside of
// the walls and floor, underside of the lid), so labels never show on the finished base.

const FINGER = 20; // target finger length

const rect = (x, y, w, h) => ({ x, y, w, h });

/** Odd number (≥ 3) of equal fingers over [p0, p1]: [a, b, ownedByFirst]. */
export function fingers(p0, p1) {
  const len = p1 - p0;
  let n = Math.max(3, Math.round(len / FINGER));
  if (n % 2 === 0) n += 1;
  return Array.from({ length: n }, (_, i) => [p0 + (i * len) / n, p0 + ((i + 1) * len) / n, i % 2 === 0]);
}

/**
 * Pieces of the base box: { name: { w, h, notches, place } }, where `place(X, Y, Z)` maps a box
 * point to [u, v, depth] in the piece's drawing (u right, v down) and its thickness (0..t inside).
 */
export function fingerBox({ w, d, h, t, slotZ, slotW }) {
  const yB = slotZ + slotW;
  const P = {
    floor: { w, h: d, place: (X, Y, Z) => [X, Y, Z] },
    front: { w, h, place: (X, Y, Z) => [w - X, h - Z, Y] }, // seen from inside (symmetric anyway)
    back: { w, h, place: (X, Y, Z) => [X, h - Z, d - Y] }, // seen from inside
    sideL: { w: d, h, place: (X, Y, Z) => [Y, h - Z, X] }, // seen from inside: front on the left
    sideR: { w: d, h, place: (X, Y, Z) => [d - Y, h - Z, w - X] }, // seen from inside: front on the right
    lidF: { w, h: slotZ, place: (X, Y, Z) => [w - X, Y, h - Z] }, // seen from below
    lidB: { w, h: d - yB, place: (X, Y, Z) => [w - X, Y - yB, h - Z] },
  };
  for (const p of Object.values(P)) p.notches = [];

  const notch = (name, edge, a, b) => {
    const q = P[name];
    const [u, v] = [Math.min(a, b), Math.max(a, b)];
    q.notches.push({
      top: rect(u, 0, v - u, t),
      bottom: rect(u, q.h - t, v - u, t),
      left: rect(0, u, t, v - u),
      right: rect(q.w - t, u, t, v - u),
    }[edge]);
  };
  // A owns the even fingers (both ends), B the odd ones; each side maps the box coordinate along the edge
  const joint = (A, B, p0, p1) => {
    for (const [a, b, ownA] of fingers(p0, p1)) {
      const [name, edge, map] = ownA ? B : A;
      notch(name, edge, map(a), map(b));
    }
  };
  const corner = (name, edge, a, b) => notch(name, edge, a, b);
  const id = (v) => v, down = (v) => h - v, flipX = (v) => w - v, flipY = (v) => d - v;

  // vertical corners: the walls own the corner cubes and the fingers next to them
  joint(['front', 'right', down], ['sideL', 'left', down], t, h - t);
  joint(['back', 'left', down], ['sideL', 'right', down], t, h - t);
  joint(['front', 'left', down], ['sideR', 'right', down], t, h - t);
  joint(['back', 'right', down], ['sideR', 'left', down], t, h - t);
  for (const s of ['sideL', 'sideR']) for (const e of ['left', 'right']) { corner(s, e, 0, t); corner(s, e, h - t, h); }

  // floor
  joint(['floor', 'top', id], ['front', 'bottom', flipX], t, w - t);
  joint(['floor', 'bottom', id], ['back', 'bottom', id], t, w - t);
  joint(['floor', 'left', id], ['sideL', 'bottom', id], t, d - t);
  joint(['floor', 'right', id], ['sideR', 'bottom', flipY], t, d - t);
  for (const e of ['left', 'right']) { corner('floor', e, 0, t); corner('floor', e, d - t, d); }

  // lid: front piece up to the slot, back piece behind it; the sides stay full height along the slot
  joint(['lidF', 'top', flipX], ['front', 'top', flipX], t, w - t);
  joint(['lidF', 'right', id], ['sideL', 'top', id], t, slotZ);
  joint(['lidF', 'left', id], ['sideR', 'top', flipY], t, slotZ);
  for (const e of ['left', 'right']) corner('lidF', e, 0, t);
  joint(['lidB', 'bottom', flipX], ['back', 'top', id], t, w - t);
  joint(['lidB', 'right', (v) => v - yB], ['sideL', 'top', id], yB, d - t);
  joint(['lidB', 'left', (v) => v - yB], ['sideR', 'top', flipY], yB, d - t);
  for (const e of ['left', 'right']) corner('lidB', e, d - yB - t, d - yB);

  for (const p of Object.values(P)) p.outline = notchedOutline(p.w, p.h, p.notches);
  return P;
}

/**
 * Outline of a w × h rectangle with edge notches removed, clockwise (y down) from the first corner,
 * as [x, y] points. Traced on the grid of all notch edges, so overlapping notches and notched corners
 * are handled exactly.
 */
export function notchedOutline(w, h, notches) {
  const uniq = (a) => [...new Set(a.map((v) => Math.round(v * 1e6) / 1e6))].sort((p, q) => p - q);
  const xs = uniq([0, w, ...notches.flatMap((n) => [n.x, n.x + n.w])].filter((v) => v >= 0 && v <= w));
  const ys = uniq([0, h, ...notches.flatMap((n) => [n.y, n.y + n.h])].filter((v) => v >= 0 && v <= h));
  const filled = (i, j) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
    return !notches.some((n) => cx > n.x && cx < n.x + n.w && cy > n.y && cy < n.y + n.h);
  };
  const next = new Map();
  const add = (a, b) => {
    const k = a.join();
    if (next.has(k)) throw new Error('notchedOutline: piece is not one simple shape');
    next.set(k, b);
  };
  let start = null;
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      if (!filled(i, j)) continue;
      const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      if (!filled(i, j - 1)) add([x0, y0], [x1, y0]);
      if (!filled(i + 1, j)) add([x1, y0], [x1, y1]);
      if (!filled(i, j + 1)) add([x1, y1], [x0, y1]);
      if (!filled(i - 1, j)) add([x0, y1], [x0, y0]);
      start ??= [x0, y0];
    }
  }
  const pts = [start];
  for (let p = next.get(start.join()); p.join() !== start.join(); p = next.get(p.join())) pts.push(p);
  if (pts.length !== next.size) throw new Error('notchedOutline: piece falls apart');
  // drop points in the middle of a straight run
  return pts.filter((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
  });
}
