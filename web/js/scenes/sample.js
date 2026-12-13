// Plausible data for previews without a brain (gallery, offline phone page).
import { pad2 } from './common.js';

export function sampleData() {
  const now = new Date();
  const iso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const hours = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now);
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + i);
    const rain = Math.max(0, Math.round(60 * Math.sin((i - 4) / 2.5)));
    return { time: iso(d), temperatureC: 9 + 4 * Math.sin((d.getHours() - 9) / 4), precipProbability: rain, condition: rain > 40 ? 'rain' : i % 4 ? 'cloudy' : 'clear' };
  });
  const day = (h, m) => {
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    return iso(d);
  };
  return {
    weather: { condition: 'cloudy', temperatureC: 9.4 },
    forecast: { hours, today: { sunrise: day(7, 12), sunset: day(16, 48), maxC: 12.6, minC: 4.1 } },
    ticker: ['Hello from the controller!', 'On this day in 1901: Marconi received the first transatlantic radio signal.'],
    location: { name: 'Lisbon', lat: 38.725, lon: -9.15, countryCode: 'PT' },
    live: sampleLive(),
    newsSettings: { intervalSeconds: 45 },
    screensaver: { mode: 'aquarium' },
  };
}

function sampleLive() {
  const t = Date.now();
  const quake = (lat, lon, mag, place, agoMin) => ({ lat, lon, mag, place, timeMs: t - agoMin * 60000 });
  const recent = [
    quake(38.3, 142.1, 5.4, '80 km E of Ishinomaki, Japan', 25),
    quake(-21.2, -174.9, 4.8, 'Tonga Islands', 70),
    quake(36.1, -117.6, 3.1, '12 km N of Ridgecrest, CA', 110),
    quake(-33.4, -71.8, 4.2, 'offshore Valparaíso, Chile', 300),
    quake(39.5, 21.4, 3.6, 'northern Greece', 500),
    quake(61.2, -150.4, 2.9, 'Southern Alaska', 640),
    quake(-6.1, 130.2, 4.9, 'Banda Sea', 900),
    quake(19.4, -155.3, 2.7, 'Island of Hawaii', 1100),
  ];
  return {
    quakes: { lastHour: 11, lastDay: 229, biggest: recent[0], recent, updatedMs: t },
    iss: { lat: 18.5, lon: -40.2, velocityKmh: 27566, altitudeKm: 421.9, atMs: t },
    people: { count: 10, names: [] },
    space: { kp: 4.3, solarWindKms: 512, densityPerCc: 3.1, xrayClass: 'C1.4', updatedMs: t },
    wiki: { perMinute: 312, recentTitles: ['Aurora borealis', 'Mount Etna', 'Ada Lovelace', 'Saturn'], sampledAtMs: t },
    news: [
      { title: 'Celtics win the NBA Cup in a homecoming for Brad Stevens', source: 'The Athletic', topic: 'sports', country: 'US' },
      { title: 'Central bank holds rates steady as inflation cools for a third month', source: 'Financial Times', topic: 'business', country: 'GB' },
      { title: 'Astronomers spot water vapour on a planet 120 light years away', source: 'The Hindu', topic: 'science', country: 'IN' },
      { title: 'New rail link opens between Sydney and Newcastle', source: 'ABC News', topic: 'politics', country: 'AU' },
      { title: 'Startup unveils battery that charges in five minutes', source: 'TechCentral', topic: 'technology', country: 'ZA' },
      { title: 'Lagos film festival celebrates record attendance', source: 'Premium Times', topic: 'entertainment', country: 'NG' },
      { title: 'Study links daily walks to better sleep in older adults', source: 'The Irish Times', topic: 'health', country: 'IE' },
      { title: 'Leaders agree on a new framework for ocean protection', source: 'CBC', topic: 'world', country: 'CA' },
    ],
  };
}
