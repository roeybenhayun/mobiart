// Controller UI (served by the brain; open on any phone browser or in the APK's controller role).

import { connect } from './net.js';
import { THEMES, MOODS } from './themes/index.js';
import { soundNames } from './sfx.js';
import { SCENE_IDS, MOOD_SCENES } from './scenes/index.js';
import { COUNTRY_NAMES, NEWS_TOPICS } from './scenes/news.js';
import { SCREENSAVERS } from './scenes/screensaver.js';

const $ = (id) => document.getElementById(id);
const PARTS = ['top', 'left', 'center', 'right', 'bottom'];

let state = null;
let pick = { scene: null, theme: null, mood: null };
let duration = 60;
const dirty = new Set(); // settings sections being edited; don't clobber them with live state

const link = connect('controller', (msg) => {
  if (msg.type === 'state') {
    state = msg;
    render();
  }
}, (online) => {
  $('conn').classList.toggle('on', online);
  $('connText').textContent = online ? 'live' : 'offline';
});

// ------------------------------------------------------------------ helpers

function chips(id, items, onClick) {
  const host = $(id);
  for (const [label, value] of items) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = label;
    b.dataset.v = value;
    b.onclick = () => onClick(value);
    host.append(b);
  }
}
const mark = (id, value) => { for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === String(value)); };
const tag = (text, sim) => {
  const s = document.createElement('span');
  s.className = sim ? 'tag sim' : 'tag';
  s.textContent = text;
  return s;
};
const fmtDur = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : s >= 60 ? `${Math.round(s / 60)} min` : `${s}s`);

// ------------------------------------------------------------------ status

function render() {
  const s = state;
  for (const p of PARTS) $('mini').querySelector(`.${p}`).classList.toggle('on', s.connected.includes(p));
  $('nowLook').textContent = `${s.look.scene} · ${s.look.theme} · ${s.look.mood}`;
  const o = s.override;
  $('nowSrc').className = `src ${o ? 'manual' : 'muted'}`;
  $('nowSrc').textContent = o ? `manual · ${o.remainingSeconds == null ? 'until released' : `${fmtDur(o.remainingSeconds)} left`}` : 'auto';

  const i = s.inputs;
  const temp = i.weather.temperatureC == null ? '' : ` ${Math.round(i.weather.temperatureC)}°`;
  $('inputs').replaceChildren(
    tag(`🕒 ${i.clock.slice(11)} ${i.dayOfWeek}`, i.simulatedTime),
    tag(i.timeOfDay),
    tag(`☁ ${i.weather.condition}${temp}`, i.simulatedWeather),
    tag(i.present ? '👀 someone here' : '💤 nobody'),
    ...s.matchedRules.map((r) => tag(`✓ ${r}`)),
  );

  updateMoodControls();
  if (!dirty.has('settings')) fillSettings();
  if (!dirty.has('cams')) fillCams();
  if (!dirty.has('rules')) fillRules();
}

// ------------------------------------------------------------------ manual override

chips('sceneChips', [['auto', ''], ...SCENE_IDS.map((x) => [x, x])], (v) => { pick.scene = v || null; mark('sceneChips', v); updateMoodControls(); });
chips('themeChips', [['auto', ''], ...Object.values(THEMES).map((t) => [t.id, t.id])], (v) => { pick.theme = v || null; mark('themeChips', v); });
chips('moodChips', [['auto', ''], ...MOODS.map((m) => [m, m])], (v) => { pick.mood = v || null; mark('moodChips', v); });
chips('durChips', [['15 min', 15], ['1 hour', 60], ['4 hours', 240], ['until released', 0]], (v) => { duration = +v; mark('durChips', v); });
mark('sceneChips', '');
mark('themeChips', '');
mark('moodChips', '');
mark('durChips', 60);

/** Mood and face sounds only mean something in the face scene; grey them out elsewhere. */
function moodApplies() {
  return MOOD_SCENES.has(pick.scene ?? state?.look.scene ?? 'face');
}
function updateMoodControls() {
  const on = moodApplies();
  for (const b of $('moodChips').children) b.disabled = !on;
  for (const b of $('soundChips').children) b.disabled = !on;
  $('moodNote').hidden = on;
  $('soundNote').hidden = on;
}

