/**
 * Luxury flyers for Flyer Studio. Each page is built at the exact output size
 * (post, story or square), so nothing is squeezed or padded afterwards.
 * A long fare sheet or a full package becomes several pages, for a carousel.
 */
import React, { useLayoutEffect, useRef, useState } from 'react';

const DISPLAY = "'Bodoni Moda','Figtree',Georgia,serif";
const TEXT = "'Figtree','Segoe UI',Arial,sans-serif";
export const LUX_SIZES = { post: [1080, 1350, 'Instagram post, 1080×1350'], story: [1080, 1920, 'Story or status, 1080×1920'], square: [1080, 1080, 'Square, 1080×1080'] };
const TONES = {
  navy: { bg: '#10213f', ink: '#ffffff', sub: '#b7c2d4', rule: 'rgba(255,255,255,.28)', gold: '#d3ae63' },
  white: { bg: '#ffffff', ink: '#10213f', sub: '#5d6a80', rule: '#ccd4de', gold: '#8f6d28' },
};
const inr = (n, cur = '₹') => cur + Number(n).toLocaleString('en-IN');
const parts = (t) => String(t || '').split(/[·•\n]/).map((x) => x.trim()).filter(Boolean);
const origin = () => window.location.origin;

/** Cover photos with blurred sides have a clean crop in /hero/tall. */
export function cleanCover(url) {
  const m = String(url || '').match(/\/hero\/(almaty|australia|canada|coorg|dubai|uk)\.jpg$/);
  return m ? `${url.slice(0, m.index)}/hero/tall/${m[1]}.jpg` : url;
}

const Logo = ({ top = 0, left = 64 }) => (
  <div style={{ position: 'absolute', top, left, background: '#fff', padding: '26px 28px 22px' }}>
    <img src={`${origin()}/voyage-ed-logo.jpg`} alt="Voyage-Ed Travels" style={{ height: 74, display: 'block' }} />
  </div>
);
const Photo = ({ src, style }) => (
  <div style={{ background: '#2b4470', overflow: 'hidden', ...style }}>{src && <img src={src} alt="" crossOrigin="anonymous" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}</div>
);
const Page = React.forwardRef(({ size, tone, children }, ref) => {
  const [w, h] = LUX_SIZES[size];
  return <div ref={ref} style={{ position: 'relative', width: w, height: h, overflow: 'hidden', background: tone.bg, color: tone.ink, fontFamily: TEXT, fontWeight: 400, display: 'flex', flexDirection: 'column', textAlign: 'left' }}>{children}</div>;
});

/** Scales its content to fill the space left on the page, within limits. */
function Fit({ children, min = 0.5, max = 1.4, deps }) {
  const box = useRef(null), inner = useRef(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = inner.current, room = box.current;
    const fit = () => {
      if (!el || !room) return;
      let lo = min, hi = max; // widest text wraps differently at each size, so search
      for (let i = 0; i < 9; i += 1) {
        const mid = (lo + hi) / 2;
        el.style.width = `${100 / mid}%`;
        if (el.offsetHeight * mid <= room.clientHeight && el.scrollWidth <= el.offsetWidth + 1) lo = mid; else hi = mid;
      }
      el.style.width = `${100 / lo}%`; setK(lo);
    };
    fit();
    let on = true;
    if (document.fonts) document.fonts.ready.then(() => on && fit());
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps, min, max]);
  return <div ref={box} style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}><div ref={inner} style={{ width: `${100 / k}%`, transform: `scale(${k})`, transformOrigin: '0 0' }}>{children}</div></div>;
}

const Contact = ({ tone, note }) => (
  <div style={{ borderTop: `1px solid ${tone.rule}`, paddingTop: 24, display: 'flex', justifyContent: 'space-between', gap: 24, fontSize: 23, lineHeight: 1.45, color: tone.sub }}>
    <div><span style={{ color: tone.ink, fontWeight: 600 }}>Vishal +91 70096 59048</span><br />Sahitya +91 98187 94297</div>
    <div style={{ textAlign: 'right' }}><span style={{ color: tone.ink, fontWeight: 600 }}>voyage-ed.com</span><br />{note || '@voyage.ed'}</div>
  </div>
);

