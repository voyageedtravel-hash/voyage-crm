import { findVendor, similarVendor, vendorsFor, supplierName, addVendor, vendorsBook } from './vendors';
test('lists, spellings and one vendor for Deepak / Travelbullz', () => {
  const n = (s) => vendorsFor(s).map((v) => v.name);
  expect(n('train')).toEqual(['Akbar', 'TBO', 'Eurostar', 'Mintu Bhaiya', 'Traveline', 'Sahitya IRCTC']);
  expect(n('cab')).toEqual(['Flying Sikh']);
  expect(n('visa')).toEqual(['Akbar', 'Riya', 'Travelbullz (Deepak Bagga)', 'Vikas Bhandari', 'Direct on website']);
  expect(n('land')).toEqual(['MyValueTravel', 'Travelbullz (Deepak Bagga)', 'Island Hopper', 'Asian Root', 'Vietnam DMC', 'Rayna', 'Discover Andamans']);
  expect(n('insurance')).toEqual(['MMTB2B', 'Akbar', 'Tripjack', 'Aerticket / Cockpit', 'Chetan', 'TBO']);
  ['deepak bagga', 'Direct Vacation', 'TRAVEL BULLZ'].forEach((x) => expect(findVendor(x).id).toBe('v_travelbullz'));
  expect(findVendor('trip jack').name).toBe('Tripjack');
  expect(similarVendor('Tripjak').name).toBe('Tripjack'); expect(similarVendor('Savaari')).toBe(null); expect(similarVendor('TBO')).toBe(null);
});
test('Other: saved once, offered next time, extra service on a known vendor', () => {
  expect(addVendor('  Savaari ', 'cab')).toBe('Savaari'); addVendor('savaari', 'cab');
  expect(vendorsFor('cab').map((v) => v.name)).toEqual(['Flying Sikh', 'Savaari']);
  expect(addVendor('akbar travels', 'cab')).toBe('Akbar');
  expect(vendorsFor('cab').map((v) => v.name)).toEqual(['Akbar', 'Flying Sikh', 'Savaari']);
  expect(vendorsBook.get().data.list).toHaveLength(2);
});
test('money goes under the vendor, or the hotel when booked direct', () => {
  expect(supplierName('hotel', { hotelName: 'Atlantis', vendorSource: 'tbo' })).toBe('TBO');
  expect(supplierName('hotel', { hotelName: 'Holiday Inn', vendorSource: 'Directly from hotel' })).toBe('Holiday Inn');
  expect(supplierName('hotel', { hotelName: 'Atlantis' })).toBe('Atlantis');
  expect(supplierName('insurance', { name: 'TATA AIG', vendorSource: 'Akbar' })).toBe('Akbar');
  expect(supplierName('visa', { name: 'UAE Visa', vendorName: 'riya travels' })).toBe('Riya');
  expect(supplierName('flight', { name: 'Directly from airline website', airlineName: 'IndiGo' })).toBe('IndiGo (direct)');
  expect(supplierName('custom', { label: 'Cake' })).toBe('Cake');
});
