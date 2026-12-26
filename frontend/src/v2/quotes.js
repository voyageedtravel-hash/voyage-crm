/** Destination quotes stored on a deal. The active quote's fields also sit at the top level of the deal. */
export const QUOTE_FIELDS = [
  'destination', 'travelDates', 'adults', 'children', 'infants', 'nights',
  'hotelVendors', 'flightVendors', 'cruiseVendors', 'landVendors',
  'trainVendors', 'cabVendors', 'otherVendors', 'visaVendors', 'insuranceVendors', 'activityVendors', 'transferVendors',
  'jd', 'useTiers', 'tiers', 'occupancyPricingRows', 'pricingRows', 'paxPricingMode',
  'aiItineraryText', 'aiItineraryVibe',
  'cancellationRules', 'cancellationNotes', 'quoteValidTill',
  'proposalDefaults',
];
export function extractQuoteFields(src) {
  const out = {};
  for (const f of QUOTE_FIELDS) if (src && src[f] !== undefined) out[f] = src[f];
  return out;
}
// Every quote field with an explicit value, so a field the target quote never
// had (e.g. custom rows, Joining Direct) can't be left behind from the last one.
const QUOTE_LIST_FIELDS = new Set(['tiers', 'occupancyPricingRows', 'pricingRows', 'cancellationRules']);
export function quoteTopLevel(quote) {
  const out = {};
  for (const f of QUOTE_FIELDS) {
    if (quote && quote[f] !== undefined) out[f] = quote[f];
    else if (/Vendors$/.test(f) || QUOTE_LIST_FIELDS.has(f)) out[f] = [];
    else out[f] = f === 'jd' || f === 'proposalDefaults' ? null : '';
  }
  return out;
}
// Which quote the deal's top-level fields belong to. Deals saved before
// activeQuoteId existed: pick the quote sharing the most services/details.
export function activeQuoteIndexOf(deal) {
  const qs = Array.isArray(deal.quotes) ? deal.quotes : [];
  if (qs.length < 2) return 0;
  const byId = qs.findIndex((q) => q.id && q.id === deal.activeQuoteId);
  if (byId >= 0) return byId;
  const ids = new Set(QUOTE_FIELDS.filter((f) => /Vendors$/.test(f)).flatMap((f) => (deal[f] || []).map((v) => v.id)));
  const score = qs.map((q) => QUOTE_FIELDS.filter((f) => /Vendors$/.test(f)).flatMap((f) => q[f] || []).filter((v) => ids.has(v.id)).length * 10
    + (q.destination && q.destination === deal.destination ? 5 : 0) + (q.travelDates && q.travelDates === deal.travelDates ? 1 : 0));
  return score.indexOf(Math.max(...score));
}
export function bootstrapQuotes(deal) {
  // Backward-compat: if the deal was created before multi-destination
  // was a feature, it has no `quotes` array — all destination fields
  // live at the top level. Wrap those fields into a single quote[0]
  // so the new UI can treat every deal uniformly.
  if (Array.isArray(deal.quotes) && deal.quotes.length > 0) return deal.quotes;
  return [{
    id: 'q_legacy_' + (deal._id || 'x'),
    label: deal.destination || 'Quote 1',
    status: deal.stage === 'Booked' ? 'won' : (deal.stage === 'Lost' ? 'lost' : 'draft'),
    createdAt: deal.createdAt || new Date().toISOString(),
    ...extractQuoteFields(deal),
  }];
}
