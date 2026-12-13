// Turns brain state (look, gaze, events) into smooth per-frame animation values that every
// theme draws from. Themes stay pure drawing functions of the frame object `f`.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);

/** Event envelopes: how long each lasts and how wide the mouth opens over its progress p (0..1). */
export const EVENTS = {
  yawn: { dur: 2.4, mouth: (p) => Math.sin(Math.PI * clamp(p * 1.15, 0, 1)) ** 0.7, lid: (p) => 0.6 * Math.sin(Math.PI * p) },
  wake: { dur: 1.2, mouth: (p) => 0.55 * Math.sin(Math.PI * p), lid: () => 0 },
  hmm: { dur: 1.0, mouth: (p) => 0.12 + 0.08 * Math.sin(p * Math.PI * 6), lid: () => 0 },
  whoosh: { dur: 0.7, mouth: () => 0, lid: () => 0 },
  talk: { dur: 1.5, mouth: (p) => Math.abs(Math.sin(p * Math.PI * 7)) * 0.6, lid: () => 0 },
};

const MOOD_LID = { neutral: 0, happy: 0.1, sleepy: 0.5, asleep: 1, rainy: 0.2, cold: 0.15 };

export class Animator {
  constructor() {
    this.look = { scene: 'face', theme: 'cartoon', mood: 'neutral' };
    this.tracking = false;
    this.target = { x: 0, y: 0 };
    this.gaze = { x: 0, y: 0 };
    this.nextSaccade = 0;
    this.nextBlink = rand(1, 4);
    this.blinkStart = -10;
    this.ev = null; // { name, start }
    this.moodLid = 0;
    this.lastTheme = null;
    this.themeChangedAt = -10;
    this.data = { weather: null, forecast: null, ticker: [], location: null, live: null };
    this.clockOffset = 0; // brain wall clock minus Date.now(), in ms
    this.clockSynced = false;
  }

  /** Data for dashboard scenes, from the brain's state message (or sample data offline). */
  setData(d) {
    this.data = { ...this.data, ...d };
  }

  /** Brain wall clock sample: ISO local date-time. Parsed as local so every phone shows brain time. */
  setClock(localTime) {
    const sample = new Date(localTime).getTime() - Date.now();
    if (!this.clockSynced || Math.abs(sample - this.clockOffset) > 500) this.clockOffset = sample;
    else this.clockOffset = this.clockOffset * 0.8 + sample * 0.2;
    this.clockSynced = true;
  }

  setLook(look, t) {
    if (this.lastTheme && (look.theme !== this.lastTheme || look.scene !== this.look.scene)) this.themeChangedAt = t;
    if (!this.lastTheme) this.moodLid = MOOD_LID[look.mood] ?? 0; // no easing on the very first look
    this.lastTheme = look.theme;
    this.look = look;
  }

  setGaze(g) {
    this.tracking = g.tracking;
    if (g.tracking) this.target = { x: clamp(g.x, -1, 1), y: clamp(g.y, -1, 1) };
  }

  event(name, t) {
    if (EVENTS[name]) this.ev = { name, start: t };
  }

  /** Advance to time t (seconds) and return the frame values for drawing. */
  update(t, dt) {
    const asleep = this.look.mood === 'asleep';

    if (asleep) {
      this.target = { x: 0, y: 0.2 };
    } else if (!this.tracking && t >= this.nextSaccade) {
      // Alive idle: wander, sometimes glance hard toward an ear, sometimes return to center.
      const r = Math.random();
      if (r < 0.15) this.target = { x: Math.random() < 0.5 ? -0.95 : 0.95, y: rand(-0.1, 0.1) };
      else if (r < 0.45) this.target = { x: 0, y: 0 };
      else this.target = { x: rand(-0.6, 0.6), y: rand(-0.35, 0.35) };
      this.nextSaccade = t + rand(0.8, 3.5);
    }

    const k = 1 - Math.exp(-dt * (this.tracking ? 10 : 14));
    const jump = Math.hypot(this.target.x - this.gaze.x, this.target.y - this.gaze.y);
    this.gaze.x += (this.target.x - this.gaze.x) * k;
    this.gaze.y += (this.target.y - this.gaze.y) * k;

    if (!asleep && (t >= this.nextBlink || (jump > 0.9 && t - this.blinkStart > 1))) {
      this.blinkStart = t;
      this.nextBlink = t + rand(2, 6) * (Math.random() < 0.15 ? 0.15 : 1); // occasional double blink
    }
    const bp = (t - this.blinkStart) / 0.16;
    const blink = bp >= 0 && bp <= 1 ? Math.sin(Math.PI * bp) : 0;

    this.moodLid += ((MOOD_LID[this.look.mood] ?? 0) - this.moodLid) * (1 - Math.exp(-dt * 3));

    let event = null;
    let mouthOpen = 0;
    let evLid = 0;
    if (this.ev) {
      const def = EVENTS[this.ev.name];
      const p = (t - this.ev.start) / def.dur;
      if (p >= 1) this.ev = null;
      else {
        event = { name: this.ev.name, p };
        mouthOpen = def.mouth(p);
        evLid = def.lid(p);
      }
    }

    const nowMs = Date.now() + this.clockOffset;
    return {
      t,
      dt,
      scene: this.look.scene,
      nowMs,
      now: new Date(nowMs),
      data: this.data,
      mood: this.look.mood,
      theme: this.look.theme,
      tracking: this.tracking,
      gaze: { x: this.gaze.x, y: this.gaze.y },
      lid: clamp(Math.max(this.moodLid, blink, evLid), 0, 1),
      mouthOpen,
      event,
      breathe: 0.5 + 0.5 * Math.sin(t * (asleep ? 1.3 : 2.2)),
      themeAge: t - this.themeChangedAt,
    };
  }
}
