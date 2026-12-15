// This month's circle says "paid" once every pot planned for this month is ticked done in Honey Pots.
//
// Honey Pots keeps its rows in the same shared table, in your same space ("pots:<space>:p:<slot>:<doc>"), with
// documents shaped like this app's: y<YYYY> has c:<pot>:<slot>:<YYYY-MM> → { plan, done?, amt?, at? } and
// pots has <potId> → { owner, archived?, … }. Savings Pots only ever reads them, never writes.
//
// A person's tab counts that person's months the way Honey Pots' month plan does (their own pots, their part of
// the shared ones, and pots kept apart); the Shared tab counts the shared pots, both parts. Only months with
// money planned count, so a month with nothing planned never says "paid".

import * as store from './store.js';
import { canSync } from './config.js';
import { thisYM } from './ui.js';

const HP = 'pots';
const raw = {};      // full key → that person's copy of a document's fields
const stamps = {};   // full key → updated_at
const listeners = new Set();
let timer = null, busy = null, started = false, cache = null;

export const onPaid = fn => { listeners.add(fn); return () => listeners.delete(fn); };
function emit() { cache = null; listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

/** Honey Pots' documents this month needs: its pots and the years around (a pot can be saved for early). */
function wanted(space) {
  const y = +thisYM().slice(0, 4), docs = ['pots', ...[y - 1, y, y + 1, y + 2, y + 3].map(n => 'y' + n)];
  return docs.flatMap(d => ['a', 'b'].map(s => `${HP}:${space}:p:${s}:${d}`));
}

/** One quick look at the stamps, then only the documents that changed. */
async function refresh() {
  const s = store.getSession();
  if (!s || !canSync() || document.visibilityState === 'hidden') return;
  const st = await store.readOther(wanted(s.space), { stampsOnly: true });
  if (!st) return;
  let changed = false;
  const have = new Set(st.map(r => r.key));
  for (const k of Object.keys(raw)) if (!have.has(k)) { delete raw[k]; delete stamps[k]; changed = true; }
  const want = st.filter(r => stamps[r.key] !== r.updated_at).map(r => r.key);
  if (want.length) {
    for (const r of await store.readOther(want) || []) {
      stamps[r.key] = r.updated_at;
      raw[r.key] = (r.entry && r.entry.d && r.entry.d.fields) || {};
    }
    changed = true;
  }
  if (changed) emit();
}

export function startPaid() {
  const go = () => { if (!busy) busy = refresh().catch(e => console.warn('Savings Pots: Honey Pots ticks', e)).finally(() => { busy = null; }); };
  clearInterval(timer);
  timer = setInterval(go, 60000);
  if (!started) {
    started = true;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') go(); });
  }
  go();
}

/** Both of your copies of a Honey Pots document, merged field by field (the newest wins), without deleted ones. */
function values(doc) {
  const s = store.getSession();
  if (!s) return {};
  const best = {};
  for (const slot of ['a', 'b']) {
    for (const [k, rec] of Object.entries(raw[`${HP}:${s.space}:p:${slot}:${doc}`] || {})) if (!best[k] || rec.t > best[k].t) best[k] = rec;
  }
  const out = {};
  for (const [k, rec] of Object.entries(best)) if (rec.v != null) out[k] = rec.v;
  return out;
}

/** sec 'a' | 'b' | 'j', ym 'YYYY-MM' → { planned, done, paid, known } (known: Honey Pots has been read). */
export function monthPaid(sec, ym) {
  const key = sec + '|' + ym;
  if (cache && cache.key === key) return cache.v;
  const pots = values('pots'), y = +ym.slice(0, 4), slots = sec === 'j' ? ['a', 'b'] : [sec];
  let planned = 0, done = 0;
  for (let yr = y - 1; yr <= y + 3; yr++) {
    for (const [k, c] of Object.entries(values('y' + yr))) {
      if (!k.startsWith('c:')) continue;
      const [, potId, slot, m] = k.split(':');
      if (m !== ym || !slots.includes(slot)) continue;
      const pot = pots[potId];
      if (!pot || pot.archived || (sec === 'j' && pot.owner !== 'j')) continue;
      if (!(c && +c.plan > 0)) continue;
      planned++;
      if (c.done) done++;
    }
  }
  const v = { planned, done, paid: planned > 0 && done === planned, known: Object.keys(raw).length > 0 };
  cache = { key, v };
  return v;
}