/* ── Package: a cover and a details page ── */
export function LuxuryPackage({ pkg, groups, photo, size, tone: toneId, refs }) {
  const tone = TONES[toneId];
  const title = pkg.title || pkg.destination || '';
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length), 1);
  const big = Math.min(size === 'square' ? 170 : 210, Math.floor(950 / (longest * 0.56)));
  const nights = (h) => (h.nights ? `${h.nights} night${Number(h.nights) === 1 ? '' : 's'}` : '');
  const meal = { RO: 'Room only', CP: 'Breakfast', MAP: 'Breakfast and one meal', AP: 'All meals', AI: 'All inclusive' };
  const hotels = pkg.hotels.filter((h) => h.name || h.photo);
  const legs = groups.flatMap((g) => g.segments).filter((f) => f.fromCode || f.toCode || f.from || f.to);
  const price = Number(pkg.price) > 0;
  const fact = { flex: 1, fontSize: 29, lineHeight: 1.35 };
  return (
    <>
      <Page ref={(el) => { refs.current[0] = el; }} size={size} tone={TONES.navy}>
        <Photo src={photo} style={{ position: 'absolute', inset: 0 }} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '78%', background: 'linear-gradient(180deg,rgba(9,20,42,0),rgba(9,20,42,.66) 42%,rgba(9,20,42,.94))' }} />
        <Logo />
        <div style={{ position: 'relative', marginTop: 'auto', padding: '0 64px 60px', color: '#fff' }}>
          <div style={{ fontFamily: DISPLAY, fontSize: big, lineHeight: 0.93, letterSpacing: -big * 0.02 }}>{title}</div>
          {pkg.headline && <div style={{ fontSize: 33, marginTop: 30, color: '#e6ebf3' }}>{parts(pkg.headline).join(', ')}</div>}
          <div style={{ display: 'flex', gap: 36, borderTop: '1.5px solid rgba(255,255,255,.6)', marginTop: 40, paddingTop: 26 }}>
            <div style={fact}>{pkg.dates}</div>
            <div style={fact}>{pkg.daysNights}</div>
            {price && <div style={{ ...fact, flex: 1.35, textAlign: 'right' }}><span style={{ fontSize: 54, fontWeight: 300, lineHeight: 1 }}>{inr(pkg.price, pkg.currency)}</span><br /><span style={{ color: '#d5dce8' }}>{pkg.perPerson ? 'per person, twin sharing' : 'total package'}</span></div>}
          </div>
        </div>
      </Page>
      <Page ref={(el) => { refs.current[1] = el; }} size={size} tone={tone}>
        <div style={{ flex: 1, minHeight: 0, padding: '60px 64px 50px', display: 'flex', flexDirection: 'column', gap: 34 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 30 }}>
            <div style={{ fontFamily: DISPLAY, fontSize: 68, lineHeight: 1 }}>{pkg.destination === 'other' ? title : pkg.destination || title}</div>
            <div style={{ fontSize: 26, color: tone.sub, textAlign: 'right' }}>{[pkg.daysNights, pkg.dates].filter(Boolean).join(', ')}</div>
          </div>
          <Fit max={1.5} deps={JSON.stringify([pkg, size, toneId]).length + size + toneId + title}>
            {hotels.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: hotels.length === 1 ? '1fr' : '1fr 1fr', gap: '26px 26px', marginBottom: 32 }}>
                {hotels.map((h, i) => (
                  <div key={i} style={hotels.length === 1 && h.photo ? { display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 28, alignItems: 'end' } : {}}>
                    {h.photo && <Photo src={h.photo} style={{ height: size === 'square' ? 170 : hotels.length === 1 ? 300 : hotels.length === 2 ? 270 : 190 }} />}
                    <div style={{ marginTop: h.photo && hotels.length > 1 ? 16 : 0 }}>
                      <div style={{ fontFamily: DISPLAY, fontSize: 36, lineHeight: 1.12 }}>{h.name}</div>
                      <div style={{ fontSize: 23, lineHeight: 1.45, color: tone.sub, marginTop: 8 }}>{[`${h.stars} star`, nights(h), h.room, meal[h.mealPlan]].filter(Boolean).join(', ')}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {legs.map((f, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 1fr', alignItems: 'center', borderTop: `1px solid ${tone.rule}`, padding: '18px 0', fontSize: 23, lineHeight: 1.35, color: tone.sub }}>
                <div><span style={{ fontFamily: DISPLAY, fontSize: 44, color: tone.ink, lineHeight: 1 }}>{f.fromCode || f.from}</span><br />{[f.fromCode ? f.from : '', f.depTime].filter(Boolean).join(' ')}</div>
                <div style={{ textAlign: 'center' }}><span style={{ color: tone.ink, fontWeight: 600 }}>{f.airline}</span><br />{[f.date, f.cls !== 'Economy' ? f.cls : '', f.baggage].filter(Boolean).join(', ')}</div>
                <div style={{ textAlign: 'right' }}><span style={{ fontFamily: DISPLAY, fontSize: 44, color: tone.ink, lineHeight: 1 }}>{f.toCode || f.to}</span><br />{[f.toCode ? f.to : '', f.arrTime].filter(Boolean).join(' ')}</div>
              </div>
            ))}
            <div style={{ display: 'grid', gridTemplateColumns: pkg.packageExcludes ? '1.5fr 1fr' : '1fr', gap: 44, borderTop: `1px solid ${tone.rule}`, paddingTop: 24 }}>
              {[['Included', pkg.packageIncludes], ['Not included', pkg.packageExcludes]].filter(([, t]) => parts(t).length).map(([k, t]) => (
                <div key={k}><div style={{ fontFamily: DISPLAY, fontSize: 32, marginBottom: 10 }}>{k}</div>{(size === 'square' ? [parts(t).join(', ')] : parts(t)).map((x) => <div key={x} style={{ fontSize: 22, lineHeight: 1.32, color: tone.sub, padding: '6px 0' }}>{x}</div>)}</div>
              ))}
            </div>
          </Fit>
          {price && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: `2px solid ${tone.gold}`, paddingTop: 22 }}><span style={{ fontSize: 28 }}>{pkg.perPerson ? 'Per person, twin sharing' : 'Total package price'}</span><span style={{ fontSize: 66, fontWeight: 300, lineHeight: 1, color: tone.gold }}>{inr(pkg.price, pkg.currency)}</span></div>}
          <Contact tone={tone} />
        </div>
      </Page>
    </>
  );
}

