/**
 * Joining Direct (JD) engine — pure functions, no React.
 *
 * A JD trip is split into GROUPS of travellers who move together. Each group
 * says when/where it joins and leaves OUR tour, and who buys its tickets:
 *
 *   { id, name, adults, children, infants,
 *     joinDate, joinCity, leaveDate, leaveCity,   // YYYY-MM-DD, our services only
 *     arr: 'us'|'self', dep: 'us'|'self',         // who buys the ticket
 *     visa: 'us'|'self'|'na', insurance: 'us'|'self' }
 *
 *   deal.jd = { enabled, groups: [...], map: { [vendorId]: [groupId, ...] } }
 *
 * Which group uses which service is worked out from dates. `map` only holds
 * manual overrides. The trip total is never changed by the split: group
 * totals always add up to the deal's selling price, to the rupee.
 */

const num = (v) => Number(v) || 0;
const DAY = 86400000;

export const JD_KINDS = [
  ['flightVendors', 'flight', '✈️', 'Flight'],
  ['trainVendors', 'train', '🚆', 'Train'],
  ['hotelVendors', 'hotel', '🏨', 'Hotel'],
  ['cabVendors', 'cab', '🚕', 'Cab'],
  ['otherVendors', 'other', '🎂', 'Others'],
  ['landVendors', 'land', '🗺️', 'Land'],
  ['cruiseVendors', 'cruise', '🚢', 'Cruise'],
  ['visaVendors', 'visa', '🛂', 'Visa'],
  ['insuranceVendors', 'insurance', '🛡️', 'Insurance'],
  ['pricingRows', 'custom', '➕', 'Extra'],
];

// Used ONLY to share out a service entered as one lump sum. Services with
// per-traveller rates use those exact rates instead.
const SHARE = {
  flight: [1, 1, 0.1], train: [1, 1, 0], visa: [1, 1, 1], insurance: [1, 1, 1],
  cab: [1, 1, 0], other: [1, 1, 0],
};
const shareOf = (kind) => SHARE[kind] || [1, 0.6, 0.1];

/* ── dates: everything is a whole-day number, so no timezone drift ── */
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
export function dayNo(s) {
  if (!s) return null;
  const t = String(s).trim();
  let y, m, d;
  let r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (r) { y = +r[1]; m = +r[2]; d = +r[3]; } else {
    r = t.match(/^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{4})/i);
    if (r) { d = +r[1]; m = MONTHS[r[2].toLowerCase()]; y = +r[3]; } else {
      r = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
      if (!r) return null;
      d = +r[1]; m = +r[2]; y = +r[3];
    }
  }
  if (!m || m > 12 || !d || d > 31) return null;
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
}
export const fmtDay = (n) => (n == null ? '—' : new Date(n * DAY).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }));
export const fmtDate = (s) => fmtDay(dayNo(s));

/* ── groups ── */
export const jdOn = (deal) => !!(deal && deal.jd && deal.jd.enabled && Array.isArray(deal.jd.groups) && deal.jd.groups.length);
export const groupPax = (g) => num(g.adults) + num(g.children) + num(g.infants);
export const sumPax = (groups) => (groups || []).reduce((s, g) => ({
  adults: s.adults + num(g.adults), children: s.children + num(g.children), infants: s.infants + num(g.infants),
}), { adults: 0, children: 0, infants: 0 });
export const paxText = (p) => [
  num(p.adults) ? `${num(p.adults)} Adult${num(p.adults) > 1 ? 's' : ''}` : '',
  num(p.children) ? `${num(p.children)} Child${num(p.children) > 1 ? 'ren' : ''}` : '',
  num(p.infants) ? `${num(p.infants)} Infant${num(p.infants) > 1 ? 's' : ''}` : '',
].filter(Boolean).join(', ') || '0 pax';

// Travellers reaching the tour on their own ticket.
export const jdPaxCount = (jd) => ((jd && jd.groups) || []).filter((g) => g.arr === 'self').reduce((s, g) => s + groupPax(g), 0);

export function tripSpan(jd) {
  const js = ((jd && jd.groups) || []).map((g) => dayNo(g.joinDate)).filter((x) => x != null);
  const ls = ((jd && jd.groups) || []).map((g) => dayNo(g.leaveDate)).filter((x) => x != null);
  return { start: js.length ? Math.min(...js) : null, end: ls.length ? Math.max(...ls) : null };
}

