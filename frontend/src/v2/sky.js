/** Where the stars, sun and moon really are. Pure functions, angles in degrees. */
import { STARS, FIGURES } from './starData';

const R = Math.PI / 180;
const sin = (d) => Math.sin(d * R), cos = (d) => Math.cos(d * R);
const mod = (a, n = 360) => ((a % n) + n) % n;
const DAY = 86400000;
const J2000 = (ms) => ms / DAY - 10957.5; // days since 1 Jan 2000, 12:00 UT

const ZONES = { india: 'Asia/Kolkata', uae: 'Asia/Dubai', oman: 'Asia/Muscat', qatar: 'Asia/Qatar', thailand: 'Asia/Bangkok', vietnam: 'Asia/Ho_Chi_Minh', cambodia: 'Asia/Phnom_Penh', malaysia: 'Asia/Kuala_Lumpur', singapore: 'Asia/Singapore', georgia: 'Asia/Tbilisi', azerbaijan: 'Asia/Baku', armenia: 'Asia/Yerevan', kazakhstan: 'Asia/Almaty', uzbekistan: 'Asia/Tashkent', maldives: 'Indian/Maldives', 'sri lanka': 'Asia/Colombo', nepal: 'Asia/Kathmandu', bhutan: 'Asia/Thimphu', uk: 'Europe/London', france: 'Europe/Paris', italy: 'Europe/Rome', spain: 'Europe/Madrid', netherlands: 'Europe/Amsterdam', germany: 'Europe/Berlin', switzerland: 'Europe/Zurich', austria: 'Europe/Vienna', czechia: 'Europe/Prague', turkey: 'Europe/Istanbul', greece: 'Europe/Athens', portugal: 'Europe/Lisbon', 'hong kong': 'Asia/Hong_Kong', japan: 'Asia/Tokyo', 'south korea': 'Asia/Seoul', china: 'Asia/Shanghai', taiwan: 'Asia/Taipei', mauritius: 'Indian/Mauritius' };
/** Time zone of a place, or '' where we are not sure (Indonesia has three). */
export const zoneOf = (country, lng) => {
  const c = String(country || '').toLowerCase().trim();
  if (c === 'indonesia') return lng > 114.3 && lng < 125 ? 'Asia/Makassar' : lng <= 114.3 ? 'Asia/Jakarta' : 'Asia/Jayapura';
  return ZONES[c] || '';
};
/** Minutes ahead of UTC at that place on that day. */
export function offsetOf(zone, day) {
  const ms = day * DAY + DAY / 2;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms).map((x) => [x.type, +x.value]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms) / 60000;
}

const sidereal = (d, lng) => mod(280.46061837 + 360.98564736629 * d + lng);
function altAz(ra, dec, lat, lst) {
  const h = lst - ra;
  const alt = Math.asin(sin(dec) * sin(lat) + cos(dec) * cos(lat) * cos(h)) / R;
  const az = mod(Math.atan2(-cos(dec) * sin(h), sin(dec) * cos(lat) - cos(dec) * sin(lat) * cos(h)) / R);
  return [alt, az];
}
const equatorial = (lon, lat, e = 23.4393) => [mod(Math.atan2(sin(lon) * cos(e) - Math.tan(lat * R) * sin(e), cos(lon)) / R), Math.asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) / R];
const sunLon = (d) => { const g = 357.529 + 0.98560028 * d; return mod(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g)); };

/** Height of the sun above the horizon. */
export function sunAltitude(ms, lat, lng) { const d = J2000(ms), [ra, dec] = equatorial(sunLon(d), 0); return altAz(ra, dec, lat, sidereal(d, lng))[0]; }

/** Main terms only: good to about a third of a degree. */
function moonAt(d) {
  const L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d, D = 297.85 + 12.190749 * d, S = 357.529 + 0.98560028 * d;
  const lon = L + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + 0.658 * sin(2 * D) + 0.214 * sin(2 * M) - 0.186 * sin(S) - 0.114 * sin(2 * F);
  const lat = 5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F) + 0.173 * sin(2 * D - F);
  const [ra, dec] = equatorial(lon, lat);
  return { ra, dec, age: mod(lon - sunLon(d)) }; // age: 0 new, 180 full
}

/** 'Full moon' or 'New moon' if it falls within that local day. */
export function moonEvent(day, offset) {
  const from = moonAt(J2000(day * DAY - offset * 60000)).age, to = moonAt(J2000((day + 1) * DAY - offset * 60000)).age;
  if (from < 180 && to >= 180) return 'Full moon tonight';
  return '';
}

