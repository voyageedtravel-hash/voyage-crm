/**
 * A "book" is one shared document (accounts, vendor contacts) kept on the
 * server, with a copy in this browser so it opens instantly and works offline.
 * Edits show at once, upload in the background, and are merged with edits made
 * on other devices.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { merge3, same, isBlank } from './merge';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

/** Put two unrelated copies together: the server's values win, and rows that
 *  are the same apart from their id are not added twice. */
function combine(srv, mine) {
  const bare = (r) => { const { id, ruleId, ...rest } = r; return rest; };
  const extra = {};
  Object.keys(mine).forEach((k) => {
    extra[k] = Array.isArray(mine[k]) && Array.isArray(srv[k])
      ? mine[k].filter((r) => !srv[k].some((s) => (r && typeof r === 'object' ? same(bare(r), bare(s)) : same(r, s)))) : mine[k];
  });
  const out = merge3({}, srv, extra);
  Object.keys(srv).forEach((k) => { if (Array.isArray(srv[k]) && Array.isArray(mine[k]) && srv[k].some((r) => typeof r !== 'object')) out[k] = [...new Set([...srv[k], ...mine[k]])]; });
  return out;
}

/**
 * api(method, body) -> { status, body }. defaults() -> empty document.
 * isFresh(data): true when this browser never held real entries.
 * localKey is where older versions kept the data; it is read once and left alone.
 */
export function createBook({ localKey, defaults, api, onClash, autoCombine, isFresh = isBlank, delay = 700 }) {
  // base = what the server had when `data` was last in step with it. Saved
  // together with data, in one write, so the two can never drift apart.
  const storeKey = localKey + '_v2'; // { rev, base, data }
  const kept = read(storeKey);
  let base = kept && kept.base ? { rev: kept.rev, data: kept.base } : null;
  let state = { data: { ...defaults(), ...((kept && kept.data) || read(localKey) || {}) }, status: 'local', savedAt: null, server: null };
  const subs = new Set();
  let timer = null, running = null, again = false;

  const emit = (p) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
  const keep = (data) => { write(storeKey, { rev: base ? base.rev : 0, base: base ? base.data : null, data }); emit({ data }); };
  const done = () => emit({ status: 'saved', savedAt: new Date(), server: null });

  /** Upload `mine`, merging again whenever another device got there first. */
  async function push(from, mine, rev, extra) {
    let m = mine, r = rev, b = from;
    for (let i = 0; i < 6; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const res = await api('PUT', { data: m, baseRev: r, ...extra });
      if (res.status === 200) return { rev: res.body.rev, data: m };
      if (res.status !== 409) throw new Error('save failed ' + res.status);
      const clashes = [];
      const next = merge3(b, m, res.body.data || {}, clashes);
      if (clashes.length && onClash) onClash(clashes);
      b = res.body.data || {}; m = next; r = res.body.rev;
    }
    throw new Error('busy');
  }
  /** `sent` was uploaded as `saved`; keep anything typed meanwhile. */
  const adopt = (sent, saved) => {
    base = { rev: saved.rev, data: saved.data };
    keep({ ...defaults(), ...merge3(sent, state.data, saved.data) });
    if (!same(state.data, saved.data)) again = true;
  };

  async function run() {
    const mine = state.data;
    const res = await api('GET');
    if (res.status !== 200) throw new Error('load failed ' + res.status);
    const srv = res.body.data, rev = res.body.rev || 0;
    if (!base) {
      if (isBlank(srv) || isFresh(srv)) {
        if (isFresh(mine)) { done(); return; }
        adopt(mine, await push({}, mine, rev)); done(); return;
      }
      if (isFresh(mine) || same(mine, srv)) { adopt(mine, { rev, data: srv }); done(); return; }
      if (!autoCombine) { emit({ status: 'choose', server: { rev, data: srv } }); return; }
      adopt(mine, await push(srv, combine(srv, mine), rev)); done(); return;
    }
    if (rev === 0 && isBlank(srv)) { adopt(mine, await push(base.data, mine, 0)); done(); return; }
    const clashes = [];
    const next = merge3(base.data, mine, srv, clashes);
    if (clashes.length && onClash) onClash(clashes);
    adopt(mine, same(next, srv) ? { rev, data: srv } : await push(srv, next, rev));
    done();
  }

  function sync() {
    if (running) { again = true; return running; }
    clearTimeout(timer);
    if (state.status !== 'choose') emit({ status: 'saving' });
    running = run().catch(() => { emit({ status: 'offline' }); again = false; }).then(() => {
      running = null;
      if (again && state.status !== 'choose') { again = false; return sync(); }
      again = false;
      return undefined;
    });
    return running;
  }

  return {
    get: () => state,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    set(updater) {
      const next = typeof updater === 'function' ? updater(state.data) : updater;
      if (next === state.data) return;
      keep(next);
      if (state.status === 'choose') return;
      emit({ status: 'saving' });
      clearTimeout(timer);
      timer = setTimeout(sync, delay);
    },
    sync,
    /** This browser has different old data: 'both' | 'server' | 'device'. */
    async choose(how) {
      const { server } = state, mine = state.data;
      if (!server) return;
      emit({ status: 'saving' });
      try {
        // Whatever is not used stays in the server's history.
        const copy = await api('PUT', { data: mine, copyOnly: true });
        if (copy.status !== 200) throw new Error('copy failed');
        const want = how === 'server' ? server.data : how === 'device' ? mine : combine(server.data, mine);
        adopt(mine, how === 'server' ? { rev: server.rev, data: want } : await push(server.data, want, server.rev, { keepOld: true }));
        done();
        again = false;
      } catch { emit({ status: 'choose', server }); throw new Error('Could not reach the server'); }
    },
  };
}

/** Live view of a book; refreshes while the screen is open. */
export function useBook(book, poll = false) {
  const state = useSyncExternalStore(book.subscribe, book.get);
  useEffect(() => {
    book.sync();
    const tick = () => { if (document.visibilityState === 'visible') book.sync(); };
    const t = poll ? setInterval(tick, 60000) : null;
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [book, poll]);
  return state;
}