/* ── Fare sheet ── */
const HEAD = 4; // a section heading takes about as much room as four fare rows
export function fareColumns(sections, size) {
  const room = { post: 16, story: 27, square: 9 }[size];
  const blocks = (sections || []).flatMap((s) => {
    const fares = s.fares || [], out = [], per = Math.max(4, room - HEAD);
    for (let i = 0; i === 0 || i < fares.length; i += per) out.push({ ...s, fares: fares.slice(i, i + per), more: i > 0 });
    return out;
  });
  const cols = [];
  let used = Infinity;
  blocks.forEach((b) => { const n = HEAD + b.fares.length; if (used + n > room) { cols.push([]); used = 0; } cols[cols.length - 1].push(b); used += n; });
  const pages = [];
  for (let i = 0; i < cols.length; i += 2) pages.push(cols.slice(i, i + 2));
  return pages;
}

export function LuxuryFares({ data, photo, size, tone: toneId, refs }) {
  const tone = TONES[toneId];
  const pages = fareColumns(data.sections, size);
  const prices = (data.sections || []).flatMap((s) => s.fares || []).map((f) => Number(f.price)).filter((p) => p > 0);
  const [w, h] = LUX_SIZES[size];
  const title = data.title || 'Flight fares';
  // Vendors shout in capitals; set those in normal case.
  const calm = (t) => (t && t === t.toUpperCase() && /[A-Z]{4}/.test(t) ? t.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : t);
  refs.current.length = pages.length;
  return pages.map((cols, pi) => (
    <Page key={pi} ref={(el) => { refs.current[pi] = el; }} size={size} tone={tone}>
      <div style={{ position: 'relative', height: photo ? Math.round(h * (size === 'square' ? 0.27 : 0.3)) : 150, flex: 'none' }}><Photo src={photo} style={{ height: '100%' }} /><Logo /></div>
      <div style={{ flex: 1, minHeight: 0, padding: '40px 64px 44px', display: 'flex', flexDirection: 'column', gap: 30 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 36 }}>
          <div style={{ minWidth: 0 }}><div style={{ fontFamily: DISPLAY, fontSize: title.length > 26 ? 56 : 74, lineHeight: 1, letterSpacing: -1 }}>{calm(title)}</div>{data.subtitle && <div style={{ fontSize: 25, color: tone.sub, marginTop: 12 }}>{calm(data.subtitle)}</div>}</div>
          {prices.length > 0 && <div style={{ textAlign: 'right', whiteSpace: 'nowrap', fontSize: 25, color: tone.sub }}>from<br /><span style={{ fontSize: 60, fontWeight: 300, lineHeight: 1, color: tone.gold }}>{inr(Math.min(...prices))}</span></div>}
        </div>
        <Fit min={0.45} max={1.45} deps={JSON.stringify(cols) + size + toneId + title}>
          <div style={{ display: 'grid', gridTemplateColumns: cols.length > 1 ? '1fr 1fr' : '1fr', gap: 46, width: '100%' }}>
            {cols.map((col, ci) => (
              <div key={ci} style={{ minWidth: 0 }}>{col.map((s, si) => (
                <div key={si} style={{ marginBottom: 34 }}>
                  <div style={{ fontFamily: DISPLAY, fontSize: 38, lineHeight: 1.1 }}>{calm(s.route) || s.routeCodes}</div>
                  <div style={{ fontSize: 25, lineHeight: 1.35, color: tone.sub, margin: '8px 0 12px' }}>{[s.airlineName, s.flightNumber, s.baggage, s.allInclusiveNote].filter(Boolean).map(calm).join(', ')}{s.more ? ' (continued)' : ''}{!s.more && [s.timing1, s.timing2].filter(Boolean).map((t) => <div key={t}>{t}</div>)}</div>
                  {s.fares.map((f, fi) => (
                    <div key={fi} style={{ display: 'flex', justifyContent: 'space-between', gap: 20, borderTop: `1px solid ${tone.rule}`, padding: '9px 0', fontSize: 27, lineHeight: 1.25 }}><span>{f.date}</span>{f.price != null && f.price !== '' ? <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{inr(f.price)}</span> : <span style={{ color: tone.gold }}>{calm(f.note) || 'On call'}</span>}</div>
                  ))}
                </div>
              ))}</div>
            ))}
          </div>
        </Fit>
        <Contact tone={tone} note={pages.length > 1 ? `Page ${pi + 1} of ${pages.length}` : '@voyage.ed'} />
        <div style={{ fontSize: 18, color: tone.sub, marginTop: -14 }}>Fares can change until ticketed. {calm(data.footerNote) || ''}</div>
      </div>
    </Page>
  ));
}

