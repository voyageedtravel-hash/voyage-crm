import { TextEncoder } from 'util';
import { isUaeTrip, summary, statusOf, pageEcr, buildReview, applyReview, withVisaCost, passportSheet } from './uaePassports';
if (!global.TextEncoder) global.TextEncoder = TextEncoder;

const front = (file, firstName, passportNo, o) => ({ file, side: 'front', firstName, lastName: 'SINGH', salutation: 'Mr', dob: '1990-01-01', passportNo, passportExpiry: '2031-01-01', nationality: 'INDIAN', ecr: 'unclear', ecrText: '', ...o });
const back = (file, o) => ({ file, side: 'back', passportNo: '', topVisible: true, ecr: 'no', ecrText: '', ...o });
const ECR = { ecr: 'yes', ecrText: 'EMIGRATION CHECK REQUIRED' };
const id = (i) => `n${i}`, NOW = '2026-12-29T06:00:00Z';
const run = (pages, travellers = []) => applyReview(buildReview(pages, travellers), travellers, id, NOW);

test('only Dubai / UAE trips', () => {
  ['Dubai', 'DUBAI 5N', 'Abu Dhabi', 'UAE', 'Dubai + Singapore'].forEach((destination) => expect(isUaeTrip({ destination })).toBe(true));
  ['Thailand', 'Bali', '', 'Singapore'].forEach((destination) => expect(isUaeTrip({ destination })).toBe(false));
  expect(isUaeTrip({ destination: 'Family trip', hotelVendors: [{ city: 'Dubai' }] })).toBe(true);
  expect(isUaeTrip({ destination: 'London', flightVendors: [{ airlineName: 'Emirates' }] })).toBe(false);
});

test('the printed words decide, and a cut page is never called non-ECR', () => {
  expect(pageEcr(back(1, ECR))).toBe('yes');
  expect(pageEcr(back(1, { ecr: 'no', ecrText: 'Emigration Check Required' }))).toBe('yes');
  expect(pageEcr(back(1, { ecr: 'yes', ecrText: 'Emigration Check Not Required' }))).toBe('no');
  expect(pageEcr(back(1))).toBe('no');
  expect(pageEcr(back(1, { topVisible: false }))).toBe('');
  expect(pageEcr(back(1, { ecr: 'unclear' }))).toBe('');
  expect(pageEcr(back(1, { ecr: 'yes', ecrText: '' }))).toBe('');
  expect(pageEcr(front(1, 'A', 'Z1'))).toBe('');
});

test('cost: 7,000 each and 850 more for ECR; pending people are counted', () => {
  const t = run([front(1, 'AMAN', 'Z1'), back(1), front(2, 'BALA', 'Z2'), back(2, ECR)]);
  const s = summary({ adults: 5, children: 0, infants: 0, travellers: t });
  expect(s).toMatchObject({ total: 5, received: 2, pending: 3, unnamed: 3, ecr: 1, nonEcr: 1, unknown: 3, cost: 35850, maxCost: 35850 + 3 * 850 });
  expect(summary({ adults: 1, uaeVisaFees: { base: '7500', ecr: '900' }, travellers: [t[1]] }).cost).toBe(8400);
  expect(summary({ adults: '', travellers: [] })).toMatchObject({ total: 0, cost: 0, pending: 0 });
});

test('front and back in separate files pair in order, and are flagged for a look', () => {
  const r = buildReview([front(1, 'AMAN', 'Z1'), back(2), front(3, 'BALA', 'Z2'), back(4, ECR)], []);
  expect(r.backs.map((b) => [b.person, b.sure])).toEqual([['new_0', false], ['new_2', false]]);
  const t = applyReview(r, [], id, NOW);
  expect(t.map((x) => [x.firstName, x.ecr])).toEqual([['AMAN', 'no'], ['BALA', 'yes']]);
});

test('a passport number on the back page beats the order', () => {
  const r = buildReview([front(1, 'AMAN', 'Z1'), front(2, 'BALA', 'Z2'), back(3, { passportNo: 'Z 1', ...ECR }), back(4, { passportNo: 'Z2' })], []);
  expect(r.backs.map((b) => [b.person, b.sure])).toEqual([['new_0', true], ['new_1', true]]);
  expect(buildReview([front(1, 'AMAN', 'Z1'), back(2, { passportNo: 'X9' })], []).backs[0].person).toBe('');
});

test('back page sent later goes to the traveller already saved', () => {
  const first = run([front(1, 'AMAN', 'Z1')]);
  expect(statusOf(first[0])).toMatchObject({ front: true, back: false, received: false, ecr: '' });
  const later = run([back(1, ECR)], first);
  expect(later).toHaveLength(1);
  expect(statusOf(later[0])).toMatchObject({ received: true, ecr: 'yes' });
});

test('names already in the booking are updated, not repeated; edits are kept', () => {
  const have = [{ id: 'a', firstName: 'Aman', lastName: 'Singh', dietaryPreference: 'Veg', jdGroup: 'g' }, { id: 'b', firstName: 'Bala', lastName: 'Singh', passportNo: 'OLD1' }];
  const t = run([front(1, 'AMAN', 'Z1'), back(1), front(2, 'BALA', 'Z2')], have);
  expect(t).toHaveLength(3); // Bala with another number is another passport
  expect(t[0]).toMatchObject({ id: 'a', firstName: 'Aman', dietaryPreference: 'Veg', jdGroup: 'g', passportNo: 'Z1', ecr: 'no', ppFront: true, ppBack: true });
  expect(run([front(1, 'AMAN', 'Z1'), front(2, 'AMAN', 'Z1')])).toHaveLength(1);
});

test('foreign passports need no back page; self-arranged visa groups are left out', () => {
  expect(statusOf({ passportNo: 'P1', nationality: 'British' })).toMatchObject({ received: true, ecr: 'no' });
  const jd = { enabled: true, groups: [{ id: 'g1', adults: 2, visa: 'us' }, { id: 'g2', adults: 3, visa: 'self' }] };
  expect(summary({ adults: 5, jd, travellers: [{ id: 'x', jdGroup: 'g2', passportNo: 'Q' }] })).toMatchObject({ total: 2, received: 0 });
});

test('visa line is created or corrected, selling price kept', () => {
  expect(withVisaCost({}, 21000, 'v1')[0]).toMatchObject({ id: 'v1', costPrice: 21000, sellingPrice: 0, currency: 'INR' });
  const deal = { visaVendors: [{ id: 'q', name: 'Bali VOA', costPrice: 1 }, { id: 'r', name: 'UAE visa', costPrice: 100, sellingPrice: 200, currency: 'AED', exchangeRate: 25, payments: [{ amount: 5 }] }] };
  const out = withVisaCost(deal, 21850, 'zz');
  expect(out[0].costPrice).toBe(1);
  expect(out[1]).toMatchObject({ id: 'r', costPrice: 21850, sellingPrice: 5000, currency: 'INR', payments: [{ amount: 5 }] });
});

test('sheet: ticks only for received and ECR', () => {
  const travellers = [...run([front(1, 'AMAN', 'Z1'), back(1), front(2, 'BALA', 'Z2'), back(2, ECR)]), { id: 'h', firstName: 'Half', passportNo: 'Z3' }];
  const s = passportSheet([{ dealNumber: 'VE-1', adults: 4, travellers }], () => 'Client');
  expect(s.rows.map((r) => [r[8], r[9], r[10].v])).toEqual([['✓', '', 7000], ['✓', '✓', 7850], ['Back page pending', '', 7000], ['', '', 7000]]);
  expect(s.total.slice(8).map((c) => c.v)).toEqual([2, 1, 28850]);
});
