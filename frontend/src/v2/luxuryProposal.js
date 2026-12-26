/**
 * "Signature" proposal: the client PDF laid out like a printed travel book.
 * Pure function. V2Pages prepares the facts (prices, hotels, terms), this file
 * only decides how they look.
 */
import { parseDay, headingDay } from './days';
import { dayNo } from './jd';
import { skyPages, SKY_CSS, FIT, ARC } from './skyBook';

const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const lines = (t) => String(t || '').split(/\n+/).map((x) => x.replace(/^[✅✖•\-–*\s]+/, '').trim()).filter(Boolean);
const plural = (n, w) => `${n} ${w}${Number(n) === 1 ? '' : 's'}`;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dateOf = (n) => { const d = new Date(n * 86400000); return { d: d.getUTCDate(), m: MONTHS[d.getUTCMonth()], y: d.getUTCFullYear(), w: DAYS[d.getUTCDay()] }; };
const short = (v) => { const n = typeof v === 'number' ? v : dayNo(v); if (n == null) return esc(v); const x = dateOf(n); return `${x.d} ${x.m.slice(0, 3)}`; };
/** Existing text blocks without their old inline look, headings or emoji. */
const bare = (html) => String(html || '').replace(/\sstyle="[^"]*"/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '');

// Lines that only repeat what the page already shows: tag lists copied from an
// older proposal ("Breakfast & Transfer Day.") and "Overnight: hotel" lines,
// because each night prints the hotel actually on the deal.
const TAG = '(?:breakfast|lunch|dinner|transfer day|boat|wildlife|shopping|beach|temples|trek|waterfalls)';
const TAGS_ONLY = new RegExp(`^${TAG}(?:\\s*(?:&|,|and|\\+)\\s*${TAG})*[.\\s]*$`, 'i');
const useful = (l, hasHotel) => !TAGS_ONLY.test(l) && !(hasHotel && /^overnight\s*:/i.test(l));