/** Local sunrise and sunset, e.g. ['7:04', '17:58'], or null near the poles. */
export function sunTimes(day, lat, lng, offset) {
  const noonGuess = day * DAY + (12 - lng / 15) * 3600000;
  const at = (sign) => {
    let t = noonGuess + sign * 6 * 3600000;
    for (let i = 0; i < 4; i += 1) {
      const d = J2000(t), [ra, dec] = equatorial(sunLon(d), 0);
      const c = (sin(-0.833) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
      if (Math.abs(c) > 1) return null;
      let miss = mod(sidereal(d, lng) - ra + 180) - 180 - sign * Math.acos(c) / R;
      miss = mod(miss + 180) - 180;
      t -= (miss / 360.9856) * DAY;
    }
    const m = Math.round(t / 60000 + offset), x = mod(m, 1440);
    return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  };
  const a = at(-1), b = at(1);
  return a && b ? [a, b] : null;
}

/**
 * The view from that place, standing and looking up toward the best part of
 * the sky. Returns SVG for a page w wide with the horizon at y = horizon.
 */
export function skyView({ ms, lat, lng, w = 210, horizon = 214, top = 0, avoid = () => false, figures = true, tint = '#e9c987', noLines = avoid }) {
  const d = J2000(ms), lst = sidereal(d, lng);
  const seen = [];
  for (let i = 0; i < STARS.length; i += 3) {
    const [alt, az] = altAz(STARS[i] / 100, STARS[i + 1] / 100, lat, lst);
    if (alt > 0) seen.push([alt, az, STARS[i + 2] / 10]);
  }
  // Face the direction with the most bright stars in the frame.
  let face = 180, best = -1;
  for (let a = 0; a < 360; a += 15) {
    const s = seen.reduce((n, [alt, az, m]) => (m < 2.6 && alt > 14 && alt < 74 && Math.abs(mod(az - a + 180) - 180) < 34 ? n + 2.512 ** -m + 0.12 : n), 0);
    if (s > best) { best = s; face = a; }
  }
  const mid = 40, scale = (horizon - top) / (2 * Math.tan((mid / 2) * R) + 2 * Math.tan(((78 - mid) / 2) * R));
  const at = ([alt, az]) => {
    const c = sin(mid) * sin(alt) + cos(mid) * cos(alt) * cos(az - face);
    if (c < -0.3) return null;
    const k = (2 / (1 + c)) * scale;
    return [w / 2 + k * cos(alt) * sin(az - face), horizon - 2 * Math.tan((mid / 2) * R) * scale - k * (cos(mid) * sin(alt) - sin(mid) * cos(alt) * cos(az - face))];
  };
  const inside = (p) => p && p[0] > -4 && p[0] < w + 4 && p[1] > top - 4 && p[1] < horizon + 6;
  const n1 = (x) => x.toFixed(1);
  let lines = '';
  if (figures) FIGURES.forEach((f) => {
    let pen = false;
    for (let i = 0; i < f.length; i += 2) {
      const q = altAz(f[i] / 10, f[i + 1] / 10, lat, lst), p = q[0] > -3 ? at(q) : null;
      if (inside(p) && !noLines(p)) { lines += `${pen ? 'L' : 'M'}${n1(p[0])} ${n1(p[1])}`; pen = true; } else pen = false;
    }
  });
  const dots = seen.map((s) => { const p = at(s); if (!inside(p) || avoid(p)) return ''; const r = Math.max(0.17, 1.22 - 0.225 * (s[2] + 0.6)); return `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${r.toFixed(2)}" opacity="${Math.min(1, 1.3 - s[2] * 0.12).toFixed(2)}"/>${s[2] < 1.3 ? `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${(r * 2.6).toFixed(2)}" opacity=".13"/>` : ''}`; }).join('');
  const m = moonAt(d), ma = altAz(m.ra, m.dec, lat, lst), mp = ma[0] > 2 ? at(ma) : null;
  let moon = '';
  if (inside(mp) && !avoid(mp) && mp[1] > top + 8) {
    const r = 4.6, lit = (1 - cos(m.age)) / 2, bulge = r * Math.abs(cos(m.age)), wax = m.age < 180;
    // The bright side faces the sun: right when waxing seen from the north, left from the south.
    const right = wax === (lat >= 0);
    const [x, y] = mp;
    moon = `<g transform="translate(${n1(x)} ${n1(y)})"><circle r="11" fill="#fff" opacity=".07"/><circle r="7.4" fill="#fff" opacity=".09"/><circle r="${r}" fill="#26355c"/><path fill="#fbf4df" transform="scale(${right ? 1 : -1} 1)" d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${bulge.toFixed(2)} ${r} 0 0 ${lit > 0.5 ? 1 : 0} 0 ${-r}Z"/></g>`;
  }
  const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(face / 45) % 8];
  return { svg: `${lines ? `<path d="${lines}" fill="none" stroke="${tint}" stroke-width=".26" opacity=".8"/>` : ''}<g fill="#fff">${dots}</g>${moon}`, dir, moonUp: !!moon };
}
export const _test = { altAz, moonAt, sidereal, J2000 };
