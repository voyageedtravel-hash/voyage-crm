import { sunTimes, moonEvent, offsetOf, zoneOf, skyView, _test } from './sky';
import { sceneFor, lightFor } from './scenes';

const day = (s) => Date.parse(`${s}T00:00Z`) / 86400000;
// Reference values from the PyEphem astronomy library.
test('sunrise and sunset match a reference library to the minute or two', () => {
  const mins = ([a, b]) => [a, b].map((t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; });
  [['2027-01-20', 25.2, 55.27, 'UAE', 425, 1074], ['2027-06-15', -8.65, 115.2, 'Indonesia', 390, 1088], ['2027-07-10', 47.37, 8.54, 'Switzerland', 339, 1282]].forEach(([d, la, lo, c, rise, set]) => {
    const got = mins(sunTimes(day(d), la, lo, offsetOf(zoneOf(c, lo), day(d))));
    expect(Math.abs(got[0] - rise)).toBeLessThan(3);
    expect(Math.abs(got[1] - set)).toBeLessThan(3);
  });
});
test('full moon falls on 22 January 2027 only', () => {
  const on = [18, 19, 20, 21, 22, 23, 24, 25].filter((d) => moonEvent(day(`2027-01-${d}`), 240));
  expect(on).toEqual([22]);
});
test('Sirius is where it should be over Dubai at 9 pm on 20 January 2027', () => {
  const d = _test.J2000(day('2027-01-20') * 86400000 + 17 * 3600000);
  const [alt, az] = _test.altAz(101.287, -16.716, 25.2, _test.sidereal(d, 55.27));
  expect(Math.abs(alt - 38)).toBeLessThan(1);
  expect(Math.abs(az - 140.6)).toBeLessThan(1);
});
test('an unknown country has no clock times and the sky still draws', () => {
  expect(zoneOf('Atlantis', 0)).toBe('');
  expect(skyView({ ms: 0, lat: 0, lng: 0 }).svg).toMatch(/circle/);
});
test('scenes follow the day', () => {
  expect(sceneFor('Dubai City Tour + Premium Desert Safari', '', 'Dubai')).toBe('dunes');
  expect(sceneFor('Arrival in Bali', '', 'Bali')).toBe('palms');
  expect(sceneFor('Arrival in Dubai', '', 'Dubai')).toBe('city');
  expect([0, 6].map((i) => lightFor(i, 7).id)).toEqual(['dawn', 'night']);
});
