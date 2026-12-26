/**
 * Vega on screen: the home view, the ask bar that opens anywhere, and the
 * phone navigation. The scene is real: light by the sun's position over
 * Mohali, stars by the clock, ground by where the next client is going.
 */
import React from 'react';
import { answer, briefing, suggest, forAI, inDays, dayText, money, todayNo } from './vega';
import { LIGHT, homeScene, land } from './scenes';
import { skyView, sunAltitude } from './sky';

const HOME = { lat: 30.7, lng: 76.72 };
const byId = (id) => LIGHT.find((l) => l.id === id);
export function lightNow(ms = Date.now()) {
  const a = sunAltitude(ms, HOME.lat, HOME.lng), rising = sunAltitude(ms + 600000, HOME.lat, HOME.lng) > a;
  if (a < -9) return byId('night');
  if (rising) return byId(a < -1 ? 'dawn' : a < 9 ? 'sunrise' : 'morning');
  return byId(a < -2 ? 'dusk' : a < 7 ? 'sunset' : a < 20 ? 'gold' : 'afternoon');
}

/** A wide landscape made from the same art as the proposal pages. */
export function Scene({ place, light }) {
  const kind = homeScene(place), W = 630, h = 214;
  const inner = React.useMemo(() => {
    const wide = kind === 'dunes' || kind === 'hills', night = !light.sun, id = `vg-${light.id}`;
    // Three panels. Neighbours are mirror images, so their edges always meet.
    const one = (i, flip) => `<svg x="${i * 210}" y="0" width="210.4" height="300" viewBox="0 0 210.4 300">${flip ? '<g transform="translate(210 0) scale(-1 1)">' : ''}${land(kind, light, kind === 'city' ? `${place}${i}` : place, h)}${flip ? '</g>' : ''}</svg>`;
    const ground = wide ? `<g transform="scale(3 1)">${land(kind, light, place, h)}</g>` : one(0, kind !== 'city') + one(1) + one(2, kind !== 'city');
    const stars = night ? skyView({ ms: Date.now(), ...HOME, w: W, horizon: h, top: -40, noLines: ([x]) => x < 350 }).svg : '';
    const sun = light.sun ? `<circle cx="478" cy="${light.sun[2]}" r="40" fill="${light.sun[0]}" opacity=".13"/><circle cx="478" cy="${light.sun[2]}" r="28" fill="${light.sun[0]}" opacity=".2"/><circle cx="478" cy="${light.sun[2]}" r="18" fill="${light.sun[0]}"/>` : '';
    return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light.sky[0]}"/><stop offset=".45" stop-color="${light.sky[1]}"/><stop offset=".8" stop-color="${light.sky[2]}"/><stop offset="1" stop-color="${light.sky[3]}"/></linearGradient></defs><rect x="-200" y="-300" width="1040" height="${h + 310}" fill="url(#${id})"/>${stars}${sun}${ground}<path fill="${light.land[3]}" d="M-6 255C120 247 230 260 320 254S520 248 636 256V300H-6Z"/>`;
  }, [kind, light, place]);
  // eslint-disable-next-line react/no-danger
  return <svg className="vg-scene" viewBox={`0 0 ${W} 268`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" dangerouslySetInnerHTML={{ __html: inner }} />;
}

export const Star = ({ size = 22, busy }) => (
  <svg className={`vg-star${busy ? ' busy' : ''}`} width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-11C.9-3.2 3.2-.9 11 0C3.2.9.9 3.2 0 11C-.9 3.2-3.2.9-11 0C-3.2-.9-.9-3.2 0-11Z" fill="currentColor" /></svg>
);
const Mic = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>;

const speak = (text) => {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/₹\s?([\d.,]+)( lakh| crore)?/g, '$1$2 rupees'));
  u.lang = 'en-IN'; u.rate = 1.03;
  const v = window.speechSynthesis.getVoices().find((x) => /en[-_]IN/i.test(x.lang)); if (v) u.voice = v;
  window.speechSynthesis.speak(u);
};

