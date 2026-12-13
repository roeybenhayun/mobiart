// Desktop simulator: the 5 phones as iframes running the real phone page, a fake person
// (mouse or laptop webcam) feeding detections into the real brain, and time/weather overrides.

import { connect } from './net.js';
import { buildArray, CAMERA_MOUNTS } from './layout.js';
import * as sfx from './sfx.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const brainParam = q.get('brain') ? `&brain=${encodeURIComponent(q.get('brain'))}` : '';
const PARTS = ['top', 'left', 'center', 'right', 'bottom'];
const ROOM = { x0: -1.7, x1: 1.7, y0: -1.1, y1: 1.1 };

let state = null;
let gaze = { x: 0, y: 0, tracking: false };
let soundOn = false;
let mode = 'mouse';
let walker = null; // {x, y} while the mouse is over the room pad
const pinned = []; // static people placed by clicking
const camsOn = Object.fromEntries(PARTS.map((p) => [p, true]));
let motionBox = null;

// ------------------------------------------------------------------ brain link

const link = connect('sim', onMessage, (online) => {
  $('conn').classList.toggle('on', online);
  $('connText').textContent = online ? 'brain connected' : 'brain offline';
});

function onMessage(msg) {
  if (msg.type === 'state') {
    if (state && msg.look.scene !== state.look.scene) log(`scene → ${msg.look.scene}`);
    if (state && msg.look.theme !== state.look.theme) log(`theme → ${msg.look.theme}`);
    if (state && msg.look.mood !== state.look.mood) log(`mood → ${msg.look.mood}`);
    state = msg;
    renderState();
    if (soundOn) sfx.setVolume(msg.settings.volume);
  } else if (msg.type === 'gaze') {
    gaze = msg;
  } else if (msg.type === 'event') {
    log(`event: ${msg.name}`);
    if (soundOn) sfx.play(msg.name);
  }
}

// ------------------------------------------------------------------ the array

buildArray($('array'), (part) => {
  const f = document.createElement('iframe');
  f.src = `phone.html?pos=${part}&sound=0${brainParam}`;
  f.title = part;
  return f;
});

// ------------------------------------------------------------------ status panel

function renderState() {
  const s = state;
  const look = (l) => `${l.scene} · ${l.theme} · ${l.mood}`;
  $('look').textContent = look(s.look);
  $('autoLook').textContent = look(s.autoLook);
  const o = s.override;
  $('override').textContent = o
    ? `${Object.entries(o.patch).map(([k, v]) => `${k}=${v}`).join(', ')} · ${o.remainingSeconds == null ? 'until released' : fmtSecs(o.remainingSeconds)}`
    : 'none (auto)';
  const i = s.inputs;
  withSimTag($('clock'), `${i.clock} · ${i.dayOfWeek} · ${i.timeOfDay}`, i.simulatedTime);
  const t = i.weather.temperatureC == null ? '' : ` ${Math.round(i.weather.temperatureC)}°C`;
  withSimTag($('weather'), `${i.weather.condition}${t}`, i.simulatedWeather);
  $('presence').textContent = `${i.present ? 'someone around' : 'nobody around'} · away after ${s.settings.sleepAfterSeconds}s`;
  $('rules').textContent = s.matchedRules.join(', ') || 'none';
  $('phones').textContent = s.connected.join(', ') || '–';

  for (const b of $('sleepPresets').children) b.classList.toggle('on', +b.dataset.v === s.settings.sleepAfterSeconds);
  for (const b of $('weatherPresets').children) {
    b.classList.toggle('on', i.simulatedWeather ? b.dataset.v === i.weather.condition : b.dataset.v === 'live');
  }
  $('timeReal').classList.toggle('on', !i.simulatedTime);
  if (document.activeElement !== $('simTime')) $('simTime').value = i.clock.replace(' ', 'T');
}

function withSimTag(el, text, simulated) {
  el.textContent = `${text} `;
  if (simulated) {
    const tag = document.createElement('span');
    tag.className = 'tag sim';
    tag.textContent = 'sim';
    el.append(tag);
  }
}

