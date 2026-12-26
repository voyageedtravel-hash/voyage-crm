/**
 * Vega, the CRM's assistant: reads the deals and answers from them. Pure
 * functions, so every number can be tested. Anything it does not understand
 * returns null, and the screen then asks the AI service instead.
 *
 * A fact is one deal: { id, name, no, phone, email, dest, booked, cancelled,
 * start, end (day numbers), sell, due, vendorDue, profit, bookedDay, touched,
 * hot, vendors: [{ name, due }] }
 */
const DAY = 86400000;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const todayNo = (d = new Date()) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
const parts = (n) => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay() }; };
export const dayText = (n) => { const x = parts(n); return `${x.d} ${cap(MONTHS[x.m]).slice(0, 3)}`; };
export const money = (n) => {
  const v = Math.round(Math.abs(n)), s = n < -0.5 ? '−' : '';
  if (v >= 1e7) return `${s}₹${(v / 1e7).toFixed(2).replace(/\.?0+$/, '')} crore`;
  if (v >= 1e5) return `${s}₹${(v / 1e5).toFixed(2).replace(/\.?0+$/, '')} lakh`;
  return `${s}₹${v.toLocaleString('en-IN')}`;
};
export const inDays = (n, today) => { const k = n - today; return k === 0 ? 'today' : k === 1 ? 'tomorrow' : k === -1 ? 'yesterday' : k > 0 ? `in ${k} days` : `${-k} days ago`; };
const count = (n, w, many) => `${n} ${n === 1 ? w : many || `${w}s`}`;
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
const words = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean);

const near = (a, b) => { // one letter wrong, missing or extra
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i += 1;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
};
const TITLES = new Set(['mr', 'mrs', 'ms', 'dr', 'miss', 'family', 'group', 'guest', 'esteemed', 'visitor', 'the', 'and', 'website', 'unknown', 'client', 'lead', 'new', 'test']);
const nameWords = (f) => words(f.name).filter((w) => w.length > 2 && !TITLES.has(w));

/** Deals whose client is named in the question, best match first. */
export function named(q, facts) {
  const ask = words(q), compact = ask.join('').replace(/-/g, '');
  const byNo = facts.filter((f) => f.no && compact.includes(String(f.no).toLowerCase().replace(/[^a-z0-9]/g, '')));
  if (byNo.length) return byNo;
  const scored = facts.map((f) => {
    const own = nameWords(f);
    return { f, hit: own.filter((w) => ask.some((a) => a === w)).length * 2 + own.filter((w) => !ask.includes(w) && ask.some((a) => near(a, w))).length };
  }).filter((x) => x.hit);
  const best = Math.max(0, ...scored.map((x) => x.hit));
  return scored.filter((x) => x.hit === best).map((x) => x.f).sort((a, b) => (b.touched || 0) - (a.touched || 0));
}

/** The stretch of time a question is about, as day numbers. */
export function period(q, today) {
  const s = ` ${words(q).join(' ')} `, t = parts(today), has = (re) => re.test(s);
  const month = (y, m) => ({ from: Math.round(Date.UTC(y, m, 1) / DAY), to: Math.round(Date.UTC(y, m + 1, 0) / DAY) });
  if (has(/ (day after tomorrow|parso|parson) /)) return { from: today + 2, to: today + 2, label: 'the day after tomorrow' };
  if (has(/ (today|aaj|aj) /)) return { from: today, to: today, label: 'today' };
  if (has(/ (tomorrow|kal) /)) return { from: today + 1, to: today + 1, label: 'tomorrow' };
  const monday = today - ((t.w + 6) % 7);
  if (has(/ (next week|agle hafte|agla hafta) /)) return { from: monday + 7, to: monday + 13, label: 'next week' };
  if (has(/ (week|hafte|hafta) /)) return { from: monday, to: monday + 6, label: 'this week' };
  if (has(/ (next month|agle mahine|agla mahina) /)) return { ...month(t.y, t.m + 1), label: 'next month' };
  if (has(/ (last month|pichle mahine|pichla mahina) /)) return { ...month(t.y, t.m - 1), label: 'last month' };
  if (has(/ (month|mahine|mahina) /)) return { ...month(t.y, t.m), label: 'this month' };
  if (has(/ (year|saal) /)) return { from: Math.round(Date.UTC(t.y, 0, 1) / DAY), to: Math.round(Date.UTC(t.y, 11, 31) / DAY), label: 'this year' };
  const m = MONTHS.findIndex((x) => new RegExp(` (${x}|${x.slice(0, 3)}) `).test(s) && !(x === 'may' && !/ in may | may (bookings|trips|departures) /.test(s)));
  if (m >= 0) { const y = (s.match(/ (20\d\d) /) || [])[1]; const yy = y ? +y : m < t.m - 5 ? t.y + 1 : t.y; return { ...month(yy, m), label: `${cap(MONTHS[m])} ${yy}` }; }
  return null;
}

