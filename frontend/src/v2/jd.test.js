import { paxTotal, withAverage, splitDeal, checkDeal, groupsFor, servicePax, shareOut, shareOutPerHead, jdPaxCount, scenarioOf, dayNo, tripSpan } from './jd';

const val = (v, side) => {
  if (v.paxPricing) { const p = servicePax(v, val.deal); return p.adults * (v.paxRates['adult' + side] || 0) + p.children * (v.paxRates['child' + side] || 0) + p.infants * (v.paxRates['infant' + side] || 0); }
  return side === 'C' ? v.costPrice : v.sellingPrice;
};
const split = (deal, total) => { val.deal = deal; return splitDeal(deal, val, total); };
const g = (id, o) => ({ id, name: id, adults: 2, children: 0, infants: 0, arr: 'us', dep: 'us', visa: 'us', insurance: 'us', ...o });

// Vishal's example: A is in Dubai on its own from 18, joins 22 in Abu Dhabi.
// B is flown in on 20, Atlantis 20-22. All four together 22-26. A flown back, B on own ticket.
const dubai = () => ({
  adults: 4, children: 0, infants: 0,
  jd: { enabled: true, map: {}, groups: [
    g('A', { joinDate: '2027-01-22', leaveDate: '2027-01-26', arr: 'self', dep: 'us' }),
    g('B', { joinDate: '2027-01-20', leaveDate: '2027-01-26', arr: 'us', dep: 'self' }),
  ] },
  flightVendors: [
    { id: 'f1', costPrice: 30000, sellingPrice: 34000, sectors: [{ date: '2027-01-20' }] },
    { id: 'f2', costPrice: 28000, sellingPrice: 32000, sectors: [{ date: '2027-01-26' }] },
  ],
  hotelVendors: [
    { id: 'h1', hotelName: 'Atlantis', checkIn: '2027-01-20', checkOut: '2027-01-22', costPrice: 80000, sellingPrice: 90000 },
    { id: 'h2', hotelName: 'Yas', checkIn: '2027-01-22', checkOut: '2027-01-26', costPrice: 120000, sellingPrice: 140000 },
  ],
  cabVendors: [
    { id: 'c1', cabType: 'Airport Pickup', date: '2027-01-20', costPrice: 2000, sellingPrice: 3000 },
    { id: 'c2', cabType: 'Intercity Transfer', date: '2027-01-22', costPrice: 5000, sellingPrice: 6000 },
  ],
  visaVendors: [{ id: 'v1', paxPricing: true, paxRates: { adultC: 6000, adultS: 7000 } }],
});

test('Dubai example, by hand', () => {
  const d = dubai();
  const ids = (k, i) => groupsFor(d[k][i], d).ids.join('');
  expect([ids('flightVendors', 0), ids('flightVendors', 1), ids('hotelVendors', 0), ids('hotelVendors', 1), ids('cabVendors', 0), ids('cabVendors', 1)])
    .toEqual(['B', 'A', 'B', 'AB', 'B', 'AB']);
  const r = split(d);
  // A: 32000 + 70000 + 3000 + 14000.  B: 34000 + 90000 + 70000 + 3000 + 3000 + 14000
  expect(r.rows.map((x) => x.sell)).toEqual([119000, 214000]);
  expect(r.rows.map((x) => x.cost)).toEqual([102500, 186500]);
  expect(r.sell).toBe(333000);
  expect(jdPaxCount(d.jd)).toBe(2);
  expect(checkDeal(d).filter((c) => c.level === 'warn')).toEqual([]);
});