export function newGroup(i, over) {
  return {
    id: 'g_' + Date.now().toString(36) + '_' + i + Math.random().toString(36).slice(2, 5),
    name: 'Group ' + String.fromCharCode(65 + (i % 26)),
    adults: 2, children: 0, infants: 0,
    joinDate: '', joinCity: '', leaveDate: '', leaveCity: '',
    arr: 'us', dep: 'us', visa: 'us', insurance: 'us',
    ...(over || {}),
  };
}

// One line that names the combination, for the CRM and for the PDF.
export function scenarioOf(g, jd) {
  const { start, end } = tripSpan(jd);
  const j = dayNo(g.joinDate), l = dayNo(g.leaveDate);
  const late = j != null && start != null && j > start;
  const early = l != null && end != null && l < end;
  const parts = [];
  parts.push(g.arr === 'self' ? (late ? 'Joins mid-tour on own ticket' : 'Arrives on own ticket') : (late ? 'We fly them in mid-tour' : 'We fly them in'));
  parts.push(g.dep === 'self' ? (early ? 'leaves early on own ticket' : 'returns on own ticket') : (early ? 'we fly them back early' : 'we fly them back'));
  return parts.join(' · ');
}

export function groupErrors(groups) {
  const out = [];
  (groups || []).forEach((g) => {
    const j = dayNo(g.joinDate), l = dayNo(g.leaveDate);
    if (groupPax(g) < 1) out.push(`${g.name}: enter the number of pax`);
    if (j == null) out.push(`${g.name}: join date is missing`);
    if (l == null) out.push(`${g.name}: leave date is missing`);
    if (j != null && l != null && l < j) out.push(`${g.name}: leave date is before the join date`);
  });
  if (!(groups || []).length) out.push('At least one group is needed');
  return out;
}

/* ── which group uses which service ── */
export function kindOf(vendor, deal) {
  if (!vendor) return null;
  if (vendor._jdKind) return vendor._jdKind;
  for (const [key, kind] of JD_KINDS) {
    if ((deal[key] || []).some((v) => v === vendor || (v && v.id && v.id === vendor.id))) return kind;
  }
  return null;
}

const legsOf = (v, kind) => (kind === 'train'
  ? [...(v.segments || []), ...(v.returnSegments || [])]
  : [...(v.sectors || []), ...(v.returnSectors || [])]);

const tourPresence = (g) => {
  const j = dayNo(g.joinDate), l = dayNo(g.leaveDate);
  return j == null || l == null ? null : { j, l };
};
// Nights (or day-uses when from === to) of a stay for which the group is with us.
export function overlap(g, from, to) {
  const p = tourPresence(g);
  if (!p || from == null) return null;
  if (to == null || to <= from) return from >= p.j && from <= p.l ? 1 : 0;
  return Math.max(0, Math.min(p.l, to) - Math.max(p.j, from));
}
const stayDates = (v, kind) => (kind === 'land'
  ? [dayNo(v.startDate), dayNo(v.endDate)]
  : kind === 'cab' || kind === 'other' ? [dayNo(v.date), dayNo(v.endDate)]
    : [dayNo(v.checkIn), dayNo(v.checkOut)]);

// Airports in India: tells an outbound ticket from a homeward one when one
// group leaves on the same day another joins.
const INDIA = new Set('DEL ATQ IXC BOM BLR MAA HYD CCU COK AMD GOI GOX PNQ JAI LKO TRV CCJ CNN IXE CJB TRZ VTZ NAG IDR BHO PAT GAU BBI VNS SXR IXJ LUH DED IXB IXR RPR STV BDQ UDR JDH IXM VGA TIR IXL IXZ DXN NMI HDO AYJ KNU'.split(' '));
function ticketDirection(legs) {
  const l = legs.filter((s) => s.from && s.to);
  if (!l.length) return null;
  const a = INDIA.has(String(l[0].from).trim().toUpperCase()), b = INDIA.has(String(l[l.length - 1].to).trim().toUpperCase());
  return a === b ? null : (a ? 'out' : 'home');
}

// Does this ticket bring the group in, and/or take it home?
function ticketRole(g, days) {
  const p = tourPresence(g);
  if (!p) return { arr: false, dep: false };
  return {
    arr: days.some((d) => d >= p.j - 2 && d <= p.j),
    dep: days.some((d) => d >= p.l && d <= p.l + 1),
  };
}

