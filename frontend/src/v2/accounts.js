/**
 * The accounts book (bank, cash, ledger, monthly items) and vendor contacts.
 * One copy on the server, shared by every device and by both CRM views.
 */
import { createBook } from './books';
import { clashText } from './merge';

export const defaultAccounts = () => ({
  bankBalance: '',
  cashLocations: [],
  ledger: [], // {id, date, kind, party, amount, note, source, ruleId?, queryTag?}
  recurring: [], // {id, name, amount, kind, day, active, note}
  materialisedMonths: [], // months whose recurring rows were already added
  frozenMonths: {}, // {"2026-07": {unlocked:true, unlockedAt, unlockedBy}}
  commitments: [], // {id, date, note, amount, status:'open'|'done', resolvedAt}
});

// Older versions filled every new browser with the same starter rows. A browser
// holding only those has nothing worth uploading. Rows are compared by hash.
const STARTER = new Set([454573006, 524946482, 534197405, 1083506724, 1237038916, 1383130804, 1686678218, 1694277314, 2356765955, 2550214575]);
const hash = (t) => { let x = 5381; for (const ch of t) x = (Math.imul(x, 33) ^ ch.codePointAt(0)) >>> 0; return x; };
const starter = (name, amount) => STARTER.has(hash(`${name}|${amount ?? ''}`));
export const onlyStarterRows = (a) => !a.bankBalance && !(a.commitments || []).length
  && (a.cashLocations || []).every((c) => starter(c.name, c.amount))
  && (a.recurring || []).every((r) => starter(r.name, r.amount))
  && (a.ledger || []).every((l) => l.source === 'recurring' && starter(l.party, l.amount));

const base = () => (window.location.hostname.includes('localhost') ? 'http://localhost:5000' : (window.__VOYAGE_API__ || 'https://voyage-crm.onrender.com'));
export const bookApi = (key) => async (method, body) => {
  const token = localStorage.getItem('token');
  if (!token) return { status: 401, body: {} };
  const res = await fetch(`${base()}/api/books/${key}`, {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const toast = (m) => window.veToast && window.veToast(m, 'warning');

export const accountsBook = createBook({
  localKey: 'travelcrm_accounts', defaults: defaultAccounts, api: bookApi('accounts'), isFresh: onlyStarterRows,
  onClash: (c) => toast(`Also changed on another device just now: ${clashText(c)}. Your value was kept, please check it.`),
});
export const vendorNotesBook = createBook({ localKey: 'voyage_v2_vendor_notes', defaults: () => ({}), api: bookApi('vendor_notes'), autoCombine: true });
