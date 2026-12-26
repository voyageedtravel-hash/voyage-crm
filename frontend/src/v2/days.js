/**
 * Splits a typed or pasted itinerary into days. Pure functions, no React.
 * A day can start with "Day 1", "1st Day", or a date: "26 January | ...",
 * "26 Jan - ...", "Sat, 26 Jan 2027: ...", "January 26", "26/01/2027".
 * Text with no headings at all is never dropped.
 */
const DAY_RE = /^(?:day[\s-]*\d+|\d+(?:st|nd|rd|th)?\s+day)\b/i;
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?';
const WD = '(?:mon|tue|wed|thu|fri|sat|sun)(?:[a-z]*day|s|rs?)?\\b';
const NUM = '\\d{1,2}(?:st|nd|rd|th)?';
const YR = "(?:[\\s,]+\\d{4}|-\\d{2,4}|\\s*['’]\\d{2})(?![\\d:])";
const DATE_RE = new RegExp(`^(?:date\\s*[:\\-–]\\s*)?(?:${WD}[\\s,.\\-–]*)?(`
  + `${NUM}(?:\\s*(?:-|–|to|&)\\s*${NUM})?[\\s-]*${MON}(?:${YR})?`
  + `|${MON}\\s+${NUM}(?![\\d:])(?:${YR})?`
  + '|\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}'
  + `)(?:[\\s,]*\\(?${WD}\\)?)?`, 'i');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_MS = 86400000;

