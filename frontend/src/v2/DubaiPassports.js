// Dubai / UAE bookings only: upload passports, find the ECR ones, see who is
// pending, put the visa cost in the booking and download the Excel list.
import React, { useMemo, useState } from 'react';
import { isUaeTrip, summary, nameOf, buildReview, applyReview, pageEcr, visaLine, withVisaCost, passportSheet, UAE_FEES } from './uaePassports';
import { downloadXlsx } from './xlsx';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const toast = (m, k) => window.veToast && window.veToast(m, k);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const fileSafe = (s) => String(s || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
const muted = { fontSize: 12.5, color: '#5d6a80' };
const th = { textAlign: 'left', padding: '8px 7px', fontSize: 12, fontWeight: 600, color: '#5d6a80', borderBottom: '1px solid #d5dce8', whiteSpace: 'nowrap' };
const td = { padding: '9px 7px', borderBottom: '1px solid #e8ecf5', verticalAlign: 'middle' };

const exportList = (deals, clientOf, label) => {
  const sheet = passportSheet(deals, clientOf);
  if (!sheet.rows.length) { toast('Add the number of travellers first', 'warning'); return; }
  downloadXlsx(`${fileSafe(label)}.xlsx`, { ...sheet, name: 'Dubai passports' });
};

/* Read files four at a time: the server accepts four pictures per call and five calls a minute. */
async function readAll(files, runAI, onStep) {
  const pages = [], failed = [];
  for (let i = 0; i < files.length; i += 4) {
    const part = files.slice(i, i + 4);
    for (let tries = 0; ; tries += 1) {
      onStep(`Reading ${i + 1}${part.length > 1 ? `–${i + part.length}` : ''} of ${files.length}…`);
      try {
        const got = await runAI('uaePassport', part);
        (Array.isArray(got.pages) ? got.pages : []).forEach((p) => pages.push({ ...p, file: i + Math.min(part.length, Math.max(1, Number(p.file) || 1)) }));
        break;
      } catch (e) {
        const msg = String((e && e.message) || e);
        if (/too many|slow down|rate|429/i.test(msg) && !/daily/i.test(msg) && tries < 5) { onStep(`Read ${i} of ${files.length}. The server needs a short pause, continuing by itself…`); await wait(15000); continue; }
        failed.push({ names: part.map((f) => f.name || 'photo'), msg }); break;
      }
    }
  }
  return { pages, failed };
}

function Review({ files, result, deal, ui, onClose, onSaved }) {
  const { ModalShell, patchDeal, saveErr, log, inputStyle } = ui;
  const [rev, setRev] = useState(() => buildReview(result.pages, deal.travellers));
  const [saving, setSaving] = useState(false), [err, setErr] = useState('');
  const urls = useMemo(() => files.map((f) => (f.type.indexOf('image') === 0 ? URL.createObjectURL(f) : '')), [files]);
  React.useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls]);
  const setBack = (i, patch) => setRev((r) => ({ ...r, backs: r.backs.map((b, k) => (k === i ? { ...b, ...patch } : b)) }));
  const label = (x) => nameOf(x.front && x.isNew ? x.front : x.t) || 'Unnamed traveller';
  const fronts = rev.people.filter((x) => x.front);
  const seen = new Set(result.pages.map((p) => p.file));
  const blank = files.map((f, i) => i + 1).filter((n) => !seen.has(n) && !result.failed.some((x) => x.names.includes(files[n - 1].name || 'photo')));
  const twice = rev.backs.filter((b) => b.person).map((b) => b.person).filter((k, i, a) => a.indexOf(k) !== i);

  const save = async () => {
    if (twice.length) { setErr('Two back pages are set to the same person. Correct one of them first.'); return; }
    if (!fronts.length && !rev.backs.some((b) => b.person)) { setErr('No passport page to save.'); return; }
    setSaving(true); setErr('');
    try {
      const travellers = applyReview(rev, deal.travellers, (i) => `tv_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`, new Date().toISOString());
      const updated = await patchDeal(deal, { travellers, auditLog: [...(deal.auditLog || []), log(`Passports read: ${fronts.length} front, ${rev.backs.filter((b) => b.person).length} back`)] });
      toast('Passports saved ✓', 'success'); onSaved(updated);
    } catch (e) { setErr(saveErr()); setSaving(false); }
  };
  const Thumb = ({ n }) => (urls[n - 1]
    ? <a href={urls[n - 1]} target="_blank" rel="noreferrer" title="Open the picture"><img src={urls[n - 1]} alt={`File ${n}`} style={{ width: 84, height: 60, objectFit: 'cover', objectPosition: 'top', display: 'block', border: '1px solid #d5dce8' }} /></a>
    : <div style={{ width: 84, height: 60, display: 'grid', placeItems: 'center', border: '1px solid #d5dce8', ...muted }}>PDF</div>);
  const card = { display: 'grid', gridTemplateColumns: '84px 1fr', gap: 12, padding: '10px 0', borderBottom: '1px solid #e8ecf5', fontSize: 13 };

  return (
    <ModalShell title="Check before saving" onClose={onClose} onSubmit={save} saving={saving} err={err} submitLabel="Save passports">
      {result.failed.map((f, i) => <div key={i} role="alert" style={{ background: '#fef2f2', color: '#b91c1c', padding: '9px 12px', fontSize: 12.5 }}>Could not read {f.names.join(', ')}: {f.msg}. Upload {f.names.length > 1 ? 'them' : 'it'} again.</div>)}
      {(rev.others.length > 0 || blank.length > 0) && <div style={{ background: '#fdf6e5', padding: '9px 12px', fontSize: 12.5 }}>No passport page found in: {[...new Set([...rev.others.map((p) => p.file), ...blank])].map((n) => files[n - 1].name || `file ${n}`).join(', ')}.</div>}
      {fronts.length > 0 && <div><b style={{ fontSize: 14 }}>Front pages ({fronts.length})</b>
        {fronts.map((x) => <div key={x.key} style={card}><Thumb n={x.front.file} /><div><b>{nameOf(x.front) || 'Name not readable'}</b><div style={muted}>{x.front.passportNo || 'Number not readable'}{x.front.passportExpiry ? `, valid to ${x.front.passportExpiry}` : ''}</div><div style={muted}>{x.isNew ? 'New traveller' : `Updates ${label(x)}`}</div></div></div>)}</div>}
      {rev.backs.length > 0 && <div><b style={{ fontSize: 14 }}>Back pages ({rev.backs.length})</b>
        {rev.backs.map((b, i) => {
          const ecr = b.ecr || pageEcr(b.page);
          return <div key={i} style={card}><Thumb n={b.page.file} /><div style={{ display: 'grid', gap: 7 }}>
            <label style={{ display: 'grid', gap: 3 }}><span style={muted}>{b.person ? (b.sure ? 'Belongs to' : 'Matched by order only, please check') : 'Whose back page is this?'}</span>
              <select value={b.person} onChange={(e) => setBack(i, { person: e.target.value, sure: true })} style={{ ...inputStyle, borderColor: b.person && b.sure ? undefined : '#c9961a' }}>
                <option value="">Do not save this page</option>{rev.people.map((x) => <option key={x.key} value={x.key}>{label(x)}</option>)}
              </select></label>
            <label style={{ display: 'grid', gap: 3 }}><span style={muted}>{ecr ? (b.ecr ? 'Set by you' : ecr === 'yes' ? `Printed on the page: “${b.page.ecrText || 'ECR'}”` : 'Top of the page is clear, no ECR printed') : 'Top of the page is cut or unclear. Look at the picture.'}</span>
              <select value={ecr} onChange={(e) => setBack(i, { ecr: e.target.value })} style={{ ...inputStyle, borderColor: ecr ? undefined : '#c9961a' }}><option value="">Not sure yet</option><option value="yes">ECR (Emigration Check Required)</option><option value="no">Not ECR</option></select></label>
          </div></div>;
        })}</div>}
      <div style={muted}>The pictures are not kept in the CRM. Only the details above are saved.</div>
    </ModalShell>
  );
}