function autoFor(v, kind, groups) {
  if (kind === 'visa') return groups.filter((g) => g.visa === 'us');
  if (kind === 'insurance') return groups.filter((g) => g.insurance === 'us');
  if (kind === 'flight' || kind === 'train') {
    const days = legsOf(v, kind).map((s) => dayNo(s.date)).filter((x) => x != null);
    const isReturn = ((kind === 'train' ? v.returnSegments : v.returnSectors) || []).length > 0;
    if (!days.length) {
      const both = groups.filter((g) => g.arr === 'us' && g.dep === 'us');
      return isReturn && both.length ? both : groups.filter((g) => g.arr === 'us' || g.dep === 'us');
    }
    if (isReturn) {
      const both = groups.filter((g) => { const r = ticketRole(g, days); return r.arr && r.dep && g.arr === 'us' && g.dep === 'us'; });
      if (both.length) return both;
    }
    // Closest join date (then closest leave date) wins, so one group's ticket
    // is not also put on a group that joins a day or two later.
    const dir = isReturn ? null : ticketDirection(legsOf(v, kind));
    const nearest = (side, gap) => {
      const hits = groups.filter((g) => ticketRole(g, days)[side] && g[side] === 'us').map((g) => [g, gap(tourPresence(g))]);
      const min = Math.min(...hits.map((h) => h[1]));
      return hits.filter((h) => h[1] === min).map((h) => h[0]);
    };
    const near = (d0) => Math.min(...days.map((d) => Math.abs(d - d0)));
    const inb = dir === 'home' ? [] : nearest('arr', (p) => near(p.j));
    const out = dir === 'out' ? [] : nearest('dep', (p) => near(p.l));
    const bought = groups.filter((g) => inb.includes(g) || out.includes(g));
    if (bought.length) return bought;
    // Not anyone's arrival or departure: a hop inside the tour, for everyone travelling then.
    return groups.filter((g) => { const p = tourPresence(g); return p && days.every((d) => d >= p.j && d <= p.l); });
  }
  if (kind === 'custom' || !kind) return groups;
  const [from, to] = stayDates(v, kind);
  if (from == null) return groups;
  if (kind === 'cab') {
    const only = v.cabType === 'Airport Pickup' ? groups.filter((g) => dayNo(g.joinDate) === from)
      : v.cabType === 'Airport Drop' ? groups.filter((g) => dayNo(g.leaveDate) === from) : [];
    if (only.length) return only;
  }
  return groups.filter((g) => overlap(g, from, to) > 0);
}

/** { ids, auto, unsure } — unsure = dates matched nobody, so everyone is assumed. */
export function groupsFor(v, deal, kindHint) {
  const groups = deal.jd.groups;
  const manual = v && v.id && deal.jd.map && deal.jd.map[v.id];
  if (Array.isArray(manual)) {
    const ids = manual.filter((id) => groups.some((g) => g.id === id));
    if (ids.length) return { ids, auto: false, unsure: false };
  }
  const hit = autoFor(v || {}, kindHint || kindOf(v, deal), groups);
  return hit.length ? { ids: hit.map((g) => g.id), auto: true, unsure: false }
    : { ids: groups.map((g) => g.id), auto: true, unsure: true };
}

/** Adults/children/infants a service is priced for. */
export function servicePax(v, deal, kindHint) {
  if (!jdOn(deal)) return { adults: num(deal && deal.adults), children: num(deal && deal.children), infants: num(deal && deal.infants) };
  const { ids } = groupsFor(v, deal, kindHint);
  return sumPax(deal.jd.groups.filter((g) => ids.includes(g.id)));
}
export function serviceGroupNames(v, deal, kindHint) {
  const { ids } = groupsFor(v, deal, kindHint);
  return deal.jd.groups.filter((g) => ids.includes(g.id)).map((g) => g.name);
}

/* ── per-traveller rates, optionally different for each group ──
 * paxRates = { adultC, adultS, childC, ... }            one rate for everyone
 *          + { byGroup: { [groupId]: { adultC, ... } } } a rate per group
 * With byGroup, the plain adultC/adultS... hold the weighted average, so code
 * that knows nothing about groups still reaches the right total. */
