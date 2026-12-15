// 3D preview of the holder, built from the same geometry as the cut files (geometry.js + params.js).
// Expects THREE and THREE.OrbitControls as globals (r128 UMD builds, loaded by holder.html).
import { HOLDER } from './params.js';
import { layoutHolder, pocketOutline, hatchOutline, PARTS } from './geometry.js';

const THREE = window.THREE;
const holder = layoutHolder(HOLDER);
const { panel, parts, base } = holder;
const S = HOLDER.sheets;

// ------------------------------------------------------------------ spec card
const mm = (v) => `${Math.round(v)}`;
const overallH = panel.h + base.h - base.slot.depth;
document.getElementById('spec').replaceChildren(...[
  ['Panel', `${mm(panel.w)} × ${mm(panel.h)} mm (${base.slot.depth} mm inside the base), ${S.front + S.pocket + S.hatch} mm thick`],
  ['Layers', `${S.front} mm front · ${S.pocket} mm pockets · ${S.hatch} mm hatches`],
  ['Base box', `${mm(base.w)} × ${base.d} × ${base.h} mm, holds the charger`],
  ['Overall', `${mm(panel.w)} W × ${mm(overallH)} H × ${base.d} D mm`],
  ['Gaps', `${HOLDER.gap} mm between devices`],
  ['Status', holder.draft ? 'DRAFT: published sizes, not yet measured' : 'measured'],
].flatMap(([k, v]) => {
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.textContent = k;
  dd.textContent = v;
  return [dt, dd];
}));
document.getElementById('eyebrow').textContent = `MobiArt · holder${holder.draft ? ' · draft' : ''}`;

if (!THREE || !THREE.OrbitControls) {
  document.getElementById('err').hidden = false;
} else {
  build();
}

