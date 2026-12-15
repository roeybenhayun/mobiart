// Holder parameters: the one source of truth for the cut files, the 3D preview and the wall layout.
// Design: docs/superpowers/specs/2026-12-13-holder-design.md. Measuring guide: docs/holder/measuring.md.
//
// All values in millimetres. Each device is described AS IT SITS IN THE HOLDER, seen from the front:
// outline w × h (× thickness t), and every position (screen, camera, buttons, ports) measured from the
// device's own top-left corner in that position. Edges are named as seen from the front.
// Until a device is measured, its values are published sizes (screen = resolution ÷ ppi) and
// `measured: false` keeps every generated file marked DRAFT.

export const HOLDER = {
  gap: 15, // between device outlines
  border: 35, // panel edge to the nearest device
  radius: 10, // panel corner radius
  clearance: 0.8, // pocket = device + clearance on every side
  cameraHoleD: 10, // opening for a lens that sits in a bezel; 10 mm keeps most of the camera's field of view
  cameraHoles: ['bottom', 'center'], // parts whose lens is in the bezel (S9+, Tab S4)
  sheets: { front: 6, pocket: 12, hatch: 6, base: 6 }, // ACTUAL thicknesses once the plywood arrives
  base: { d: 180, h: 50, front: 70, insert: 20 }, // depth, height, base in front of the panel, how deep the panel sits in the base
  service: { maxPart: null }, // e.g. { w: 600, h: 400 } from the laser service

  parts: {
    center: {
      device: 'Galaxy Tab S4',
      measured: true,
      orientation: 'landscape',
      outline: { w: 249.3, h: 164.3, t: 7.1 },
      screen: { x: 11.7, y: 11.35, w: 226.6, h: 141.6 },
      camera: { x: 5.5, y: 82.15 }, // on the short (left) bezel, centred
      buttons: [{ edge: 'top', from: 20, to: 66 }], // power 21.5–31.8, volume 42.1–64.4
      ports: [{ edge: 'right', at: 82.15, plug: 9 }],
      powerButton: { edge: 'top', at: 26.7 },
    },
    bottom: {
      device: 'Galaxy S9+',
      measured: true,
      orientation: 'landscape',
      outline: { w: 158.1, h: 73.8, t: 8.5 },
      screen: { x: 8.7, y: 2.35, w: 142.1, h: 69.1 },
      camera: { x: 4.9, y: 23.4 }, // right of the earpiece in portrait: upper half of the left bezel
      buttons: [{ edge: 'top', from: 41, to: 55 }, { edge: 'bottom', from: 23, to: 66 }], // power; volume 23.8–45.8 + Bixby 52.9–65.8
      ports: [{ edge: 'right', at: 36.9, plug: 9 }],
      powerButton: { edge: 'top', at: 48 },
    },
    top: {
      device: 'Galaxy A53',
      measured: true,
      orientation: 'landscape',
      outline: { w: 159.6, h: 74.8, t: 8.1 },
      screen: { x: 4.2, y: 3.55, w: 150.5, h: 67.7 },
      camera: { x: 7.9, y: 37.4 },
      buttons: [{ edge: 'top', from: 39, to: 80 }], // volume 39.4–61.4, power 68.2–79.3
      ports: [{ edge: 'right', at: 37.4, plug: 9 }],
      powerButton: { edge: 'top', at: 73.7 },
    },
    left: {
      device: 'Pixel 6',
      measured: true,
      orientation: 'reversePortrait', // upside down so its buttons face outward
      outline: { w: 74.8, h: 158.6, t: 8.9 },
      screen: { x: 4.05, y: 5.15, w: 66.7, h: 148.3 },
      camera: { x: 37.4, y: 150.4 },
      buttons: [{ edge: 'left', from: 79, to: 120 }], // upside down: volume 79.6–100.4, power 108.1–118.9
      ports: [{ edge: 'top', at: 37.4, plug: 9 }],
      powerButton: { edge: 'left', at: 113.5 },
    },
    right: {
      device: 'Redmi Note 9',
      measured: true,
      orientation: 'portrait',
      outline: { w: 77.2, h: 162.3, t: 8.9 },
      screen: { x: 3.9, y: 4.8, w: 69.4, h: 150.5 }, // chin at the bottom
      camera: { x: 11, y: 7.5 },
      buttons: [{ edge: 'right', from: 21, to: 63 }], // volume 21.7–44.0, power 51.4–62.0 (tape photo)
      ports: [{ edge: 'bottom', at: 38.6, plug: 9 }],
      powerButton: { edge: 'right', at: 56.7 },
    },
  },
};
