/**
 * Vendor list behind every "who do we pay" dropdown. The starting list is
 * here; vendors added through "Other" live in one shared book on the server.
 */
import { createBook } from './books';
import { bookApi } from './accounts';

const V = (id, name, services, aliases = [], direct = false) => ({ id, name, services, aliases, direct });
export const STARTING_VENDORS = [
  V('v_mmtb2b', 'MMTB2B', ['hotel', 'flight', 'insurance'], ['MMT', 'MakeMyTrip', 'MakeMyTrip B2B']),
  V('v_akbar', 'Akbar', ['hotel', 'flight', 'train', 'insurance', 'visa'], ['Akbar Travels', 'Akbar Travel']),
  V('v_tripjack', 'Tripjack', ['hotel', 'flight', 'insurance']),
  V('v_aerticket', 'Aerticket / Cockpit', ['hotel', 'flight', 'insurance'], ['Aerticket', 'Cockpit']),
  V('v_chetan', 'Chetan', ['hotel', 'flight', 'insurance']),
  V('v_tbo', 'TBO', ['hotel', 'flight', 'train', 'insurance'], ['TBO Holidays', 'Travel Boutique Online']),
  V('v_riya', 'Riya', ['hotel', 'flight', 'visa'], ['Riya Travels', 'Riya Travel']),
  V('v_myvalue', 'MyValueTravel', ['hotel', 'flight', 'land']),
  V('v_directvacation', 'Deepak Bagga / Direct Vacation', ['visa', 'land'], ['Deepak Bagga', 'Direct Vacation', 'Direct Vacations', 'Deepak Bagga Direct Vacation']),
  V('v_travelbullz', 'Travelbullz', ['hotel', 'flight', 'land'], ['Travel Bullz', 'Travelbullz (Deepak Bagga)']),
  V('v_islandhopper', 'Island Hopper', ['hotel', 'flight', 'land'], ['Island Hoppers']),
  V('v_eurostar', 'Eurostar', ['train']),
  V('v_mintu', 'Mintu Bhaiya', ['train'], ['Mintu']),
  V('v_traveline', 'Traveline', ['train']),
  V('v_sahitya_irctc', 'Sahitya IRCTC', ['train']),
  V('v_flyingsikh', 'Flying Sikh', ['cab']),
  V('v_vikas', 'Vikas Bhandari', ['visa']),
  V('v_asianroot', 'Asian Root', ['land'], ['Asian Roots']),
  V('v_vietnamdmc', 'Vietnam DMC', ['land']),
  V('v_rayna', 'Rayna', ['land'], ['Rayna Tours']),
  V('v_discoverandamans', 'Discover Andamans', ['land'], ['Discover Andaman']),
  V('v_direct_hotel', 'Directly from hotel', ['hotel', 'other'], ['Direct from hotel', 'Hotel direct'], true),
  V('v_direct_airline', 'Directly from airline website', ['flight'], ['Direct from airline', 'Airline website'], true),
  V('v_direct_visa', 'Direct on website', ['visa'], [], true),
];
// Services without a list of their own offer every vendor.
const OWN_LIST = new Set(['hotel', 'flight', 'train', 'insurance', 'cab', 'visa', 'land']);

export const vendorsBook = createBook({ localKey: 'voyage_v2_vendor_list', defaults: () => ({ list: [] }), api: bookApi('vendors'), autoCombine: true });

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function allVendors(book = vendorsBook.get().data) {
  const out = new Map(STARTING_VENDORS.map((v) => [v.id, v]));
  (book.list || []).forEach((v) => {
    const old = out.get(v.id);
    out.set(v.id, old ? { ...old, services: [...new Set([...old.services, ...(v.services || [])])] } : { aliases: [], direct: false, ...v });
  });
  return [...out.values()];
}
export const vendorsFor = (service, book) => allVendors(book).filter((v) => (OWN_LIST.has(service) ? v.services.includes(service) : !v.direct || v.services.includes(service)));

/** The listed vendor a typed name means ("trip jack" = Tripjack), or null. */
export function findVendor(name, book) {
  const k = norm(name);
  return k ? allVendors(book).find((v) => [v.name, ...(v.aliases || [])].some((a) => norm(a) === k)) || null : null;
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** A listed vendor with a very similar name, to ask "did you mean ...?" */
export function similarVendor(name, book) {
  const k = norm(name);
  if (k.length < 4 || findVendor(name, book)) return null;
  return allVendors(book).find((v) => !v.direct && [v.name, ...(v.aliases || [])].map(norm).some((a) => a.length >= 4
    && (a.includes(k) || k.includes(a) || distance(a, k) <= (Math.min(a.length, k.length) > 7 ? 2 : 1)))) || null;
}

/** Add a vendor, or tick this service on one we already have. Returns its name. */
export function addVendor(name, service) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  const old = findVendor(clean);
  if (old && old.services.includes(service)) return old.name;
  const id = old ? old.id : 'v_' + norm(clean).slice(0, 40); // same name typed on two devices = one vendor
  vendorsBook.set((b) => {
    const list = b.list || [], at = list.find((v) => v.id === id);
    return { ...b, list: at ? list.map((v) => (v === at ? { ...v, services: [...new Set([...(v.services || []), service])] } : v))
      : [...list, old ? { id, services: [service] } : { id, name: clean, services: [service] }] };
  });
  return old ? old.name : clean;
}

/** Who we pay for a service line, under one spelling. */
export function supplierName(kind, v) {
  const pretty = (n) => { const f = findVendor(n); return f ? f.name : String(n || '').trim(); };
  const own = { hotel: v.vendorSource, insurance: v.vendorSource, visa: v.vendorName, custom: v.vendorName }[kind] || '';
  const item = { hotel: v.hotelName || v.name, cruise: v.name || v.shipName, custom: v.label || v.customType }[kind] || v.name;
  if (kind === 'hotel' || kind === 'insurance' || kind === 'visa' || kind === 'custom') {
    const f = findVendor(own);
    if (!own || (f && f.direct)) return String(item || own || 'Unnamed').trim(); // booked direct: we pay the hotel itself
    return pretty(own);
  }
  const f = findVendor(v.name);
  if (f && f.direct && v.airlineName) return `${v.airlineName} (direct)`;
  return pretty(item) || 'Unnamed';
}
