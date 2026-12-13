// Stats for the world scene.
//
// ESTIMATE stats are running counters: a published yearly/daily rate × time (since midnight, New
// Year, or a dated baseline), computed from the brain-synced clock. They are smooth and work offline.
// LIVE stats read data the brain fetches from open sources (USGS, wheretheiss.at, NOAA SWPC,
// Wikimedia) and only join the rotation once that data has arrived.
//
// Each stat: title (3 short lines), icon (kit icon kind), note (source), value(d, s, data) → number,
// rate (units/second, for the odometer and the right ear), and optional facts(data) for the right
// ear, wall visual ('quakes' | 'iss' | 'aurora'), particle kind.

import { compact } from './common.js';

const YEAR_S = 365.25 * 86400;
const DAY_S = 86400;

const sinceMidnight = (d) => (d - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 1000;
const sinceNewYear = (d) => (d - new Date(d.getFullYear(), 0, 1)) / 1000;

const today = (id, title, icon, particle, perSecond, note) => ({
  id, title, icon, particle, note, kind: 'estimate', rate: perSecond, value: (d, s) => sinceMidnight(d) * s.rate,
});
const thisYear = (id, title, icon, particle, perSecond, note) => ({
  id, title, icon, particle, note, kind: 'estimate', rate: perSecond, value: (d, s) => sinceNewYear(d) * s.rate,
});

// ------------------------------------------------------------------ estimates

const population = {
  id: 'population', title: ['PEOPLE', 'ON', 'EARTH'], icon: 'people', particle: 'dot', kind: 'estimate',
  rate: 69e6 / YEAR_S, // net growth ≈ 69 M / year
  value: (d, s) => 8.3e9 + ((d - Date.UTC(2026, 6, 1)) / 1000) * s.rate,
  note: 'estimate · UN WPP 2024',
};

const ESTIMATES = {
  population,
  births: today('births', ['BABIES', 'BORN', 'TODAY'], 'baby', 'dot', 132e6 / YEAR_S, '≈132 M / year · UN WPP 2024'),
  deaths: today('deaths', ['DEATHS', 'WORLDWIDE', 'TODAY'], 'candle', 'star', 62e6 / YEAR_S, '≈62 M / year · UN WPP 2024'),
  co2: thisYear('co2', ['TONNES', 'CO2', 'THIS YEAR'], 'smoke', 'puff', 38.1e9 / YEAR_S, 'fossil CO2 · Global Carbon Budget'),
  trees: thisYear('trees', ['TREES', 'CUT DOWN', 'THIS YEAR'], 'tree', 'leaf', 15e9 / YEAR_S, '≈15 bn / year · Crowther 2015'),
  lightning: today('lightning', ['LIGHTNING', 'FLASHES', 'TODAY'], 'bolt', 'spark', 44, '≈44 per second · NASA'),
  rain: today('rain', ['OLYMPIC POOLS', 'OF RAIN', 'TODAY'], 'drop', 'dot', 505000e9 / 2500 / YEAR_S, '≈505,000 km³ / year · Trenberth 2007'),
  sunlight: today('sunlight', ['TERAJOULES', 'OF SUNLIGHT', 'TODAY'], 'sun', 'spark', 173000, '≈173,000 TW reach Earth'),
  ice: thisYear('ice', ['TONNES OF', 'POLAR ICE', 'LOST THIS YEAR'], 'ice', 'star', 370e9 / YEAR_S, 'Greenland + Antarctica · IMBIE 2023'),
  plastic: thisYear('plastic', ['TONNES OF', 'PLASTIC MADE', 'THIS YEAR'], 'bottle', 'dot', 460e6 / YEAR_S, '≈460 Mt / year · OECD'),
  orbit: thisYear('orbit', ['KM AROUND', 'THE SUN', 'THIS YEAR'], 'orbit', 'star', 29.78, '29.78 km per second'),
  galaxy: thisYear('galaxy', ['KM THROUGH', 'THE MILKY WAY', 'THIS YEAR'], 'galaxy', 'star', 230, 'the Sun orbits at ≈230 km/s'),
  dust: today('dust', ['KG OF', 'SPACE DUST', 'FALLEN TODAY'], 'meteor', 'spark', 44000 / DAY_S, '≈44 t / day · NASA'),
  equator: today('equator', ['KM THE', 'EQUATOR SPUN', 'TODAY'], 'globe', 'star', 0.4651, '465 m per second'),
  coffee: today('coffee', ['CUPS OF', 'COFFEE', 'TODAY'], 'coffee', 'puff', 2.25e9 / DAY_S, '≈2.25 bn / day · estimate'),
  heartbeats: today('heartbeats', ['HUMAN', 'HEARTBEATS', 'TODAY'], 'heart', 'dot', (8.3e9 * 70) / 60, '8.3 bn people × ~70 bpm'),
  emails: today('emails', ['EMAILS', 'SENT', 'TODAY'], 'mail', 'dot', 361e9 / DAY_S, '≈361 bn / day · Radicati 2024'),
  phones: thisYear('phones', ['SMARTPHONES', 'SOLD', 'THIS YEAR'], 'phone', 'dot', 1.24e9 / YEAR_S, '≈1.24 bn / year · IDC 2024'),
  power: thisYear('power', ['MWH OF', 'ELECTRICITY', 'THIS YEAR'], 'plug', 'spark', 30000e6 / YEAR_S, '≈30,000 TWh / year · Ember 2024'),
  solar: thisYear('solar', ['MWH OF', 'SOLAR POWER', 'THIS YEAR'], 'panel', 'spark', 2100e6 / YEAR_S, '≈2,100 TWh / year · Ember 2024'),
};

// ------------------------------------------------------------------ live

const fixed1 = (n) => (n == null ? '–' : n.toFixed(1));
const auroraChance = (kp) => (kp == null ? '–' : kp >= 6 ? 'STORM' : kp >= 5 ? 'HIGH' : kp >= 4 ? 'MODERATE' : 'LOW');

const LIVE = {
  quakes: {
    id: 'quakes', kind: 'live', title: ['EARTHQUAKES', 'IN THE LAST', '24 HOURS'], icon: 'quake', particle: 'dot',
    note: 'live · USGS', visual: 'quakes', rate: 0,
    available: (L) => !!L?.quakes,
    value: (d, s, L) => L.quakes.lastDay,
    facts: (L) => [
      [String(L.quakes.lastHour), 'LAST HOUR'],
      [L.quakes.biggest ? `M${fixed1(L.quakes.biggest.mag)}` : '–', 'BIGGEST'],
    ],
    lines: (L) => (L.quakes.biggest ? [L.quakes.biggest.place] : []),
  },
  iss: {
    id: 'iss', kind: 'live', title: ['KM THE ISS', 'HAS FLOWN', 'TODAY'], icon: 'iss', particle: 'star',
    note: 'live · wheretheiss.at', visual: 'iss',
    available: (L) => !!L?.iss,
    rate: 7.66,
    value: (d, s, L) => sinceMidnight(d) * (L.iss.velocityKmh / 3600),
    facts: (L) => [
      [Math.round(L.iss.velocityKmh).toLocaleString('en-US').replace(/,/g, ' '), 'KM / H'],
      [`${Math.round(L.iss.altitudeKm)}`, 'KM UP'],
      ...(L.people ? [[String(L.people.count), 'PEOPLE IN SPACE']] : []),
    ],
    lines: () => [],
  },
  space: {
    id: 'space', kind: 'live', title: ['KM OF', 'SOLAR WIND', 'TODAY'], icon: 'aurora', particle: 'dot',
    note: 'live · NOAA SWPC', visual: 'aurora',
    available: (L) => L?.space?.solarWindKms != null,
    rate: 430,
    value: (d, s, L) => sinceMidnight(d) * L.space.solarWindKms,
    facts: (L) => [
      [`${Math.round(L.space.solarWindKms)}`, 'KM / S WIND'],
      [`KP ${fixed1(L.space.kp)}`, `AURORA ${auroraChance(L.space.kp)}`],
      [L.space.xrayClass ?? '–', 'SUN FLARES'],
    ],
    lines: () => [],
  },
  wiki: {
    id: 'wiki', kind: 'live', title: ['WIKIPEDIA', 'EDITS', 'TODAY'], icon: 'wiki', particle: 'dot',
    note: 'live rate · Wikimedia', visual: null,
    available: (L) => !!L?.wiki,
    rate: 5,
    value: (d, s, L) => (sinceMidnight(d) / 60) * L.wiki.perMinute,
    facts: (L) => [[`${Math.round(L.wiki.perMinute)}`, 'EDITS / MIN']],
    lines: (L) => L.wiki.recentTitles.slice(0, 4),
  },
};

// Live stats are spread evenly through the rotation.
const ORDER = [
  'population', 'quakes', 'births', 'co2', 'rain', 'orbit',
  'coffee', 'iss', 'ice', 'lightning', 'heartbeats', 'plastic',
  'galaxy', 'space', 'emails', 'sunlight', 'trees', 'deaths',
  'equator', 'wiki', 'phones', 'dust', 'power', 'solar',
];

export const ALL_STATS = ORDER.map((id) => ESTIMATES[id] ?? LIVE[id]);

/** The rotation right now: every estimate, plus live stats whose data has arrived. */
export function statsFor(live) {
  return ALL_STATS.filter((s) => s.kind === 'estimate' || s.available(live));
}

/** Right-ear facts for an estimate: its rate per second (or minute) and per day. */
export function estimateFacts(s) {
  const perSec = s.rate >= 1 ? [`+${compact(s.rate)}`, 'PER SECOND'] : [`+${compact(s.rate * 60)}`, 'PER MINUTE'];
  return [perSec, [`+${compact(s.rate * 86400)}`, 'PER DAY']];
}