const PAGES = [['accounts', /accounts?|ledger|hisab|khata/], ['reports', /reports?/], ['flyerstudio', /flyers?/], ['vendors', /vendors?( page| list)?/], ['clients', /clients?( page| list)?/], ['visa', /visas?/], ['tasks', /tasks?/], ['proposals', /proposals?/], ['live', /live( bookings?)?/], ['travelled', /travell?ed/], ['deals', /bookings?/], ['leads', /quer(y|ies)|leads?|enquir(y|ies)/], ['dashboard', /home|dashboard/], ['lmsStudents', /students?/]];
const OPEN = /\b(open|show|go|goto|kholo|khol|dikhao|dikha|le chalo|take)\b/;
const row = (f, sub, value, tone) => ({ id: f.id, title: f.name, sub, value, tone });
const list = (l, n = 6) => l.slice(0, n);
const trip = (f, today) => [f.dest, f.start != null ? `${dayText(f.start)}${f.start >= today ? `, ${inDays(f.start, today)}` : ''}` : ''].filter(Boolean).join(', ');

/** Answers { say, rows, go } or null when it does not understand. */
export function answer(question, facts, today = todayNo()) {
  const q = words(question).join(' ');
  if (!q) return null;
  const has = (re) => re.test(q), live = facts.filter((f) => !f.cancelled), booked = live.filter((f) => f.booked);
  const p = period(q, today), within = (n) => n != null && p && n >= p.from && n <= p.to;

  if (has(/^(hi|hello|hey|namaste|good (morning|evening|afternoon))( vega)?$/)) return { say: 'Hello. Ask me about a client, a payment, a departure, or tell me what to open.', rows: [] };
  if (has(/\b(new|naya|nayi|nai|add|create|banao)\b/) && has(/\b(query|lead|enquiry|client|booking)\b/) && !named(q, facts).length) return { say: 'Opening a new query.', rows: [], go: { new: true } };

  // About one client
  const who = named(q, facts);
  if (who.length) {
    const open = who.filter((f) => !f.cancelled), l = open.length ? open : who, f = l[0];
    if (has(/\b(proposal|pdf|itinerary|quote|quotation)\b/) && l.length === 1) return { say: `Opening the proposal for ${f.name}.`, rows: [], go: { proposal: f.id } };
    if (has(/\b(due|dues|balance|pending|paid|pay|payment|payments|paisa|paise|baki|baaki|kitna|kitne|owe|owes|lena|dena|profit|cost|price)\b/)) {
      const o = l.find((x) => x.due > 0.5) || f;
      const say = !o.booked ? `${o.name} has not booked yet. The quote stands at ${money(o.sell)}.`
        : o.due > 0.5 ? `${o.name} still has to pay ${money(o.due)} out of ${money(o.sell)}.` : `${o.name} has paid in full, ${money(o.sell)}.`;
      return { say: `${say}${o.booked && has(/\b(vendor|vendors|supplier|cost|dena|profit)\b/) ? ` We owe vendors ${money(o.vendorDue)}, and the profit is ${money(o.profit)}.` : ''}`, rows: l.map((x) => row(x, trip(x, today), x.booked ? (x.due > 0.5 ? `${money(x.due)} due` : 'Paid') : money(x.sell), x.due > 0.5 && x.booked ? 'due' : '')) };
    }
    if (has(/\b(when|kab|date|dates|travel|travelling|flying|jaa|ja)\b/) && f.start != null) return { say: `${f.name}: ${f.dest}, ${dayText(f.start)}${f.end != null && f.end !== f.start ? ` to ${dayText(f.end)}` : ''}${f.start >= today ? `, ${inDays(f.start, today)}` : ''}.`, rows: l.map((x) => row(x, trip(x, today), money(x.sell))) };
    if (l.length === 1) return { say: `Opening ${f.name}.`, rows: [], go: { deal: f.id } };
    return { say: `${count(l.length, 'deal')} for that name. Which one?`, rows: list(l, 8).map((x) => row(x, trip(x, today), money(x.sell))) };
  }

  // Money we owe
  const vendorNames = [...new Set(booked.flatMap((f) => f.vendors.map((v) => v.name)))];
  const vendor = vendorNames.find((v) => { const w = words(v).filter((x) => x.length > 3); return w.length && w.every((x) => words(q).some((a) => near(a, x))); });
  if (vendor || (has(/\b(vendor|vendors|supplier|suppliers|hotel walo)\b/) && has(/\b(due|dues|owe|pay|dena|pending|balance|baki|baaki|kitna|payment|payments)\b/)) || has(/\bwe owe\b|\bkisko (paisa|paise|payment)?\s*dena\b/)) {
    const owed = new Map();
    booked.forEach((f) => f.vendors.forEach((v) => { if (v.due > 0.5 && (!vendor || v.name === vendor)) owed.set(v.name, [...(owed.get(v.name) || []), { f, due: v.due }]); }));
    const all = [...owed].map(([name, l]) => ({ name, l, due: sum(l, (x) => x.due) })).sort((a, b) => b.due - a.due), total = sum(all, (x) => x.due);
    if (vendor) return { say: total > 0.5 ? `We owe ${vendor} ${money(total)} on ${count(all[0].l.length, 'booking')}.` : `Nothing is due to ${vendor}.`, rows: (all[0] ? all[0].l : []).sort((a, b) => b.due - a.due).slice(0, 8).map((x) => row(x.f, trip(x.f, today), money(x.due), 'due')) };
    return { say: total > 0.5 ? `We owe ${count(all.length, 'vendor')} ${money(total)}. The largest is ${all[0].name}, ${money(all[0].due)}.` : 'No vendor payments are due.', rows: list(all).map((x) => ({ title: x.name, sub: count(x.l.length, 'booking'), value: money(x.due), tone: 'due', ask: `How much do we owe ${x.name}` })), go: null };
  }
  // Performance
  // "Which", "why" and advice need thought, not a list.
  if (has(/\b(which|best|worst|why|kyu|kyun|compare|suggest|advice|advise|idea|ideas|should i|kaunsa|konsa|strategy)\b/) && !has(/\b(follow|call|owe|owes|travel|travelling)\b/)) return null;
  if (has(/\b(profit|sales|sale|revenue|business|kamaya|kamai|earn|earned|turnover|margin)\b/) || (has(/\b(how many|kitni|kitne)\b/) && has(/\bbookings?\b/))) {
    const r = p || period('this month', today), l = booked.filter((f) => f.bookedDay != null && f.bookedDay >= r.from && f.bookedDay <= r.to);
    return { say: l.length ? `${cap(r.label)}: ${count(l.length, 'booking')} worth ${money(sum(l, (f) => f.sell))}, with ${money(sum(l, (f) => f.profit))} profit before GST.` : `No bookings ${r.label === 'this month' ? 'yet this month' : `for ${r.label}`}.`, rows: list([...l].sort((a, b) => b.profit - a.profit)).map((f) => row(f, trip(f, today), `${money(f.profit)} profit`)) };
  }
  // Money to come in
  if (has(/\b(due|dues|owe|owes|pending|balance|baki|baaki|aana|aane|lena|collect|collection|receivable|outstanding|payment|payments)\b/)) {
    const l = booked.filter((f) => f.due > 0.5 && (!p || within(f.start))).sort((a, b) => (a.start == null) - (b.start == null) || Math.abs(a.start - today) - Math.abs(b.start - today));
    return { say: l.length ? `${count(l.length, 'client')} still ${l.length === 1 ? 'has' : 'have'} to pay ${money(sum(l, (f) => f.due))}${p ? ` for trips starting ${p.label}` : ''}.` : `No client payments are pending${p ? ` for trips starting ${p.label}` : ''}.`, rows: list(l, 8).map((f) => row(f, trip(f, today), money(f.due), 'due')) };
  }
  // Who needs a call
  if (has(/\b(hot|follow|followup|followups|follow-up|follow-ups|call|urgent|waiting|cold|stale)\b/)) {
    const l = waiting(live, today);
    return { say: l.length ? `${count(l.length, 'quote')} ${l.length === 1 ? 'is' : 'are'} waiting for an answer. Start with ${l[0].name}, ${money(l[0].sell)}.` : 'No quotes are waiting for an answer.', rows: list(l, 8).map((f) => row(f, trip(f, today), money(f.sell))) };
  }
  // Departures
  if (has(/\b(travel|travelling|traveling|flying|flies|fly|depart|departing|departure|departures|leaving|leave|leaves|trip|trips|jaa|ja|jaane|jayenge|nikal|arriving|returning)\b/)) {
    const r = p || { from: today, to: today + 14, label: 'in the next two weeks' };
    const past = r.to < today, l = booked.filter((f) => f.start != null && f.start >= (past ? r.from : Math.max(r.from, today)) && f.start <= r.to).sort((a, b) => a.start - b.start);
    const away = past || r.from > today ? [] : booked.filter((f) => f.start != null && f.start < today && (f.end == null ? f.start : f.end) >= today);
    const also = away.length ? ` ${count(away.length, 'client')} ${away.length === 1 ? 'is' : 'are'} already travelling.` : '', when = r.label === 'this week' ? 'later this week' : r.label;
    if (past) return { say: `${count(l.length, 'trip')} left ${r.label}.`, rows: list(l, 8).map((f) => row(f, trip(f, today), money(f.sell))) };
    return { say: l.length ? `${count(l.length, 'trip')} ${l.length === 1 ? 'leaves' : 'leave'} ${/^[A-Z]/.test(r.label) ? `in ${r.label}` : when}. ${l[0].name}${l.length > 1 ? ' goes first' : ' goes'} to ${l[0].dest}, ${inDays(l[0].start, today)}.${also}` : `No trips leave ${/^[A-Z]/.test(r.label) ? `in ${r.label}` : when}.${also}`, rows: list([...l, ...away], 8).map((f) => row(f, trip(f, today), f.due > 0.5 ? `${money(f.due)} due` : 'Paid', f.due > 0.5 ? 'due' : '')) };
  }
  const page = PAGES.find(([, re]) => new RegExp(`\\b(${re.source})\\b`).test(q));
  const bare = page && q.replace(new RegExp(`\\b(${page[1].source})\\b`), '').replace(/\b(open|show|go|goto|to|the|me|my|page|kholo|khol|dikhao|dikha|do|please|all|mera|meri|mere)\b/g, '').trim() === '';
  if (page && (bare || (has(OPEN) && q.split(' ').length < 5 && !live.some((f) => words(f.dest).some((w) => w.length > 3 && words(q).includes(w)))))) return { say: `Opening ${page[0] === 'leads' ? 'queries' : page[0] === 'deals' ? 'bookings' : page[0] === 'flyerstudio' ? 'Flyer Studio' : page[0] === 'lmsStudents' ? 'students' : page[0]}.`, rows: [], go: { page: page[0] } };
  // A destination
  const places = words(q).filter((w) => w.length > 3 && live.some((f) => words(f.dest).includes(w)));
  if (places.length) {
    const at = live.filter((f) => places.some((w) => words(f.dest).includes(w)) && (!p || within(f.start))), b = at.filter((f) => f.booked), o = at.filter((f) => !f.booked);
    return { say: `${cap(places[0])}${p ? `, ${p.label}` : ''}: ${count(b.length, 'booking')} worth ${money(sum(b, (f) => f.sell))} and ${count(o.length, 'open query', 'open queries')}.`, rows: list([...at].sort((x, y) => (y.touched || 0) - (x.touched || 0)), 8).map((f) => row(f, `${f.booked ? 'Booked' : 'Query'}${f.start != null ? `, ${dayText(f.start)}` : ''}`, money(f.sell))) };
  }
  return null;
}