const RATE_KEYS = [['adults', 'adult'], ['children', 'child'], ['infants', 'infant']];
export const hasGroupRates = (v, deal) => !!(jdOn(deal) && v && v.paxPricing && v.paxRates && v.paxRates.byGroup);
const rateOf = (v, deal, g, key) => num((hasGroupRates(v, deal) ? (v.paxRates.byGroup[g.id] || {}) : (v.paxRates || {}))[key]);

/** Total of a per-traveller service in its own currency. side: 'C' or 'S'. */
export function paxTotal(v, deal, side, kindHint) {
  if (!v || !v.paxPricing || !v.paxRates) return 0;
  if (!hasGroupRates(v, deal)) {
    const p = servicePax(v, deal || {}, kindHint);
    return RATE_KEYS.reduce((s, [k, r]) => s + num(v.paxRates[r + side]) * p[k], 0);
  }
  const { ids } = groupsFor(v, deal, kindHint);
  const t = deal.jd.groups.filter((g) => ids.includes(g.id))
    .reduce((s, g) => s + RATE_KEYS.reduce((a, [k, r]) => a + num(g[k]) * rateOf(v, deal, g, r + side), 0), 0);
  return Math.round(t * 100) / 100;
}

/** paxRates with the plain rates refreshed to the average of the group rates. */
export function withAverage(v, deal, kindHint) {
  if (!hasGroupRates(v, deal)) return v.paxRates || {};
  const { ids } = groupsFor(v, deal, kindHint);
  const gs = deal.jd.groups.filter((g) => ids.includes(g.id));
  const out = { ...v.paxRates };
  RATE_KEYS.forEach(([k, r]) => ['C', 'S'].forEach((side) => {
    const count = gs.reduce((s, g) => s + num(g[k]), 0);
    out[r + side] = count ? Math.round((gs.reduce((s, g) => s + num(g[k]) * rateOf(v, deal, g, r + side), 0) / count) * 1e6) / 1e6 : 0;
  }));
  return out;
}

/* ── money ── */
// Whole rupees that add up to exactly round(total).
export function shareOut(total, weights) {
  const w = weights.reduce((a, b) => a + b, 0);
  const t = Math.round(total);
  if (!weights.length) return [];
  const ws = w > 0 ? weights : weights.map(() => 1);
  const wt = w > 0 ? w : weights.length;
  const raw = ws.map((x) => (t * x) / wt);
  const out = raw.map(Math.floor);
  let left = t - out.reduce((a, b) => a + b, 0);
  raw.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i] += 1; left -= 1; } });
  return out;
}

// Like shareOut, but each cell is a whole-rupee price x its head count, so
// "2 Adults (X each)" multiplies out exactly. Falls back to shareOut when the
// total cannot be made that way (e.g. an odd total with only pairs).
export function shareOutPerHead(total, weights, counts) {
  const t = Math.round(total);
  const w = weights.reduce((a, b) => a + b, 0);
  if (!(w > 0) || weights.some((x, i) => x > 0 && !counts[i])) return shareOut(total, weights);
  const use = counts.map((c, i) => (weights[i] > 0 ? c : 0));
  const ideal = weights.map((x, i) => (use[i] ? (t * x) / w / use[i] : 0));
  const pp = ideal.map(Math.floor);
  const left = t - pp.reduce((s, p, i) => s + p * use[i], 0);
  // add[r] = which cells get one more rupee per head to use up r rupees
  const add = [[]];
  for (let r = 1; r <= left; r += 1) {
    const i = use.map((c, k) => k).filter((k) => use[k] && r >= use[k] && add[r - use[k]])
      .sort((a, b) => add[r - use[a]].filter((x) => x === a).length - add[r - use[b]].filter((x) => x === b).length || (ideal[b] - pp[b]) - (ideal[a] - pp[a]))[0];
    add[r] = i == null ? null : [...add[r - use[i]], i];
  }
  if (!add[left]) return shareOut(total, weights);
  add[left].forEach((i) => { pp[i] += 1; });
  return pp.map((p, i) => p * use[i]);
}

const RATE = RATE_KEYS;

