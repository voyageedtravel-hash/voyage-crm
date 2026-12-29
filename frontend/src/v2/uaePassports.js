// Dubai / UAE bookings: whose passport has come, who is ECR, and what the visa costs.
// Pure functions. Passport pictures are read once and never stored.

export const UAE_FEES = { base: 7000, ecr: 850 }; // our cost per person, INR
const UAE = /\b(dubai|abu ?dhabi|sharjah|ajman|ras al khaimah|fujairah|u\.?a\.?e|emirates|dxb)\b/i;

export const isUaeTrip = (deal) => {
  const stays = ((deal && deal.hotelVendors) || []).flatMap((h) => (h ? [h.city, h.country] : []));
  return UAE.test([deal && deal.destination, ...stays].filter(Boolean).join(' | '));
};

export const feesOf = (deal) => {
  const f = (deal && deal.uaeVisaFees) || {};
  const num = (v, d) => (v === '' || v == null || !Number.isFinite(Number(v)) || Number(v) < 0 ? d : Number(v));
  return { base: num(f.base, UAE_FEES.base), ecr: num(f.ecr, UAE_FEES.ecr) };
};

const isIndian = (t) => !t.nationality || /^ind/i.test(String(t.nationality).trim());
export const nameOf = (t) => [t.salutation, t.firstName, /^lnu$/i.test(t.lastName || '') ? '' : t.lastName].filter(Boolean).join(' ').trim();

/** One person: is the passport in, and is it ECR ('yes', 'no' or '' = not known yet). */
export function statusOf(t) {
  const passport = !t.idType || t.idType === 'Passport';
  const front = t.ppFront != null ? !!t.ppFront : passport && !!t.passportNo; // scanned before this desk existed
  const needBack = isIndian(t);
  const back = !needBack || !!t.ppBack;
  const ecr = !needBack && !t.ecr ? 'no' : t.ecr === 'yes' || t.ecr === 'no' ? t.ecr : '';
  return { front, back, needBack, received: front && back, ecr };
}

/** People we arrange the visa for. Joining Direct groups that arrange their own are left out. */
export function summary(deal) {
  const jd = deal.jd && deal.jd.enabled && (deal.jd.groups || []).length ? deal.jd.groups : null;
  const heads = (g) => (Number(g.adults) || 0) + (Number(g.children) || 0) + (Number(g.infants) || 0);
  const own = new Set((jd || []).filter((g) => g.visa === 'self').map((g) => g.id));
  const people = (deal.travellers || []).filter((t) => t && !own.has(t.jdGroup)).map((t) => ({ t, ...statusOf(t) }));
  const pax = jd ? jd.filter((g) => !own.has(g.id)).reduce((s, g) => s + heads(g), 0) : heads(deal);
  const total = Math.max(pax, people.length);
  const count = (f) => people.filter(f).length;
  const received = count((p) => p.received), ecr = count((p) => p.ecr === 'yes'), nonEcr = count((p) => p.ecr === 'no');
  const unknown = total - ecr - nonEcr;
  const fees = feesOf(deal);
  const cost = total * fees.base + ecr * fees.ecr;
  return { people, pax, total, received, pending: total - received, half: count((p) => p.front !== p.back && p.needBack), unnamed: total - people.length, ecr, nonEcr, unknown, fees, cost, maxCost: cost + unknown * fees.ecr };
}

/* ── reading pages ── */
export const PASSPORT_PAGES_PROMPT = `You read passport pages for an Indian travel agency that must know which passports are ECR. Several files may be attached; each may show the FRONT data page (photo, name, passport number, machine-readable lines), the BACK or last page (father, mother, spouse, address, file number), or both, for one or more people. Output ONLY valid JSON, no markdown: {"pages":[{"file":number,"side":"front|back|other","firstName":string,"lastName":string,"salutation":"Mr|Mrs|Ms|Mstr|Miss|","dob":"YYYY-MM-DD","passportNo":string,"passportIssue":"YYYY-MM-DD","passportExpiry":"YYYY-MM-DD","nationality":string,"topVisible":boolean,"ecr":"yes|no|unclear","ecrText":string}]}. RULES: (1) One entry per passport page, in the order seen. "file" is the position of the attached file, starting at 1. If one picture shows both pages, give two entries with the same file number. (2) Copy names, numbers and dates exactly as printed; anything not visible is an empty string. Never guess. If there is no surname, lastName is "LNU". On a back page do NOT put the father's, mother's or spouse's name in firstName or lastName; leave them empty. (3) passportNo on a back page: only if this passport's own number is visible there, never the old passport number or the file number. (4) ECR status is printed on the back page at the very top, just above "Name of Father / Legal Guardian", or stamped. ecr = "yes" only if the words "Emigration Check Required" or "ECR" are really there; put those exact words in ecrText. "Emigration Check Not Required" or "ECNR" means "no". (5) topVisible = true only if the area above the father's name is fully inside the picture and sharp enough to read. If topVisible is true and nothing about emigration is printed, ecr = "no". If that area is cut off, covered, blurred or too dark, ecr = "unclear". (6) For a front page use ecr = "unclear" unless an ECR note is visible on it. (7) Aadhaar cards, tickets, photos and passport covers are side "other".`;

const clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const nameKey = (t) => `${t.firstName || ''} ${/^lnu$/i.test(t.lastName || '') ? '' : t.lastName || ''}`.toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const SAYS_NOT = /not\s+required|\becnr\b|non[\s-]*ecr/i;
const SAYS_ECR = /emigration\s+check\s+required|\becr\b/i;

/** What a page really tells us. The printed words win over the model's own verdict. */
export function pageEcr(p) {
  const words = String(p.ecrText || '');
  if (SAYS_NOT.test(words)) return 'no';
  if (SAYS_ECR.test(words)) return 'yes';
  if (p.side === 'back' && p.ecr === 'no' && p.topVisible === true) return 'no';
  return '';
}

/**
 * Sort the pages read into people. `pages` carry an absolute file number.
 * Returns { people, backs, others }: each back page names the person it
 * belongs to (`person`), with `sure` false when it was matched by order only.
 */
export function buildReview(pages, travellers) {
  const people = (travellers || []).map((t) => ({ key: t.id, t, front: null, isNew: false }));
  const backs = [], others = [];
  const byNo = (no) => clean(no) && people.find((p) => clean((p.front && p.front.passportNo) || p.t.passportNo) === clean(no));
  const list = (pages || []).map((p, i) => ({ ...p, i }));
  list.filter((p) => p.side === 'front').forEach((p) => {
    // Same number, or same name on a traveller who has no other number yet.
    const same = byNo(p.passportNo) || (nameKey(p) && people.find((x) => nameKey(x.t) === nameKey(p) && (!clean(x.t.passportNo) || !clean(p.passportNo))));
    if (same) { same.front = p; same.file = p.file; same.at = p.i; return; }
    people.push({ key: `new_${p.i}`, t: { firstName: p.firstName, lastName: p.lastName, salutation: p.salutation, nationality: p.nationality }, front: p, file: p.file, at: p.i, isNew: true });
  });
  list.filter((p) => p.side === 'back').forEach((p) => backs.push({ page: p, person: '', sure: false }));
  const taken = (key) => backs.some((b) => b.person === key);
  const give = (b, x, sure) => { if (x && !taken(x.key)) { b.person = x.key; b.sure = sure; } };
  backs.forEach((b) => give(b, byNo(b.page.passportNo), true));
  // Both pages in one picture or PDF, one person in it.
  backs.filter((b) => !b.person).forEach((b) => {
    const here = people.filter((x) => x.front && x.file === b.page.file);
    if (here.length === 1) give(b, here[0], true);
  });
  // Otherwise the front read just before (or just after) it. The person checks these.
  backs.filter((b) => !b.person).forEach((b) => {
    if (clean(b.page.passportNo)) return; // it names a passport we do not have
    const free = people.filter((x) => x.front && !taken(x.key) && !x.t.ppBack);
    give(b, free.filter((x) => x.at < b.page.i).pop() || free.find((x) => x.at === b.page.i + 1), false);
  });
  const waiting = people.filter((x) => !x.isNew && !x.front && !taken(x.key) && statusOf(x.t).front && !x.t.ppBack);
  const loose = backs.filter((b) => !b.person && !clean(b.page.passportNo));
  if (loose.length === 1 && waiting.length === 1) give(loose[0], waiting[0], false);
  list.filter((p) => p.side !== 'front' && p.side !== 'back').forEach((p) => others.push(p));
  return { people, backs, others };
}

