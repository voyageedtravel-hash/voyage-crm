/** Illustrated A4 pages (210 x 297 units) drawn from the trip itself. No photos. */
const W = 210, H = 297;
const f = (n) => Number(n).toFixed(1);
export function rng(seed) {
  let a = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The light through one day. A trip runs from the first to the last. land: far to near. */
export const LIGHT = [
  { id: 'dawn', sky: ['#1b2852', '#6d4f7d', '#d98275', '#f7bd86'], land: ['#8a5a78', '#5b3d66', '#33264f', '#171635'], ink: '#fff', sub: '#e6dcec', sun: ['#ffe3b0', 150, 199] },
  { id: 'sunrise', sky: ['#a8cbdc', '#dfe0d6', '#fbdcae', '#fbbf7c'], land: ['#e0a681', '#b87c6d', '#6a4c62', '#23274a'], ink: '#10213f', sub: '#34435f', sun: ['#fff4d2', 146, 184] },
  { id: 'morning', sky: ['#8dc3dd', '#b9dde6', '#e2eee6', '#f8ecd0'], land: ['#a9c3bf', '#6f9ea3', '#35687d', '#123750'], ink: '#0c2340', sub: '#24425e', sun: ['#fffbe8', 141, 162] },
  { id: 'afternoon', sky: ['#75b4cf', '#a9d3d8', '#e8e6cc', '#f9dba4'], land: ['#dcb27c', '#b98058', '#6b4a4c', '#1f2a49'], ink: '#0b203c', sub: '#1f3a58', sun: ['#fff6d5', 150, 168] },
  { id: 'gold', sky: ['#efc584', '#f5cf8f', '#f8d79b', '#fbe3b4'], land: ['#dc9a56', '#b56a3b', '#713c35', '#2b1c33'], ink: '#33203a', sub: '#5c3f48', sun: ['#fffaf0', 147, 180] },
  { id: 'sunset', sky: ['#33245a', '#8c3b70', '#dd5f55', '#fba95a'], land: ['#a94258', '#6d2c57', '#3b1e4a', '#170f30'], ink: '#fff', sub: '#f1d9e2', sun: ['#ffe9b8', 148, 194] },
  { id: 'dusk', sky: ['#0d163b', '#2d2862', '#73407f', '#d56c78'], land: ['#543a76', '#352a60', '#1d1c48', '#0b0e29'], ink: '#fff', sub: '#d9d3ea', sun: null },
  { id: 'night', sky: ['#030817', '#081433', '#102450', '#27467a'], land: ['#1d3767', '#132850', '#0b1a38', '#050c1e'], ink: '#fff', sub: '#c3cfe4', sun: null },
];
export const lightFor = (i, n) => LIGHT[n < 2 ? 1 : Math.round((i * (LIGHT.length - 1)) / (n - 1))];

const RULES = [
  ['dunes', /safari|desert|dune|camel|wadi|rann|sam sand/i],
  ['tower', /burj|observation|sky ?deck|skytree|petronas|tower|empire state/i],
  ['boat', /cruise|dhow|boat|ferry|yacht|sail|kayak|houseboat|backwater|halong|ha long/i],
  ['snow', /snow|glacier|jungfrau|titlis|ski\b|himalaya|solang|rohtang|gulmarg|alps|kazbegi|pangong|khardung/i],
  ['temple', /temple|pagoda|monastery|shrine|heritage|ubud|ayutthaya|angkor|stupa/i],
  ['palms', /beach|island|leisure|resort|snorkel|lagoon|relax|spa\b|villa|water ?sport/i],
  ['hills', /hill|mountain|trek|valley|waterfall|plantation|tea|forest|terrace|cable car/i],
  ['city', /city|mall|museum|shopping|market|downtown|transfer|drive|airport|arriv|depart|theme park/i],
];
const HOME = [[/dubai|abu dhabi|uae|sharjah|qatar|doha|oman|muscat|egypt|jaisalmer/i, 'dunes'], [/maldiv|bali|phuket|krabi|goa|andaman|mauritius|seychelles|phu quoc|samui|lakshadweep|langkawi/i, 'palms'], [/swiss|switz|himachal|manali|leh|ladakh|kashmir|srinagar|gulmarg|austria|kazbegi|almaty/i, 'snow'], [/vietnam|cambodia|nepal|bhutan|kyoto|thailand|sri lanka/i, 'temple'], [/kerala|munnar|coorg|ooty|shimla|georgia|new zealand/i, 'hills']];
export const homeScene = (place) => (HOME.find(([re]) => re.test(place || '')) || [0, 'city'])[1];
export function sceneFor(title, body, place) {
  const hit = RULES.find(([, re]) => re.test(title || ''));
  if (hit && hit[0] !== 'city') return hit[0];
  // Arriving on an island should not look like arriving in a big city.
  const home = homeScene(place), town = /city|mall|museum|shopping|market|downtown/i.test(title || '');
  if (hit && !town && !['city', 'dunes'].includes(home)) return home;
  const b = RULES.slice(0, 5).find(([, re]) => re.test(body || ''));
  return b ? b[0] : hit ? hit[0] : homeScene(place);
}

const smooth = (p) => { let d = `M${f(p[0][0])} ${f(p[0][1])}`; for (let i = 0; i < p.length - 1; i += 1) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]; d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`; } return d; };
const under = (d) => `${d}L${W + 6} ${H + 2}L-6 ${H + 2}Z`;
const roll = (r, y, amp, n = 6) => smooth(Array.from({ length: n + 1 }, (_, i) => [-6 + (i * (W + 12)) / n, y + (r() - 0.5) * 2 * amp]));
const ridge = (r, y, amp, n) => { let d = `M-6 ${f(y)}`; for (let i = 0; i <= n; i += 1) d += `L${f(-6 + ((i + (r() - 0.5) * 0.5) * (W + 12)) / n)} ${f(y - (i % 2 ? amp * (0.45 + r() * 0.55) : amp * r() * 0.35))}`; return `${d}L${W + 6} ${f(y)}`; };

function dune(x, y, w, h, lit, shade) { // one crescent dune: a lit back and a shaded slip face
  const top = [x + w * 0.56, y - h];
  const crest = `C${f(x + w * 0.2)} ${f(y - h * 0.1)} ${f(x + w * 0.4)} ${f(y - h * 0.98)} ${f(top[0])} ${f(top[1])}`;
  return `<path fill="${lit}" d="M${f(x)} ${f(y)}${crest}C${f(x + w * 0.68)} ${f(y - h * 0.6)} ${f(x + w * 0.82)} ${f(y - h * 0.12)} ${f(x + w)} ${f(y)}V${H + 2}H${f(x)}Z"/>`
    + `<path fill="${shade}" d="M${f(top[0])} ${f(top[1])}C${f(x + w * 0.68)} ${f(y - h * 0.6)} ${f(x + w * 0.82)} ${f(y - h * 0.12)} ${f(x + w)} ${f(y)}V${f(y + h * 0.9)}C${f(x + w * 0.8)} ${f(y + h * 0.5)} ${f(x + w * 0.56)} ${f(y + h * 0.42)} ${f(x + w * 0.5)} ${f(y - h * 0.1)}C${f(x + w * 0.47)} ${f(y - h * 0.42)} ${f(x + w * 0.58)} ${f(y - h * 0.62)} ${f(top[0])} ${f(top[1])}Z"/>`;
}
function skyline(r, y, lo, hi, color, glow, tallest) {
  let x = -4, d = '', win = '';
  while (x < W + 4) {
    const w = 4 + r() * 8, h = lo + r() ** 1.7 * (hi - lo), k = r(), t = y - h;
    if (k < 0.16) d += `M${f(x)} ${H}V${f(t + w * 0.6)}Q${f(x + w / 2)} ${f(t - w * 0.7)} ${f(x + w)} ${f(t + w * 0.6)}V${H}Z`; // curved crown
    else if (k < 0.32) d += `M${f(x)} ${H}V${f(t + 5)}L${f(x + w)} ${f(t - 3)}V${H}Z`; // sloped roof
    else if (k < 0.46) d += `M${f(x)} ${H}V${f(t + 5)}H${f(x + w * 0.22)}V${f(t)}H${f(x + w * 0.45)}L${f(x + w * 0.5)} ${f(t - 10)}L${f(x + w * 0.55)} ${f(t)}H${f(x + w * 0.78)}V${f(t + 5)}H${f(x + w)}V${H}Z`; // stepped with mast
    else d += `M${f(x)} ${H}V${f(t)}H${f(x + w)}V${H}Z`;
    if (glow) for (let gy = t + 7; gy < y + 16; gy += 2.6) for (let gx = x + 1.2; gx < x + w - 1.4; gx += 1.9) if (r() < glow) win += `M${f(gx)} ${f(gy)}h.8v1.1h-.8z`;
    x += w + (r() < 0.3 ? r() * 2.4 : 0.1);
  }
  if (tallest) { // a tall stepped spire of our own
    const [cx, h] = tallest, t = y - h;
    const s = [[8.4, 0.2], [6.6, 0.38], [5, 0.54], [3.5, 0.69], [2.2, 0.82], [1.1, 0.92]];
    d += `M${f(cx - 10)} ${H}V${f(y - 4)}` + s.map(([hw, a], i) => `L${f(cx - hw)} ${f(y - h * (i ? s[i - 1][1] : 0.03))}V${f(y - h * a)}`).join('') + `L${f(cx)} ${f(t - 6)}` + s.slice().reverse().map(([hw, a], i, l) => `L${f(cx + hw)} ${f(y - h * (a - 0.05))}V${f(y - h * (i < l.length - 1 ? l[i + 1][1] - 0.05 : 0.03))}`).join('') + `L${f(cx + 10)} ${f(y - 4)}V${H}Z`;
    if (glow) for (let gy = y - h * 0.84; gy < y + 10; gy += 2.4) { const hw = 8 * (1 - (y - gy) / h); for (let gx = cx - hw + 0.6; gx < cx + hw - 1; gx += 1.7) if (r() < glow * 1.5) win += `M${f(gx)} ${f(gy)}h.7v1.1h-.7z`; }
  }
  return `<path fill="${color}" d="${d}"/>${win ? `<path fill="#ffd894" opacity=".8" d="${win}"/>` : ''}`;
}
function palm(x, y, h, color, lean = 1) {
  const tx = x + lean * h * 0.2, ty = y - h;
  let s = `<path fill="none" stroke="${color}" stroke-width="${f(h * 0.034)}" stroke-linecap="round" d="M${f(x)} ${f(y + 3)}Q${f(x - lean * h * 0.02)} ${f(y - h * 0.55)} ${f(tx)} ${f(ty)}"/><path fill="${color}" d="`;
  [-172, -146, -118, -84, -52, -24, 6, 30, 158].forEach((a, i) => {
    const L = h * (0.4 + (i % 3) * 0.045), q = (a * Math.PI) / 180, ex = tx + Math.cos(q) * L, ey = ty + Math.sin(q) * L * 0.62 + L * 0.34, mx = tx + Math.cos(q) * L * 0.55, my = ty + Math.sin(q) * L * 0.8 - L * 0.06;
    s += `M${f(tx)} ${f(ty)}Q${f(mx)} ${f(my - L * 0.05)} ${f(ex)} ${f(ey)}Q${f(mx)} ${f(my + L * 0.17)} ${f(tx)} ${f(ty)}Z`;
  });
  return `${s}"/>`;
}
const dhow = (x, y, s, hull, sail) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="${sail}" d="M-1 -4C5 -14 12 -24 24 -36C24 -22 22 -12 17 -4Z"/><path fill="${sail}" opacity=".8" d="M-18 -4C-14 -11 -9 -17 -3 -23C-3 -14 -4 -9 -6 -4Z"/><path stroke="${hull}" stroke-width=".9" d="M2 0L6 -31M-12 0L-8 -21M-4 -8L26 -38"/><path fill="${hull}" d="M-29 -7C-24 -2 24 -2 33 -11C31 -3 27 4 21 7H-18C-24 4 -27 -1 -29 -7Z"/></g>`;
const plane = (x, y, a, c, s = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${s})"><path fill="${c}" d="M7 0C7 -.7 5.6 -1 4.4 -1H1.4L-1.8 -6H-3.4L-1.7 -1H-4.6L-6 -2.8H-7.1L-6.3 0L-7.1 2.8H-6L-4.6 1H-1.7L-3.4 6H-1.8L1.4 1H4.4C5.6 1 7 .7 7 0Z"/></g>`;
function pagoda(x, y, s, c) { let d = '', w = 13 * s, yy = y; for (let i = 0; i < 5; i += 1) { d += `M${f(x - w * 0.56)} ${f(yy)}V${f(yy - 5 * s)}H${f(x + w * 0.56)}V${f(yy)}ZM${f(x - w)} ${f(yy - 4.6 * s)}Q${f(x - w * 0.5)} ${f(yy - 5.6 * s)} ${f(x - w * 0.42)} ${f(yy - 8.6 * s)}H${f(x + w * 0.42)}Q${f(x + w * 0.5)} ${f(yy - 5.6 * s)} ${f(x + w)} ${f(yy - 4.6 * s)}Z`; yy -= 8.2 * s; w *= 0.8; } return `<path fill="${c}" d="${d}M${f(x - 0.7 * s)} ${f(yy)}L${f(x)} ${f(yy - 10 * s)}L${f(x + 0.7 * s)} ${f(yy)}Z"/>`; }
function sea(r, y, L, gx) { // water with the light lying across it
  const night = !L.sun;
  let s = `<rect x="-2" y="${y}" width="${W + 4}" height="${H - y + 2}" fill="${L.land[1]}"/><rect x="-2" y="${y + 22}" width="${W + 4}" height="${H - y}" fill="${L.land[2]}" opacity=".55"/>`, d = '';
  for (let i = 0; i < 34; i += 1) { const yy = y + 1.5 + i ** 1.18 * 0.85, sp = 5 + i * 0.8, w = (3 + r() * 13) * (1 + i * 0.02); d += `M${f(gx - w / 2 + (r() - 0.5) * sp)} ${f(yy)}h${f(w)}`; }
  s += `<path stroke="${night ? '#e8eefc' : L.sun[0]}" stroke-width=".55" stroke-linecap="round" opacity="${night ? 0.5 : 0.75}" d="${d}"/>`;
  return s;
}

