// Physical arrangement of the array (as in the sketch), in abstract units.
// Landscape phones are 195x90 (≈19.5:9), portrait phones 90x195.

export const ARRAY = {
  width: 405,
  height: 360,
  slots: {
    top: { x: 105, y: 0, w: 195, h: 90 },
    left: { x: 0, y: 105, w: 90, h: 195 },
    center: { x: 105, y: 105, w: 195, h: 90 },
    right: { x: 315, y: 105, w: 90, h: 195 },
    bottom: { x: 105, y: 270, w: 195, h: 90 },
  },
  nose: { x: 202.5, y: 232, r: 28 },
};

/**
 * Lays out the array inside `container`, scaled to fit. `makeScreen(part)` returns the element
 * shown on each phone's screen (a canvas or an iframe). Returns the created screens by part.
 */
export function buildArray(container, makeScreen, { bezel = 4 } = {}) {
  container.classList.add('array-host');
  const root = document.createElement('div');
  root.className = 'array';
  container.append(root);

  const screens = {};
  const phones = {};
  for (const [part, s] of Object.entries(ARRAY.slots)) {
    const phone = document.createElement('div');
    phone.className = `phone phone-${part}`;
    phone.dataset.part = part;
    const label = document.createElement('span');
    label.className = 'phone-label';
    label.textContent = part === 'bottom' ? 'bottom · brain' : part;
    const screen = makeScreen(part);
    screen.classList.add('screen');
    phone.append(screen, label);
    root.append(phone);
    screens[part] = screen;
    phones[part] = { el: phone, slot: s };
  }
  const nose = document.createElement('div');
  nose.className = 'nose';
  nose.title = 'physical nose';
  root.append(nose);

  function relayout() {
    const cs = getComputedStyle(container);
    const innerW = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const innerH = container.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const k = Math.max(0.1, Math.min(innerW / ARRAY.width, innerH / ARRAY.height));
    root.style.width = `${ARRAY.width * k}px`;
    root.style.height = `${ARRAY.height * k}px`;
    for (const { el, slot } of Object.values(phones)) {
      Object.assign(el.style, {
        left: `${slot.x * k}px`,
        top: `${slot.y * k}px`,
        width: `${slot.w * k}px`,
        height: `${slot.h * k}px`,
        padding: `${bezel}px`,
      });
    }
    const n = ARRAY.nose;
    Object.assign(nose.style, {
      left: `${(n.x - n.r) * k}px`,
      top: `${(n.y - n.r) * k}px`,
      width: `${2 * n.r * k}px`,
      height: `${2 * n.r * k}px`,
    });
  }
  new ResizeObserver(relayout).observe(container);
  relayout();
  return screens;
}

/**
 * Where each camera sits relative to the eyes, in room units.
 * Must match GazeFusion.mount() in brain-core (dev/mobiart/core/GazeFusion.kt).
 */
export const CAMERA_MOUNTS = {
  center: [0, 0],
  left: [-0.6, 0],
  right: [0.6, 0],
  top: [0, -0.4],
  bottom: [0, 0.5],
};