export function DubaiPassportPanel({ deal, clientOf, onSaved, ui }) {
  const { PasteZone, runAI, patchDeal, saveErr, log, inputStyle, toINR } = ui;
  const [step, setStep] = useState(''), [review, setReview] = useState(null), [busy, setBusy] = useState(false);
  const s = summary(deal);
  const [fees, setFees] = useState(null);
  if (!isUaeTrip(deal)) return null;
  const line = visaLine(deal), inDeal = line ? toINR(line.costPrice, line.currency || 'INR', line.exchangeRate) : 0;

  const onFiles = async (files) => {
    setStep('Starting…');
    try {
      const result = await readAll(files, runAI, setStep);
      if (!result.pages.length && result.failed.length) toast(`Could not read the files: ${result.failed[0].msg}`, 'warning');
      else setReview({ files, result });
    } finally { setStep(''); }
  };
  const save = async (patch, done) => {
    setBusy(true);
    try { onSaved(await patchDeal(deal, patch)); toast(done, 'success'); return true; } catch (e) { toast(saveErr(), 'warning'); return false; } finally { setBusy(false); }
  };
  const mark = (t, patch, what) => save({ travellers: deal.travellers.map((x) => (x.id === t.id ? { ...x, ...patch } : x)), auditLog: [...(deal.auditLog || []), log(`${nameOf(t)}: ${what}`)] }, 'Saved ✓');
  const putCost = () => {
    if (inDeal && inDeal !== s.cost && !window.confirm(`Visa cost in this booking is ${inr(inDeal)}. Change it to ${inr(s.cost)}?`)) return;
    save({ visaVendors: withVisaCost(deal, s.cost, `vs_${Date.now()}`), auditLog: [...(deal.auditLog || []), log(`Dubai visa cost set to ${inr(s.cost)}`)] }, 'Visa cost updated ✓');
  };
  const Stat = ({ n, t, warn }) => <div style={{ minWidth: 92 }}><div style={{ fontSize: 26, lineHeight: 1.1, fontWeight: 600, color: warn ? '#a15c07' : '#0d1b3e' }}>{n}</div><div style={muted}>{t}</div></div>;

  return (
    <div className="v2-acc" id="dubai-passports">
      <div className="v2-acc-head">
        <div className="v2-acc-icon">🛂</div>
        <div className="v2-acc-title-block"><h3 className="v2-acc-title">Dubai Passports & ECR</h3>
          <div className="v2-acc-meta">{s.total ? (s.pending ? `${s.received} of ${s.total} passports received, ${s.pending} pending` : `All ${s.total} passports received`) : 'Add the number of travellers in this booking'}</div></div>
        <div className="v2-acc-actions"><button className="v2-acc-btn-sm" onClick={() => exportList([deal], clientOf, `Dubai passports ${clientOf(deal)} ${deal.dealNumber || ''}`)}>Download Excel</button></div>
      </div>
      <div className="v2-acc-body" style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 30px' }}>
          <Stat n={s.total} t="Travellers" /><Stat n={s.received} t="Received" /><Stat n={s.pending} t="Pending" warn={s.pending > 0} /><Stat n={s.ecr} t="ECR" /><Stat n={s.nonEcr} t="Not ECR" />{s.unknown > 0 && <Stat n={s.unknown} t="ECR not known" warn />}
        </div>
        {s.pax > 0 && s.people.length > s.pax && <div role="alert" style={{ background: '#fdf6e5', padding: '9px 12px', fontSize: 12.5 }}>There are {s.people.length} names here, but the booking says {s.pax} travellers. Remove the extra name or correct the count.</div>}
        <div>
          <PasteZone hint="Add front and back pages of all travellers: photos, scans or PDF" accept="image/*,.pdf" multiple onFiles={onFiles} extracting={!!step} />
          {step && <div role="status" style={{ ...muted, marginTop: 6 }}>{step}</div>}
        </div>
        {s.total > 0 && <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr><th style={th}>Passenger</th><th style={{ ...th, textAlign: 'center' }}>Front</th><th style={{ ...th, textAlign: 'center' }}>Back</th><th style={th}>ECR</th><th style={{ ...th, textAlign: 'right' }}>Visa cost</th></tr></thead>
          <tbody>
            {s.people.map((p) => <tr key={p.t.id}>
              <td style={td}><b>{nameOf(p.t) || 'Unnamed traveller'}</b>{p.t.passportNo && <div style={muted}>{p.t.passportNo}</div>}</td>
              <td style={{ ...td, textAlign: 'center' }}><input type="checkbox" aria-label={`Front page received, ${nameOf(p.t)}`} checked={p.front} disabled={busy} onChange={(e) => mark(p.t, { ppFront: e.target.checked }, `front page ${e.target.checked ? 'received' : 'not received'}`)} style={{ width: 18, height: 18 }} /></td>
              <td style={{ ...td, textAlign: 'center' }}>{p.needBack ? <input type="checkbox" aria-label={`Back page received, ${nameOf(p.t)}`} checked={p.back} disabled={busy} onChange={(e) => mark(p.t, { ppBack: e.target.checked }, `back page ${e.target.checked ? 'received' : 'not received'}`)} style={{ width: 18, height: 18 }} /> : <span style={muted}>Not needed</span>}</td>
              <td style={td}><select aria-label={`ECR, ${nameOf(p.t)}`} value={p.ecr} disabled={busy} onChange={(e) => mark(p.t, { ecr: e.target.value }, e.target.value === 'yes' ? 'ECR' : e.target.value === 'no' ? 'not ECR' : 'ECR not known')} style={{ ...inputStyle, width: 108, minWidth: 108, padding: '7px 6px', fontSize: 13, fontWeight: p.ecr === 'yes' ? 700 : 400, borderColor: p.ecr ? undefined : '#c9961a' }}><option value="">Not known</option><option value="yes">ECR</option><option value="no">Not ECR</option></select></td>
              <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{inr(s.fees.base + (p.ecr === 'yes' ? s.fees.ecr : 0))}</td></tr>)}
            {s.unnamed > 0 && <tr><td style={{ ...td, color: '#a15c07' }} colSpan={4}>{s.unnamed} more {s.unnamed === 1 ? 'traveller has' : 'travellers have'} not sent a passport</td><td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{inr(s.unnamed * s.fees.base)}</td></tr>}
          </tbody></table></div>}
        {s.total > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 600, color: '#0d1b3e' }}>Visa cost {inr(s.cost)}</div>
            <div style={muted}>{s.total} × {inr(s.fees.base)}{s.ecr > 0 ? ` + ${s.ecr} ECR × ${inr(s.fees.ecr)}` : ''}. {s.unknown > 0 ? `Could go up to ${inr(s.maxCost)} if everyone not yet known is ECR.` : 'Final, everyone is checked.'}</div>
            {!fees && <button type="button" onClick={() => setFees({ ...s.fees })} style={{ background: 'none', border: 0, padding: '6px 0', color: '#334e82', textDecoration: 'underline', cursor: 'pointer', fontSize: 12.5 }}>Change visa rates</button>}
            {fees && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', marginTop: 8 }}>
              {[['base', 'Per person'], ['ecr', 'Extra for ECR']].map(([k, t]) => <label key={k} style={{ display: 'grid', gap: 3 }}><span style={muted}>{t}</span><input type="number" min="0" value={fees[k]} onChange={(e) => setFees({ ...fees, [k]: e.target.value })} placeholder={String(UAE_FEES[k])} style={{ ...inputStyle, width: 120 }} /></label>)}
              <button className="v2-acc-btn-sm" disabled={busy} onClick={async () => { if (await save({ uaeVisaFees: fees }, 'Visa rates saved for this booking ✓')) setFees(null); }}>Save rates</button><button className="v2-acc-btn-sm" onClick={() => setFees(null)}>Cancel</button></div>}
          </div>
          {inDeal === s.cost ? <div style={{ ...muted, color: '#15803d' }}>✓ This cost is in the booking</div>
            : <button className="v2-acc-btn-primary" disabled={busy} onClick={putCost}>{inDeal ? `Update visa cost from ${inr(inDeal)}` : 'Put this cost in the booking'}</button>}
        </div>}
      </div>
      {review && <Review {...review} deal={deal} ui={ui} onClose={() => setReview(null)} onSaved={(d) => { setReview(null); onSaved(d); }} />}
    </div>
  );
}

