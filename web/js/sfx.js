// Synthesized sound effects (no audio files). On the real array only the brain phone plays them,
// out of its wired audio jack; in the simulator the simulator page plays them.

let ctx;
let master;

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setVolume(v) {
  audio();
  master.gain.value = Math.max(0, Math.min(1, v));
}

export function unlock() {
  audio();
}

function tone({ type = 'sine', from, to, dur, gain = 0.3, attack = 0.05, vibrato = 0, delay = 0 }) {
  const a = audio();
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  if (vibrato) {
    const lfo = a.createOscillator();
    const lg = a.createGain();
    lfo.frequency.value = vibrato;
    lg.gain.value = from * 0.04;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur);
  }
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + attack);
  g.gain.setValueAtTime(gain, t0 + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur, from, to, gain = 0.25, q = 1.5 }) {
  const a = audio();
  const t0 = a.currentTime;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

const SOUNDS = {
  yawn: () => {
    tone({ type: 'sawtooth', from: 320, to: 140, dur: 2.2, gain: 0.08, attack: 0.6, vibrato: 5 });
    tone({ type: 'sine', from: 330, to: 150, dur: 2.2, gain: 0.2, attack: 0.6 });
  },
  wake: () => {
    tone({ type: 'triangle', from: 260, to: 620, dur: 0.35, gain: 0.25 });
    tone({ type: 'triangle', from: 520, to: 900, dur: 0.3, gain: 0.2, delay: 0.3 });
  },
  hmm: () => tone({ type: 'sine', from: 180, to: 210, dur: 0.9, gain: 0.3, attack: 0.1, vibrato: 7 }),
  whoosh: () => noise({ dur: 0.6, from: 400, to: 3000, gain: 0.3 }),
};

export function play(name) {
  SOUNDS[name]?.();
}

export const soundNames = Object.keys(SOUNDS);