const CSS = `
@page{size:A4;margin:17mm 18mm 19mm;@bottom-left{content:"Voyage-Ed Travels";font:400 8pt Figtree,sans-serif;color:#7b8698}@bottom-right{content:counter(page);font:400 8pt Figtree,sans-serif;color:#7b8698}}
@page cover{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html{background:#dfe4ea}
body{font:400 10.4pt/1.6 Figtree,'Segoe UI',sans-serif;color:#3a475c;-webkit-font-smoothing:antialiased}
.sheet{width:210mm;max-width:100%;margin:0 auto;background:#fff}
.in{padding:16mm 18mm}
b,strong{font-weight:600;color:#10213f}
a{color:inherit}
h1,h2,h3,.disp{font-family:'Bodoni Moda','Figtree',Georgia,serif;font-weight:400;color:#10213f}
h2{font-size:25pt;line-height:1.12;margin:0 0 7mm;break-after:avoid;page-break-after:avoid;letter-spacing:-.2pt}
h3{font-size:15.5pt;line-height:1.22;break-after:avoid}
section{margin:0 0 15mm}
section.new{break-before:page;page-break-before:always}
.keep{break-inside:avoid;page-break-inside:avoid}
.muted{color:#6c788c}
.cover{page:cover;position:relative;height:297mm;display:flex;flex-direction:column;background:#fff;break-after:page;page-break-after:always;overflow:hidden}
.cover .ph{flex:1;min-height:0;background:#10213f}
.cover .ph img{width:100%;height:100%;object-fit:cover;display:block}
.cover .cap{padding:13mm 18mm 14mm;position:relative}
.cover .logo{position:absolute;right:18mm;top:-14mm;background:#fff;padding:4mm 5mm}
.cover .logo img{height:13mm;display:block}
.cover h1{font-size:54pt;line-height:.98;letter-spacing:-1.2pt;max-width:150mm}
.cover .facts{display:flex;gap:10mm;margin-top:10mm;border-top:.6pt solid #10213f;padding-top:4.5mm}
.cover .facts div{flex:1;font-size:10pt;line-height:1.45}
.cover .facts b{display:block;font-weight:400;color:#6c788c}
table{border-collapse:collapse;width:100%}
.glance{display:flex;border-top:.6pt solid #10213f;border-bottom:.5pt solid #d5dae2;margin-bottom:11mm}
.glance div{flex:1;padding:4.5mm 3mm 4.5mm 0;font-size:9.4pt;line-height:1.35;color:#6c788c}
.glance b{display:block;font:300 27pt/1.1 Figtree,sans-serif;color:#10213f}
.toc{columns:2;column-gap:12mm;margin-bottom:11mm}
.toc a{display:block;text-decoration:none;color:#10213f;padding:2.1mm 0;border-top:.5pt solid #d5dae2;break-inside:avoid}
.why{display:flex;flex-wrap:wrap;gap:6mm 12mm}.why>div{flex:1 1 40%}
.why h3{font-size:14pt;margin-bottom:1mm}
.proof{display:flex;gap:6mm;border-top:.6pt solid #10213f;margin-top:8mm;padding-top:4mm;font-size:9.4pt;line-height:1.4;color:#6c788c}.proof div{flex:1}.proof b{display:block}
.map img{width:100%;display:block;border:.5pt solid #d5dae2}
.plan td{padding:2.9mm 0;border-top:.5pt solid #d5dae2;vertical-align:top}
.plan tr:last-child td{border-bottom:.5pt solid #d5dae2}
.plan td:first-child{width:30mm;color:#10213f}
.plan td:nth-child(2){color:#10213f;padding-right:8mm}
.plan td:last-child{width:52mm;color:#6c788c}
.price{background:#10213f;color:#d8deea;padding:9mm 10mm;margin-top:10mm}
.price .big{font:300 32pt/1.05 Figtree,sans-serif;color:#fff;letter-spacing:-.6pt}
.price table{margin-top:5mm}.price td{padding:2.4mm 0;border-top:.5pt solid rgba(255,255,255,.22);vertical-align:top}
.price td:last-child{text-align:right;color:#fff;white-space:nowrap}
.price b{color:#fff}.price .muted{color:#a9b5c9;font-size:9pt}
.day{display:flex;gap:9mm;padding:6.5mm 0;border-top:.5pt solid #d5dae2}
.day .when{width:29mm;flex:none}
.day .num{font:400 36pt/.86 'Bodoni Moda',Georgia,serif;color:#9c7a33;letter-spacing:-1pt}
.day .when span{display:block;font-size:9.2pt;line-height:1.4;color:#6c788c;margin-top:2.2mm}
.day .what{flex:1;min-width:0}
.day p{margin-top:1.4mm}
.day .night{margin-top:3mm;font-size:9.4pt;color:#6c788c}
.day .night b{font-weight:400;color:#10213f}
.stay{display:grid;grid-template-columns:84mm 1fr;gap:9mm;margin-bottom:9mm;align-items:stretch}
.stay .pic{width:84mm;flex:none;height:58mm;background:#f3f5f8}
.stay .pic img{width:100%;height:100%;object-fit:cover;display:block}
.stay .txt{flex:1;border-top:.6pt solid #10213f;padding-top:3.5mm}
.stay h3{font-size:18pt;margin-bottom:2mm}
.stay.text{display:block}.stay.text .txt{display:flex;gap:9mm}.stay.text h3{flex:1;margin:0}.stay.text .dl{width:84mm}
.leg{display:flex;align-items:baseline;gap:6mm;padding:4.6mm 0;border-top:.5pt solid #d5dae2}
.leg .c{flex:1}.leg .c:last-of-type{text-align:right}
.leg .code{font:400 21pt/1 'Bodoni Moda',Georgia,serif;color:#10213f}
.leg .mid{width:46mm;text-align:center;font-size:9.4pt;color:#6c788c}
.two{display:flex;gap:12mm}.two>div{flex:1;min-width:0}
.list{list-style:none}.list li{padding:2.3mm 0;border-top:.5pt solid #d5dae2;break-inside:avoid}
.terms{font-size:9.4pt;line-height:1.62}.terms h3{font-size:13pt;margin:6mm 0 2mm}.terms h3:first-child{margin-top:0}
.terms table{margin:2mm 0 3mm}.terms th,.terms td{text-align:left;padding:2mm 0;border-top:.5pt solid #d5dae2;font-weight:400}.terms th{color:#6c788c}
h3{text-wrap:balance}.legal{font-size:7.5pt;line-height:1.48;columns:2;column-gap:9mm}
.accept{border:.8pt solid #10213f;padding:7mm 8mm}
.btn{display:inline-block;background:#10213f;color:#fff;border:0;padding:3.4mm 7mm;font:600 10pt Figtree,sans-serif;text-decoration:none;cursor:pointer;margin-top:4mm}
.btn b{color:#fff}
.pay{display:flex;gap:10mm;align-items:flex-start}.pay table{flex:1}.pay td{padding:2.3mm 0;border-top:.5pt solid #d5dae2;color:#10213f}.pay td:first-child{width:34mm;color:#6c788c}
.pay .qr{width:38mm;text-align:center;font-size:8.6pt;line-height:1.4}.pay .qr img{width:38mm;height:38mm;display:block}
.end{display:flex;justify-content:space-between;align-items:flex-end;gap:10mm;border-top:.6pt solid #10213f;padding-top:6mm;margin-top:10mm}
.end img{height:12mm;display:block}
.ve-printsign{display:none}
.save{position:fixed;right:18px;bottom:18px;background:#10213f;color:#fff;border:0;padding:13px 22px;font:600 14px Figtree,sans-serif;cursor:pointer;box-shadow:0 6px 22px rgba(16,33,63,.35)}
@media print{html{background:#fff}.sheet{width:auto}.in{padding:0}.save,.ve-interactive{display:none!important}.ve-printsign{display:block}.sheet>.in>section:last-child{margin:0}}
@media screen and (max-width:700px){.in{padding:22px 20px}.cover{height:auto}.cover .ph{height:62vh;flex:none}.cover .cap{padding:26px 20px}.cover .logo{right:20px}.cover h1{font-size:38pt}.cover .facts,.two,.proof,.stay,.stay.text .txt,.pay,.end{display:flex;flex-direction:column;gap:14px;align-items:stretch}.stay .pic,.stay.text .dl{width:100%}.day{gap:16px}.day .when{width:70px}.legal,.toc{columns:1}.glance{flex-wrap:wrap}.glance div{flex:1 1 30%}.why>div{flex:1 1 100%}.leg .mid{width:auto}.plan td:last-child{width:32%}.plan td:first-child{width:62px}}
`;

