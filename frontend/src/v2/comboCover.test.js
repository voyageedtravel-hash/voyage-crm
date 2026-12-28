import { comboCover } from './comboCover';
const got = (destination, ...cities) => comboCover({ destination, hotelVendors: cities.map((c) => (Array.isArray(c) ? { city: c[0], country: c[1] } : { city: c })) }).replace(/.*\//, '');

test.each([
  ['Phuket + Krabi'], ['Krabi & Phuket, Thailand'], ['PHUKET-KRABI'], ['Thailand', 'Phuket', 'Krabi'], ['Thailand', ['Phuket', 'Thailand'], ['Ao Nang', 'Thailand']], ['Phuket', 'Krabi'],
])('Phuket + Krabi cover: %s %s %s', (...a) => expect(got(...a)).toBe('phuket-krabi.jpg'));

test.each([
  ['Singapore + Malaysia'], ['Malaysia Singapore'], ['Singapore & Kuala Lumpur'], ['Singapore', 'Singapore', 'Genting'], ['Malaysia', ['Singapore', 'Singapore'], ['Kuala Lumpur', 'Malaysia']], ['Singapore Malaysia Cruise'],
])('Singapore + Malaysia cover: %s %s %s', (...a) => expect(got(...a)).toBe('singapore-malaysia.jpg'));

test.each([
  ['Phuket'], ['Krabi'], ['Thailand'], ['Bangkok + Phuket + Krabi'], ['Thailand', 'Bangkok', 'Phuket', 'Krabi'], ['Phuket', 'Phuket'], ['Bangkok Pattaya'],
  ['Singapore'], ['Malaysia'], ['Kuala Lumpur'], ['Singapore + Bali'], ['Singapore Malaysia Thailand'], ['Singapore, Malaysia & Bali'], ['Singapore + Cruise', 'Singapore', 'Penang'], ['Dubai'], [''],
])('ordinary cover: %s %s %s %s', (...a) => expect(got(...a)).toBe(''));

test('a change of planes does not count', () => {
  expect(comboCover({ destination: 'Bali', flightVendors: [{ segments: [{ from: 'Singapore', to: 'Kuala Lumpur' }] }] })).toBe('');
  expect(comboCover(null)).toBe('');
});