test('every combination: arrive/return us or self x join day-one/mid x leave end/early, two groups', () => {
  const opts = [];
  ['us', 'self'].forEach((arr) => ['us', 'self'].forEach((dep) => ['2027-01-20', '2027-01-22'].forEach((joinDate) => ['2027-01-26', '2027-01-24'].forEach((leaveDate) => opts.push({ arr, dep, joinDate, leaveDate })))));
  let n = 0;
  opts.forEach((a) => opts.forEach((b) => {
    const d = { ...dubai(), adults: 5, children: 1, infants: 1 };
    const A = g('A', a), B = g('B', { ...b, adults: 3, children: 1, infants: 1 });
    d.jd = { enabled: true, map: {}, groups: [A, B] };
    // one ticket per bought leg, one hotel per distinct stay
    d.flightVendors = []; d.cabVendors = [];
    [A, B].forEach((x) => { if (x.arr === 'us') d.flightVendors.push({ id: x.id + 'in', owner: x.id, sectors: [{ date: x.joinDate, from: 'DEL', to: 'DXB' }], costPrice: 10001, sellingPrice: 12347 }); if (x.dep === 'us') d.flightVendors.push({ id: x.id + 'out', owner: x.id, sectors: [{ date: x.leaveDate, from: 'DXB', to: 'ATQ' }], costPrice: 9001, sellingPrice: 11003 }); });
    const { start, end } = tripSpan(d.jd);
    d.hotelVendors = [{ id: 'h', hotelName: 'H', checkIn: new Date(start * 864e5).toISOString().slice(0, 10), checkOut: new Date(end * 864e5).toISOString().slice(0, 10), costPrice: 100003, sellingPrice: 133337 }];
    const r = split(d);
    const want = [...d.flightVendors, ...d.hotelVendors, ...d.cabVendors].reduce((s, v) => s + v.sellingPrice, 0) + val(d.visaVendors[0], 'S');
    expect(r.sell).toBe(want);
    expect(r.rows.reduce((s, x) => s + x.sell, 0)).toBe(want);
    r.rows.forEach((x) => expect(x.types.reduce((s, t) => s + t.sell, 0)).toBe(x.sell));
    // each ticket lands on its owner; it is shared only with a group we also fly that same day
    d.flightVendors.forEach((f) => {
      const inbound = f.id.endsWith('in');
      const exp = [A, B].filter((x) => (inbound ? x.arr === 'us' && x.joinDate === f.sectors[0].date : x.dep === 'us' && x.leaveDate === f.sectors[0].date)).map((x) => x.id);
      expect(exp).toContain(f.owner);
      expect(groupsFor(f, d).ids).toEqual(exp);
    });
    const warns = checkDeal(d).filter((c) => c.level === 'warn').map((c) => c.text);
    expect(warns.filter((t) => /not added yet|no hotel or cruise|does not match/.test(t))).toEqual([]);
    expect(scenarioOf(A, d.jd)).toBeTruthy();
    n += 1;
  }));
  expect(n).toBe(256);
});

test('same hotel for everyone: late joiner pays only for own nights', () => {
  const d = dubai();
  d.flightVendors = []; d.cabVendors = []; d.visaVendors = [];
  d.hotelVendors = [{ id: 'h', hotelName: 'H', checkIn: '2027-01-20', checkOut: '2027-01-26', costPrice: 0, sellingPrice: 100000 }];
  expect(split(d).rows.map((x) => x.sell)).toEqual([40000, 60000]); // 8 vs 12 pax-nights
});

test('per-person rates are used exactly and only for the groups on that service', () => {
  const d = dubai();
  d.jd.groups[1] = { ...d.jd.groups[1], children: 1 };
  d.hotelVendors[0] = { ...d.hotelVendors[0], paxPricing: true, paxRates: { adultC: 20000, adultS: 25000, childC: 8000, childS: 10000 } };
  expect(servicePax(d.hotelVendors[0], d)).toEqual({ adults: 2, children: 1, infants: 0 });
  const only = { ...d, flightVendors: [], cabVendors: [], visaVendors: [], hotelVendors: [d.hotelVendors[0]] };
  expect(split(only).rows.map((x) => x.sell)).toEqual([0, 60000]);
});

test('manual choice beats dates, package price is shared, warnings fire', () => {
  const d = dubai();
  d.jd.map = { h1: ['A', 'B'] };
  expect(groupsFor(d.hotelVendors[0], d)).toEqual({ ids: ['A', 'B'], auto: false, unsure: false });
  d.jd.map = {};
  expect(split(d, 300001).rows.reduce((s, x) => s + x.sell, 0)).toBe(300001);
  d.jd.map = { f1: ['A', 'B'] };
  d.hotelVendors.pop();
  const w = checkDeal(d).map((c) => c.text).join('\n');
  expect(w).toMatch(/A: no hotel or cruise/); expect(w).toMatch(/B: no hotel or cruise for 4 nights \(22 Jan–25 Jan\)/);
  // land-only party, no prices at all
  expect(split({ jd: d.jd }).rows.map((x) => x.sell)).toEqual([0, 0]);
});

test('overnight flight, return ticket, mid-tour hop, free-text dates', () => {
  const d = dubai();
  d.jd.groups[1].dep = 'us';
  expect(groupsFor({ id: 'x', sectors: [{ date: '19 Jan 2027' }] }, d, 'flight').ids).toEqual(['B']);
  expect(groupsFor({ id: 'x', sectors: [{ date: '2027-01-20' }], returnSectors: [{ date: '2027-01-26' }] }, d, 'flight').ids).toEqual(['B']);
  expect(groupsFor({ id: 'x', sectors: [{ date: '2027-01-24' }] }, d, 'flight').ids).toEqual(['A', 'B']);
  expect(dayNo('15 Oct 2026')).toBe(dayNo('2026-10-15'));
  expect(shareOut(100, [1, 1, 1]).reduce((a, b) => a + b)).toBe(100);
});