const strip = (l) => l.trim().replace(/^[#*>_\s-]+/, '').replace(/\*\*/g, '').trim();
const isBullet = (l) => /^\s*(?:[-–—•·▪●✓✔]|\*(?!\*))/.test(l);

/** { date, rest } when a line starts with a date heading, else null. */
export function dateHeading(line) {
  const l = strip(String(line || ''));
  const m = l.match(DATE_RE);
  if (!m) return null;
  const after = l.slice(m[0].length);
  // Heading: date alone, date + separator, or date + a capitalised title.
  if (after.trim() && !/^\s*[|:\-–—(,•/]/.test(after) && !/^\s+[A-Z]/.test(after)) return null;
  return { date: m[0].replace(/^date\s*[:\-–]\s*/i, '').trim(), rest: after.replace(/^[\s|:\-–—,•/]+/, '').trim() };
}

/** Whole-day number of a heading date. A missing year is taken from nearDay (the trip start). */
export function headingDay(date, nearDay) {
  const s = String(date || '').toLowerCase();
  let d, mo, y;
  let m = s.match(/(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/);
  if (m) { d = +m[1]; mo = +m[2] - 1; y = +m[3]; } else {
    const w = s.match(new RegExp(MON, 'i'));
    if (!w) return null;
    mo = MONTHS.indexOf(w[0].slice(0, 3));
    m = s.match(/\d{1,2}(?!\d)/); d = m && +m[0];
    const yy = s.slice(w.index).match(/(\d{4})|['’-](\d{2})(?!\d)/); y = yy ? +(yy[1] || yy[2]) : null;
  }
  if (!d || d > 31 || mo < 0 || mo > 11) return null;
  if (y != null) return Math.round(Date.UTC(y < 100 ? 2000 + y : y, mo, d) / DAY_MS);
  if (nearDay == null) return null;
  const y0 = new Date(nearDay * DAY_MS).getUTCFullYear();
  return [y0 - 1, y0, y0 + 1].map((v) => Math.round(Date.UTC(v, mo, d) / DAY_MS)).sort((a, b) => Math.abs(a - nearDay) - Math.abs(b - nearDay))[0];
}

function scan(text) {
  const src = String(text || '').split(/\r?\n/);
  const lines = src.map((l) => ({ t: strip(l), b: isBullet(l) })).filter((l) => l.t);
  const byDay = lines.map((l) => DAY_RE.test(l.t));
  const byDate = lines.map((l) => !l.b && !!dateHeading(l.t));
  const n = (a) => a.filter(Boolean).length;
  const mode = n(byDay) && n(byDay) >= n(byDate) ? 'day' : n(byDate) ? 'date' : null;
  return { lines, mode, heads: mode === 'day' ? byDay : byDate, src };
}

/** One string per day; the first line is the heading. */
export function splitDays(text) {
  const { lines, mode, heads, src } = scan(text);
  if (!lines.length) return [];
  if (!mode) {
    if (lines.length <= 15 && !lines.some((l) => l.b)) return lines.map((l) => l.t);
    // No headings: one card per paragraph, or one card with everything.
    const paras = src.join('\n').split(/\n\s*\n/).map((p) => p.split('\n').map(strip).filter(Boolean).join('\n')).filter(Boolean);
    return paras.length > 1 && paras.length <= 31 ? paras : [lines.map((l) => l.t).join('\n')];
  }
  const out = [];
  let last = null;
  lines.slice(heads.indexOf(true)).forEach((l, i) => {
    if (!heads[heads.indexOf(true) + i]) { out[out.length - 1] += '\n' + l.t; return; }
    const h = mode === 'date' ? dateHeading(l.t) : null;
    // Two headings for one date (e.g. one per group) are the same day.
    if (h && last != null && h.date.toLowerCase() === last) { if (h.rest) out[out.length - 1] += '\n' + h.rest; return; }
    last = h ? h.date.toLowerCase() : null;
    out.push(l.t);
  });
  return out;
}

/** Text written before the first heading (a welcome note). */
export function introText(text) {
  const { lines, mode, heads } = scan(text);
  return mode ? lines.slice(0, heads.indexOf(true)).map((l) => l.t).filter((l) => !/^[-*_]{3,}$/.test(l)).join(' ') : '';
}

/** Day numbers and dates for the cards: a skipped date leaves a gap in the numbers. */
export function dayNumbers(days, tripStart) {
  const at = days.map((d) => { const h = dateHeading(String(d).split('\n')[0]); return h ? headingDay(h.date, tripStart) : null; });
  const ok = at.length > 0 && at.every((x, i) => x != null && (i === 0 || x > at[i - 1])) && at[at.length - 1] - at[0] < 60;
  return days.map((_, i) => ({ n: ok ? at[i] - at[0] + 1 : i + 1, day: ok ? at[i] : null }));
}

/** Bullet lines joined into sentences, so they do not run into each other. */
export const joinLines = (lines) => lines.map((l) => l.trim().replace(/^[-–—•*\s]+/, '')).filter(Boolean)
  .map((l, i, a) => (i < a.length - 1 && !/[.!?:;,]$/.test(l) && /^[A-Z]/.test(a[i + 1]) ? l + '.' : l)).join(' ');

const LONG_DATE = /(?:^|\s)[-–—]?\s*((?:mon|tue|wed|thu|fri|sat|sun)[a-z]*day)?,?\s*\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}\s*[-–—]?/i;
/** One day's text -> { date (as typed), title, lines }. */
export function parseDay(text) {
  const lines = String(text || '').split('\n').map((l) => l.replace(/\*\*/g, '').trim()).filter(Boolean);
  let head = (lines.shift() || '').replace(/^[#*>_\s-]*(?:day[\s-]*\d+|\d+(?:st|nd|rd|th)?\s+day)\b\s*[:|\-–—.]*\s*/i, '');
  let date = '';
  const dh = dateHeading(head);
  if (dh) { date = dh.date; head = dh.rest; }
  const paren = !date && head.match(/^\(([^)]{3,30})\)\s*[:\-–]?\s*(.*)$/);
  if (paren) { date = paren[1]; head = paren[2]; }
  const long = !date && head.match(LONG_DATE);
  if (long) { date = long[0].replace(/^[\s\-–—]+|[\s\-–—]+$/g, ''); head = head.replace(LONG_DATE, ' ').replace(/^\s*[-–—:]+\s*/, '').trim(); }
  let body = lines.map((l) => l.replace(/^[-–—•*·▪●✓✔\s]+/, '')).filter(Boolean);
  if (!date && body[0]) { const d2 = dateHeading(body[0]); if (d2 && !d2.rest) { date = d2.date; body = body.slice(1); } }
  if (!head.replace(/[-–—:\s]/g, '')) head = (body.shift() || '');
  // A whole day typed as one long line: first sentence is the title.
  if (head.length > 90) {
    const cut = head.slice(0, 90), dot = cut.lastIndexOf('. '), at = dot > 30 ? dot + 1 : Math.max(cut.lastIndexOf(' '), 30);
    body.unshift(head.slice(at).trim()); head = head.slice(0, at);
  }
  // Long paragraphs read better as short lines.
  body = body.flatMap((l) => (l.length > 220 ? l.replace(/([.!?])\s+(?=[A-Z])/g, "$1\n").split("\n") : [l]));
  return { date, title: head.trim().replace(/[.:]$/, ''), lines: body };
}