$('apply').onclick = () => {
  const patch = {};
  if (pick.scene) patch.scene = pick.scene;
  if (pick.theme) patch.theme = pick.theme;
  if (pick.mood && moodApplies()) patch.mood = pick.mood;
  if (!Object.keys(patch).length) return link.send({ type: 'releaseOverride' });
  link.send({ type: 'setOverride', patch, durationMinutes: duration || null });
};
$('release').onclick = () => link.send({ type: 'releaseOverride' });

chips('soundChips', soundNames.map((n) => [n, n]), (name) => link.send({ type: 'playSound', name }));

// ------------------------------------------------------------------ settings

// news + screensaver settings
const newsPick = { topics: new Set(), countries: new Set() };
function toggleChips(id, items, set) {
  chips(id, items, (v) => {
    if (set.has(v)) set.delete(v);
    else set.add(v);
    for (const b of $(id).children) b.classList.toggle('on', set.has(b.dataset.v));
    dirty.add('settings');
  });
}
toggleChips('newsTopics', NEWS_TOPICS.map((t) => [t, t]), newsPick.topics);
toggleChips('newsCountries', Object.entries(COUNTRY_NAMES).map(([code, name]) => [name, code]), newsPick.countries);
for (const m of Object.keys(SCREENSAVERS)) $('saverMode').append(new Option(m, m));
$('newsGentle').addEventListener('change', () => dirty.add('settings'));

for (const id of ['locName', 'locCountry', 'locLat', 'locLon', 'sleepAfter', 'volume', 'baseTheme', 'tickerText', 'newsInterval', 'saverMode']) {
  $(id).addEventListener('input', () => {
    dirty.add('settings');
    showSliderValues();
  });
}
for (const t of Object.keys(THEMES)) $('baseTheme').append(new Option(t, t));

function showSliderValues() {
  $('sleepAfterOut').textContent = fmtDur(+$('sleepAfter').value);
  $('volumeOut').textContent = `${Math.round(+$('volume').value * 100)}%`;
  $('newsIntervalOut').textContent = `${$('newsInterval').value}s`;
}

function fillSettings() {
  const st = state.settings;
  $('locName').value = st.location?.name ?? '';
  $('locCountry').value = st.location?.countryCode ?? '';
  $('locLat').value = st.location?.lat ?? '';
  $('locLon').value = st.location?.lon ?? '';
  $('sleepAfter').value = st.sleepAfterSeconds;
  $('volume').value = st.volume;
  $('baseTheme').value = st.base.theme;
  $('tickerText').value = (st.tickerMessages ?? []).join('\n');
  $('newsInterval').value = st.news.intervalSeconds;
  $('newsGentle').checked = st.news.gentle;
  for (const [key, id] of [['topics', 'newsTopics'], ['countries', 'newsCountries']]) {
    newsPick[key].clear();
    for (const v of st.news[key]) newsPick[key].add(v);
    for (const b of $(id).children) b.classList.toggle('on', newsPick[key].has(b.dataset.v));
  }
  $('saverMode').value = st.screensaver.mode;
  showSliderValues();
}

// City search via Open-Meteo's free geocoding API (called from this page; no key).
async function findCity() {
  const q = $('citySearch').value.trim();
  const host = $('cityResults');
  if (!q) return;
  host.replaceChildren(Object.assign(document.createElement('span'), { className: 'muted', textContent: 'searching…' }));
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
    const res = await (await fetch(url)).json();
    host.replaceChildren();
    for (const r of res.results ?? []) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = [r.name, r.admin1, r.country].filter(Boolean).join(', ');
      b.onclick = () => {
        $('locName').value = r.name;
        $('locCountry').value = r.country_code ?? '';
        $('locLat').value = r.latitude.toFixed(4);
        $('locLon').value = r.longitude.toFixed(4);
        dirty.add('settings');
        host.replaceChildren(Object.assign(document.createElement('span'), { className: 'muted', textContent: `${b.textContent} — press Save settings` }));
      };
      host.append(b);
    }
    if (!host.children.length) host.append(Object.assign(document.createElement('span'), { className: 'muted', textContent: 'no matches' }));
  } catch (e) {
    host.replaceChildren(Object.assign(document.createElement('span'), { className: 'muted', textContent: `search failed (${e.message}); enter the coordinates instead` }));
  }
}
$('cityFind').onclick = findCity;
$('citySearch').addEventListener('keydown', (e) => e.key === 'Enter' && findCity());

