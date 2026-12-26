import { merge3, mergeDeal, same, clashText } from './merge';
import { createBook } from './books';
import { onlyStarterRows, defaultAccounts } from './accounts';
const H = (id, x = {}) => ({ id, hotelName: id, costPrice: 100, payments: [], ...x });
const deal = (x = {}) => ({ _id: 'L1', _rev: 3, createdAt: '2026-01-01', clientName: 'A', stage: 'Quoted', destination: 'Dubai', adults: 2, hotelVendors: [H('h1'), H('h2')], flightVendors: [], auditLog: [{ title: 'x', at: 1 }], ...x });
const apply = (cur, p) => ({ ...cur, ...p });

test('two people add and edit different things: nothing is lost', () => {
  const base = deal();
  const theirs = deal({ _rev: 5, hotelVendors: [H('h1', { payments: [{ id: 'p1', amount: 50 }] }), H('h2'), H('h3')], clientPayments: [{ id: 'c1', amount: 9 }], auditLog: [...base.auditLog, { title: 'theirs', at: 2 }] });
  const patch = { hotelVendors: [H('h1', { costPrice: 120 }), H('h4')], auditLog: [...base.auditLog, { title: 'ours', at: 3 }] };
  const m = mergeDeal(base, patch, theirs);
  expect(m.clashes).toEqual([]);
  const r = apply(theirs, m.patch);
  expect(r.hotelVendors.map((h) => h.id)).toEqual(['h1', 'h4', 'h3']); // h2 deleted by us, h3 added by them
  expect(r.hotelVendors[0]).toMatchObject({ costPrice: 120, payments: [{ id: 'p1', amount: 50 }] });
  expect(r.auditLog.map((a) => a.title)).toEqual(['x', 'theirs', 'ours']);
  expect(m.patch.clientPayments).toBeUndefined(); expect(m.patch.quotes).toBeUndefined();
});
test('same field changed by both, or deleted vs edited, is reported', () => {
  const base = deal();
  const theirs = deal({ hotelVendors: [H('h1', { costPrice: 130 }), H('h2', { costPrice: 7 })] });
  expect(clashText(mergeDeal(base, { hotelVendors: [H('h1', { costPrice: 120 }), H('h2')] }, theirs).clashes)).toBe('hotels');
  expect(mergeDeal(base, { hotelVendors: [H('h1')] }, theirs).clashes).toHaveLength(1);
  expect(clashText(mergeDeal(base, { stage: 'Booked' }, deal({ stage: 'Lost' })).clashes)).toBe('stage');
  // both made the same change: fine
  expect(mergeDeal(base, { stage: 'Booked' }, deal({ stage: 'Booked' })).clashes).toEqual([]);
});
const q = (id, dest, hotels) => ({ id, label: dest, status: 'draft', createdAt: 'c', destination: dest, adults: 2, hotelVendors: hotels, flightVendors: [] });
const multi = (active, D, B, x = {}) => { const quotes = [q('d', 'Dubai', D), q('b', 'Bali', B)]; const a = quotes.find((i) => i.id === active); return deal({ quotes, activeQuoteId: active, destination: a.destination, hotelVendors: a.hotelVendors, ...x }); };
test('one works on Dubai while the other has Bali open', () => {
  const base = multi('d', [H('d1')], [H('b1')]);
  const theirs = multi('b', [H('d1')], [H('b1'), H('b2')]); // they opened Bali and added b2
  const m = mergeDeal(base, { hotelVendors: [H('d1'), H('d2')] }, theirs); // we add d2 to Dubai
  expect(m.clashes).toEqual([]);
  const r = apply(theirs, m.patch);
  expect(r.activeQuoteId).toBe('d'); expect(r.destination).toBe('Dubai');
  expect(r.hotelVendors.map((h) => h.id)).toEqual(['d1', 'd2']);
  expect(r.quotes.map((x) => x.hotelVendors.map((h) => h.id))).toEqual([['d1', 'd2'], ['b1', 'b2']]);
});
test('switching destination keeps what the other person added meanwhile', () => {
  const base = multi('d', [H('d1')], [H('b1')]);
  const theirs = multi('d', [H('d1')], [H('b1')], { hotelVendors: [H('d1'), H('d9')] }); // only the top level has d9
  const tgt = base.quotes[1];
  const m = mergeDeal(base, { quotes: base.quotes, destination: 'Bali', hotelVendors: tgt.hotelVendors, activeQuoteId: 'b' }, theirs);
  const r = apply(theirs, m.patch);
  expect(m.clashes).toEqual([]);
  expect(r.hotelVendors.map((h) => h.id)).toEqual(['b1']);
  expect(r.quotes[0].hotelVendors.map((h) => h.id)).toEqual(['d1', 'd9']);
});
test('first destination added while the other edits the same old deal', () => {
  const base = deal({ quotes: [{ id: 'q_legacy_L1', label: 'Dubai', status: 'draft', createdAt: '2026-01-01', destination: 'Dubai', adults: 2, hotelVendors: [H('h1'), H('h2')], flightVendors: [] }] });
  const theirs = deal({ hotelVendors: [H('h1'), H('h2'), H('h3')] });
  const nq = q('n', 'Bali', []);
  const m = mergeDeal(base, { quotes: [...base.quotes, nq], destination: 'Bali', hotelVendors: [], activeQuoteId: 'n' }, theirs);
  const r = apply(theirs, m.patch);
  expect(m.clashes).toEqual([]);
  expect(r.quotes.map((x) => x.hotelVendors.length)).toEqual([3, 0]);
  expect(r.hotelVendors).toEqual([]);
  // and the other way round: they added Bali and are on it, we still edit Dubai
  const m2 = mergeDeal(deal(), { hotelVendors: [H('h1'), H('h2'), H('h8')] }, r);
  const r2 = apply(r, m2.patch);
  expect(m2.clashes).toEqual([]);
  expect(r2.quotes.map((x) => x.hotelVendors.map((h) => h.id))).toEqual([['h1', 'h2', 'h8', 'h3'], []]);
  expect(r2.destination).toBe('Dubai');
});
test('blank values are equal, order and empties do not clash', () => {
  expect(same({ a: '', b: [] }, {})).toBe(true); expect(same(0, '')).toBe(false);
  expect(merge3([1], [1, 2], [1, 3])).toEqual([1, 3, 2]);
});