/** Ask bar with suggestions, voice and the reply. act: { deal, proposal, page, new } */
export function Ask({ facts, act, askAI, autoFocus, first, onDone }) {
  const [text, setText] = React.useState('');
  const [reply, setReply] = React.useState(null); // { say, rows, ai, error }
  const [busy, setBusy] = React.useState(false);
  const [hearing, setHearing] = React.useState(false);
  const [pick, setPick] = React.useState(-1);
  const [focus, setFocus] = React.useState(false);
  const input = React.useRef(null), rec = React.useRef(null), turn = React.useRef(0);
  const today = todayNo();
  const found = React.useMemo(() => (focus && text.trim().length > 1 && !reply ? suggest(text, facts) : []), [text, facts, focus, reply]);
  React.useEffect(() => { if (autoFocus && input.current) input.current.focus(); }, [autoFocus]);
  React.useEffect(() => () => { if (rec.current) rec.current.abort(); if (window.speechSynthesis) window.speechSynthesis.cancel(); }, []);

  const go = (g) => {
    if (!g) return;
    if (g.new) act.new(); else if (g.page) act.page(g.page); else if (g.deal != null) act.deal(g.deal); else if (g.proposal != null) act.proposal(g.proposal);
    if (onDone) onDone();
  };
  const run = async (q, aloud) => {
    if (!q.trim()) return;
    const mine = turn.current + 1; turn.current = mine;
    setText(q); setPick(-1);
    const a = answer(q, facts, today);
    if (a) {
      setReply(a); if (aloud) speak(a.say);
      if (a.go) setTimeout(() => { if (turn.current === mine) go(a.go); }, aloud ? 700 : 150);
      return;
    }
    setReply(null); setBusy(true);
    try {
      const say = await askAI(q, forAI(facts, today));
      if (turn.current === mine) { setReply({ say, rows: [], ai: true }); if (aloud) speak(say); }
    } catch { if (turn.current === mine) setReply({ say: 'I could not reach the AI service. Try again, or ask about a client, a payment or a departure.', rows: [], error: true }); }
    if (turn.current === mine) setBusy(false);
  };
  const Voice = window.SpeechRecognition || window.webkitSpeechRecognition;
  const listen = () => {
    if (hearing) { rec.current.stop(); return; }
    const r = new Voice(); rec.current = r;
    r.lang = 'en-IN'; r.interimResults = true;
    let heard = '';
    r.onresult = (e) => { heard = [...e.results].map((x) => x[0].transcript).join(''); setReply(null); setText(heard); };
    r.onerror = (e) => { setHearing(false); if (e.error === 'not-allowed') setReply({ say: 'The microphone is blocked. Allow it for this site in your browser, then try again.', rows: [], error: true }); };
    r.onend = () => { setHearing(false); if (heard) run(heard, true); };
    setHearing(true); r.start();
  };
  const key = (e) => {
    if (e.key === 'ArrowDown' && found.length) { e.preventDefault(); setPick((i) => Math.min(found.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp' && found.length) { e.preventDefault(); setPick((i) => Math.max(-1, i - 1)); }
    else if (e.key === 'Escape' && (text || reply)) { e.stopPropagation(); setText(''); setReply(null); turn.current += 1; setBusy(false); }
  };
  const clear = () => { setText(''); setReply(null); turn.current += 1; setBusy(false); if (input.current) input.current.focus(); };
  return (
    <div className="vg-ask">
      <form className={`vg-bar${hearing ? ' hearing' : ''}`} onSubmit={(e) => { e.preventDefault(); if (pick >= 0 && found[pick]) go({ deal: found[pick].id }); else run(text); }}>
        <Star busy={busy || hearing} />
        <input ref={input} value={text} aria-label="Ask Vega" placeholder={hearing ? 'Listening…' : 'Ask Vega, or type a name'} onChange={(e) => { setText(e.target.value); setReply(null); setPick(-1); }} onKeyDown={key} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 180)} autoComplete="off" enterKeyHint="go" />
        {text && !hearing && <button type="button" className="vg-ic" onClick={clear} aria-label="Clear">✕</button>}
        {Voice && <button type="button" className={`vg-ic mic${hearing ? ' on' : ''}`} onClick={listen} aria-label={hearing ? 'Stop listening' : 'Speak to Vega'}><Mic /></button>}
      </form>
      {found.length > 0 && (
        <ul className="vg-panel" role="listbox" aria-label="Matches">
          {found.map((f, i) => (
            <li key={f.id} role="option" aria-selected={i === pick}><button type="button" className={i === pick ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => go({ deal: f.id })}><span><b>{f.name}</b><small>{[f.no, f.dest].filter(Boolean).join(', ')}</small></span><em>{f.booked ? 'Booked' : 'Query'}</em></button></li>
          ))}
        </ul>
      )}
      {(reply || busy) && (
        <div className="vg-panel vg-reply" aria-live="polite">
          <p>{busy ? 'Thinking…' : reply.say}</p>
          {reply && reply.ai && <small className="vg-note">Written by AI from your deals. Check important numbers in the deal.</small>}
          {reply && reply.rows.length > 0 && <ul>{reply.rows.map((r, i) => <li key={i}><button type="button" onClick={() => (r.ask ? run(r.ask) : go({ deal: r.id }))}><span><b>{r.title}</b><small>{r.sub}</small></span><em className={r.tone}>{r.value}</em></button></li>)}</ul>}
        </div>
      )}
      {!reply && !busy && !found.length && first && <div className="vg-try">{first.map((q) => <button key={q} type="button" onClick={() => run(q)}>{q}</button>)}</div>}
    </div>
  );
}

const TRY = ['Who owes me money?', 'Who is travelling this week?', 'Profit this month', 'Whom should I follow up?'];

/** The home screen: scene, headline, ask bar, and the flight path of departures. */
export function VegaHome({ facts, act, askAI, tools }) {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  const today = todayNo(now), b = React.useMemo(() => briefing(facts, today), [facts, today]);
  const lead = b.next[0] || b.away[0], light = lightNow(now.getTime());
  const h = now.getHours(), hello = h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const ahead = b.next.filter((f) => f.start <= today + 60).slice(0, 12);
  const [asked, setAsked] = React.useState(null);
  return (
    <>
      <section className="vg-hero" style={{ '--ink': light.ink, '--sub': light.sub, '--base': light.land[3] }}>
        <Scene place={lead ? lead.dest : 'Dubai'} light={light} />
        <div className="vg-in">
          <p className="vg-hello">{hello}, Vishal<span>{now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</span></p>
          <h1>{b.head}</h1>
          <Ask facts={facts} act={act} askAI={askAI} first={TRY} />
          {b.lines.length > 0 && <ul className="vg-lines">{b.lines.map((l) => <li key={l.text}><button type="button" className={l.tone} onClick={() => (l.id != null ? act.deal(l.id) : setAsked(l.ask))}>{l.text}</button></li>)}</ul>}
        </div>
      </section>
      {asked && <Answered q={asked} facts={facts} act={act} onClose={() => setAsked(null)} />}
      <div className="vg-tools">{tools.map(([label, fn, main]) => <button key={label} type="button" className={main ? 'main' : ''} onClick={fn}>{label}</button>)}</div>
      {ahead.length > 0 && (
        <section className="vg-path" aria-label="Upcoming departures">
          <h2>Next departures</h2>
          <ol>{ahead.map((f) => (
            <li key={f.id}><button type="button" onClick={() => act.deal(f.id)}>
              <span className="d">{dayText(f.start).split(' ')[0]}<i>{dayText(f.start).split(' ')[1]}</i></span><b>{f.name}</b><span>{f.dest}</span><span className={f.due > 0.5 ? 'due' : 'ok'}>{f.due > 0.5 ? `${money(f.due)} due` : 'Paid in full'}</span><small>{inDays(f.start, today)}</small>
            </button></li>))}</ol>
        </section>
      )}
    </>
  );
}
function Answered({ q, facts, act, onClose }) {
  const a = answer(q, facts);
  if (!a) return null;
  return <div className="vg-card"><div className="top"><p>{a.say}</p><button type="button" className="vg-ic" onClick={onClose} aria-label="Close">✕</button></div><ul>{a.rows.map((r, i) => <li key={i}><button type="button" onClick={() => act.deal(r.id)}><span><b>{r.title}</b><small>{r.sub}</small></span><em className={r.tone}>{r.value}</em></button></li>)}</ul></div>;
}

/** Vega anywhere: Ctrl or Cmd + K, the star button, or the middle of the phone bar. */
export function VegaAnywhere({ facts, act, askAI, route, onMenu }) {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); } else if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  const tab = (key, label, icon) => <button type="button" className={route === key ? 'on' : ''} aria-current={route === key ? 'page' : undefined} onClick={() => (key === 'menu' ? onMenu() : act.page(key))}><Icon name={icon} />{label}</button>;
  return (
    <>
      {open && <div className="vg-over" role="dialog" aria-label="Vega" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}><div><Ask facts={facts} act={act} askAI={askAI} autoFocus first={TRY} onDone={() => setOpen(false)} /></div></div>}
      <button type="button" className="vg-fab" onClick={() => setOpen(true)} aria-label="Ask Vega" title="Ask Vega (Ctrl K)"><Star size={24} /></button>
      <nav className="vg-tabs" aria-label="Main">{tab('dashboard', 'Home', 'dashboard')}{tab('leads', 'Queries', 'leads')}<button type="button" className="star" onClick={() => setOpen(true)} aria-label="Ask Vega"><Star size={26} /></button>{tab('deals', 'Bookings', 'deals')}{tab('menu', 'More', 'menu')}</nav>
    </>
  );
}

