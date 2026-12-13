// Physical arrangement of the array, in millimetres, from the holder's real geometry
// (web/js/holder/params.js). Each slot is a device's visible window; the nose is drawn on the tablet.
import { HOLDER } from './holder/params.js';
import { layoutHolder, wallFromHolder, mountsFromHolder } from './holder/geometry.js';

const HOLDER_LAYOUT = layoutHolder(HOLDER);

export const ARRAY = wallFromHolder(HOLDER_LAYOUT);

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
  }
  new ResizeObserver(relayout).observe(container);
  relayout();
  return screens;
}

/**
 * Where each camera sits relative to the eyes, in room units (see mountsFromHolder).
 * Must match GazeFusion.mount() in brain-core (dev/mobiart/core/GazeFusion.kt).
 */
export const CAMERA_MOUNTS = mountsFromHolder(HOLDER_LAYOUT);
