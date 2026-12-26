/** Joining Direct UI: Yes/No question + group editor (query form and deal page) and the deal-page panel. */
import React, { useState, useMemo } from 'react';
import {
  JD_KINDS, jdOn, groupPax, sumPax, paxText, jdPaxCount, tripSpan, newGroup, scenarioOf,
  groupErrors, groupsFor, splitDeal, checkDeal, hubsFor, dayNo, fmtDate, fmtDay,
} from './jd';

const inp = { width: '100%', padding: '8px 10px', border: '1px solid #dbe3f1', borderRadius: 8, fontSize: 12.5, fontFamily: 'inherit', color: '#0d1b3e', outline: 'none', boxSizing: 'border-box', background: '#fff' };
const lab = { fontSize: 10, fontWeight: 700, color: '#6b7a99', marginBottom: 4 };
const COLORS = ['#1d4ed8', '#b45309', '#15803d', '#9333ea', '#be123c', '#0e7490'];
const inr = (n) => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');

function Pick({ label, value, options, onChange }) {
  return (
    <div>
      <div style={lab}>{label}</div>
      <div role="group" aria-label={label} style={{ display: 'flex', border: '1px solid #dbe3f1', borderRadius: 8, overflow: 'hidden' }}>
        {options.map(([v, t]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
            style={{ flex: 1, border: 'none', padding: '8px 4px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', background: value === v ? '#0d1b3e' : '#fff', color: value === v ? '#fff' : '#5a6b8c' }}>{t}</button>
        ))}
      </div>
    </div>
  );
}

/** Default start: people on our ticket + people joining direct. */
export function startGroups(totalAdults, jdCount) {
  const jdN = Math.max(1, Number(jdCount) || 1);
  const ours = Math.max(0, (Number(totalAdults) || 0) - jdN);
  const out = [];
  if (ours > 0) out.push(newGroup(0, { adults: ours }));
  out.push(newGroup(out.length, { adults: jdN, arr: 'self' }));
  return out;
}