/** Quotes given, not booked, untouched for two days or more and still ahead of us. */
export const waiting = (facts, today) => facts.filter((f) => !f.booked && !f.cancelled && f.sell > 0 && f.touched != null && today - f.touched >= 2 && today - f.touched <= 45 && (f.start == null || f.start >= today)).sort((a, b) => b.hot - a.hot || b.sell - a.sell);

/** What matters now: one headline, and lines that open what they mention. */
export function briefing(facts, today = todayNo()) {
  const live = facts.filter((f) => !f.cancelled), booked = live.filter((f) => f.booked);
  const away = booked.filter((f) => f.start != null && f.start <= today && (f.end == null ? f.start : f.end) >= today);
  const next = booked.filter((f) => f.start != null && f.start > today).sort((a, b) => a.start - b.start);
  const soon = next.filter((f) => f.start <= today + 14), owing = [...away, ...soon].filter((f) => f.due > 0.5), quotes = waiting(live, today);
  const lines = [];
  if (away.length) lines.push({ text: `${away.length === 1 ? `${away[0].name} is` : `${count(away.length, 'client')} are`} travelling right now`, ask: 'trips', id: away.length === 1 ? away[0].id : null });
  if (owing.length) lines.push({ text: `${money(sum(owing, (f) => f.due))} is due from ${owing.length === 1 ? owing[0].name : `${owing.length} clients`} travelling now or within two weeks`, ask: 'pending payments', id: owing.length === 1 ? owing[0].id : null, tone: 'due' });
  if (quotes.length) lines.push({ text: `${count(quotes.length, 'quote')} ${quotes.length === 1 ? 'is' : 'are'} waiting for an answer, worth ${money(sum(quotes, (f) => f.sell))}`, ask: 'who should I follow up' });
  const head = next.length ? `${next[0].name} ${next[0].start - today <= 1 ? 'leaves' : 'is next to leave'} for ${next[0].dest || 'their trip'}, ${inDays(next[0].start, today)}.`
    : quotes.length ? `${quotes[0].name} is waiting for your call.` : live.length ? 'No departures are coming up.' : 'Add your first query to begin.';
  return { head, lines, next, away };
}