$('locHere').onclick = () => {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition((p) => {
    $('locLat').value = p.coords.latitude.toFixed(4);
    $('locLon').value = p.coords.longitude.toFixed(4);
    if (!$('locName').value) $('locName').value = 'here';
    dirty.add('settings');
  }, (e) => alert(`Location unavailable (${e.message}). Browsers only allow it over https or localhost; enter it manually.`));
};

function saveSettings(patch) {
  link.send({ type: 'updateSettings', settings: { ...state.settings, ...patch } });
}

$('saveSettings').onclick = () => {
  const lat = parseFloat($('locLat').value);
  const lon = parseFloat($('locLon').value);
  saveSettings({
    location: Number.isFinite(lat) && Number.isFinite(lon)
      ? { name: $('locName').value || 'home', lat, lon, countryCode: /^[a-z]{2}$/i.test($('locCountry').value) ? $('locCountry').value.toUpperCase() : null }
      : null,
    sleepAfterSeconds: +$('sleepAfter').value,
    volume: +$('volume').value,
    base: { ...state.settings.base, theme: $('baseTheme').value },
    tickerMessages: $('tickerText').value.split('\n').map((l) => l.trim()).filter(Boolean),
    news: {
      ...state.settings.news,
      intervalSeconds: +$('newsInterval').value,
      gentle: $('newsGentle').checked,
      topics: NEWS_TOPICS.filter((t) => newsPick.topics.has(t)),
      countries: Object.keys(COUNTRY_NAMES).filter((c) => newsPick.countries.has(c)),
    },
    screensaver: { ...state.settings.screensaver, mode: $('saverMode').value },
  });
  dirty.delete('settings');
};

// ------------------------------------------------------------------ camera calibration

const CAL_FIELDS = [['offsetX', -1, 1], ['offsetY', -1, 1], ['gainX', 0.2, 2], ['gainY', 0.2, 2]];
const camInputs = {};
for (const p of PARTS) {
  const box = document.createElement('div');
  box.className = 'cam';
  const head = document.createElement('label');
  head.className = 'row';
  const en = document.createElement('input');
  en.type = 'checkbox';
  head.append(en, ` ${p} camera`);
  box.append(head);
  camInputs[p] = { enabled: en };
  for (const [f, min, max] of CAL_FIELDS) {
    const row = document.createElement('div');
    row.className = 'slider';
    const r = Object.assign(document.createElement('input'), { type: 'range', min, max, step: 0.01 });
    const out = document.createElement('output');
    r.oninput = () => { out.textContent = (+r.value).toFixed(2); dirty.add('cams'); };
    row.append(Object.assign(document.createElement('span'), { textContent: f }), r, out);
    box.append(row);
    camInputs[p][f] = r;
  }
  en.onchange = () => dirty.add('cams');
  $('cams').append(box);
}

function fillCams() {
  for (const p of PARTS) {
    const c = state.settings.cameras[p];
    camInputs[p].enabled.checked = c.enabled;
    for (const [f] of CAL_FIELDS) {
      camInputs[p][f].value = c[f];
      camInputs[p][f].nextSibling.textContent = (+c[f]).toFixed(2);
    }
  }
}

$('saveCams').onclick = () => {
  const cameras = {};
  for (const p of PARTS) {
    cameras[p] = { enabled: camInputs[p].enabled.checked };
    for (const [f] of CAL_FIELDS) cameras[p][f] = +camInputs[p][f].value;
  }
  saveSettings({ cameras });
  dirty.delete('cams');
};

// ------------------------------------------------------------------ rules

$('rulesText').addEventListener('input', () => dirty.add('rules'));
function fillRules() {
  $('rulesText').value = JSON.stringify(state.settings.rules, null, 2);
  $('rulesErr').textContent = '';
}
$('resetRules').onclick = () => { dirty.delete('rules'); fillRules(); };
$('defaultRules').onclick = () => {
  if (!confirm('Replace your rules with the built-in defaults?')) return;
  dirty.delete('rules');
  link.send({ type: 'resetRules' });
};
$('saveRules').onclick = () => {
  let rules;
  try {
    rules = JSON.parse($('rulesText').value);
    if (!Array.isArray(rules) || rules.some((r) => !r.name || !r.condition || !r.then)) {
      throw new Error('expected a list of {name, condition, then}');
    }
  } catch (e) {
    $('rulesErr').textContent = e.message;
    return;
  }
  saveSettings({ rules });
  dirty.delete('rules');
};