/** The ground. h is the horizon. The nearest layer is always dark, so text can sit on it. */
export function land(kind, L, seed, h = 214) {
  const r = rng(seed), [a, b, c, d] = L.land, glow = L.id === 'night' ? 0.42 : L.id === 'dusk' ? 0.32 : L.id === 'dawn' || L.id === 'sunset' ? 0.14 : 0;
  const near = (y = h + 40, col = d) => `<path fill="${col}" d="${under(roll(r, y, 3.2, 4))}"/>`;
  const sx = L.sun ? L.sun[1] : 148;
  switch (kind) {
    case 'low': return `<path fill="${a}" d="${under(roll(r, h + 25, 5, 5))}"/><path fill="${b}" d="${under(roll(r, h + 34, 5, 4))}"/><path fill="${c}" d="${under(roll(r, h + 42, 3.5, 5))}"/>${near(h + 48)}`;
    case 'dunes': return `<path fill="${a}" d="${under(roll(r, h, 5, 5))}"/>${dune(60, h + 13, 190, 34, b, c)}${dune(-70, h + 24, 210, 30, a, b)}${dune(-90, h + 44, 330, 24, c, d)}${near(h + 43)}`;
    case 'tower': return `${skyline(r, h, 8, 34, a, 0)}${skyline(r, h + 6, 10, 34, b, glow * 0.6, [139, 112])}${skyline(r, h + 20, 8, 25, c, glow)}${near()}`;
    case 'boat': return `${skyline(r, h, 3, 20, a, glow * 0.7)}${sea(r, h, L, sx)}${dhow(116, h + 27, 1.05, d, L.sun ? '#fff3dc' : '#c9d4ee')}${dhow(44, h + 9, 0.34, c, L.sun ? '#fff3dc' : '#aebfe2')}${near(h + 45)}`;
    case 'palms': return `<path fill="${a}" d="${under(roll(r, h - 3, 3, 4))}"/>${sea(r, h, L, sx)}<path fill="${c}" d="M-4 ${h + 30}C40 ${h + 22} 90 ${h + 34} 214 ${h + 24}V${H + 2}H-4Z"/>${palm(188, h + 34, 66, d, -1)}${palm(170, h + 36, 46, d, -0.7)}${palm(200, h + 36, 40, d, 0.4)}${palm(14, h + 36, 30, c, 1)}${near()}`;
    case 'snow': { const m = ridge(r, h + 4, 74, 7), p = ridge(r, h + 12, 44, 9); return `<path fill="${a}" d="${m}V${H}H-6Z"/><path fill="#fff" opacity="${L.sun ? 0.8 : 0.35}" d="${m.split('L').slice(1).map((q) => q.split(' ').map(Number)).filter(([, y]) => y < h - 32).map(([x, y]) => `M${f(x)} ${f(y)}l9 15l-4 -2.5l-3.4 5l-3 -5.4l-4.6 4.4l-3 -3z`).join('')}"/><path fill="${b}" d="${p}V${H}H-6Z"/><path fill="${c}" d="${under(roll(r, h + 22, 6, 6))}"/>${Array.from({ length: 46 }, (_, i) => { const x = i * 4.7 - 3, t = 7 + r() * 11, y = h + 40; return `<path fill="${d}" d="M${f(x)} ${f(y - t)}l${f(t * 0.27)} ${f(t + 5)}h${f(-t * 0.54)}z"/>`; }).join('')}${near()}`; }
    case 'temple': return `<path fill="${a}" d="${under(roll(r, h - 14, 14, 5))}"/><path fill="${b}" d="${under(roll(r, h + 4, 8, 6))}"/>${pagoda(146, h + 30, 1.5, c)}${pagoda(112, h + 31, 0.8, c)}${palm(186, h + 36, 44, d, -1)}<path fill="${c}" d="${under(roll(r, h + 28, 3, 5))}"/>${near()}`;
    case 'hills': return `<path fill="${a}" d="${under(roll(r, h - 20, 18, 5))}"/><path fill="${b}" d="${under(roll(r, h - 2, 12, 5))}"/><path fill="${c}" d="${under(roll(r, h + 18, 8, 6))}"/><path fill="none" stroke="${b}" stroke-width=".5" opacity=".6" d="${[24, 29, 35].map((k) => roll(r, h + k, 2.5, 6)).join('')}"/>${near()}`;
    default: return `${skyline(r, h, 10, 44, a, 0)}${skyline(r, h + 8, 10, 38, b, glow * 0.6)}${skyline(r, h + 22, 8, 26, c, glow)}${near()}`;
  }
}