export function JDGroupsEditor({ groups, onChange, destination }) {
  const upd = (id, patch) => onChange(groups.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const hubs = hubsFor(destination);
  const jd = { groups };
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {hubs.length > 0 && <datalist id="jd-hubs">{hubs.map((h) => <option key={h} value={h} />)}</datalist>}
      {groups.map((g, i) => (
        <div key={g.id} style={{ border: '1px solid #dbe3f1', borderLeft: `4px solid ${COLORS[i % COLORS.length]}`, borderRadius: 10, padding: 12, background: '#fff', display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input aria-label="Group name" value={g.name} onChange={(e) => upd(g.id, { name: e.target.value })} placeholder="e.g. Sharma couple" style={{ ...inp, fontWeight: 700 }} />
            {groups.length > 1 && <button type="button" aria-label={`Remove ${g.name}`} onClick={() => onChange(groups.filter((x) => x.id !== g.id))} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 15 }}>✕</button>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            {[['adults', 'Adults'], ['children', 'Children'], ['infants', 'Infants']].map(([k, t]) => (
              <div key={k}><div style={lab}>{t}</div><input aria-label={`${g.name} ${t}`} type="number" min="0" value={g[k]} onChange={(e) => upd(g.id, { [k]: e.target.value })} style={inp} /></div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
            <Pick label="Arrival ticket" value={g.arr} options={[['us', 'We book'], ['self', 'They book']]} onChange={(v) => upd(g.id, { arr: v })} />
            <Pick label="Return ticket" value={g.dep} options={[['us', 'We book'], ['self', 'They book']]} onChange={(v) => upd(g.id, { dep: v })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div><div style={lab}>Joins us on</div><input aria-label={`${g.name} join date`} type="date" value={g.joinDate} onChange={(e) => upd(g.id, { joinDate: e.target.value })} style={inp} /></div>
            <div><div style={lab}>Joins at</div><input aria-label={`${g.name} join city`} list="jd-hubs" value={g.joinCity} onChange={(e) => upd(g.id, { joinCity: e.target.value })} placeholder="e.g. Abu Dhabi" style={inp} /></div>
            <div><div style={lab}>Our services end on</div><input aria-label={`${g.name} leave date`} type="date" value={g.leaveDate} onChange={(e) => upd(g.id, { leaveDate: e.target.value })} style={inp} /></div>
            <div><div style={lab}>Leaves from</div><input aria-label={`${g.name} leave city`} list="jd-hubs" value={g.leaveCity} onChange={(e) => upd(g.id, { leaveCity: e.target.value })} placeholder="e.g. Dubai" style={inp} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
            <Pick label="Visa" value={g.visa} options={[['us', 'We do it'], ['self', 'They do it'], ['na', 'Not needed']]} onChange={(v) => upd(g.id, { visa: v })} />
            <Pick label="Insurance" value={g.insurance} options={[['us', 'We do it'], ['self', 'They do it']]} onChange={(v) => upd(g.id, { insurance: v })} />
          </div>
          <div style={{ fontSize: 11, color: '#5a6b8c' }}>{scenarioOf(g, jd)}</div>
        </div>
      ))}
      <button type="button" onClick={() => { const last = groups[groups.length - 1] || {}; onChange([...groups, newGroup(groups.length, { joinDate: last.joinDate || '', leaveDate: last.leaveDate || '' })]); }}
        style={{ background: '#f4f7fc', border: '1px dashed #c2d2ee', borderRadius: 8, padding: 9, cursor: 'pointer', fontSize: 12, fontWeight: 700, color: '#334e82', fontFamily: 'inherit' }}>+ Add another group</button>
      <div style={{ fontSize: 12, color: '#0d1b3e', fontWeight: 700 }}>Total: {paxText(sumPax(groups))} · Joining Direct: {jdPaxCount(jd)}</div>
    </div>
  );
}

/** First question of every new query. value: null (not answered) | {enabled, groups, map}. */
export function JDQuestion({ value, onChange, totalAdults, destination, knownGroups }) {
  const on = !!(value && value.enabled);
  const btn = (active) => ({ flex: 1, padding: '10px 8px', borderRadius: 10, border: '1.5px solid ' + (active ? '#0d1b3e' : '#dbe3f1'), background: active ? '#0d1b3e' : '#fff', color: active ? '#fff' : '#334e82', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' });
  return (
    <div style={{ background: '#f7f9fd', border: '1px solid #dbe3f1', borderRadius: 12, padding: 14, display: 'grid', gap: 10 }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: '#0d1b3e' }}>Is this a Joining Direct query? *</div>
      <div style={{ fontSize: 11.5, color: '#5a6b8c', marginTop: -6 }}>Is anyone coming on their own ticket, or joining the tour midway?</div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" aria-pressed={!!value && !on} onClick={() => onChange({ enabled: false })} style={btn(!!value && !on)}>No, all travel together</button>
        <button type="button" aria-pressed={on} onClick={() => onChange(on ? value : { enabled: true, groups: knownGroups && knownGroups.length ? knownGroups : startGroups(totalAdults, 2), map: {} })} style={btn(on)}>Yes</button>
      </div>
      {on && (
        <>
          {knownGroups && knownGroups.length > 0 && <div style={{ fontSize: 11.5, color: '#15803d', fontWeight: 600 }}>Groups copied from the current destination. Enter the dates and cities for this one, and change anything that is different.</div>}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', alignItems: 'center', gap: 10 }}>
            <label htmlFor="jd-count" style={{ fontSize: 12, fontWeight: 700, color: '#334e82' }}>How many people are joining direct?</label>
            <input id="jd-count" type="number" min="1" value={value.count ?? jdPaxCount(value)} onChange={(e) => {
              const count = e.target.value, k = Math.max(1, Number(count) || 1);
              const jdG = value.groups.filter((g) => g.arr === 'self');
              // One JD group: just resize it. Otherwise the per-group boxes are the place to edit.
              const groups = jdG.length === 1 ? value.groups.map((g) => (g === jdG[0] ? { ...g, adults: Math.max(0, k - (Number(g.children) || 0) - (Number(g.infants) || 0)) } : g)) : value.groups;
              onChange({ ...value, count, groups });
            }} style={inp} />
          </div>
          <JDGroupsEditor groups={value.groups} destination={destination} onChange={(groups) => onChange({ ...value, count: undefined, groups })} />
        </>
      )}
    </div>
  );
}

function Shell({ title, onClose, children, footer }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,35,80,.45)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={title} style={{ background: '#fff', borderRadius: 16, width: 560, maxWidth: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid #e8ecf5', display: 'flex', justifyContent: 'space-between' }}>
          <h3 style={{ fontSize: 18, margin: 0, color: '#0d1b3e' }}>{title}</h3>
          <button aria-label="Close" onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 17, cursor: 'pointer', color: '#6b7a99' }}>✕</button>
        </div>
        <div style={{ padding: '16px 22px', overflowY: 'auto' }}>{children}</div>
        <div style={{ padding: '14px 22px', borderTop: '1px solid #e8ecf5', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>{footer}</div>
      </div>
    </div>
  );
}

export function JDPanel({ deal, valueOf, sell, onSave }) {
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const on = jdOn(deal);
  const split = useMemo(() => (on ? splitDeal(deal, valueOf, sell) : null), [deal, on, sell, valueOf]);
  const checks = useMemo(() => (on ? checkDeal(deal) : []), [deal, on]);

  const save = async (jd, msg) => {
    setSaving(true); setErr('');
    try { await onSave(jd, msg); setEdit(null); } catch (e) { setErr('Could not save. Check your connection and try again.'); }
    setSaving(false);
  };
  const openEdit = () => { setErr(''); setEdit(deal.jd && deal.jd.groups && deal.jd.groups.length ? deal.jd.groups : startGroups(deal.adults, 2)); };

  const editor = edit && (
    <Shell title="Joining Direct groups" onClose={() => setEdit(null)} footer={(
      <>
        <button className="v2-acc-btn-sm" onClick={() => setEdit(null)}>Cancel</button>
        <button className="v2-acc-btn-primary" disabled={saving} onClick={() => {
          const errors = groupErrors(edit);
          if (errors.length) { setErr(errors.join(' · ')); return; }
          const ids = new Set(edit.map((g) => g.id));
          const map = Object.fromEntries(Object.entries((deal.jd && deal.jd.map) || {}).map(([k, v]) => [k, v.filter((x) => ids.has(x))]).filter(([, v]) => v.length));
          save({ ...(deal.jd || {}), enabled: true, groups: edit, map }, 'Joining Direct groups updated');
        }}>{saving ? 'Saving…' : 'Save groups'}</button>
      </>
    )}>
      {err && <div style={{ background: '#fef2f2', color: '#b91c1c', padding: '9px 12px', borderRadius: 8, fontSize: 12, marginBottom: 10 }}>{err}</div>}
      <JDGroupsEditor groups={edit} onChange={setEdit} destination={deal.destination} />
    </Shell>
  );

  if (!on) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, border: '1px solid #e3eaf7', background: '#fff', borderRadius: 12, padding: '10px 14px', marginBottom: 14 }}>
        <span style={{ fontSize: 12.5, color: '#5a6b8c' }}><b style={{ color: '#0d1b3e' }}>Joining Direct:</b> No</span>
        <button className="v2-acc-btn-sm" onClick={openEdit}>Turn on Joining Direct</button>
        {editor}
      </div>
    );
  }

  const { groups } = deal.jd;
  const { start, end } = tripSpan(deal.jd);
  const len = start != null && end != null ? Math.max(1, end - start) : 1;
  const selfGroups = groups.filter((g) => g.arr === 'self' || g.dep === 'self');
  const toggle = (v, kind, gid) => {
    const { ids } = groupsFor(v, deal, kind);
    const next = ids.includes(gid) ? ids.filter((x) => x !== gid) : [...ids, gid];
    if (!next.length) { window.veToast && window.veToast('At least one group is needed', 'warning'); return; }
    save({ ...deal.jd, map: { ...(deal.jd.map || {}), [v.id]: next } }, 'Joining Direct service groups changed');
  };
  const auto = (v) => { const map = { ...(deal.jd.map || {}) }; delete map[v.id]; save({ ...deal.jd, map }, 'Joining Direct service set to auto'); };
  const name = (v, kind) => (kind === 'hotel' && v.hotelName) || (kind === 'cruise' && v.shipName) || (kind === 'cab' && [v.cabType, v.vehicleType].filter(Boolean).join(' · ')) || (kind === 'other' && (v.itemType === 'Other' ? v.itemName : v.itemType)) || v.label || v.name || 'Service';
  const when = (v, kind) => {
    if (kind === 'flight' || kind === 'train') return [...(v.sectors || v.segments || []), ...(v.returnSectors || v.returnSegments || [])].map((s) => `${s.from || '?'}→${s.to || '?'} ${fmtDate(s.date)}`).join(', ');
    const a = v.checkIn || v.startDate || v.date, b = v.checkOut || v.endDate;
    return a ? fmtDate(a) + (b && b !== a ? ' – ' + fmtDate(b) : '') : '';
  };
  const th = { textAlign: 'right', padding: '6px 8px', fontSize: 10.5, color: '#6b7a99', fontWeight: 700, whiteSpace: 'nowrap' };
  const td = { textAlign: 'right', padding: '8px', fontSize: 12.5, color: '#0d1b3e', borderTop: '1px solid #eef2f9', whiteSpace: 'nowrap' };

  return (
    <div data-testid="jd-panel" style={{ border: '1px solid #dbe3f1', background: '#fff', borderRadius: 14, padding: 16, marginBottom: 14 }}>
      {editor}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#0d1b3e' }}>Joining Direct</div>
          <div style={{ fontSize: 12, color: '#5a6b8c' }}>{groups.length} group{groups.length > 1 ? 's' : ''} · {paxText(sumPax(groups))} · {jdPaxCount(deal.jd)} joining direct</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <button className="v2-acc-btn-primary" onClick={openEdit} disabled={saving}>Edit groups</button>
          <button className="v2-acc-btn-sm" disabled={saving} onClick={() => { if (window.confirm('Turn off Joining Direct? Every per-person rate will then apply to all pax. Your groups stay saved.')) save({ ...deal.jd, enabled: false }, 'Joining Direct turned off'); }}>Turn off</button>
        </div>
      </div>
      {err && !edit && <div style={{ color: '#b91c1c', fontSize: 12, marginBottom: 8 }}>{err}</div>}

      <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
        {groups.map((g, i) => {
          const j = dayNo(g.joinDate), l = dayNo(g.leaveDate), ok = j != null && l != null && start != null;
          return (
            <div key={g.id}>
              <div style={{ fontSize: 12, color: '#334e82', marginBottom: 3 }}><b style={{ color: COLORS[i % COLORS.length] }}>{g.name}</b> ({paxText(g)}) · {scenarioOf(g, deal.jd)}</div>
              <div style={{ background: '#f1f4fa', borderRadius: 6, height: 24, position: 'relative', overflow: 'hidden' }}>
                {ok && <div style={{ position: 'absolute', left: `${((j - start) / len) * 100}%`, width: `${Math.max(4, ((l - j) / len) * 100)}%`, top: 0, bottom: 0, background: COLORS[i % COLORS.length], borderRadius: 6, color: '#fff', fontSize: 10.5, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px', gap: 6, boxSizing: 'border-box', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                  <span>{fmtDay(j)} {g.joinCity}</span><span>{fmtDay(l)} {g.leaveCity}</span>
                </div>}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ overflowX: 'auto', marginBottom: 14 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={{ ...th, textAlign: 'left' }}>Group</th><th style={th}>Cost</th><th style={th}>Selling</th><th style={th}>Profit</th><th style={th}>Per person</th></tr></thead>
          <tbody>
            {split.rows.map((r) => (
              <tr key={r.group.id}>
                <td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>{r.group.name}</td>
                <td style={td}>{inr(r.cost)}</td><td style={{ ...td, fontWeight: 700 }}>{inr(r.sell)}</td><td style={td}>{inr(r.sell - r.cost)}</td>
                <td style={td}>{r.types.map((t) => `${t.type} ${inr(t.pp)}`).join(', ') || '—'}</td>
              </tr>
            ))}
            <tr><td style={{ ...td, textAlign: 'left', fontWeight: 800 }}>Total</td><td style={{ ...td, fontWeight: 800 }}>{inr(split.cost)}</td><td style={{ ...td, fontWeight: 800 }}>{inr(split.sell)}</td><td style={{ ...td, fontWeight: 800 }}>{inr(split.sell - split.cost)}</td><td style={td}>{groups.reduce((s, g) => s + groupPax(g), 0)} pax</td></tr>
          </tbody>
        </table>
      </div>

      <div style={{ background: '#f4f7fc', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: '#33446b', lineHeight: 1.6 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <b style={{ color: '#0d1b3e' }}>Share the selling price by:</b>
          {[['cost', 'Cost (same profit % for every group)'], ['own', "Each service's own selling price"]].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={split.by === id} disabled={saving || !split.cost} onClick={() => save({ ...deal.jd, split: id }, 'Joining Direct price sharing changed')}
              style={{ border: `1px solid ${split.by === id ? '#0d1b3e' : '#dbe3f1'}`, background: split.by === id ? '#0d1b3e' : '#fff', color: split.by === id ? '#fff' : '#5a6b8c', borderRadius: 20, padding: '4px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>{label}</button>
          ))}
          {deal.jd.split ? <button type="button" disabled={saving} onClick={() => { const { split: _, ...rest } = deal.jd; save(rest, 'Joining Direct price sharing set to auto'); }} style={{ background: 'none', border: 'none', color: '#334e82', textDecoration: 'underline', fontSize: 11, cursor: 'pointer' }}>set to auto</button>
            : <span style={{ fontSize: 11, color: '#8492ae' }}>auto</span>}
        </div>
        {split.by === 'cost' && split.sell > 0 && <div style={{ marginTop: 4 }}>Total profit {inr(split.sell - split.cost)} on cost {inr(split.cost)}: every group pays its own cost {split.sell >= split.cost ? 'plus' : 'minus'} {Math.abs(((split.sell - split.cost) / split.cost) * 100).toFixed(1)}%.</div>}
        {split.by === 'cost' && split.noCost.length > 0 && <div style={{ marginTop: 4, color: '#b45309', fontWeight: 700 }}>No cost price in: {split.noCost.join(', ')}. Add it, otherwise the group prices are not correct.</div>}
        {split.by === 'own' && split.noSell.length > 0 && <div style={{ marginTop: 4, color: '#b45309', fontWeight: 700 }}>No selling price in: {split.noSell.join(', ')}. Groups using them are being undercharged.</div>}
      </div>

      {checks.length > 0 && (
        <div style={{ background: '#fffaf0', border: '1px solid #f3dfb5', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#8a4f0a', marginBottom: 4 }}>Check before sending the quote</div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.7, color: '#5b4320' }}>
            {checks.map((c, i) => <li key={i} style={{ fontWeight: c.level === 'warn' ? 700 : 400 }}>{c.text}</li>)}
          </ul>
        </div>
      )}

      <div style={{ fontSize: 12, fontWeight: 800, color: '#0d1b3e', marginBottom: 2 }}>Which group uses which service</div>
      <div style={{ fontSize: 11.5, color: '#5a6b8c', marginBottom: 8 }}>Set automatically from the dates. If something is wrong, tap a group to change it.</div>
      {JD_KINDS.every(([k]) => !(deal[k] || []).length) && <div style={{ fontSize: 12, color: '#6b7a99' }}>No services added yet.</div>}
      {JD_KINDS.flatMap(([key, kind, icon]) => (deal[key] || []).map((v, idx) => {
        const u = groupsFor(v, deal, kind);
        return (
          <div key={v.id || key + idx} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', borderTop: '1px solid #eef2f9', padding: '8px 0' }}>
            <div style={{ flex: '1 1 200px', minWidth: 0, fontSize: 12.5, color: '#0d1b3e' }}>{icon} <b>{name(v, kind)}</b> <span style={{ color: '#6b7a99' }}>{when(v, kind)}</span></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {groups.map((g, i) => {
                const yes = u.ids.includes(g.id), c = COLORS[i % COLORS.length];
                return <button key={g.id} type="button" aria-pressed={yes} disabled={saving || !v.id} onClick={() => toggle(v, kind, g.id)} style={{ border: `1px solid ${yes ? c : '#dbe3f1'}`, background: yes ? c : '#fff', color: yes ? '#fff' : '#8492ae', borderRadius: 16, padding: '5px 11px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{yes ? '✓ ' : ''}{g.name}</button>;
              })}
              {u.auto ? <span style={{ fontSize: 10.5, color: u.unsure ? '#b45309' : '#8492ae' }}>{u.unsure ? 'please check' : 'auto'}</span>
                : <button type="button" onClick={() => auto(v)} disabled={saving} style={{ background: 'none', border: 'none', color: '#334e82', textDecoration: 'underline', fontSize: 10.5, cursor: 'pointer' }}>reset to auto</button>}
            </div>
          </div>
        );
      }))}

      {selfGroups.length > 0 && (
        <div style={{ borderTop: '1px solid #eef2f9', paddingTop: 10, marginTop: 6, fontSize: 12, color: '#5a6b8c', lineHeight: 1.6 }}>
          <b style={{ color: '#0d1b3e' }}>Collect from {selfGroups.map((g) => g.name).join(', ')}:</b> a copy of their own ticket, their earlier hotel booking (for the visa file and pickup), a phone number that works there, and the meeting point and time.
        </div>
      )}
    </div>
  );
}
