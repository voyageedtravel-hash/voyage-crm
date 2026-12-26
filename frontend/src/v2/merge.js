/**
 * Three-way merge: lets two people edit the same deal (or the accounts book)
 * without one save wiping out the other. Pure functions.
 *   base   = what this screen had when the edit started
 *   ours   = base + this screen's change
 *   theirs = what is on the server now
 */
import { QUOTE_FIELDS, extractQuoteFields, quoteTopLevel, activeQuoteIndexOf, bootstrapQuotes } from './quotes';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const isBlank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) ? v.length === 0 : isObj(v) && Object.values(v).every(isBlank));
const idOf = (x) => (isObj(x) ? x.id || x._id : null);

/** Equal in meaning: unset, '', [] and {} are the same thing. */
export function same(a, b) {
  if (a === b) return true;
  if (isBlank(a) && isBlank(b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
  return false;
}

const keyed = (l) => l.every((x) => idOf(x)) && new Set(l.map(idOf)).size === l.length;
const startsWith = (l, base) => l.length >= base.length && base.every((x, i) => same(x, l[i]));

/** Returns the merged value. Real clashes are listed in `clashes` and ours is kept. */
export function merge3(base, ours, theirs, clashes = [], path = '') {
  if (same(ours, theirs) || same(theirs, base)) return ours;
  if (same(ours, base)) return theirs;
  const lists = [base, ours, theirs].map((v) => (isBlank(v) ? [] : v));
  if (lists.every(Array.isArray)) {
    const [b, o, t] = lists;
    if (keyed(b) && keyed(o) && keyed(t)) {
      const by = (l) => new Map(l.map((x) => [idOf(x), x]));
      const B = by(b), O = by(o), T = by(t);
      const pick = (id) => {
        const at = `${path}[${id}]`;
        if (O.has(id) && T.has(id)) return merge3(B.get(id), O.get(id), T.get(id), clashes, at);
        const kept = O.get(id) || T.get(id);
        if (!B.has(id)) return kept;                 // added on one side
        if (same(kept, B.get(id))) return undefined; // deleted on one side, untouched on the other
        clashes.push(at);                            // deleted on one side, edited on the other
        return kept;
      };
      return [...o.map(idOf), ...t.map(idOf).filter((id) => !O.has(id))]
        .map(pick).filter((x) => x !== undefined);
    }
    // Logs and notes without ids: both sides only added at the end.
    if (startsWith(o, b) && startsWith(t, b)) return [...t, ...o.slice(b.length)];
  } else if ([base, ours, theirs].every((v) => isBlank(v) || isObj(v))) {
    const [b, o, t] = [base, ours, theirs].map((v) => v || {});
    const out = {};
    [...new Set([...Object.keys(t), ...Object.keys(o)])].forEach((k) => {
      const v = merge3(b[k], o[k], t[k], clashes, path ? `${path}.${k}` : k);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  clashes.push(path);
  return ours;
}

/* ── deals ──
 * The open destination's fields are mirrored at the top level, and two people
 * may have different destinations open. So merge with every quote in its own
 * slot, then put this screen's destination back on top. */
const SKIP = new Set(['_id', '_rev', '__v', 'createdAt', 'updatedAt', 'activeQuoteId', ...QUOTE_FIELDS]);
function unfold(deal) {
  const quotes = bootstrapQuotes({ ...deal, createdAt: deal.createdAt || '-' }).slice();
  const i = Math.max(0, activeQuoteIndexOf({ ...deal, quotes }));
  quotes[i] = { ...quotes[i], ...extractQuoteFields(deal) };
  const out = { quotes };
  Object.keys(deal).forEach((k) => { if (!SKIP.has(k) && k !== 'quotes') out[k] = deal[k]; });
  return { doc: out, activeId: quotes[i].id };
}

/** Rework `patch` (made from `base`) so it applies cleanly to `current`. */
export function mergeDeal(base, patch, current) {
  const clashes = [];
  const b = unfold(base), o = unfold({ ...base, ...patch }), c = unfold(current);
  const merged = merge3(b.doc, o.doc, c.doc, clashes);
  const out = {};
  Object.keys(merged).forEach((k) => { if (k !== 'quotes' && !same(merged[k], current[k])) out[k] = merged[k]; });
  // A key we emptied on purpose must still be sent.
  Object.keys(patch).forEach((k) => { if (!SKIP.has(k) && k !== 'quotes' && !(k in merged) && !isBlank(current[k])) out[k] = patch[k]; });
  const active = merged.quotes.find((q) => q.id === o.activeId) || merged.quotes[0];
  const top = quoteTopLevel(active);
  QUOTE_FIELDS.forEach((k) => { if (!same(top[k], current[k])) out[k] = top[k]; });
  if (merged.quotes.length > 1 || (Array.isArray(current.quotes) && current.quotes.length) || patch.quotes) {
    out.quotes = merged.quotes;
    out.activeQuoteId = active.id;
  }
  return { patch: out, clashes, view: { ...current, ...quoteTopLevel(c.doc.quotes.find((q) => q.id === o.activeId) || c.doc.quotes[0]), quotes: c.doc.quotes, activeQuoteId: (c.doc.quotes.find((q) => q.id === o.activeId) || c.doc.quotes[0]).id } };
}

const NAMES = { hotelVendors: 'hotels', flightVendors: 'flights', landVendors: 'land package', visaVendors: 'visa', cabVendors: 'cabs', otherVendors: 'other services', trainVendors: 'trains', cruiseVendors: 'cruise', insuranceVendors: 'insurance', clientPayments: 'payments', pricingRows: 'custom services', travellers: 'travellers', jd: 'Joining Direct groups', stage: 'stage', status: 'stage', opsChecklist: 'checklist' };
export const clashText = (clashes) => [...new Set(clashes.map((p) => {
  const keys = p.replace(/\[[^\]]*\]/g, '.').split('.').filter(Boolean);
  const k = keys.find((x) => NAMES[x]);
  return k ? NAMES[k] : (keys.find((x) => x !== 'quotes') || 'details').replace(/([A-Z])/g, ' $1').toLowerCase();
}))].join(', ');