/** All booked Dubai trips on the Visa Filings page. */
export function DubaiPassportOverview({ deals, clientOf, onOpen }) {
  const rows = deals.filter(isUaeTrip).map((d) => ({ d, s: summary(d) })).filter((r) => r.s.total > 0).sort((a, b) => (b.s.pending > 0) - (a.s.pending > 0));
  if (!rows.length) return null;
  const sum = (k) => rows.reduce((a, r) => a + r.s[k], 0);
  return (
    <section className="v2-acc" style={{ marginBottom: 22 }} aria-label="Dubai passports">
      <div className="v2-acc-head"><div className="v2-acc-icon">🛂</div>
        <div className="v2-acc-title-block"><h3 className="v2-acc-title">Dubai Passports</h3><div className="v2-acc-meta">{rows.length} {rows.length === 1 ? 'booking' : 'bookings'}, {sum('received')} of {sum('total')} passports received, {sum('pending')} pending</div></div>
        <div className="v2-acc-actions"><button className="v2-acc-btn-sm" onClick={() => exportList(rows.map((r) => r.d), clientOf, 'Dubai passports all bookings')}>Download Excel</button></div></div>
      <div className="v2-acc-body" style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead><tr>{['Booking', 'Travel dates', 'Received', 'Pending', 'ECR', 'Visa cost'].map((h, i) => <th key={h} style={{ ...th, textAlign: i > 1 ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(({ d, s }) => <tr key={d._id}>
          <td style={td}><button type="button" onClick={() => onOpen(d)} style={{ background: 'none', border: 0, padding: 0, font: 'inherit', fontWeight: 600, color: '#0d1b3e', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left' }}>{clientOf(d)}</button><div style={muted}>{d.dealNumber || ''}</div></td>
          <td style={td}>{d.travelDates || 'Not set'}</td><td style={{ ...td, textAlign: 'right' }}>{s.received} of {s.total}</td>
          <td style={{ ...td, textAlign: 'right', color: s.pending ? '#a15c07' : '#15803d', fontWeight: 600 }}>{s.pending || '✓'}</td><td style={{ ...td, textAlign: 'right' }}>{s.ecr || ''}{s.unknown ? <span style={muted}> ({s.unknown} not known)</span> : ''}</td><td style={{ ...td, textAlign: 'right' }}>{inr(s.cost)}</td></tr>)}</tbody></table></div>
    </section>
  );
}
