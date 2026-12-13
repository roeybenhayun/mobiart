// One array phone: phone.html?pos=center[&brain=host:port][&sound=0]
// Preview without a brain: phone.html?pos=bottom&offline&theme=pixel&mood=happy[&scene=casual]

import { Animator } from './animator.js';
import { createStage } from './stage.js';
import { connect } from './net.js';
import * as sfx from './sfx.js';
import { sampleData } from './scenes/sample.js';

const q = new URLSearchParams(location.search);
const part = q.get('pos') || 'center';
const offline = q.has('offline');
const playsSound = part === 'bottom' && q.get('sound') !== '0';

const anim = new Animator();
anim.setLook({ scene: q.get('scene') || 'face', theme: q.get('theme') || 'cartoon', mood: q.get('mood') || 'neutral' }, 0);
if (offline) anim.setData(sampleData());

let online = false;
const now = () => performance.now() / 1000;

if (offline) {
  addEventListener('pointermove', (e) =>
    anim.setGaze({ x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1, tracking: true }));
  addEventListener('pointerleave', () => anim.setGaze({ x: 0, y: 0, tracking: false }));
} else {
  connect(part, (msg) => {
    if (msg.type === 'state') {
      anim.setLook(msg.look, now());
      anim.setData({
        weather: msg.inputs.weather,
        forecast: msg.forecast ?? null,
        ticker: msg.ticker ?? [],
        location: msg.settings.location,
        newsSettings: msg.settings.news,
        screensaver: msg.settings.screensaver,
      });
      if (playsSound) sfx.setVolume(msg.settings.volume);
    } else if (msg.type === 'live') {
      anim.setData({ live: msg.live });
    } else if (msg.type === 'clock') {
      anim.setClock(msg.localTime);
    } else if (msg.type === 'gaze') {
      anim.setGaze(msg);
    } else if (msg.type === 'event') {
      anim.event(msg.name, now());
      if (playsSound) sfx.play(msg.name);
    }
  }, (s) => (online = s));
}

createStage(document.getElementById('art'), part, anim, {
  overlay(ctx, f) {
    if (!offline && !online) {
      ctx.fillStyle = '#e33';
      ctx.beginPath();
      ctx.arc(f.w - 12, 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  },
});

// Keep the brain phone's audio context unlocked after any touch.
if (playsSound) addEventListener('pointerdown', () => sfx.unlock(), { once: true });

window.mobiart = { anim, part };
