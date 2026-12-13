// Helpers shared by the dashboard scenes.

export const pad2 = (n) => String(n).padStart(2, '0');

/** Largest cap size ≤ maxH at which `str` fits in maxW. */
export function fit(kit, ctx, f, str, maxW, maxH, opts = {}) {
  const w100 = kit.measure(ctx, f, str, 100, opts);
  return Math.min(maxH, (maxW / Math.max(1, w100)) * 100);
}

/**
 * Which of `count` panels is showing in a rotation of `periodMs` each, plus a 0..1 fade for
 * cross-fading at the edges. Uses the brain-synced clock so all phones rotate together.
 */
export function rotation(f, periodMs, count, offsetMs = 0, fadeMs = 450) {
  const t = f.nowMs + offsetMs;
  const n = Math.floor(t / periodMs);
  const local = t - n * periodMs;
  return { n, index: ((n % count) + count) % count, local, fade: Math.min(1, local / fadeMs, (periodMs - local) / fadeMs) };
}

/** Parse an ISO local date-time ("2026-12-12T08:07") as local time. */
export const parseLocal = (s) => (s ? new Date(s) : null);

export const hhmm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

export function compact(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(a >= 1e4 ? 0 : 1)}K`;
  return n >= 10 ? n.toFixed(0) : n.toFixed(1);
}

export const WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