export const skyRect = (L, id, h = 222) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.sky[0]}"/><stop offset=".42" stop-color="${L.sky[1]}"/><stop offset=".78" stop-color="${L.sky[2]}"/><stop offset="1" stop-color="${L.sky[3]}"/></linearGradient></defs><rect x="-1" y="-1" width="${W + 2}" height="${h + 2}" fill="url(#${id})"/>`;
export const sunDisc = (L) => (L.sun ? `<circle cx="${L.sun[1]}" cy="${L.sun[2]}" r="34" fill="${L.sun[0]}" opacity=".13"/><circle cx="${L.sun[1]}" cy="${L.sun[2]}" r="25" fill="${L.sun[0]}" opacity=".2"/><circle cx="${L.sun[1]}" cy="${L.sun[2]}" r="17.5" fill="${L.sun[0]}"/>` : '');

/** Where the thread is at height y. It leaves every page where it enters the next. */
export const GATE = 183;
const threadX = (seed) => { const r = rng(`t${seed}`), a = (r() < 0.5 ? -1 : 1) * (4 + r() * 4), b = -a * (0.4 + r() * 0.5); return (y) => { const t = y / H; return GATE + Math.sin(Math.PI * t) ** 2 * (a * Math.sin(2 * Math.PI * t) + b * Math.sin(Math.PI * t)); }; };
const PAIR = 2.6;
/**
 * One line per group. groups: [{name, color, from, to}] as day numbers; on the
 * day a group joins, its line comes in from the edge and runs alongside.
 */
export function thread(groups, day, seed, { first, last, ink, craft } = {}) {
  const x = threadX(seed), on = groups.filter((g) => day == null || (day >= g.from && day <= g.to));
  const slot = (g) => (groups.indexOf(g) - (groups.length - 1) / 2) * PAIR;
  let s = '';
  on.forEach((g) => {
    const joins = !first && groups.length > 1 && day === g.from, leaves = !last && groups.length > 1 && day === g.to;
    const p = []; for (let y = joins ? 96 : -2; y <= (leaves ? 150 : H + 2); y += 6) p.push([x(y) + slot(g), y]);
    if (!leaves) p.push([x(H + 2) + slot(g), H + 2]);
    if (joins) p.unshift([W + 6, 46], [W - 7, 62], [x(82) + slot(g) + 5, 80]);
    if (leaves) p.push([x(164) + slot(g) + 5, 166], [W - 7, 184], [W + 6, 200]);
    s += `<path d="${smooth(p)}" fill="none" stroke="${g.color}" stroke-width=".95" stroke-linecap="round"/>`;
    if (joins || (first && groups.length > 1)) { const y = joins ? 103 : 30 + groups.indexOf(g) * 7, tx = x(y) - (PAIR * groups.length) / 2 - 3; s += `<text x="${f(tx)}" y="${f(y)}" text-anchor="end" font-family="Figtree,sans-serif" font-size="3.5" font-weight="600" fill="${ink}">${g.label}${joins ? ' joins' : ''}</text>`; }
  });
  if (craft) { const y = craft === 'up' ? 128 : 150, q = x(y); s += plane(q, y, craft === 'up' ? -112 : 112, ink, 1.35); }
  return s;
}
export const page = (inner) => `<svg class="art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${inner}</svg>`;