/** Matches while typing: name, deal number, place, vendor, phone, email. */
export function suggest(text, facts) {
  const t = String(text || '').trim().toLowerCase();
  if (t.length < 2) return [];
  const k = t.replace(/[-\s]/g, ''), digits = t.replace(/\D/g, '');
  return facts.map((f) => {
    const name = f.name.toLowerCase(), no = String(f.no || '').toLowerCase().replace(/[-\s]/g, '');
    const s = no && no === k ? 100 : name.startsWith(t) ? 90 : name.split(/\s+/).some((w) => w.startsWith(t)) ? 85 : no && k.length > 2 && no.includes(k) ? 80 : digits.length > 4 && String(f.phone || '').replace(/\D/g, '').includes(digits) ? 70
      : name.includes(t) ? 60 : String(f.dest || '').toLowerCase().includes(t) ? 45 : f.vendors.some((v) => v.name.toLowerCase().includes(t)) ? 40 : String(f.email || '').toLowerCase().includes(t) ? 35 : 0;
    return { f, s: s && s + (f.touched || 0) / 1e6 };
  }).filter((x) => x.s).sort((a, b) => b.s - a.s).slice(0, 6).map((x) => x.f);
}
/** A short table of deals for the AI service. No phone numbers or emails. */
export const forAI = (facts, today) => [`Today is ${dayText(today)} ${parts(today).y}. One deal per line: client | number | place | dates | state | selling | client owes | vendor owes | profit`,
  ...facts.filter((f) => !f.cancelled).sort((a, b) => (b.touched || 0) - (a.touched || 0)).slice(0, 90).map((f) => [f.name, f.no, f.dest, f.start != null ? `${dayText(f.start)}${f.end != null ? `-${dayText(f.end)}` : ''} ${parts(f.start).y}` : '', f.booked ? 'booked' : 'query', Math.round(f.sell), f.booked ? Math.round(f.due) : 0, Math.round(f.vendorDue), Math.round(f.profit)].join(' | '))].join('\n');
