/**
 * "Night Sky" pages for the proposal: the cover shows the real sky over the
 * first stop on the first night, each day is a full illustrated page lit from
 * dawn to night, and one line per group runs through all of them.
 */
import { skyView, sunTimes, moonEvent, offsetOf } from './sky';
import { LIGHT, lightFor, sceneFor, homeScene, land, page, skyRect, sunDisc, thread, GATE } from './scenes';

/**
 * A soft shade built from flat layers of one low opacity, each starting a
 * little further along. A see-through gradient would be simpler, but some
 * phone PDF viewers paint those bright pink.
 * stops: [[position 0-1, opacity], ...], opacity rising. up: dark end on top.
 */
export function shade(stops, color, up) {
  const want = (t) => { const i = Math.max(1, stops.findIndex(([x]) => x >= t)), [a, p] = stops[i - 1], [b, q] = stops[i]; return p + ((q - p) * (t - a)) / (b - a || 1); };
  const n = 56; let s = '', have = 0;
  for (let i = 0; i <= n; i += 1) {
    const add = 1 - (1 - want(i / n)) / (1 - have), h = 100 - (i / n) * 100;
    if (add > 0.001 && h > 0) { s += `<rect width="100" height="${h.toFixed(2)}" y="${up ? 0 : (100 - h).toFixed(2)}" fill="${color}" fill-opacity="${add.toFixed(4)}"/>`; have = want(i / n); }
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;display:block" aria-hidden="true">${s}</svg>`;
}
const COLORS = ['#d3a13c', '#ffffff', '#e58c7a', '#7fc4bd', '#b9a3e3', '#9fc86e'];
const NIGHT = LIGHT[LIGHT.length - 1];

export const SKY_CSS = `
@page{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
.cov .ph{position:absolute;inset:0;background:#10213f}.cov .ph img{width:100%;height:100%;object-fit:cover;display:block}
.cov .shade{position:absolute;left:-1mm;right:-1mm;bottom:-1.5mm;height:60%}
.gl{position:absolute;left:18mm;right:36mm;bottom:14mm;color:#fff}
.gl h2{font-size:25pt;margin-bottom:5mm}
.gl .glance{border-color:rgba(255,255,255,.35);margin-bottom:7mm}.gl .glance div{color:#b9c6de;padding:3.5mm 2mm 3.5mm 0}.gl .glance b{color:#e9c987;font:400 27pt/1.1 'Bodoni Moda','Figtree',Georgia,serif}
.gl .toc{margin-bottom:7mm;column-gap:9mm}.gl .toc a{color:#fff;border-color:rgba(255,255,255,.2);padding:1.7mm 0;font-size:9.8pt}
.gl .price{margin:0;padding:5mm 0 0;background:none;border-top:.8pt solid #e9c987;font-size:10.4pt}
.gl .price .big{font-size:30pt;color:#e9c987;margin-top:.5mm}.gl .price table{margin-top:3.5mm}.gl .price td{padding:2mm 0}.gl .price td .muted{display:inline;margin-left:3mm}
.fare{border-top:.8pt solid #e9c987;padding-top:6mm;color:#b9c6de;font-size:9.8pt;line-height:1.4}
.amt{font-family:'Bodoni Moda','Figtree',Georgia,serif;white-space:nowrap;color:#fff}.amt i{font:300 .56em/1 Figtree,sans-serif;vertical-align:.42em;margin-right:.1em}
.fare .lead{display:flex;justify-content:space-between;align-items:flex-end;gap:8mm}.fare .lead>div:first-child{max-width:58mm;text-wrap:balance}.fare .lead h3{color:#fff;font-size:17pt;line-height:1.15;margin-bottom:1.5mm}
.fare .hero{font-size:56pt;line-height:.86;letter-spacing:-.7pt}.fare .hero .amt{color:#f0d08a}
.fare .cols{display:flex;margin-top:7mm;border-top:.5pt solid rgba(255,255,255,.28)}.fare .cols>div{flex:1;padding:4mm 5mm 0}.fare .cols>div:first-child{padding-left:0}.fare .cols>div+div{border-left:.5pt solid rgba(255,255,255,.28)}
.fare .cols h3{font-size:12.5pt;color:#e9c987}.fare .sum{font-size:25pt;line-height:1.15;letter-spacing:-.4pt;margin:.5mm 0 .8mm}
.fare table{margin-top:5mm}.fare td{padding:1.7mm 0;border-top:.5pt solid rgba(255,255,255,.24);color:#fff;vertical-align:baseline}.fare td span:not(.amt){color:#b9c6de;margin-left:3mm;font-size:9pt}.fare td:last-child{text-align:right;font-size:15pt;line-height:1.1}.fare td .amt i,.fare .sum .amt i{font-size:.66em;font-weight:400;vertical-align:.22em}
.fare .fine{font-size:8pt;margin-top:4.5mm;color:#93a2c0}
.gl .long .toc{columns:3;column-gap:6mm}.gl .long .glance{margin-bottom:5mm}.gl .long .toc{margin-bottom:5mm}.gl .long .toc a{font-size:9pt}
.sky-cap{position:absolute;left:18mm;top:18mm;width:112mm;color:#fff;font:400 20pt/1.18 'Bodoni Moda','Figtree',Georgia,serif}
.sky-cap span{display:block;font:400 9.8pt/1.45 Figtree,sans-serif;color:#b9c6de;margin-top:2.5mm}
.rt{color:#fff;background:#0a1430}.rt .map{position:absolute;left:0;right:0;top:0}.rt .map svg,.rt .map img{width:100%;height:100%;display:block}
.rt .fade{position:absolute;left:0;right:0;height:34mm}
.rt .top{position:absolute;left:18mm;top:17mm;width:112mm}.rt .top h2{margin:0 0 2.5mm}
.rt .bot{position:absolute;left:18mm;right:18mm;bottom:13mm}.rt .bot h2{margin-bottom:3mm}
.rt b,.rt .code{color:#fff}.rt .muted,.rt .leg .mid{color:#b9c6de}.rt .leg{border-color:rgba(255,255,255,.22);color:#dbe4f4;padding:4.5mm 0}
.wp{position:relative;width:210mm;height:297mm;overflow:hidden;background:#fff;margin:0 auto;page:cover;break-after:page;page-break-after:always}
.wb{position:relative;z-index:1;margin:17mm 18mm 0;display:flow-root}
.rt .hush{position:absolute;left:0;right:0;top:0;height:52mm}
.wb h2{margin-bottom:5.5mm}.wb section{margin-bottom:9mm;break-before:auto!important;page-break-before:auto!important}.wb>section:last-child{margin-bottom:0}
.band{position:absolute;left:0;right:0;bottom:0;overflow:hidden}.band svg{position:absolute;left:0;bottom:0;width:210mm;display:block}
.pf{position:absolute;z-index:2;left:18mm;right:18mm;bottom:8mm;display:flex;justify-content:space-between;font-size:8pt;color:#7b8698}.wp.b .pf{color:#e3e9f4}
.stay .pic{height:62mm}
.wb .why{gap:4mm 12mm}.wb .proof{margin-top:5mm;padding-top:3mm}
.cmp td{padding:2mm 4mm 2mm 0;border-top:.5pt solid #d5dae2;vertical-align:top;color:#10213f}.cmp td:first-child{width:25mm;color:#6c788c}.cmp tr:first-child td{border:0;font:400 15pt/1.2 'Bodoni Moda','Figtree',Georgia,serif;padding-top:0}
.love{display:grid;grid-template-columns:1fr 1fr;column-gap:12mm}
.full{page:cover;position:relative;width:210mm;height:297mm;overflow:hidden;break-after:page;page-break-after:always;break-inside:avoid;margin:0 auto}
.full .art{position:absolute;inset:0;width:100%;height:100%;display:block}
.full .tab{position:absolute;left:18mm;top:0;background:#fff;padding:9mm 5mm 4mm}.full .tab img{height:13mm;display:block}
.full h1,.full h2,.full h3{color:inherit}
.sky-title{position:absolute;left:18mm;right:42mm;bottom:23mm;color:#fff}
.sky-title h1{line-height:.93;letter-spacing:-1.4pt;text-wrap:balance}
.sky-title .for{font:400 21pt/1.2 'Bodoni Moda','Figtree',Georgia,serif;color:#e9c987;margin-bottom:5mm}
.sky-title .f{display:flex;gap:9mm;margin-top:8mm;font-size:11pt;line-height:1.4;color:#dbe4f4}
.sky-note{position:absolute;left:18mm;right:40mm;bottom:9mm;font-size:8.6pt;line-height:1.4;color:#a9b8d6}
.dtext{position:absolute;left:18mm;top:15mm;width:118mm;height:164mm;font-size:11.6pt;line-height:1.5;overflow:hidden}
.dnum{font:400 150pt/.82 'Bodoni Moda','Figtree',Georgia,serif;letter-spacing:-7pt;margin-left:-2mm;padding-top:3mm}
.dwhen{font-size:12.5pt;line-height:1.3;margin:4mm 0 8mm}
.dtext h3{font-size:2.35em;line-height:1.1;margin-bottom:.5em;letter-spacing:-.3pt}
.dtext p{padding-left:4.5mm;text-indent:-4.5mm;margin-top:.42em}
.dtext p:before{content:"";display:inline-block;width:2.6mm;height:0;border-top:.7pt solid currentColor;vertical-align:middle;margin-right:1.9mm;opacity:.65}
.dnight{position:absolute;left:18mm;right:42mm;bottom:11mm;color:#fff}
.dnight div{font-size:9.6pt;color:#ccd5e6;line-height:1.45}
.dnight h3{font-size:18.5pt;line-height:1.14;margin:.6mm 0 1.6mm}
.leg{align-items:center;padding:7mm 0}.leg .code{font-size:40pt;letter-spacing:-1pt}.leg .mid{width:62mm}.leg .mid svg{display:block;width:62mm;height:17mm;margin-bottom:-3mm}
`;
/**
 * Runs inside the finished document. Packs the white sections onto A4 pages,
 * makes hotel photos larger where there is room, and fills what is still empty
 * with a landscape. Also shrinks a very long day so it fits its page.
 */
export const FIT = `<script>(function(){
function mm(){var d=document.createElement('div');d.style.cssText='height:100mm;position:absolute';document.body.appendChild(d);var h=d.getBoundingClientRect().height/100;d.remove();return h}
function days(){[].forEach.call(document.querySelectorAll('.dtext'),function(b){var s=11.6;while(b.scrollHeight>b.clientHeight+1&&s>6.6){s-=.3;b.style.fontSize=s+'pt';if(s<9.5)b.querySelector('.dnum').style.fontSize='92pt'}})}
function pack(){
  var u=mm(),H=262*u,arts=0,acc=document.getElementById('ve-accept');
  if(acc){var a=acc.querySelector('.ve-interactive'),b=acc.querySelector('.ve-printsign'),h1=acc.offsetHeight;a.style.display='none';b.style.display='block';var h2=acc.offsetHeight;a.style.display='';b.style.display='';acc.style.minHeight=Math.ceil(Math.max(h1,h2))+'px'}
  [].forEach.call(document.querySelectorAll('.in'),function(box){
    var pages=[],body;
    function fresh(){var p=document.createElement('div');p.className='wp';body=document.createElement('div');body.className='wb';p.appendChild(body);box.parentNode.insertBefore(p,box);pages.push(p)}
    function ok(){return body.offsetHeight<=H}
    fresh();
    [].slice.call(box.children).forEach(function(sec){
      body.appendChild(sec);if(ok())return;
      var used=body.children.length>1;body.removeChild(sec);
      var units=[].slice.call(sec.childNodes).filter(function(x){return x.nodeType===1||x.nodeType===3&&x.textContent.trim()}),splits=units.filter(function(x){return x.nodeType===1&&x.matches('.stay,article,.leg,div,p')}).length>1&&!sec.matches('.whole');
      if(used&&!(splits&&body.offsetHeight<H*.55)){fresh();body.appendChild(sec);if(ok())return;body.removeChild(sec)}
      var id=sec.id,shell=sec.cloneNode(false);body.appendChild(shell);
      units.forEach(function(x){
        shell.appendChild(x);if(ok()||shell.childNodes.length===1&&body.children.length===1)return;
        shell.removeChild(x);var last=shell.lastElementChild,head=last&&/^H[23]$/.test(last.tagName)?last:null;if(head)shell.removeChild(head);
        if(!shell.childNodes.length){shell.remove()}
        shell=sec.cloneNode(false);if(!head)shell.removeAttribute('id');fresh();body.appendChild(shell);if(head)shell.appendChild(head);shell.appendChild(x)
      })
    });
    pages.forEach(function(p){
      var w=p.firstChild;if(!w.children.length){p.remove();return}
      var left=H-w.offsetHeight,pics=w.querySelectorAll('.stay .pic');
      if(pics.length&&left>0){var add=Math.min(left/pics.length,34*u);[].forEach.call(pics,function(x){x.style.height=x.offsetHeight+add-1+'px'});left=H-w.offsetHeight}
      var room=297-(17*u+w.offsetHeight)/u-7,kind=room>=112?'tall':room>=50?'low':'';
      if(kind){var t=document.querySelectorAll('template.'+kind),d=document.createElement('div');d.className='band';d.style.height=Math.min(room,kind==='tall'?150:44)+'mm';d.appendChild(t[arts++%t.length].content.cloneNode(true));p.appendChild(d);p.classList.add('b')}
    });
    box.remove()
  });
  /* A long price list needs more dark ground: raise the landscape to meet it. */
  var gl=document.querySelector('.gl'),gr=document.querySelector('.ground');
  if(gl&&gr){var dy=Math.max(-82,Math.min(0,gl.offsetTop/u-168));gr.setAttribute('transform','translate(0 '+dy.toFixed(1)+')');var cap=document.querySelector('.sky-cap');if(cap&&dy<-62)cap.remove()}
  [].forEach.call(document.querySelectorAll('.full,.wp'),function(p,i){if(p.className.indexOf('wp')<0)return;var f=document.createElement('div');f.className='pf';f.innerHTML='<span>Voyage-Ed Travels</span><span>'+(i+1)+'</span>';p.appendChild(f)})
}
/* The route map arrives as a daylight map. Redraw it for the night page. */
function map(){
  var el=document.querySelector('.rt .map');if(!el)return Promise.resolve();var url=el.getAttribute('data-url');
  function plain(){el.innerHTML='';var i=new Image();i.src=url;i.style.objectFit='cover';el.appendChild(i)}
  return fetch(url).then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(t){
    var v=new DOMParser().parseFromString(t,'image/svg+xml').documentElement;if(v.nodeName!=='svg')throw 0;
    var k=[].slice.call(v.children);k.slice(-4).forEach(function(x){x.remove()}); /* title, compass, key, frame */
    var C={'#eef1f4':'#15264a','#9aa5b1':'#5f77a6','#0d3a7a':'#e9c06a','#e63946':'#e9c06a','#0d1b3e':'#ffffff','url(#water)':'#0a1430'};
    [].forEach.call(v.querySelectorAll('*'),function(x){
      var f=x.getAttribute('fill'),s=x.getAttribute('stroke'),land=f&&s==='#ffffff'&&x.tagName==='path'&&f!=='#e63946';
      if(x.tagName==='circle'&&f==='#ffffff'&&s)x.setAttribute('fill','#0a1430');else if(C[f])x.setAttribute('fill',C[f]);else if(land)x.setAttribute('fill','#2b4d84');
      if(land)x.setAttribute('stroke','#3a5488');else if(C[s])x.setAttribute('stroke',C[s]);
      if(x.tagName==='text'){var city=x.hasAttribute('paint-order');if(!city&&+x.getAttribute('y')<150){x.remove();return}if(!city&&!C[f])x.setAttribute('fill','#a9bfe6');x.removeAttribute('stroke');x.removeAttribute('stroke-width');x.removeAttribute('paint-order');x.setAttribute('font-family','Figtree,sans-serif');x.setAttribute('font-weight',city?'600':'400');if(city)x.setAttribute('font-size','15')}
    });
    v.setAttribute('preserveAspectRatio','xMidYMid slice');el.innerHTML='';el.appendChild(document.importNode(v,true));
    /* Places close together: keep the first name, drop any that would sit on it. */
    var kept=[];[].forEach.call(el.querySelectorAll('text[font-weight="600"]'),function(x){var r=x.getBoundingClientRect();if(kept.some(function(q){return r.left<q.right&&r.right>q.left&&r.top<q.bottom-2&&r.bottom>q.top+2}))x.remove();else kept.push(r)})
  }).catch(plain)
}
window.veReady=document.fonts.ready.then(function(){return Promise.all(['400 40px "Bodoni Moda"','400 14px Figtree','600 14px Figtree','300 40px Figtree'].map(function(f){return document.fonts.load(f,'A₹')}))}).catch(function(){}).then(function(){pack();days();return map()});
})()</script>`;
export const ARC = `<svg viewBox="0 0 62 17" aria-hidden="true"><path d="M2 15Q31 -7 60 15" fill="none" stroke="#c0902f" stroke-width=".7"/><circle cx="2" cy="15" r="1.1" fill="#c0902f"/><circle cx="60" cy="15" r="1.1" fill="#c0902f"/><path fill="currentColor" transform="translate(31 4) scale(.62)" d="M7 0C7 -.7 5.6 -1 4.4 -1H1.4L-1.8 -6H-3.4L-1.7 -1H-4.6L-6 -2.8H-7.1L-6.3 0L-7.1 2.8H-6L-4.6 1H-1.7L-3.4 6H-1.8L1.4 1H4.4C5.6 1 7 .7 7 0Z"/></svg>`;

/** Landscapes for the foot of white pages: three tall, three low. */
function bands(kind) {
  const pick = [[LIGHT[1], '#fbbf7c'], [LIGHT[2], '#f3cd84'], [LIGHT[4], '#f0ab62']];
  return pick.map(([L, sun], i) => `<template class="tall"><svg viewBox="0 147 210 150" style="height:150mm" aria-hidden="true"><circle cx="146" cy="203" r="27" fill="${sun}" opacity=".22"/><circle cx="146" cy="203" r="18" fill="${sun}" opacity=".9"/>${land(kind, L, `band${i}`, 236)}</svg></template>`
    + `<template class="low"><svg viewBox="0 253 210 44" style="height:44mm" aria-hidden="true">${land('low', L, `low${i}`, 236)}</svg></template>`).join('');
}

export function skyPages({ p, plan, stays, place, nights, esc, plural, dateOf }) {
  const start = plan.length && plan[0].n != null ? plan[0].n : p.startDay;
  const end = plan.length && plan[plan.length - 1].n != null ? plan[plan.length - 1].n : stays.length ? Math.max(...stays.map((s) => s.b)) : start;
  const spot = (n) => { const s = stays.find((x) => n != null && n >= x.a && n < x.b) || stays[stays.length - 1]; return (s && p.geo(s.h.city, s.h.country)) || p.geo(place) || null; };
  const long = (n) => { const x = dateOf(n); return `${x.d} ${x.m} ${x.y}`; };
  const offset = (g, n) => (g.zone ? offsetOf(g.zone, n) : Math.round(g.lng * 4));
  const nine = (g, n) => n * 86400000 + (21 * 60 - offset(g, n)) * 60000;

  // Lines: one per group, or a single one. Dates outside the trip are ignored.
  const raw = p.lines && p.lines.length > 1 ? p.lines : [{ label: '', from: null, to: null }];
  const lines = raw.map((g, i) => { const from = g.from >= start && g.from <= end ? g.from : start, to = g.to >= from && g.to <= end ? g.to : end; return { ...g, label: esc(g.label), from, to, color: COLORS[i % COLORS.length] }; });
  const dayOf = (d) => (d.n == null || start == null ? null : d.n);

  const g0 = start == null ? null : spot(start);
  const real = g0 && start != null;
  const view = skyView({ ms: real ? nine(g0, start) : Date.UTC(2027, 0, 20, 17), lat: real ? g0.lat : 25.2, lng: real ? g0.lng : 55.3, horizon: 150, avoid: ([x, y]) => real && x < 134 && y < 50 });
  const title = esc(place).replace(/ And /g, ' and ');
  const longest = Math.max(...place.split(/\s+/).map((w) => w.length));
  const size = Math.min(place.length > 26 ? 52 : place.length > 13 ? 66 : 88, Math.floor(790 / longest));
  const homeKind = homeScene(`${place} ${stays[0] ? stays[0].h.city : ''}`);
  const at = (g) => GATE + (lines.indexOf(g) - (lines.length - 1) / 2) * 2.6;
  const starts = lines.filter((g) => g.from === start || start == null);
  const rails = (y0) => starts.map((g) => `<path d="M${at(g)} ${y0}V299" stroke="${g.color}" stroke-width=".95"/>`).join('');
  const cover = `<header class="full cov"><div class="ph"><img src="${esc(p.cover)}" alt="" onerror="this.remove()"></div><div class="shade">${shade([[0, 0], [0.38, 0.5], [1, 0.93]], '#050c1e')}</div>${page(rails(214))}
    <div class="tab"><img src="${p.logo}" alt="Voyage-Ed Travels"></div>
    <div class="sky-title"><div class="for">For ${esc(p.deal.clientName) || 'our guest'}</div><h1 style="font-size:${size}pt">${title}</h1>
      <div class="f"><div>${esc(p.deal.travelDates) || 'Dates to be confirmed'}</div>${nights ? `<div>${plural(nights, 'night')}</div>` : ''}<div>${p.paxLine}</div></div></div></header>`;
  // Page two: the real sky of the first night above the trip in numbers.
  const night = (inner) => `<section class="full" style="background:${NIGHT.land[3]}">${page(`${skyRect(NIGHT, 'sk-c', 200)}${view.svg}<g class="ground">${land(homeKind, NIGHT, `${place}c`, 118)}<rect x="-1" y="161" width="212" height="260" fill="${NIGHT.land[3]}"/></g>${rails(-2)}`)}
    ${real ? `<div class="sky-cap">The stars waiting for you in ${esc(g0.name)}<span>Look ${view.dir} at 9 pm on ${long(start)}, your first night, and this is the sky above you.</span></div>` : ''}<div class="gl"><div${/class="fare"/.test(inner) ? ' class="long"' : ''}>${inner}</div></div></section>`;
  const route = (map, flightsHTML, legCount) => {
    const foot = flightsHTML ? 34 + legCount * 31 : 0, h = 297 - foot + 8;
    const url = map.url.replace(/width=\d+&height=\d+/, `width=700&height=${Math.round((700 * h) / 210)}`);
    return `<section class="full rt" %ID%><div class="map" style="height:${h}mm" data-url="${esc(url)}"></div><div class="hush">${shade([[0, 0], [1, 0.9]], '#0a1430', true)}</div>${foot ? `<div class="fade" style="bottom:${foot - 9}mm">${shade([[0, 0], [0.97, 0.985], [1, 0.99]], '#0a1430')}</div>` : ''}<div class="top"><h2>Your route</h2>${map.names.map(esc).join(' to ')}<br><span class="muted" style="font-size:7.6pt">Survey of India boundaries</span></div>${foot ? `<div class="bot">${flightsHTML}</div>` : ''}</section>`;
  };

  const N = plan.length;
  const days = plan.map((d, i) => {
    const L = lightFor(i, N), first = i === 0, last = i === N - 1, n = dayOf(d);
    const text = d.lines.join(' '), g = n != null ? spot(n) : null;
    const fly = first && /arriv|land|fly|airport/i.test(`${d.title} ${text}`) ? 'down' : last && /depart|fly|airport|home/i.test(`${d.title} ${text}`) ? 'up' : '';
    const kind = sceneFor(d.title, text, place);
    const stars = !L.sun && g && n != null ? skyView({ ms: nine(g, n), lat: g.lat, lng: g.lng, figures: false, avoid: ([x, y]) => x < 142 && y < 182 }).svg : '';
    const sun = g && g.zone && n != null ? sunTimes(n, g.lat, g.lng, offset(g, n)) : null;
    const moon = g && n != null ? moonEvent(n, offset(g, n)) : '';
    const x = n != null ? dateOf(n) : null;
    return `<article class="full" style="color:${L.ink};background:${L.land[3]}">${page(`${skyRect(L, `sk-${i}`)}${stars}${sunDisc(L)}${land(kind, L, `${place}${i}`)}${thread(lines, n, `${place}${i}`, { first, last, ink: L.ink, craft: fly })}`)}
      <div class="dtext"><div class="dnum">${x ? x.d : d.no}</div><div class="dwhen">${x ? `${x.m} ${x.y}` : esc(d.date) || 'Day'}<br><span style="color:${L.sub}">${x ? `${x.w}, day ${d.no}` : `Day ${d.no}`}</span></div><h3>${esc(d.title) || 'At leisure'}</h3>${d.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
      <div class="dnight">${d.night.length ? `<div>Tonight you sleep at</div><h3>${d.night.map(esc).join(' and ')}</h3>` : last ? '<h3>Safe journey home</h3>' : ''}${sun ? `<div>In ${esc(g.name)} the sun rises at ${sun[0]} and sets at ${sun[1]}.${moon ? ` <b style="color:#ffe3a1">${moon}.</b>` : ''}</div>` : ''}</div></article>`;
  }).join('');

  const L1 = LIGHT[1];
  const closing = `<section class="full" style="break-after:auto;page-break-after:auto;color:${L1.ink}">${page(`${skyRect(L1, 'sk-z')}${sunDisc(L1)}${land(homeKind, L1, `${place}c`)}${lines.map((g, i) => { const o = GATE + (i - (lines.length - 1) / 2) * 2.6; return `<path d="M${o} -2V${60 + i * 5}Q${o} ${90 + i * 5} ${o - 24} ${96 + i * 5}H18" fill="none" stroke="${g.color}" stroke-width=".95"/>`; }).join('')}`)}
    <div style="position:absolute;left:18mm;top:22mm;width:140mm"><h2 style="font-size:46pt;line-height:1;margin:0;letter-spacing:-1pt;text-wrap:balance">${start != null ? `See you on ${dateOf(start).d}&nbsp;${dateOf(start).m}` : 'See you soon'}${p.deal.clientName ? `, ${esc(p.deal.clientName)}` : ''}</h2></div>
    <div style="position:absolute;left:18mm;right:42mm;bottom:11mm;color:#dbe4f4;font-size:10.4pt;line-height:1.5;display:flex;gap:12mm"><div><b style="color:#fff">Vishal Sharma</b>, Co-Founder<br>+91 70096 59048<br>enquiry@voyage-ed.com</div><div>voyage-ed.com<br>GMADA Aerocity, Mohali</div></div></section>`;

  // Who joins when, as the same lines seen side by side along the dates.
  let join = '';
  if (lines.length > 1 && start != null && end > start) {
    const X = (n) => 4 + ((n - start) / (end - start)) * 166, mid = 11, h = 24 + lines.length * 2.6;
    const dayTicks = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    join = `<svg viewBox="0 0 174 ${h + 9}" style="display:block;width:174mm;margin:0 0 6mm" role="img" aria-label="When each group travels"><rect width="174" height="${h}" fill="#10213f"/>${lines.map((g, i) => {
      const y = mid + i * 2.6, a = X(g.from), b = X(g.to), late = g.from > start, early = g.to < end;
      return `<path fill="none" stroke="${g.color}" stroke-width="1.1" stroke-linecap="round" d="${late ? `M${a - 13} ${h - 5}C${a - 6} ${h - 5} ${a - 7} ${y} ${a} ${y}` : `M${a} ${y}`}H${b}${early ? `C${b + 7} ${y} ${b + 6} ${h - 5} ${b + 13} ${h - 5}` : ''}"/><text x="${late ? a + 1 : a}" y="${late ? h - 4 : mid - 4.5 - (lines.filter((q, k) => k > i && q.from === start).length) * 4.4}" font-family="Figtree,sans-serif" font-size="3.7" font-weight="600" fill="${g.color}">${g.label}${late ? ` joins on ${dateOf(g.from).d} ${dateOf(g.from).m}` : ''}</text>`;
    }).join('')}${dayTicks.map((n) => (dayTicks.length > 16 && (n - start) % 2 ? '' : `<text x="${X(n)}" y="${h + 6}" text-anchor="${n === start ? 'start' : n === end ? 'end' : 'middle'}" font-family="Figtree,sans-serif" font-size="3.6" fill="#6c788c">${dateOf(n).d}${n === start || n === end ? ` ${dateOf(n).m.slice(0, 3)}` : ''}</text>`)).join('')}</svg>`;
  }
  return { cover, night, route, days, closing, join, bands: bands(homeKind) };
}