const PATHS = {
  dashboard: 'M4 11.5 12 4l8 7.5M6.5 9.5V20h11V9.5M10 20v-5.5h4V20', leads: 'M4 5h16v11H9l-5 4zM8 9h8M8 12.3h5', deals: 'M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 12.5h6', live: 'M3 13.5 21 5l-5.5 15-4-6.3zM11.5 13.7 21 5', travelled: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M8 12.3l2.8 2.8L16 9.5',
  clients: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.8 20c.4-3.6 2.8-5.6 6.2-5.6s5.8 2 6.2 5.6M16 5a3.3 3.3 0 0 1 0 6.3M17.5 14.6c2.2.6 3.4 2.4 3.7 5', proposals: 'M6 3.5h8.5L19 8v12.5H6zM14 3.5V8.5h5M9 12.5h7M9 16h7', vendors: 'M4 9.5 5.5 4.5h13L20 9.5M4 9.5V20h16V9.5M4 9.5h16M9.5 20v-6h5v6', visa: 'M5.5 3.5h13v17h-13zM12 7.2a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6M9 17.2h6',
  tasks: 'M4.5 6.5 6 8l2.8-3M12 6.5h8M4.5 13 6 14.5l2.8-3M12 13h8M12 19h8M5 19h2.5', accounts: 'M3.5 7.5h17v12h-17zM3.5 7.5 16 4v3.5M15.5 13.5h1.5', reports: 'M5 20V11M12 20V4.5M19 20v-6M3 20h18', flyerstudio: 'M4 4.5h16v15H4zM4 15.5l4.5-4.5 4 4 2.5-2.5 5 4.5M15.5 8.7h.01', users: 'M12 11.5a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6M4.5 20.5c.6-4 3.4-6.2 7.5-6.2s6.9 2.2 7.5 6.2', lmsStudents: 'M2.5 9 12 4.5 21.5 9 12 13.5zM6.5 11v5c3 2.5 8 2.5 11 0v-5M21.5 9v5.5', menu: 'M4 7h16M4 12h16M4 17h16',
};
export const Icon = ({ name }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name] || PATHS.menu} /></svg>;