/** Saves every page as a sharp JPEG at twice the output size. */
export async function saveFlyer(refs, size, name) {
  const { toJpeg } = await import('html-to-image');
  const [width, height] = LUX_SIZES[size];
  await Promise.all(["400 60px 'Bodoni Moda'", "300 60px Figtree", "400 20px Figtree", "600 20px Figtree"].map((f) => document.fonts.load(f, 'A₹')));
  const pages = refs.current.filter(Boolean);
  for (let i = 0; i < pages.length; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const href = await toJpeg(pages[i], { width, height, pixelRatio: 2, quality: 0.94, cacheBust: true });
    const a = document.createElement('a');
    a.download = `${name}${pages.length > 1 ? `-${i + 1}` : ''}.jpg`; a.href = href; a.click();
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 350)); // browsers drop downloads fired together
  }
  return pages.length;
}

/** Pages side by side at half size, with the controls above. */
export function LuxuryStage({ size, setSize, tone, setTone, onPhoto, busy, onSave, count, children }) {
  const [w, h] = LUX_SIZES[size];
  const ctl = { width: 'auto', border: '1px solid #c2d2ee', borderRadius: 8, padding: '9px 12px', fontSize: 12.5, fontWeight: 600, background: '#fff', color: '#0d1b3e', cursor: 'pointer', fontFamily: 'inherit' };
  const items = React.Children.toArray(children);
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}>
        <select aria-label="Flyer size" value={size} onChange={(e) => setSize(e.target.value)} style={ctl}>{Object.entries(LUX_SIZES).map(([k, v]) => <option key={k} value={k}>{v[2]}</option>)}</select>
        <select aria-label="Flyer colour" value={tone} onChange={(e) => setTone(e.target.value)} style={ctl}><option value="white">White</option><option value="navy">Navy</option></select>
        <label style={ctl}>Change photo<input type="file" accept="image/*" aria-label="Cover photo" onChange={(e) => { onPhoto(e.target.files && e.target.files[0]); e.target.value = ''; }} style={{ display: 'none' }} /></label>
        <button type="button" onClick={onSave} disabled={busy} style={{ ...ctl, background: '#0d1b3e', color: '#fff', borderColor: '#0d1b3e' }}>{busy ? 'Making images…' : count > 1 ? `Download ${count} images` : 'Download image'}</button>
      </div>
      <div style={{ overflow: 'auto', paddingBottom: 8 }} data-testid="lux-stage"><div style={{ zoom: 0.5, display: 'flex', flexWrap: 'wrap', gap: 32, minHeight: h, width: 'max-content', maxWidth: Math.max(w * 2 + 32, 2200) }}>{items}</div></div>
    </div>
  );
}