export function buildSignatureProposal(p) {
  const { deal, ref, origin, logo, cover, paxLine, hotels, flights, trains, cruises, cabs, days, dayNums, startDay, tiers, price, groups, inc, exc, intro, cancelTable, legal, acceptScript, acceptWA, qrURL, bankQR, paid, only } = p;

  // Every night knows its hotel.
  const stays = hotels.map((h) => ({ h, a: dayNo(h.checkIn), b: dayNo(h.checkOut) })).filter((x) => x.a != null && x.b != null);
  const plan = days.map((t, i) => {
    const x = parseDay(t);
    const n = dayNums[i].day != null ? dayNums[i].day : (startDay != null ? (x.date && headingDay(x.date, startDay)) || startDay + dayNums[i].n - 1 : null);
    const hotels_ = n == null ? [] : [...new Set(stays.filter((s) => n >= s.a && n < s.b).map((s) => s.h.hotelName || s.h.city))];
    return { ...x, lines: x.lines.filter((l) => useful(l, hotels_.length)), n, no: dayNums[i].n, night: hotels_ };
  });
  // Cake, flowers, early check-in: on their own list, and on the day they happen.
  const extras = only === 'flights' ? [] : p.extras || [];
  plan.forEach((d) => extras.filter((x) => x.day != null && x.day === d.n).forEach((x) => d.lines.push(`${x.title}${x.place ? ` at ${x.place}` : ''}${x.time ? `, ${x.time}` : ''}${x.gift ? ', with our compliments' : ''}.`)));
  const nights = stays.length ? new Set(stays.flatMap((s) => Array.from({ length: Math.max(0, s.b - s.a) }, (_, i) => s.a + i))).size : hotels.reduce((s, h) => s + (Number(h.nights) || 0), 0);
  const place = deal.destination || 'Your journey';

  const sky = p.sky ? skyPages({ p, plan, stays, place, nights, esc, plural, dateOf }) : null;
  const coverHTML = sky ? sky.cover : `<header class="cover"><div class="ph"><img src="${esc(cover)}" alt="" onerror="this.remove()"></div><div class="cap">
    <div class="logo"><img src="${logo}" alt="Voyage-Ed Travels"></div>
    <h1>${esc(place)}</h1>
    <div class="facts"><div><b>Prepared for</b>${esc(deal.clientName) || 'Our guest'}</div><div><b>When</b>${esc(deal.travelDates) || 'Dates to be confirmed'}${nights ? `<br>${plural(nights, 'night')}` : ''}</div><div><b>Travellers</b>${paxLine}</div></div>
  </div></header>`;

  const priceHTML = price ? `<div class="price keep">
    <div>${price.label}</div><div class="big">${inr(price.amount)}</div>${price.note ? `<div class="muted" style="margin-top:2mm">${price.note}</div>` : ''}
    ${price.rows.length ? `<table>${price.rows.map((r) => `<tr><td>${esc(r.name)}${r.sub ? `<div class="muted">${esc(r.sub)}</div>` : ''}</td><td>${inr(r.amount)}</td></tr>`).join('')}${price.total ? `<tr><td><b>${esc(price.total.name)}</b></td><td><b>${inr(price.total.amount)}</b></td></tr>` : ''}</table>` : ''}
    ${paid ? `<table><tr><td>Received, thank you</td><td>${inr(paid.received)}</td></tr>${paid.refunded ? `<tr><td>Refunded</td><td>− ${inr(paid.refunded)}</td></tr>` : ''}<tr><td><b>Balance, due before travel</b></td><td><b>${inr(paid.balance)}</b></td></tr></table>` : ''}
    <div class="muted" style="margin-top:5mm">Subject to availability at the time of booking. Prices may vary with currency fluctuation.</div></div>` : '';

  const legCount = [...flights, ...trains].reduce((n, f) => n + f.legs.length, 0);
  const glance = [[nights, nights === 1 ? 'night' : 'nights'], tiers.length ? [tiers.length, 'stay options'] : [only === 'flights' ? 0 : hotels.length, hotels.length === 1 ? 'hotel' : 'hotels'],
    [legCount, trains.length ? 'journeys' : legCount === 1 ? 'flight' : 'flights'], [plan.length, plan.length === 1 ? 'planned day' : 'planned days'], [p.travellers, p.travellers === 1 ? 'traveller' : 'travellers']].filter(([n]) => n > 0);
  // Night Sky sets prices in the display face. It has no rupee sign, so that one
  // character comes from the text face, smaller and raised.
  const rs = (n) => `<span class="amt"><i>₹</i>${Math.round(n).toLocaleString('en-IN')}</span>`;
  const across = price && price.rows.length > 1 && price.rows.length < 4;
  const skyPrice = price && sky ? `<div class="fare"><div class="lead"><div><h3>${price.label}</h3>${price.note ? `<p>${price.note}</p>` : ''}</div><div class="hero">${rs(price.amount)}</div></div>
    ${across ? `<div class="cols">${price.rows.map((r) => `<div><h3>${esc(r.name)}</h3><div class="sum">${rs(r.amount)}</div>${r.sub ? `<p>${esc(r.sub)}</p>` : ''}</div>`).join('')}</div>` : price.rows.length ? `<table>${price.rows.map((r) => `<tr><td>${esc(r.name)}${r.sub ? `<span>${esc(r.sub)}</span>` : ''}</td><td>${rs(r.amount)}</td></tr>`).join('')}</table>` : ''}
    ${paid ? `<table class="paid"><tr><td>Received, thank you</td><td>${rs(paid.received)}</td></tr>${paid.refunded ? `<tr><td>Refunded</td><td>− ${rs(paid.refunded)}</td></tr>` : ''}<tr><td>Balance, due before travel</td><td>${rs(paid.balance)}</td></tr></table>` : ''}
    <p class="fine">Subject to availability at the time of booking. Prices may vary with currency fluctuation.</p></div>` : '';
  const quote = skyPrice || priceHTML || (p.askPrice ? `<div class="price keep"><h3 style="color:#fff">Best price guaranteed</h3><div style="margin-top:1mm">Contact us for your personalised quote: +91 70096 59048</div></div>` : '');
  const glanceHTML = `<h2>Your trip at a glance</h2>
    ${glance.length ? `<div class="glance">${glance.map(([n, l]) => `<div><b>${n}</b>${l}</div>`).join('')}</div>` : ''}
    <nav class="toc">%TOC%</nav>
    ${quote}`;
  const overview = sky ? sky.night(glanceHTML) : `<section id="overview">${glanceHTML}</section>`;

  const lovely = [flights.length ? 'Flights handpicked for the best timings and baggage' : '', !tiers.length && only !== 'flights' && hotels.length ? `${plural(hotels.length, 'premium stay')}${hotels.every((h) => h.view.meal && !/room only/i.test(h.view.meal)) ? ' with meals included' : ''}` : '',
    plan.length ? `${plan.length} fully planned ${plan.length === 1 ? 'day' : 'days'}, with zero planning stress` : '', 'A dedicated Voyage-Ed trip manager on WhatsApp, before and during your trip'].filter(Boolean);
  const loveHTML = `<section class="keep"><h2>Why you will love this trip</h2><ul class="list${sky ? ' love' : ''}">${lovely.map((x) => `<li>${x}</li>`).join('')}</ul></section>`;
  const whyHTML = `<section class="keep"><h2>Why travellers choose Voyage-Ed</h2><div class="why">${[
    ['Veteran operations team', 'Ex Cox &amp; Kings, MakeMyTrip, Yatra and Kuoni UK, handling your booking end to end.'],
    ['Amadeus GDS experts', 'Real-time airline inventory, not scraped prices or fake deals.'],
    ['Partners on the ground', 'Trusted local operators in 40+ countries. One call and it is handled.'],
    ['Dedicated trip manager', 'One person on WhatsApp before, during and after your trip. No call centres.'],
  ].map(([h, t]) => `<div><h3>${h}</h3>${t}</div>`).join('')}</div>
    <div class="proof"><div><b>13+ years</b>in travel</div><div><b>500+</b>happy travellers</div><div><b>IATA and GDS</b>certified team</div><div><b>24 × 7</b>WhatsApp support</div></div></section>`;
  const mapHTML = p.map ? `<section class="keep map"><h2>Your route</h2><img src="${esc(p.map.url)}" alt="Route map" onerror="this.remove()"><p style="margin-top:4mm;color:#10213f">${p.map.names.map(esc).join(' to ')}</p><p class="muted" style="font-size:8pt">Survey of India boundaries</p></section>` : '';

  const groupHTML = groups.length ? `<section class="keep"><h2>Who joins when</h2>${sky ? sky.join : ''}${sky && groups.length < 4 ? `<table class="cmp"><tr><td></td>${groups.map((g) => `<td>${esc(g.name)}</td>`).join('')}</tr>${[...new Set(groups.flatMap((g) => g.rows.map(([k]) => k)))].map((k) => `<tr><td>${k}</td>${groups.map((g) => `<td>${esc((g.rows.find(([x]) => x === k) || [])[1])}</td>`).join('')}</tr>`).join('')}</table></section>` : `<div class="two" style="flex-wrap:wrap">${groups.map((g) => `<div style="flex:1 1 40%"><h3 style="margin-bottom:2mm">${esc(g.name)}</h3><ul class="list">${g.rows.map(([k, v]) => `<li><span class="muted">${k}</span><br>${esc(v)}</li>`).join('')}</ul></div>`).join('')}</div></section>`}` : '';

  const leg = (l) => `<div class="leg keep"><div class="c"><div class="code">${esc(l.from)}</div>${esc(l.fromName)}<br><b>${esc(l.dep)}</b></div><div class="mid">${sky ? ARC : ''}<b>${esc(l.carrier)}</b><br>${esc(l.date)}${l.extra ? `<br>${esc(l.extra)}` : ''}</div><div class="c"><div class="code">${esc(l.to)}</div>${esc(l.toName)}<br><b>${esc(l.arr)}</b>${l.next ? ` <span class="muted">${esc(l.next)}</span>` : ''}</div></div>`;
  const legs = (title, blocks, note) => (blocks.length ? `<section${sky && blocks.reduce((n, b) => n + b.legs.length, 0) < 5 ? ' class="keep"' : ''}><h2>${title}</h2>${blocks.map((b) => `<div style="margin-bottom:5mm">${b.who ? `<p class="muted">For ${esc(b.who)}</p>` : ''}${b.legs.map(leg).join('')}</div>`).join('')}${note ? `<p class="muted">${note}</p>` : ''}</section>` : '');

  const facts = (h) => [h.rooms, h.meal, h.a ? `${h.a} to ${h.b}${h.nights ? `, ${plural(h.nights, 'night')}` : ''}` : (h.nights ? plural(h.nights, 'night') : ''), h.who ? `For ${h.who}` : ''].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('');
  const stay = (h) => `<div class="stay keep${h.photo ? '' : ' text'}">${h.photo ? `<div class="pic"><img src="${esc(h.photo)}" alt="" onerror="var s=this.closest('.stay');s.classList.add('text');this.parentNode.remove()"></div>` : ''}<div class="txt"><h3>${esc(h.name)}</h3><div class="dl">${h.place ? `<div><b>${esc(h.place)}</b>${h.stars ? ` <span class="muted">${h.stars} star</span>` : ''}</div>` : ''}${facts(h)}</div></div></div>`;
  const stayHTML = only === 'flights' ? '' : tiers.length ? `<section><h2>Choose where you stay</h2><p style="margin:-3mm 0 7mm">The same itinerary and inclusions, with a different hotel and price.</p><div class="two" style="gap:7mm">${tiers.map((t) => `<div class="keep">${t.photo ? `<img src="${esc(t.photo)}" alt="" onerror="this.remove()" style="width:100%;height:36mm;object-fit:cover;display:block;margin-bottom:4mm">` : ''}<h3>${esc(t.label)}</h3>${t.booked ? '<p><b>Your choice</b></p>' : ''}<ul class="list" style="margin-top:2mm">${t.hotels.map((x) => `<li><b>${esc(x.name)}</b><br>${esc(x.sub)}</li>`).join('') || '<li>Hotel details on request</li>'}</ul>${t.rows.map((r) => `<p style="margin-top:2mm">${esc(r.name)}: <b>${inr(r.amount)}</b>${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ''}</p>`).join('')}</div>`).join('')}</div></section>`
    : hotels.length ? `<section><h2>Where you stay</h2>${hotels.map((h) => stay(h.view)).join('')}</section>` : '';
  const cruiseHTML = cruises.length ? `<section><h2>Your cruise</h2>${cruises.map((c) => stay(c) + (c.text ? `<p style="white-space:pre-line;margin:-4mm 0 6mm">${esc(c.text)}</p>` : '')).join('')}</section>` : '';
  const cabHTML = cabs.length ? `<section class="keep"><h2>Private transfers</h2><ul class="list">${cabs.map((c) => `<li><b>${esc(c.title)}</b>${c.route ? `<br>${esc(c.route)}` : ''}${c.when ? `<br><span class="muted">${esc(c.when)}</span>` : ''}${c.who ? `<br><span class="muted">For ${esc(c.who)}</span>` : ''}</li>`).join('')}</ul></section>` : '';

  const extraHTML = extras.length ? `<section class="keep"><h2>Special touches</h2><ul class="list">${extras.map((x) => `<li><b>${esc(x.title)}</b>${x.gift ? ' <span style="color:#8f6d28">with our compliments</span>' : ''}${x.when || x.place ? `<br>${esc([x.when, x.place].filter(Boolean).join(', '))}` : ''}${x.note ? `<br><span class="muted">${esc(x.note)}</span>` : ''}${x.who ? `<br><span class="muted">For ${esc(x.who)}</span>` : ''}</li>`).join('')}</ul></section>` : '';

  const dayHTML = plan.length ? `<section class="new"><h2>Day by day</h2>
    ${intro ? `<p style="margin:-2mm 0 7mm;max-width:135mm">${esc(intro)}</p>` : ''}
    <table class="plan keep">${plan.map((d) => `<tr><td>${d.n != null ? `${dateOf(d.n).w.slice(0, 3)}, ${short(d.n)}` : `Day ${d.no}`}</td><td>${esc(d.title)}</td><td>${d.night.map(esc).join('<br>')}</td></tr>`).join('')}</table>
    ${p.meals ? `<p style="margin:5mm 0 0;color:#10213f">${esc(p.meals)}</p>` : ''}
    <div style="height:12mm"></div>${plan.map((d) => {
    const x = d.n != null ? dateOf(d.n) : null;
    return `<article class="day keep"><div class="when"><div class="num">${x ? x.d : d.no}</div><span>${x ? `${x.m}<br>${x.w}` : esc(d.date) || 'Day'}</span></div><div class="what"><h3>${esc(d.title) || 'At leisure'}</h3>${d.lines.map((l) => `<p>${esc(l)}</p>`).join('')}${d.night.length ? `<div class="night">Overnight at <b>${d.night.map(esc).join(' and ')}</b></div>` : ''}</div></article>`;
  }).join('')}</section>` : '';

  const incHTML = `<section class="keep"><h2>What the price covers</h2><div class="two"><div><h3 style="margin-bottom:2mm">Included</h3><ul class="list">${lines(inc).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div><div><h3 style="margin-bottom:2mm">Not included</h3><ul class="list">${lines(exc).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div></section>`;

  const termsHTML = `<section class="terms new whole"><h2>Booking and cancellation</h2>
    <h3>To confirm your booking</h3>
    <p>A <b>non-refundable deposit of ₹20,000 per person</b> is required to initiate a booking, or the actual hotel, flight and land component minimum due, whichever is higher.</p>
    <p>If the date of travel is <b>less than 7 days</b> away, a non-refundable deposit of <b>50% of the total cost</b> applies.</p>
    <p><b>Full payment</b> is required on confirmation of all services and before departure from India.</p>
    <p>We accept bank transfer, UPI and card. We never ask for payments to personal accounts.</p>
    <p>Photocopies of the passport (<b>first and address page</b>) are mandatory for all destinations.</p>
    <h3>If you cancel</h3><div>${bare(cancelTable).replace(/•\s*/g, '')}</div>
    <h3>Changes and other points</h3>
    <p>Any change is treated as a new booking, subject to availability and revised pricing. Changes within the cancellation window attract applicable charges.</p>
    <p>Passport must be valid for at least 6 months from the travel date. Granting a visa is at the Embassy's discretion; rejection or delay is not our liability.</p>
    <p>Gala dinner charges on special dates (24/31 Dec, 14 Feb) may be payable directly at the hotel. The itinerary may be modified due to force majeure, weather or availability; suitable alternatives will be arranged.</p>
    <p class="muted" style="margin-top:4mm">This itinerary is a preliminary proposal. All services and prices are subject to availability and currency fluctuation at the time of booking. GST is applicable as per government norms.</p></section>
    <section class="new whole"><h2>Terms and conditions of service</h2><div class="legal">${bare(legal)}</div></section>`;

  const who = esc(deal.clientName) || 'the undersigned Client';
  const acceptHTML = `<section class="keep"><h2>Accept this proposal</h2><div class="accept" id="ve-accept">
    <div class="ve-interactive"><label style="display:flex;gap:4mm;cursor:pointer"><input type="checkbox" id="veAgree" style="width:18px;height:18px;margin-top:3px;flex:none;accent-color:#10213f"><span>I, <b>${who}</b>, confirm that I have read, understood and unconditionally accept the Booking &amp; Payment Policy, the Cancellation Policy and the Terms &amp; Conditions of Service (Clauses 1–16) stated in this proposal (Ref: <b>${esc(ref)}</b>). I understand that my submission constitutes a legally binding acceptance of these terms.</span></label>
      <button id="veAccBtn" class="btn">Accept and submit</button><div id="veAccMsg" style="margin-top:3mm"></div><p class="muted" style="margin-top:2mm"><a href="${acceptWA}">Or accept on WhatsApp</a></p></div>
    <div class="ve-printsign"><div style="display:flex;gap:8mm;align-items:flex-start"><div style="flex:1"><p>Tap the button. WhatsApp opens with the acceptance message already typed, just press Send. By sending, you accept the Booking Policy, Cancellation Policy and Terms (Clauses 1–16).</p><a class="btn" href="${acceptWA}">Accept on WhatsApp</a><p class="muted" style="margin-top:3mm">Or send “I ACCEPT ${esc(ref)}” to +91 70096 59048.</p></div><img src="${qrURL}" alt="" onerror="this.remove()" style="width:27mm;height:27mm"></div>
      <p style="margin-top:9mm">Signature ______________________________ &nbsp; Name ${esc(deal.clientName) || '____________________'} &nbsp; Date ______________</p></div></div></section>`;

  const payHTML = `<section class="keep" style="margin-bottom:0"><h2>How to pay</h2><div class="pay"><table><tr><td>Account name</td><td>VOYAGE ED</td></tr><tr><td>Bank</td><td>HDFC Bank Ltd, current account</td></tr><tr><td>Account number</td><td><b>50200118915748</b></td></tr><tr><td>IFSC</td><td><b>HDFC0001556</b></td></tr><tr><td>Payment remark</td><td>${esc(ref)}</td></tr></table><div class="qr"><img src="${bankQR}" alt="UPI QR code">UPI<br><b>7009659048@hdfc</b></div></div>
    <p style="margin-top:4mm">Please pay <b>only</b> to this account. Voyage-Ed will <b>never</b> ask you to transfer to a personal account or another UPI ID. After payment, send the screenshot on WhatsApp to +91 70096 59048.</p>
    ${sky ? '' : `<div class="end"><div><b>Vishal Sharma</b>, Co-Founder<br>+91 70096 59048<br>enquiry@voyage-ed.com</div><div>voyage-ed.com<br>GMADA Aerocity, Mohali</div><img src="${logo}" alt="Voyage-Ed Travels"></div>`}</section>`;

  const planHTML = sky && plan.length ? `<section class="new" style="margin-bottom:0">${dayHTML.slice(dayHTML.indexOf('<h2>'), dayHTML.indexOf('<div style="height:12mm">'))}</section>` : dayHTML;
  const nLegs = flights.reduce((n, x) => n + x.legs.length, 0), flightHTML = legs('Your flights', flights, p.flightNote);
  // In the Night Sky design a short flight list sits on the route page itself.
  const joined = sky && p.map && nLegs > 0 && nLegs < 4 && flights.length < 3;
  const routeHTML = sky && p.map ? sky.route(p.map, joined ? flightHTML.replace(/^<section[^>]*>|<\/section>$/g, '') : '', joined ? nLegs + (flights.some((x) => x.who) ? 0.35 * flights.length : 0) : 0) : mapHTML;
  const stayTitle = tiers.length ? 'Choose where you stay' : 'Where you stay';
  const order = [['', overview, 1], ['Who joins when', groupHTML], ['', loveHTML], ['', whyHTML], [joined ? 'Your route and flights' : 'Your route', routeHTML, 1], ['Your flights', joined ? '' : flightHTML], ['Your trains', legs('Your trains', trains)],
    [stayTitle, stayHTML], ['Your cruise', cruiseHTML], ['Private transfers', cabHTML], ['Special touches', extraHTML], ['Day by day', planHTML], ['', sky ? sky.days : '', 1], ['What the price covers', incHTML], ['Booking and cancellation', termsHTML], ['Accept this proposal', acceptHTML], ['How to pay', payHTML]].filter(([, h]) => h);
  const toc = order.map(([t], i) => (t ? `<a href="#s${i}">${t}</a>` : '')).join('');
  const body = order.map(([t, h, full], i) => { const x = t ? (h.includes('%ID%') ? h.replace('%ID%', `id="s${i}"`) : h.replace('<section', `<section id="s${i}"`)) : h; return sky && full ? `</div>${x}<div class="in">` : x; }).join('').replace('%TOC%', () => toc);

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="${sky ? 'width=794' : 'width=device-width,initial-scale=1'}"><title>${esc(place)} for ${esc(deal.clientName) || 'our guest'} - Voyage-Ed ${esc(ref)}</title><link rel="stylesheet" href="${origin}/fonts/luxury.css"><style>${CSS}${sky ? SKY_CSS : ''}</style></head><body><div class="sheet">${coverHTML}<div class="in">
    ${body}
  </div>${sky ? sky.closing : ''}</div><button class="save" onclick="var b=this;b.textContent='Loading photos…';Promise.race([Promise.all([document.fonts.ready,window.veReady].concat([].map.call(document.images,function(i){return i.complete?0:new Promise(function(r){i.addEventListener('load',r);i.addEventListener('error',r)})}))),new Promise(function(r){setTimeout(r,45000)})]).then(function(){b.textContent='Save as PDF';window.print()})">Save as PDF</button>${acceptScript}${sky ? sky.bands + FIT : ''}</body></html>`;
}