/** Weight of every group x traveller-type in one service's price. */
function weightsFor(v, kind, deal, side) {
  const { ids } = groupsFor(v, deal, kind);
  if (hasGroupRates(v, deal)) {
    return deal.jd.groups.map((g) => (ids.includes(g.id) ? RATE.map(([k, r]) => num(g[k]) * rateOf(v, deal, g, r + side)) : [0, 0, 0]));
  }
  const rates = v.paxPricing && v.paxRates ? RATE.map(([, r]) => num(v.paxRates[r + side])) : null;
  const perPax = rates && rates.some((r) => r > 0);
  const share = perPax ? rates : shareOf(kind);
  let units = () => 1;
  if (!perPax && ['hotel', 'cruise', 'land', 'cab'].includes(kind)) {
    const [from, to] = stayDates(v, kind);
    const sel = deal.jd.groups.filter((g) => ids.includes(g.id));
    // Manually added groups can sit outside the dates; then share by pax only.
    if (from != null && sel.every((g) => overlap(g, from, to) > 0)) units = (g) => overlap(g, from, to);
  }
  return deal.jd.groups.map((g) => (ids.includes(g.id)
    ? RATE.map(([k], i) => num(g[k]) * share[i] * units(g)) : [0, 0, 0]));
}

/**
 * Split a deal between its groups.
 * valueOf(vendor, side) must return that service's INR value ('C' cost / 'S' sell).
 * finalTotal (optional) = price actually charged, e.g. a booked hotel tier.
 *
 * How the selling price is shared (`by` in the result):
 *   'cost' = in proportion to each group's cost, so every group carries the
 *            same profit %. Automatic when any service with a cost has no
 *            selling price of its own (one total typed in one place).
 *   'own'  = each service's own selling price. Automatic when all have one.
 * deal.jd.split ('cost' | 'own') overrides the automatic choice.
 */
export function splitDeal(deal, valueOf, finalTotal) {
  const groups = deal.jd.groups;
  const acc = { C: groups.map(() => [0, 0, 0]), S: groups.map(() => [0, 0, 0]) };
  const services = [];
  const noSell = [], noCost = [];
  JD_KINDS.forEach(([key, kind, icon, kindLabel]) => (deal[key] || []).forEach((v) => {
    const label = v.hotelName || v.shipName || v.name || v.label || kindLabel;
    const cv = num(valueOf(v, 'C', kind)), sv = num(valueOf(v, 'S', kind));
    const blankGroupSell = hasGroupRates(v, deal) && groups.some((g) => groupsFor(v, deal, kind).ids.includes(g.id)
      && RATE.some(([k, r]) => num(g[k]) && rateOf(v, deal, g, r + 'C') && !rateOf(v, deal, g, r + 'S')));
    if (cv && (!sv || blankGroupSell)) noSell.push(label);
    if (!cv && !(kind === 'custom' && sv)) noCost.push(label);
    ['C', 'S'].forEach((side) => {
      const val = side === 'C' ? cv : sv;
      if (!val) return;
      let w = weightsFor(v, kind, deal, side);
      let sum = w.flat().reduce((a, b) => a + b, 0);
      if (!sum) { const { ids } = groupsFor(v, deal, kind); w = groups.map((g) => (ids.includes(g.id) ? [Math.max(1, groupPax(g)), 0, 0] : [0, 0, 0])); sum = w.flat().reduce((a, b) => a + b, 0); }
      w.forEach((row, gi) => row.forEach((x, ti) => { acc[side][gi][ti] += (val * x) / sum; }));
    });
    services.push({ key, kind, icon, kindLabel, v });
  }));
  const flatS = acc.S.flat(), flatC = acc.C.flat();
  const sumS = flatS.reduce((a, b) => a + b, 0), sumC = flatC.reduce((a, b) => a + b, 0);
  const totalSell = finalTotal != null ? finalTotal : sumS;
  // No service prices yet but a package price exists: share by pax x nights with us.
  const byPresence = groups.map((g) => RATE.map(([k], i) => num(g[k]) * [1, 0.6, 0.1][i] * Math.max(1, (dayNo(g.leaveDate) || 0) - (dayNo(g.joinDate) || 0)))).flat();
  const by = sumC > 0 && (deal.jd.split || (noSell.length ? 'cost' : 'own')) === 'cost' ? 'cost' : 'own';
  const heads = groups.map((g) => RATE.map(([k]) => num(g[k]))).flat();
  const s = by === 'cost' ? shareOutPerHead(totalSell, flatC, heads) : shareOut(totalSell, sumS > 0 ? flatS : byPresence);
  const c = shareOut(sumC, flatC);
  const rows = groups.map((g, gi) => {
    const sell = s.slice(gi * 3, gi * 3 + 3), cost = c.slice(gi * 3, gi * 3 + 3);
    return {
      group: g,
      sell: sell[0] + sell[1] + sell[2],
      cost: sumC > 0 ? cost[0] + cost[1] + cost[2] : 0,
      types: RATE.map(([k], i) => ({ type: ['Adult', 'Child', 'Infant'][i], count: num(g[k]), sell: sell[i], pp: num(g[k]) ? sell[i] / num(g[k]) : 0 })).filter((t) => t.count > 0),
    };
  });
  return { rows, services, by, noSell, noCost, sell: Math.round(totalSell), cost: sumC > 0 ? Math.round(sumC) : 0 };
}