function build() {
  const stage = document.getElementById('stage');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch {
    document.getElementById('err').hidden = false;
    return;
  }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  stage.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 5, 20000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, overallH / 2, 0);
  const home = new THREE.Vector3(520, 520, 1350);
  camera.position.copy(home);
  controls.maxDistance = 4000;
  controls.minDistance = 250;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a98f, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(-600, 1300, 900);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -900, right: 900, top: 900, bottom: -300, near: 100, far: 4000 });
  scene.add(sun);

  // ---------------------------------------------------------------- materials
  const woodTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#d9bd8f';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 140; i++) {
      const y = (i * 97) % 512;
      g.strokeStyle = `rgba(150,110,60,${0.05 + ((i * 37) % 10) / 120})`;
      g.lineWidth = 0.6 + ((i * 13) % 18) / 10;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(0.004, 0.004);
    t.encoding = THREE.sRGBEncoding;
    return t;
  })();
  const ply = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 });
  const plyEdge = new THREE.MeshStandardMaterial({ color: 0xc19a62, roughness: 0.9 });
  const plyPocket = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xead7b8, roughness: 0.85 });
  const deviceBody = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.3 });
  const darkScreen = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.25 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 });
  const xray = new THREE.MeshStandardMaterial({ color: 0xd9bd8f, transparent: true, opacity: 0.25, depthWrite: false });

  // ---------------------------------------------------------------- 2D → 3D helpers
  // Panel coords (y down) → shape coords (y up), so extruded plates face +z.
  const Y = (y) => panel.h - y;
  const rr = (path, x, y, w, h, r) => {
    const yb = Y(y + h);
    r = Math.min(r, w / 2, h / 2);
    path.moveTo(x + r, yb);
    path.lineTo(x + w - r, yb);
    path.quadraticCurveTo(x + w, yb, x + w, yb + r);
    path.lineTo(x + w, yb + h - r);
    path.quadraticCurveTo(x + w, yb + h, x + w - r, yb + h);
    path.lineTo(x + r, yb + h);
    path.quadraticCurveTo(x, yb + h, x, yb + h - r);
    path.lineTo(x, yb + r);
    path.quadraticCurveTo(x, yb, x + r, yb);
    return path;
  };
  const hole = (c) => {
    const p = new THREE.Path();
    p.absarc(c.x, Y(c.y), c.r, 0, Math.PI * 2, true);
    return p;
  };
  const poly = (pts) => {
    const p = new THREE.Path();
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, Y(y)) : p.moveTo(x, Y(y))));
    p.closePath();
    return p;
  };
  const extrude = (shape, depth, mats) => {
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }), mats);
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // ---------------------------------------------------------------- panel
  const holderGroup = new THREE.Group();
  scene.add(holderGroup);
  const panelGroup = new THREE.Group();
  panelGroup.position.set(-panel.w / 2, base.h - base.slot.depth, 0);
  holderGroup.add(panelGroup);
  const zHatch = 0, zPocket = S.hatch, zFront = S.hatch + S.pocket;

  const frontShape = rr(new THREE.Shape(), 0, 0, panel.w, panel.h, HOLDER.radius);
  for (const p of PARTS) {
    const w = parts[p].window;
    frontShape.holes.push(parts[p].windowNotches.length ? poly(pocketOutline(w, parts[p].windowNotches)) : rr(new THREE.Path(), w.x, w.y, w.w, w.h, 3));
    if (parts[p].cameraHole) frontShape.holes.push(hole(parts[p].cameraHole));
  }
  for (const d of panel.dowels) frontShape.holes.push(hole(d));
  const front = extrude(frontShape, S.front, [ply, plyEdge]);
  panelGroup.add(front);

  const pocketShape = rr(new THREE.Shape(), 0, 0, panel.w, panel.h, HOLDER.radius);
  for (const p of PARTS) pocketShape.holes.push(poly(pocketOutline(parts[p].pocket, parts[p].notches)));
  for (const d of panel.dowels) pocketShape.holes.push(hole(d));
  const pocket = extrude(pocketShape, S.pocket, [plyPocket, plyEdge]);
  panelGroup.add(pocket);

  const hatches = {};
  for (const p of PARTS) {
    const h = parts[p].hatch;
    const outline = hatchOutline(h.rect, [...h.portSlots, ...(h.powerCut ? [h.powerCut] : [])]);
    const shape = new THREE.Shape();
    outline.forEach(([x, y], i) => (i ? shape.lineTo(x, Y(y)) : shape.moveTo(x, Y(y))));
    const o = h.opening, gap = new THREE.Path();
    [[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.h], [o.x, o.y + o.h]].reverse()
      .forEach(([x, y], i) => (i ? gap.lineTo(x, Y(y)) : gap.moveTo(x, Y(y))));
    shape.holes.push(gap);
    const mesh = extrude(shape, S.hatch, [ply, plyEdge]);
    // hinge group at the hatch's outer (left) edge so it can swing open
    const hinge = new THREE.Group();
    hinge.position.set(h.rect.x, 0, zHatch + S.hatch);
    mesh.position.set(-h.rect.x, 0, -S.hatch);
    hinge.add(mesh);
    panelGroup.add(hinge);
    hatches[p] = hinge;
  }

  // ---------------------------------------------------------------- devices
  const devices = new THREE.Group();
  panelGroup.add(devices);
  const screens = [];
  for (const p of PARTS) {
    const d = parts[p].device, w = parts[p].window, t = HOLDER.parts[p].outline.t;
    const body = new THREE.Mesh(new THREE.BoxGeometry(d.w, d.h, t), deviceBody);
    body.position.set(d.x + d.w / 2, Y(d.y + d.h / 2), zFront - t / 2 - 0.2);
    body.castShadow = true;
    devices.add(body);
    const lit = new THREE.MeshBasicMaterial({ map: screenTexture(p, w.w, w.h), toneMapped: false });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w.w, w.h), lit);
    scr.position.set(w.x + w.w / 2, Y(w.y + w.h / 2), zFront - 0.1);
    scr.userData = { lit };
    devices.add(scr);
    screens.push(scr);
  }

  // ---------------------------------------------------------------- base box
  const baseGroup = new THREE.Group();
  holderGroup.add(baseGroup);
  const thick = S.front + S.pocket + S.hatch;
  const z0 = thick + base.slot.z - base.d; // back of the base
  const t = base.sheet;
  const box = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ply);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    baseGroup.add(m);
    return m;
  };
  const baseParts = [
    box(base.w, t, base.d, 0, t / 2, z0 + base.d / 2),
    box(base.w, base.h - 2 * t, t, 0, base.h / 2, z0 + base.d - t / 2),
    box(base.w, base.h - 2 * t, t, 0, base.h / 2, z0 + t / 2),
    box(t, base.h - 2 * t, base.d - 2 * t, -base.w / 2 + t / 2, base.h / 2, z0 + base.d / 2),
    box(t, base.h - 2 * t, base.d - 2 * t, base.w / 2 - t / 2, base.h / 2, z0 + base.d / 2),
    box(base.w, t, base.slot.z, 0, base.h - t / 2, thick + base.slot.z / 2),
    box(base.w, t, -z0 - (base.slot.w - (S.front + S.pocket)), 0, base.h - t / 2, (z0 - (base.slot.w - (S.front + S.pocket))) / 2),
    // the panel stands on the riser, held front and back by two cleats under the lid
    box(base.riser.w, base.riser.h, t, 0, t + base.riser.h / 2, S.hatch + (S.front + S.pocket) / 2),
    box(base.cleat.w, base.cleat.h, t, 0, base.h - t - base.cleat.h / 2, thick + t / 2),
    box(base.cleat.w, base.cleat.h, t, 0, base.h - t - base.cleat.h / 2, S.hatch - 0.4 - t / 2),
  ];
  const charger = new THREE.Mesh(new THREE.BoxGeometry(110, 28, 70), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
  charger.position.set(0, t + 14, z0 + 60);
  baseGroup.add(charger);

  // ---------------------------------------------------------------- cables: port slot → down the back → into the base
  const cables = new THREE.Group();
  holderGroup.add(cables);
  const entry = new THREE.Vector3(0, base.h + 2, z0 + 40);
  for (const p of PARTS) {
    for (const [i, s] of parts[p].hatch.portSlots.entries()) {
      // the cable leaves the plug, which sits in the pocket notch just past the device edge
      const q = HOLDER.parts[p].ports[i], d = parts[p].device;
      const at = { right: [d.x + d.w + 4, d.y + q.at], left: [d.x - 4, d.y + q.at], top: [d.x + q.at, d.y - 4], bottom: [d.x + q.at, d.y + d.h + 4] }[q.edge];
      const start = new THREE.Vector3(at[0] - panel.w / 2, Y(at[1]) + base.h - base.slot.depth, -2);
      const curve = new THREE.CatmullRomCurve3([
        start,
        start.clone().add(new THREE.Vector3(0, 0, -16)),
        new THREE.Vector3(start.x * 0.6, base.h + 40, -24),
        entry.clone().add(new THREE.Vector3(start.x * 0.15, 0, 0)),
      ]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 2.2, 8, false), cableMat);
      tube.castShadow = true;
      cables.add(tube);
    }
  }

  // ---------------------------------------------------------------- sideboard and wall (approximate)
  const room = new THREE.Group();
  scene.add(room);
  const SB = { w: 1350, h: 760, d: 400 };
  const wallZ = z0 - 30;
  const sideboard = new THREE.Mesh(new THREE.BoxGeometry(SB.w, SB.h, SB.d), new THREE.MeshStandardMaterial({ color: 0xcdb592, roughness: 1 }));
  sideboard.position.set(-180, -SB.h / 2, wallZ + SB.d / 2);
  sideboard.receiveShadow = true;
  room.add(sideboard);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(4000, 3000), new THREE.MeshStandardMaterial({ color: 0xf1efea, roughness: 1 }));
  wall.position.set(0, 500, wallZ);
  wall.receiveShadow = true;
  room.add(wall);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 3000), new THREE.MeshStandardMaterial({ color: 0xb98b5a, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -SB.h, wallZ + 1500);
  floor.receiveShadow = true;
  room.add(floor);

  // ---------------------------------------------------------------- controls
  const state = { explode: 0, explodeTo: 0, hatch: 0, hatchTo: 0 };
  const pressed = (id, on) => { document.getElementById(id).setAttribute('aria-pressed', String(on)); return on; };
  const toggle = (id) => pressed(id, document.getElementById(id).getAttribute('aria-pressed') !== 'true');
  let flyTo = null;
  document.getElementById('bExplode').onclick = () => { state.explodeTo = toggle('bExplode') ? 1 : 0; };
  document.getElementById('bShelf').onclick = () => { room.visible = toggle('bShelf'); };
  document.getElementById('bScreens').onclick = () => {
    const on = toggle('bScreens');
    for (const s of screens) s.material = on ? s.userData.lit : darkScreen;
  };
  document.getElementById('bXray').onclick = () => {
    const on = toggle('bXray');
    for (const m of baseParts) m.material = on ? xray : ply;
  };
  document.getElementById('bBack').onclick = () => {
    const on = toggle('bBack');
    flyTo = on ? new THREE.Vector3(-650, 620, -1150) : home.clone();
    if (on && room.visible) { room.visible = false; pressed('bShelf', false); }
  };
  document.getElementById('bHatch').onclick = () => {
    const on = toggle('bHatch');
    state.hatchTo = on ? 1 : 0;
    if (on && !flyTo) {
      flyTo = new THREE.Vector3(-650, 620, -1150);
      room.visible = false;
      pressed('bShelf', false);
      pressed('bBack', true);
    }
  };
  const info = document.getElementById('toggleInfo');
  info.onclick = () => {
    const card = info.closest('.card');
    const open = card.dataset.collapsed === 'true';
    card.dataset.collapsed = String(!open);
    info.setAttribute('aria-expanded', String(open));
  };

  // ---------------------------------------------------------------- loop
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (w < 560 && !resize.done) { camera.position.multiplyScalar(1.5); home.multiplyScalar(1.5); resize.done = true; }
  };
  new ResizeObserver(resize).observe(stage);
  resize();
  const ease = reduce ? 1 : 0.12;
  const tick = () => {
    state.explode += (state.explodeTo - state.explode) * ease;
    state.hatch += (state.hatchTo - state.hatch) * ease;
    const e = state.explode;
    front.position.z = zFront + e * 90;
    devices.position.z = e * 45;
    pocket.position.z = zPocket + e * 10;
    for (const p of PARTS) {
      hatches[p].position.z = zHatch + S.hatch - e * 70;
      hatches[p].rotation.y = p === 'left' ? -state.hatch * 1.9 : 0;
    }
    devices.children.forEach((m, i) => {
      // the left device slides out backwards while its hatch is open
      const part = PARTS[Math.floor(i / 2)];
      m.position.z = (m.userData.z0 ??= m.position.z) - (part === 'left' ? state.hatch * 60 : 0);
    });
    cables.visible = e < 0.05 && state.hatch < 0.05;
    if (flyTo) {
      camera.position.lerp(flyTo, reduce ? 1 : 0.08);
      if (camera.position.distanceTo(flyTo) < 2) flyTo = null;
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  tick();
}

/** Simple cartoon face part for the preview screens. */
function screenTexture(part, w, h) {
  const k = 4, c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext('2d'), W = c.width, H = c.height;
  g.fillStyle = '#ffd9c2';
  g.fillRect(0, 0, W, H);
  g.lineCap = g.lineJoin = 'round';
  if (part === 'center') {
    for (const s of [-1, 1]) {
      const ex = W / 2 + s * W * 0.22, ey = H * 0.5;
      g.fillStyle = '#fff';
      g.beginPath(); g.ellipse(ex, ey, W * 0.14, H * 0.24, 0, 0, Math.PI * 2); g.fill();
      g.lineWidth = W * 0.01; g.strokeStyle = '#3a2a22'; g.stroke();
      g.fillStyle = '#3b82c4'; g.beginPath(); g.arc(ex + W * 0.03, ey + H * 0.03, H * 0.14, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(ex + W * 0.03, ey + H * 0.03, H * 0.07, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#7a4a2a'; g.lineWidth = H * 0.05;
      g.beginPath(); g.moveTo(ex - W * 0.12, H * 0.18); g.quadraticCurveTo(ex, H * 0.08, ex + W * 0.12, H * 0.18); g.stroke();
    }
    // the nose, drawn on the tablet
    g.strokeStyle = '#c98a6a'; g.lineWidth = H * 0.025;
    g.beginPath(); g.moveTo(W / 2, H * 0.62); g.quadraticCurveTo(W / 2 - W * 0.03, H * 0.88, W / 2 + W * 0.02, H * 0.9); g.stroke();
  } else if (part === 'top') {
    g.fillStyle = '#7a4a2a';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H * 0.55);
    for (let i = 10; i >= 0; i--) g.lineTo((W * i) / 10, H * (i % 2 ? 0.85 : 0.5));
    g.closePath(); g.fill();
  } else if (part === 'left' || part === 'right') {
    const s = part === 'left' ? 1 : -1;
    g.strokeStyle = '#d98b6a'; g.lineWidth = W * 0.06;
    g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.3, H * 0.3, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.ellipse(W / 2 + s * W * 0.05, H / 2, W * 0.14, H * 0.16, 0, -1.2, 2.4); g.stroke();
  } else {
    g.fillStyle = '#9e2f3c';
    g.beginPath(); g.moveTo(W * 0.25, H * 0.4); g.quadraticCurveTo(W / 2, H * 0.95, W * 0.75, H * 0.4); g.quadraticCurveTo(W / 2, H * 0.55, W * 0.25, H * 0.4); g.fill();
    g.fillStyle = '#fff'; g.fillRect(W * 0.33, H * 0.44, W * 0.34, H * 0.07);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}