const fmtSecs = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s left` : `${s}s left`);

function log(text) {
  const d = document.createElement('div');
  d.textContent = `${new Date().toLocaleTimeString()}  ${text}`;
  $('log').prepend(d);
  while ($('log').children.length > 40) $('log').lastChild.remove();
}

function chips(id, items, onClick) {
  for (const [label, v] of items) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = label;
    b.dataset.v = v;
    b.onclick = () => onClick(v, b);
    $(id).append(b);
  }
}

// ------------------------------------------------------------------ sound

$('soundBtn').onclick = () => {
  soundOn = !soundOn;
  sfx.unlock();
  sfx.setVolume(soundOn ? state?.settings.volume ?? 0.8 : 0);
  $('soundBtn').textContent = soundOn ? '🔊 Sound on' : '🔇 Sound off';
  $('soundBtn').classList.toggle('on', soundOn);
};

// ------------------------------------------------------------------ time & weather & sleep

const pad = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const simDate = () => new Date(state ? state.inputs.clock.replace(' ', 'T') : Date.now());

$('simTime').onchange = (e) => e.target.value && link.send({ type: 'simTime', localDateTime: e.target.value });
$('timeReal').onclick = () => link.send({ type: 'simTime', localDateTime: null });
chips('timePresets', [['morning', '07:30'], ['day', '13:20'], [':00 world', '14:00'], ['evening', '19:20'], ['night', '23:30'], ['weekday', 'wed'], ['weekend', 'sat']], (v) => {
  const d = simDate();
  if (v.includes(':')) {
    const [h, m] = v.split(':');
    d.setHours(+h, +m);
  } else {
    const target = v === 'wed' ? 3 : 6;
    d.setDate(d.getDate() + ((target - d.getDay() + 7) % 7));
  }
  link.send({ type: 'simTime', localDateTime: isoLocal(d) });
});

const sendWeather = (condition) => link.send({
  type: 'simWeather',
  weather: condition === 'live' ? null : { condition, temperatureC: +$('temp').value },
});
chips('weatherPresets', ['live', 'clear', 'cloudy', 'rain', 'snow', 'storm', 'fog'].map((w) => [w, w]), sendWeather);
$('temp').oninput = () => {
  $('tempOut').textContent = $('temp').value;
  if (state?.inputs.simulatedWeather) sendWeather(state.inputs.weather.condition);
};
$('tempOut').textContent = $('temp').value;

chips('sleepPresets', [['away after 10 s', 10], ['30 s', 30], ['5 min', 300]], (v) => {
  if (state) link.send({ type: 'updateSettings', settings: { ...state.settings, sleepAfterSeconds: +v } });
});

// ------------------------------------------------------------------ fake person → detections

chips('trackMode', [['mouse', 'mouse'], ['webcam', 'webcam'], ['off', 'off']], (v) => setMode(v));
chips('camToggles', PARTS.map((p) => [`cam ${p}`, p]), (p, b) => {
  camsOn[p] = !camsOn[p];
  b.classList.toggle('on', camsOn[p]);
});
for (const b of $('camToggles').children) b.classList.add('on');

$('size').oninput = () => ($('sizeOut').textContent = $('size').value);
$('sizeOut').textContent = $('size').value;

async function setMode(m) {
  mode = m;
  for (const b of $('trackMode').children) b.classList.toggle('on', b.dataset.v === m);
  $('cam').hidden = m !== 'webcam';
  $('trackHint').textContent = {
    mouse: 'Move over the room to walk around. Click to place/remove a standing person.',
    webcam: 'Your laptop camera stands in for the eyes camera; it follows motion.',
    off: 'Nobody in the room. Wait for the sleep timeout.',
  }[m];
  if (m === 'webcam') await startWebcam();
  else stopWebcam();
}

const room = $('room');
function toRoom(e) {
  const r = room.getBoundingClientRect();
  return {
    x: ROOM.x0 + ((e.clientX - r.left) / r.width) * (ROOM.x1 - ROOM.x0),
    y: ROOM.y0 + ((e.clientY - r.top) / r.height) * (ROOM.y1 - ROOM.y0),
  };
}
room.onpointermove = (e) => (walker = toRoom(e));
room.onpointerleave = () => (walker = null);
room.onclick = (e) => {
  const p = toRoom(e);
  const hit = pinned.findIndex((o) => Math.hypot(o.x - p.x, o.y - p.y) < 0.12);
  if (hit >= 0) pinned.splice(hit, 1);
  else pinned.push({ ...p, size: +$('size').value });
};

/** Inverse of the brain's camera mapping: where a room point lands in a camera's mirrored image. */
function project(part, p, size) {
  const cal = state?.settings.cameras[part] ?? { offsetX: 0, offsetY: 0, gainX: 1, gainY: 0.8, enabled: true };
  const [mx, my] = CAMERA_MOUNTS[part];
  const u = ((p.x - mx - cal.offsetX) / cal.gainX + 1) / 2;
  const v = ((p.y - my - cal.offsetY) / cal.gainY + 1) / 2;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return { x: u - size * 0.25, y: v - size / 2, w: size * 0.5, h: size, score: 0.9 };
}

function people() {
  if (mode !== 'mouse') return [];
  const all = pinned.map((p) => ({ ...p }));
  if (walker) all.push({ ...walker, size: +$('size').value });
  return all;
}

setInterval(() => {
  if (mode === 'webcam') {
    link.send({ type: 'detections', position: 'center', boxes: motionBox ? [motionBox] : [] });
    return;
  }
  const ps = people();
  for (const part of PARTS) {
    if (!camsOn[part]) continue;
    const boxes = ps.map((p) => project(part, p, p.size)).filter(Boolean);
    link.send({ type: 'detections', position: part, boxes });
  }
}, 100);

// ------------------------------------------------------------------ webcam motion detector

let stream = null;
const small = document.createElement('canvas');
small.width = 64;
small.height = 48;
const sctx = small.getContext('2d', { willReadFrequently: true });
let prev = null;
let motionTimer = null;

async function startWebcam() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } });
  } catch (err) {
    $('trackHint').textContent = `Webcam unavailable: ${err.message}`;
    return;
  }
  $('cam').srcObject = stream;
  motionTimer = setInterval(detectMotion, 100);
}

function stopWebcam() {
  clearInterval(motionTimer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  prev = null;
  motionBox = null;
}

function detectMotion() {
  sctx.drawImage($('cam'), 0, 0, 64, 48);
  const px = sctx.getImageData(0, 0, 64, 48).data;
  const gray = new Uint8Array(64 * 48);
  for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] + px[i * 4 + 1] * 2 + px[i * 4 + 2]) >> 2;
  if (prev) {
    const xs = [];
    const ys = [];
    for (let i = 0; i < gray.length; i++) {
      if (Math.abs(gray[i] - prev[i]) > 28) {
        xs.push(63 - (i % 64)); // mirror to selfie view
        ys.push(Math.floor(i / 64));
      }
    }
    if (xs.length > 25) {
      xs.sort((a, b) => a - b);
      ys.sort((a, b) => a - b);
      const pct = (a, p) => a[Math.floor(p * (a.length - 1))];
      const box = {
        x: pct(xs, 0.1) / 64, y: pct(ys, 0.05) / 48,
        w: (pct(xs, 0.9) - pct(xs, 0.1) + 1) / 64, h: (pct(ys, 0.95) - pct(ys, 0.05) + 1) / 48, score: 0.8,
      };
      motionBox = motionBox
        ? Object.fromEntries(Object.entries(box).map(([k, v]) => [k, motionBox[k] * 0.6 + v * 0.4]))
        : box;
      motionBox.seen = performance.now();
    } else if (motionBox && performance.now() - motionBox.seen > 700) {
      motionBox = null;
    }
  }
  prev = gray;
}

// ------------------------------------------------------------------ room pad drawing

const rctx = room.getContext('2d');
function drawRoom() {
  const dpr = devicePixelRatio || 1;
  const W = room.clientWidth;
  const H = room.clientHeight;
  if (room.width !== Math.round(W * dpr)) {
    room.width = Math.round(W * dpr);
    room.height = Math.round(H * dpr);
  }
  rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const X = (x) => ((x - ROOM.x0) / (ROOM.x1 - ROOM.x0)) * W;
  const Y = (y) => ((y - ROOM.y0) / (ROOM.y1 - ROOM.y0)) * H;
  rctx.clearRect(0, 0, W, H);

  rctx.strokeStyle = '#1f1f27';
  for (let x = -1.5; x <= 1.5; x += 0.5) {
    rctx.beginPath(); rctx.moveTo(X(x), 0); rctx.lineTo(X(x), H); rctx.stroke();
  }
  for (let y = -1; y <= 1; y += 0.5) {
    rctx.beginPath(); rctx.moveTo(0, Y(y)); rctx.lineTo(W, Y(y)); rctx.stroke();
  }

  // camera fields of view
  rctx.font = '10px ui-monospace, monospace';
  for (const part of PARTS) {
    const cal = state?.settings.cameras[part] ?? { offsetX: 0, offsetY: 0, gainX: 1, gainY: 0.8 };
    const [mx, my] = CAMERA_MOUNTS[part];
    const cx = mx + cal.offsetX;
    const cy = my + cal.offsetY;
    const on = camsOn[part] && mode === 'mouse';
    rctx.strokeStyle = on ? 'rgba(94,200,255,0.25)' : 'rgba(255,255,255,0.06)';
    rctx.strokeRect(X(cx - cal.gainX), Y(cy - cal.gainY), X(cx + cal.gainX) - X(cx - cal.gainX), Y(cy + cal.gainY) - Y(cy - cal.gainY));
    rctx.fillStyle = on ? '#5ec8ff' : '#444';
    rctx.beginPath(); rctx.arc(X(mx), Y(my), 3, 0, 7); rctx.fill();
    rctx.fillText(part, X(mx) + 5, Y(my) - 4);
  }

  for (const p of people()) {
    rctx.fillStyle = 'rgba(255,122,89,0.85)';
    rctx.beginPath(); rctx.arc(X(p.x), Y(p.y), 5 + p.size * 18, 0, 7); rctx.fill();
  }
  if (mode === 'webcam' && motionBox) {
    rctx.fillStyle = 'rgba(255,122,89,0.85)';
    const u = motionBox.x + motionBox.w / 2;
    const v = motionBox.y + motionBox.h / 2;
    rctx.beginPath(); rctx.arc(X(2 * u - 1), Y(0.8 * (2 * v - 1)), 8, 0, 7); rctx.fill();
  }

  // the brain's fused gaze target
  rctx.strokeStyle = gaze.tracking ? '#4fd18b' : '#555';
  rctx.lineWidth = 2;
  const gx = X(gaze.x);
  const gy = Y(gaze.y);
  rctx.beginPath();
  rctx.moveTo(gx - 9, gy); rctx.lineTo(gx + 9, gy); rctx.moveTo(gx, gy - 9); rctx.lineTo(gx, gy + 9);
  rctx.stroke();
  rctx.lineWidth = 1;
  requestAnimationFrame(drawRoom);
}
requestAnimationFrame(drawRoom);
setMode('mouse');