/** The deal's traveller list after the reviewed pages are saved. */
export function applyReview(review, travellers, newId, now) {
  const ecrFor = (x) => {
    const said = [x.front && pageEcr({ ...x.front, side: 'front' }), ...review.backs.filter((b) => b.person === x.key).map((b) => b.ecr || pageEcr(b.page))].filter(Boolean);
    return said.includes('yes') ? 'yes' : said.includes('no') ? 'no' : '';
  };
  const out = (travellers || []).slice();
  review.people.forEach((x, i) => {
    const back = review.backs.some((b) => b.person === x.key);
    if (!x.front && !back) return;
    const f = x.front || {};
    const prev = x.isNew ? {} : out.find((t) => t.id === x.key) || {};
    const keep = (k, v) => prev[k] || v || '';
    const next = { ...prev, ...(x.front ? {
      firstName: keep('firstName', f.firstName), lastName: keep('lastName', f.lastName || 'LNU'), salutation: keep('salutation', f.salutation || 'Mr'),
      dob: keep('dob', f.dob), idType: 'Passport', nationality: keep('nationality', f.nationality || 'Indian'),
      passportNo: f.passportNo || prev.passportNo || '', passportIssue: f.passportIssue || prev.passportIssue || '', passportExpiry: f.passportExpiry || prev.passportExpiry || '', ppFront: true,
    } : {}), ...(back ? { ppBack: true } : {}), ppAt: now };
    const ecr = ecrFor(x); if (ecr) next.ecr = ecr;
    if (x.isNew) out.push({ id: newId(i), isLead: false, type: ageType(f.dob, now), ...next });
    else { const at = out.findIndex((t) => t.id === x.key); if (at >= 0) out[at] = next; }
  });
  return out;
}

function ageType(dob, now) {
  const d = new Date(dob), n = new Date(now);
  if (!dob || Number.isNaN(d.getTime())) return 'Adult';
  const years = (n - d) / 31557600000;
  return years < 2 ? 'Infant' : years < 12 ? 'Child' : 'Adult';
}

/* ── the visa line of the booking ── */
export const visaLine = (deal) => (deal.visaVendors || []).find((v) => v.uaeVisa) || (deal.visaVendors || []).find((v) => UAE.test(v.name || ''));

export function withVisaCost(deal, cost, id) {
  const cur = visaLine(deal);
  if (!cur) return [...(deal.visaVendors || []), { id, name: 'Dubai Visa', uaeVisa: true, currency: 'INR', exchangeRate: 1, costPrice: cost, sellingPrice: 0, visaStatus: 'Not Applied', vendorName: '', paxPricing: false, paxRates: {}, payments: [] }];
  const rate = cur.currency && cur.currency !== 'INR' ? Number(cur.exchangeRate) || 0 : 1;
  return deal.visaVendors.map((v) => (v === cur ? { ...v, uaeVisa: true, costPrice: cost, sellingPrice: Math.round((Number(v.sellingPrice) || 0) * rate), currency: 'INR', exchangeRate: 1, paxPricing: false, paxRates: {} } : v));
}

/* ── Excel ── */
const TICK = '✓';
const day = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };

/** Sheet content for one or many bookings. A tick typed in the ECR column adds the ECR fee. */
export function passportSheet(deals, clientOf) {
  const head = ['Booking no.', 'Client', 'Travel dates', 'No.', 'Passenger', 'Passport no.', 'Date of birth', 'Expiry', 'PPT received', 'ECR', 'Visa cost (INR)'];
  const rows = [];
  deals.forEach((deal) => {
    const s = summary(deal);
    const same = [deal.dealNumber || '', clientOf(deal), deal.travelDates || ''];
    for (let i = 0; i < s.total; i += 1) {
      const p = s.people[i], r = rows.length + 2;
      const ecr = p && p.ecr === 'yes';
      const got = !p || (!p.front && !(p.needBack && p.back)) ? '' : p.received ? TICK : p.front ? 'Back page pending' : 'Front page pending';
      rows.push([...same, i + 1, p ? nameOf(p.t) : '', p ? p.t.passportNo || '' : '', p ? day(p.t.dob) : '', p ? day(p.t.passportExpiry) : '', got,
        ecr ? TICK : p && p.received && !p.ecr ? 'Check' : '', { f: `${s.fees.base}+IF(J${r}="${TICK}",${s.fees.ecr},0)`, v: s.fees.base + (ecr ? s.fees.ecr : 0) }]);
    }
  });
  const last = rows.length + 1, sum = (i, f) => rows.reduce((a, r) => a + f(r[i]), 0);
  const total = ['Total', '', '', rows.length, '', '', '', '',
    { f: `COUNTIF(I2:I${last},"${TICK}")`, v: sum(8, (v) => (v === TICK ? 1 : 0)) },
    { f: `COUNTIF(J2:J${last},"${TICK}")`, v: sum(9, (v) => (v === TICK ? 1 : 0)) },
    { f: `SUM(K2:K${last})`, v: sum(10, (c) => c.v) }];
  return { head, rows, total, widths: [14, 22, 24, 6, 28, 15, 13, 13, 18, 8, 16], center: [3, 8, 9] };
}
