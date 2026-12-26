import { splitDays, dateHeading, headingDay, dayNumbers, introText, joinLines } from './days';
import { dayNo } from './jd';
const start = dayNo('2027-01-20');
const mk = (f) => [20, 21, 22, 23, 24, 25, 26].map((d) => `${f(d)}\n- Breakfast at the hotel.\n- Private transfer.\n- Overnight stay in Dubai.`).join('\n\n');
test.each([
  ['26 January | x', (d) => `${d} January | Title ${d} (4 Pax)`], ['vendor style', (d) => `${d} Jan - (2 Pax) Transfer`],
  ['alone', (d) => `${d}th January 2027`], ['weekday', (d) => `Wed, ${d} Jan 2027: Title`], ['US', (d) => `January ${d}, 2027 - Title`],
  ['slash', (d) => `${d}/01/2027 Title`], ['bold', (d) => `**${d} January 2027 | Title**`], ['no separator', (d) => `${d} Jan Arrival`],
  ['Day N', (d) => `Day ${d - 19}: Title`], ['Day N + date', (d) => `Day ${d - 19}\n${d} January 2027`], ['dash', (d) => `${d}-Jan-2027 | Title`],
])('%s gives 7 days', (_, f) => {
  const days = splitDays(mk(f));
  expect(days).toHaveLength(7);
  expect(days[6]).toMatch(/Overnight stay in Dubai/);
  expect(dayNumbers(days, start).map((x) => x.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
});
test('details', () => {
  expect(dateHeading('26 January | Departure from Dubai (4 Pax)')).toEqual({ date: '26 January', rest: 'Departure from Dubai (4 Pax)' });
  expect(dateHeading('2 adults per room')).toBe(null);
  expect(dateHeading('20 Jan flight lands at 5')).toBe(null);
  expect(dateHeading('4 May not be available')).toBe(null);
  expect(dateHeading('Marina walk 20')).toBe(null);
  expect(headingDay('26 January', start)).toBe(dayNo('2027-01-26'));
  expect(headingDay('30 December', start)).toBe(dayNo('2026-12-30'));
  expect(headingDay('26/01/27')).toBe(dayNo('2027-01-26'));
  // same date twice = one day; a missing date keeps the real numbers
  const d = splitDays('20 Jan | A\n22 Jan | Group A moves\n22 Jan | Group B joins');
  expect(d).toEqual(['20 Jan | A', '22 Jan | Group A moves\nGroup B joins']);
  expect(dayNumbers(d, start).map((x) => x.n)).toEqual([1, 3]);
  expect(introText('Welcome to Dubai\n20 Jan | A\n21 Jan | B')).toBe('Welcome to Dubai');
  expect(joinLines(['- Breakfast', '- Check-out.', 'Drop'])).toBe('Breakfast. Check-out. Drop');
  // long text without headings is still printed
  expect(splitDays(Array.from({ length: 20 }, (_, i) => 'Line ' + i).join('\n'))).toHaveLength(1);
  expect(splitDays('Arrival\nCity tour')).toHaveLength(2);
  expect(splitDays('')).toEqual([]);
});