test('one group flies home the day another flies in', () => {
  const d = dubai();
  d.jd.groups = [g('A', { joinDate: '2027-01-18', leaveDate: '2027-01-22' }), g('B', { joinDate: '2027-01-22', leaveDate: '2027-01-26' })];
  expect(groupsFor({ id: 'x', sectors: [{ date: '2027-01-22', from: 'DEL', to: 'DXB' }] }, d, 'flight').ids).toEqual(['B']);
  expect(groupsFor({ id: 'x', sectors: [{ date: '2027-01-22', from: 'DXB', to: 'DEL' }] }, d, 'flight').ids).toEqual(['A']);
});

test('one land entry, different rate per group', () => {
  const d = dubai();
  d.flightVendors = []; d.hotelVendors = []; d.cabVendors = []; d.visaVendors = [];
  const land = { id: 'l1', name: 'Land', paxPricing: true, paxRates: { byGroup: { A: { adultC: 221, adultS: 260 }, B: { adultC: '294', adultS: '345' } } } };
  d.landVendors = [land];
  expect([paxTotal(land, d, 'C'), paxTotal(land, d, 'S')]).toEqual([1030, 1210]);
  const pv = (v, side) => paxTotal(v, d, side);
  const r = splitDeal(d, pv);
  expect(r.rows.map((x) => [x.cost, x.sell])).toEqual([[442, 520], [588, 690]]);
  // Code that does not know groups (and JD switched off) still gets the total.
  const avg = withAverage(land, d);
  expect(avg.adultC * 4).toBe(1030);
  const off = { ...d, jd: { ...d.jd, enabled: false } };
  expect(paxTotal({ ...land, paxRates: avg }, off, 'C')).toBe(1030);
  // Only one group on the service: only its rate counts.
  d.jd.map = { l1: ['B'] };
  expect(paxTotal(land, d, 'C')).toBe(588);
  d.jd.map = {};
  expect(checkDeal(d).some((c) => /no adult/.test(c.text))).toBe(false);
  land.paxRates.byGroup.A = {};
  expect(checkDeal(d).some((c) => /Land: A has no adult cost/.test(c.text))).toBe(true);
});

test('whole selling price typed in one service: every group pays cost + the same profit %', () => {
  const d = dubai(); // costs: A 102500, B 186500
  const all = [...d.flightVendors, ...d.hotelVendors, ...d.cabVendors];
  all.forEach((v) => { v.sellingPrice = 0; });
  d.visaVendors[0].paxRates.adultS = 0;
  d.hotelVendors[1].sellingPrice = 333000; // shared by everyone, used to give 50/50
  let r = split(d);
  expect(r.by).toBe('cost');
  expect(r.rows.reduce((s, x) => s + x.sell, 0)).toBe(333000);
  // 333000 x 102500/289000 = 118105.5   and   x 186500/289000 = 214894.5
  expect(Math.abs(r.rows[0].sell - 118105.5)).toBeLessThanOrEqual(1);
  r.rows.forEach((x) => { expect(x.sell / x.cost).toBeCloseTo(333 / 289, 4); expect(Number.isInteger(x.types[0].pp)).toBe(true); });
  // it does not matter which service holds the total
  d.hotelVendors[1].sellingPrice = 0; d.flightVendors[0].sellingPrice = 333000;
  expect(split(d).rows.map((x) => x.sell)).toEqual(r.rows.map((x) => x.sell));
  // manual choice wins
  d.jd.split = 'own'; r = split(d);
  expect(r.by).toBe('own'); expect(r.rows.map((x) => x.sell)).toEqual([0, 333000]); expect(r.noSell.length).toBeGreaterThan(0);
  // every service priced: own prices, unless cost is chosen
  const full = dubai();
  expect(split(full).by).toBe('own');
  full.jd.split = 'cost';
  expect(Math.abs(split(full).rows[0].sell - 118105.5)).toBeLessThanOrEqual(1);
  // no cost anywhere: nothing to compare with, so as before
  expect(split({ jd: { ...full.jd }, hotelVendors: [{ id: 'z', checkIn: '2027-01-22', checkOut: '2027-01-26', sellingPrice: 1000 }] }).rows.map((x) => x.sell)).toEqual([500, 500]);
});

test('per-head rounding always keeps the total', () => {
  for (let t = 90000; t < 90060; t += 1) [[2, 2], [2, 3], [1, 4], [3, 3, 2]].forEach((c) => {
    const w = c.map((x, i) => x * (17 + i * 7.3));
    const out = shareOutPerHead(t, w, c);
    expect(out.reduce((a, b) => a + b, 0)).toBe(t);
    out.forEach((x, i) => expect(Math.abs(x - (t * w[i]) / w.reduce((a, b) => a + b, 0))).toBeLessThan(9));
  });
  expect(shareOutPerHead(397150, [100, 180], [2, 2]).every((x) => x % 2 === 0)).toBe(true);
});
