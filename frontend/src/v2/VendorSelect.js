import React, { useState } from 'react';
import { useBook } from './books';
import { vendorsBook, vendorsFor, findVendor, similarVendor, addVendor } from './vendors';

const OTHER = '__other__';

/** Vendor dropdown with "Other": a new name typed there is in the list next time. */
export default function VendorSelect({ service, value, onChange, label, style }) {
  const book = useBook(vendorsBook).data;
  const [typing, setTyping] = useState(false);
  const known = findVendor(value, book);
  const list = vendorsFor(service, book);
  const options = known && !list.some((v) => v.id === known.id) ? [...list, known] : list;
  const other = typing || (!!value && !known);
  const near = other ? similarVendor(value, book) : null;
  const btn = { border: '1px solid #c2d2ee', background: '#fff', color: '#0d1b3e', borderRadius: 7, padding: '5px 10px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };
  const save = (name) => { onChange(addVendor(name, service)); setTyping(false); };

  return (
    <div>
      <select aria-label={label} value={other ? OTHER : known ? known.id : ''} style={style}
        onChange={(e) => {
          if (e.target.value === OTHER) { setTyping(true); onChange(''); return; }
          setTyping(false);
          const v = options.find((x) => x.id === e.target.value);
          onChange(v ? v.name : '');
        }}>
        <option value="">Select vendor…</option>
        {options.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        <option value={OTHER}>Other (type a new name)</option>
      </select>
      {other && (
        <div style={{ marginTop: 6 }}>
          <input aria-label={`${label}: new name`} autoFocus={typing} value={value} placeholder="New vendor name" style={style}
            onChange={(e) => { setTyping(true); onChange(e.target.value); }}
            // Pressing Save straight after typing also adds it to the list.
            onBlur={(e) => { if (typing && value.trim() && !near && !(e.relatedTarget && e.relatedTarget.tagName === 'SELECT')) save(value); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && value.trim()) { e.preventDefault(); if (!near) save(value); } }} />
          {near ? (
            <div style={{ fontSize: 12, color: '#5a6b8c', marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              Is this {near.name}?
              <button type="button" style={btn} onClick={() => save(near.name)}>Yes, use {near.name}</button>
              <button type="button" style={btn} onClick={() => save(value)}>No, add as new</button>
            </div>
          ) : value.trim() && <button type="button" style={{ ...btn, marginTop: 6 }} onClick={() => save(value)}>+ Add “{value.trim()}” to the list</button>}
        </div>
      )}
    </div>
  );
}