/* accounts book against a tiny fake server */
const server = () => { let rev = 0, data = null; const s = { log: [], down: false, get: () => data, api: async (m, b) => {
  await new Promise((r) => setTimeout(r, 1));
  if (s.down) throw new Error('down');
  if (m === 'GET') return { status: 200, body: { rev, data } };
  if (b.copyOnly) { s.log.push(b.data); return { status: 200, body: {} }; }
  if (b.baseRev !== rev) return { status: 409, body: { rev, data } };
  rev += 1; data = JSON.parse(JSON.stringify(b.data)); return { status: 200, body: { rev } };
} }; return s; };
const defs = () => ({ bankBalance: '', ledger: [], cashLocations: [] });
const L = (id, amount) => ({ id, amount });
const store = {};
const device = (srv, name, seed) => { // each device has its own localStorage
  const box = store[name] = store[name] || {};
  if (seed) box.acc = JSON.stringify(seed);
  const use = () => { global.Storage.prototype.getItem = (k) => (k in box ? box[k] : null); global.Storage.prototype.setItem = (k, v) => { box[k] = v; }; };
  use();
  const b = createBook({ localKey: 'acc', defaults: defs, api: srv.api, delay: 1 });
  return { b, use };
};
test('accounts: upload, second device, both edit, offline', async () => {
  const srv = server();
  const A = device(srv, 'A', { bankBalance: '500', ledger: [L('1', 10)] });
  await A.b.sync(); expect(srv.get().bankBalance).toBe('500'); expect(A.b.get().status).toBe('saved');
  const B = device(srv, 'B'); await B.b.sync(); expect(B.b.get().data.ledger).toHaveLength(1);
  A.use(); A.b.set((a) => ({ ...a, ledger: [...a.ledger, L('2', 20)] })); await A.b.sync();
  B.use(); B.b.set((a) => ({ ...a, bankBalance: '700' })); await B.b.sync();
  expect(srv.get()).toMatchObject({ bankBalance: '700', ledger: [L('1', 10), L('2', 20)] });
  srv.down = true; B.b.set((a) => ({ ...a, ledger: a.ledger.filter((l) => l.id !== '1') })); await B.b.sync();
  expect(B.b.get().status).toBe('offline');
  srv.down = false; const B2 = device(srv, 'B'); await B2.b.sync(); // browser reopened later
  expect(srv.get().ledger.map((l) => l.id)).toEqual(['2']);
});
test('accounts: a device with other old data is asked, nothing is dropped', async () => {
  for (const [how, bank, ids] of [['both', '1', ['s', 'm']], ['server', '1', ['s']], ['device', '2', ['m']]]) {
    const srv = server();
    const A = device(srv, 'A' + how, { bankBalance: '1', ledger: [L('s', 1)] }); await A.b.sync();
    const B = device(srv, 'B' + how, { bankBalance: '2', ledger: [L('m', 2)] }); await B.b.sync();
    expect(B.b.get().status).toBe('choose'); expect(srv.get().bankBalance).toBe('1');
    await B.b.choose(how);
    expect(B.b.get().status).toBe('saved');
    expect(srv.get().bankBalance).toBe(bank); expect(srv.get().ledger.map((l) => l.id)).toEqual(ids);
    expect(B.b.get().data.ledger.map((l) => l.id)).toEqual(ids); expect(srv.log).toHaveLength(1);
    await B.b.sync(); expect(srv.get().ledger.map((l) => l.id)).toEqual(ids);
  }
});
test('typing while a save is running is kept', async () => {
  const srv = server(); const A = device(srv, 'T'); await A.b.sync();
  A.b.set((a) => ({ ...a, bankBalance: '1' })); const p = A.b.sync(); A.b.set((a) => ({ ...a, bankBalance: '12' })); await p; await A.b.sync();
  expect(A.b.get().data.bankBalance).toBe('12'); expect(srv.get().bankBalance).toBe('12');
});