/* ── checks shown to the user before the quote goes out ── */
const ranges = (days) => {
  const out = [];
  days.forEach((d) => { const last = out[out.length - 1]; if (last && d === last[1] + 1) last[1] = d; else out.push([d, d]); });
  return out.map(([a, b]) => (a === b ? fmtDay(a) : `${fmtDay(a)}–${fmtDay(b)}`)).join(', ');
};

export function checkDeal(deal) {
  const out = [];
  const warn = (t) => out.push({ level: 'warn', text: t });
  const info = (t) => out.push({ level: 'info', text: t });
  const { groups } = deal.jd;
  groupErrors(groups).forEach(warn);
  const p = sumPax(groups);
  if (p.adults !== num(deal.adults) || p.children !== num(deal.children) || p.infants !== num(deal.infants)) {
    warn(`The groups add up to ${paxText(p)} but the query says ${paxText(deal)}. The price is using the groups.`);
  }
  const using = (g, kinds) => JD_KINDS.filter(([, k]) => kinds.includes(k))
    .flatMap(([key, kind]) => (deal[key] || []).filter((v) => groupsFor(v, deal, kind).ids.includes(g.id)).map((v) => ({ v, kind })));
  const labelOf = (v) => v.hotelName || v.shipName || v.name || v.label || 'Service';
  JD_KINDS.forEach(([key, kind]) => (deal[key] || []).filter((v) => hasGroupRates(v, deal)).forEach((v) => {
    const { ids } = groupsFor(v, deal, kind);
    groups.filter((g) => ids.includes(g.id)).forEach((g) => RATE_KEYS.forEach(([k, r]) => {
      if (num(g[k]) && !rateOf(v, deal, g, r + 'C')) warn(`${labelOf(v)}: ${g.name} has no ${r} cost rate.`);
    }));
  }));

  JD_KINDS.forEach(([key, kind, , label]) => (deal[key] || []).forEach((v) => {
    if (groupsFor(v, deal, kind).unsure) warn(`${label} "${labelOf(v)}" does not match any group by date, so it is applied to everyone. Choose the right group below.`);
    if (v.paxPricing && ['hotel', 'cruise', 'land'].includes(kind)) {
      const [from, to] = stayDates(v, kind);
      groups.filter((g) => groupsFor(v, deal, kind).ids.includes(g.id)).forEach((g) => {
        const o = overlap(g, from, to);
        if (o != null && to > from && o < to - from) warn(`${g.name} stays only ${o} of ${to - from} nights at "${labelOf(v)}", but the per-person rate charges the full stay. Make two separate entries.`);
      });
    }
  }));

  groups.forEach((g) => {
    const pr = tourPresence(g);
    if (!pr || pr.l < pr.j) return;
    const tickets = using(g, ['flight', 'train']).map(({ v, kind }) => ({ v, r: ticketRole(g, legsOf(v, kind).map((s) => dayNo(s.date)).filter((x) => x != null)) }));
    if (g.arr === 'us' && !tickets.some((t) => t.r.arr)) warn(`${g.name}: we are booking the arrival ticket, but it is not added yet.`);
    if (g.dep === 'us' && !tickets.some((t) => t.r.dep)) warn(`${g.name}: we are booking the return ticket, but it is not added yet.`);
    tickets.forEach(({ v, r }) => {
      if ((r.arr && g.arr === 'self' && !(r.dep && g.dep === 'us')) || (r.dep && g.dep === 'self' && !(r.arr && g.arr === 'us'))) warn(`${g.name} is booking their own ticket but is still being charged for "${labelOf(v)}".`);
      else if (r.arr && r.dep && pr.l - pr.j > 1 && (g.arr === 'self' || g.dep === 'self')) warn(`${g.name} is booking one way themselves but is being charged for the full return ticket "${labelOf(v)}".`);
    });
    const stays = using(g, ['hotel', 'cruise']).map(({ v, kind }) => stayDates(v, kind)).filter(([a, b]) => a != null && b != null);
    const missing = [];
    for (let d = pr.j; d < pr.l; d += 1) if (!stays.some(([a, b]) => d >= a && d < b)) missing.push(d);
    if (missing.length) warn(`${g.name}: no hotel or cruise for ${missing.length} night${missing.length > 1 ? 's' : ''} (${ranges(missing)}).`);
    if (g.visa === 'us' && !(deal.visaVendors || []).length) info(`${g.name}: we are handling the visa, but no visa entry is added.`);
    if (!using(g, ['cab', 'land']).some(({ v, kind }) => { const [a, b] = stayDates(v, kind); return a == null || (pr.j >= a && pr.j <= (b == null ? a : b)); })) {
      info(`${g.name}: no cab or land service for the pickup on ${fmtDay(pr.j)}${g.joinCity ? ' at ' + g.joinCity : ''}.`);
    }
  });
  return out;
}

