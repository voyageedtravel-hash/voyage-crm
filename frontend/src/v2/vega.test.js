import { answer, briefing, period, suggest, named, money } from './vega';

const T = Math.round(Date.UTC(2026, 11, 27) / 86400000); // Sunday 27 December 2026
const F = (id, name, x) => ({ id, name, no: `VE-2026-${id}`, phone: '98765', dest: 'Dubai', booked: true, cancelled: false, start: T + 5, end: T + 10, sell: 100000, due: 0, vendorDue: 0, profit: 10000, bookedDay: T - 3, touched: T - 3, hot: 0, vendors: [], ...x });
const facts = [
  F(101, 'Mr. Gulati', { booked: false, dest: 'Dubai And Abu Dhabi', start: T + 24, sell: 290000 }),
  F(102, 'Ishaan Garg', { due: 45000, dest: 'Bali', start: T + 3, vendors: [{ name: 'Tripjack', due: 20000 }], vendorDue: 20000 }),
  F(103, 'Ishaan Garg', { dest: 'Vietnam', start: T - 90, end: T - 84, bookedDay: T - 100, touched: T - 80 }),
  F(104, 'Kanika Shah', { due: 5000, start: T - 1, end: T + 3, vendors: [{ name: 'Tripjack', due: 1000 }, { name: 'Rayna', due: 500 }], vendorDue: 1500 }),
  F(105, 'Rohit Verma', { cancelled: true, booked: false, due: 99999 }),
];
const ask = (q) => answer(q, facts, T);

test('client payments, in English and Hinglish, leave out cancelled deals', () => {
  ['who owes me money', 'kiska paisa baki hai', 'pending payments'].forEach((q) => expect(ask(q).say).toBe('2 clients still have to pay ₹50,000.'));
  expect(ask('Ishaan ka kitna baki hai').say).toBe('Ishaan Garg still has to pay ₹45,000 out of ₹1 lakh.');
  expect(ask('gulati payment').say).toMatch(/has not booked yet. The quote stands at ₹2.9 lakh/);
});
test('vendor dues, in total and for one vendor', () => {
  expect(ask('vendor ko kitna dena hai').say).toBe('We owe 2 vendors ₹21,500. The largest is Tripjack, ₹21,000.');
  expect(ask('how much do we owe tripjack').say).toBe('We owe Tripjack ₹21,000 on 2 bookings.');
});
test('opening things', () => {
  expect(ask('open gulati').go).toEqual({ deal: 101 });
  expect(ask('gulatti kholo').go).toEqual({ deal: 101 });
  expect(ask('gulati ka proposal').go).toEqual({ proposal: 101 });
  expect(ask('VE-2026-104').go).toEqual({ deal: 104 });
  expect(ask('open accounts').go).toEqual({ page: 'accounts' });
  expect(ask('flyer studio kholo')).toMatchObject({ go: { page: 'flyerstudio' } });
  expect(ask('new query').go).toEqual({ new: true });
  expect(ask('open ishaan').rows).toHaveLength(2);
});
test('departures and periods', () => {
  expect(ask('is hafte kaun travel kar raha hai').rows.map((r) => r.id)).toEqual([104]);
  expect(ask('who is travelling next week').rows.map((r) => r.id)).toEqual([102]);
  expect(period('january', T)).toMatchObject({ label: 'January 2027' });
  expect(period('last month', T)).toMatchObject({ from: Math.round(Date.UTC(2026, 10, 1) / 86400000) });
});
test('performance uses the day of booking', () => {
  expect(ask('profit this month').say).toBe('This month: 2 bookings worth ₹2 lakh, with ₹20,000 profit before GST.');
});
test('unknown questions and advice go to the AI', () => { expect(ask('which place gives the best profit')).toBeNull(); expect(ask('who is travelling this week').say).toBe('No trips leave later this week. 1 client is already travelling.'); expect(ask('suggest a good hotel name')).toBeNull(); });
test('briefing speaks about the next trip, money due and quotes', () => {
  const b = briefing(facts, T);
  expect(b.head).toBe('Ishaan Garg is next to leave for Bali, in 3 days.');
  expect(b.lines.map((l) => l.text)).toEqual(['Kanika Shah is travelling right now', '₹50,000 is due from 2 clients travelling now or within two weeks', '1 quote is waiting for an answer, worth ₹2.9 lakh']);
});
test('search and names', () => {
  expect(suggest('ish', facts).map((f) => f.id)).toEqual([102, 103]);
  expect(suggest('tripjack', facts)).toHaveLength(2);
  expect(named('may I see it', facts)).toEqual([]);
  expect(money(12500000)).toBe('₹1.25 crore');
});