test('two tabs in one browser: an old tab never deletes rows added in the other', async () => {
  const srv = server();
  const T1 = device(srv, 'tabs', { bankBalance: '5', ledger: [L('1', 1)] }); await T1.b.sync();
  const T2 = device(srv, 'tabs'); await T2.b.sync();
  T1.b.set((a) => ({ ...a, ledger: [...a.ledger, L('2', 2)] })); await T1.b.sync();
  T2.b.set((a) => ({ ...a, bankBalance: '6' })); await T2.b.sync();
  expect(srv.get()).toMatchObject({ bankBalance: '6', ledger: [L('1', 1), L('2', 2)] });
});
test('combining does not repeat rows that differ only by id', async () => {
  const srv = server();
  const A = device(srv, 'Ca', { bankBalance: '1', ledger: [{ id: 'a', party: 'Rent', amount: 9 }], materialisedMonths: ['2026-11', '2026-12'] }); await A.b.sync();
  const B = device(srv, 'Cb', { bankBalance: '2', ledger: [{ id: 'b', party: 'Rent', amount: 9 }, { id: 'c', party: 'Tea', amount: 1 }], materialisedMonths: ['2026-12'] }); await B.b.sync();
  await B.b.choose('both');
  expect(srv.get().ledger.map((l) => l.id)).toEqual(['a', 'c']); expect(srv.get().materialisedMonths).toEqual(['2026-11', '2026-12']); expect(srv.get().bankBalance).toBe('1');
});

test('a browser with only the old starter rows is not treated as real data', () => {
  const starters = { ...defaultAccounts(), recurring: [{ id: 'x', name: 'Netlify', amount: '860', day: 6 }, { id: 'y', name: 'Claude API', amount: '2400', day: 29 }], ledger: [{ id: 'z', party: 'Netlify', amount: '860', source: 'recurring' }], materialisedMonths: ['2026-12'] };
  expect(onlyStarterRows(starters)).toBe(true); expect(onlyStarterRows(defaultAccounts())).toBe(true);
  expect(onlyStarterRows({ ...starters, bankBalance: '10' })).toBe(false);
  expect(onlyStarterRows({ ...starters, recurring: [{ name: 'Netlify', amount: '900' }] })).toBe(false);
  expect(onlyStarterRows({ ...starters, ledger: [{ party: 'Netlify', amount: '860', source: 'ai' }] })).toBe(false);
});