/* ── join/leave city suggestions per destination ── */
const HUBS = [
  [/dubai|uae|emirates|abu dhabi|sharjah/i, ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ras Al Khaimah']],
  [/thai|phuket|krabi|bangkok|pattaya|samui/i, ['Bangkok', 'Phuket', 'Krabi', 'Pattaya', 'Koh Samui', 'Chiang Mai']],
  [/bali|indonesia/i, ['Bali Airport', 'Ubud', 'Seminyak', 'Kuta', 'Nusa Dua', 'Jakarta']],
  [/singapore/i, ['Singapore', 'Batam', 'Kuala Lumpur']],
  [/malaysia|langkawi|kuala/i, ['Kuala Lumpur', 'Langkawi', 'Penang', 'Genting']],
  [/vietnam|hanoi|da nang/i, ['Hanoi', 'Da Nang', 'Ho Chi Minh City', 'Phu Quoc']],
  [/uk|united king|england|london|scotland/i, ['London', 'Edinburgh', 'Manchester', 'Birmingham']],
  [/turk/i, ['Istanbul', 'Cappadocia', 'Antalya', 'Izmir']],
  [/japan|tokyo/i, ['Tokyo', 'Osaka', 'Kyoto']],
  [/australia|sydney|melbourne/i, ['Sydney', 'Melbourne', 'Gold Coast', 'Brisbane', 'Cairns', 'Perth']],
  [/new zealand/i, ['Auckland', 'Queenstown', 'Christchurch']],
  [/canada/i, ['Toronto', 'Vancouver', 'Calgary', 'Montreal']],
  [/usa|america|new york/i, ['New York', 'Los Angeles', 'Las Vegas', 'San Francisco', 'Orlando']],
  [/europe|schengen|france|paris|swiss|switz|italy|rome|spain|german|austria|portugal|greece/i, ['Paris', 'Zurich', 'Geneva', 'Milan', 'Rome', 'Venice', 'Amsterdam', 'Barcelona', 'Frankfurt', 'Vienna', 'Lisbon', 'Athens']],
  [/maldives/i, ['Malé']], [/sri lanka/i, ['Colombo', 'Kandy', 'Bentota']], [/mauritius/i, ['Mauritius Airport']],
  [/nepal/i, ['Kathmandu', 'Pokhara']], [/georgia/i, ['Tbilisi', 'Batumi']], [/azerbaijan|baku/i, ['Baku']],
  [/kashmir|srinagar/i, ['Srinagar', 'Gulmarg', 'Pahalgam']], [/goa/i, ['Goa (Mopa)', 'Goa (Dabolim)']], [/kerala/i, ['Kochi', 'Munnar', 'Trivandrum']],
];
export const hubsFor = (dest) => [...new Set(HUBS.filter(([re]) => re.test(dest || '')).flatMap(([, h]) => h))];
