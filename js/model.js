// The money model. The documents look exactly like Honey Pots' (so the two can share one day):
//
//   pots     <potId> → { name, owner: 'a'|'b'|'j', type: 'year'|'goal', goal?: {a?, b?}, start?: {a?, b?},
//                        due?: [{ id, ym, amt }], separate?, since?, order?, archived? }
//   y<YYYY>  py:<pot> → { target: {a?, b?}, carry?: {a?, b?}, label?, due?: [{ id, ym, amt }] }   (one year of a yearly pot)
//            c:<pot>:<slot>:<YYYY-MM> → { plan, done?, amt?, at? }   (money into a pot that month)
//            w:<id> → { pot, ym, a?, b?, note }   (money taken out. A minus amount typed in the sheet is
//                       w:s-<pot>-<slot>-<ym>, and the spreadsheet's own minus amounts came in noted
//                       "Taken out (from the spreadsheet)": both show in that month's cell. Any other
//                       (money spent from a pot in Honey Pots) only counts in the pot's totals.)
//            d:<id> → { pot, ym, a?, b?, note }   (money put in by hand in Honey Pots: counts in the totals)
//     A yearly pot's money lives in its own year's document, even the months saved early in the year
//     before. An ongoing pot's (a goal's) lives in each calendar year's document.
//   totals   <slot>:<YYYY-MM> → that person's savings that month (a month without its own keeps the last one)
//   groups   <groupId> → { name, owner, order, sticker? }: Savings Pots' own, like its pot.sticker, pot.colour and
//            pot.group (the group a pot is in); Honey Pots doesn't read them.
//
// A row of the sheet is one year of a yearly pot ("Health 2026") or a whole ongoing pot ("Home Deposit"):
//   { key: '<potId>|<year>' or '<potId>|g', pot, py: year | null, slots, other }

import * as store from './store.js';
import { r2, near, thisYM, uid, slug } from './ui.js';

// ── Cached reads, cleared whenever anything changes ──────────────────────
const cache = new Map();
store.on(() => cache.clear());
export const vals = doc => { if (!cache.has('v:' + doc)) cache.set('v:' + doc, store.values(doc)); return cache.get('v:' + doc); };
const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

// ── Months ───────────────────────────────────────────────────────────────
export const ymOf = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
export function addMonths(ym, n) {
  const t = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + n;
  return ymOf(Math.floor(t / 12), (t % 12) + 1);
}
export const monthsOf = y => Array.from({ length: 12 }, (_, i) => ymOf(y, i + 1));
export const yearOfYM = ym => +ym.slice(0, 4);
export const nowYM = () => thisYM();
export const nowYear = () => new Date().getFullYear();

// ── Pots ─────────────────────────────────────────────────────────────────
const byOrder = (x, y) => (x.order ?? 0) - (y.order ?? 0) || String(x.name).localeCompare(String(y.name));
export function allPots() {
  return memo('pots', () => Object.entries(vals('pots')).map(([id, p]) => ({ id, ...p })).sort(byOrder));
}
export const getPot = id => { const p = vals('pots')[id]; return p ? { id, ...p } : null; };
export function savePot(p) { const { id, ...rest } = p; store.setField('pots', id, JSON.parse(JSON.stringify(rest))); }
export const slotsOf = pot => (pot.owner === 'j' ? ['a', 'b'] : [pot.owner]);
/**
 * Kept apart (its own account, not part of that person's monthly savings): separate is true for
 * both of you, or { a: true } for one (Honey Pots reads any of them as both).
 */
export const apartFor = (pot, s) => pot.separate === true || !!(pot.separate && typeof pot.separate === 'object' && pot.separate[s]);

/** A new pot id like the spreadsheet import's (p-a-health), never one used before. */
export function newPotId(owner, name) {
  const base = `p-${owner}-${slug(name)}`, all = store.merged('pots');
  let id = base;
  while (all[id]) id = `${base}-${uid().slice(-4)}`;
  return id;
}
/** The yearly or ongoing pot with this name for these people, if there is one. */
export const findPot = (owner, type, name) => allPots().find(p => p.owner === owner && p.type === type && String(p.name).trim().toLowerCase() === String(name).trim().toLowerCase()) || null;

// ── Groups: a name over some of one person's pots (or of the shared ones), like subtasks on a to-do list ──
//   groups   <groupId> → { name, owner: 'a'|'b'|'j', order, sticker? }   (Savings Pots' own: Honey Pots has none)
//   A pot in a group has pot.group = <groupId> and shows under it. On a tab, the groups and the pots outside one share
//   one order; a group's pots are in order among themselves.
export function allGroups() {
  return memo('groups', () => Object.entries(vals('groups')).filter(([, g]) => g && g.name != null).map(([id, g]) => ({ id, ...g })).sort(byOrder));
}
export const getGroup = id => { const g = id ? vals('groups')[id] : null; return g ? { id, ...g } : null; };
export const groupsOf = owner => allGroups().filter(g => g.owner === owner);
/** The group a pot is in (one for the same people), else null. */
export const groupOf = pot => { const g = pot ? getGroup(pot.group) : null; return g && g.owner === pot.owner ? g : null; };
function newGroupId(owner, name) {
  const base = `g-${owner}-${slug(name) || 'group'}`, all = store.merged('groups');
  let id = base;
  while (all[id]) id = `${base}-${uid().slice(-4)}`;
  return id;
}
/**
 * One tab's list as the sheet shows it: the groups and the pots outside one, in order, each group with its pots in
 * order. [{ group, pots: [pot] } | { pot }]
 */
export function listOf(owner) {
  return memo('list:' + owner, () => {
    const pots = allPots().filter(p => p.owner === owner), groups = groupsOf(owner), ids = new Set(groups.map(g => g.id));
    const top = [...groups.map(g => ({ group: g, pots: [], order: +g.order || 0, name: g.name })),
      ...pots.filter(p => !ids.has(p.group)).map(p => ({ pot: p, order: +p.order || 0, name: p.name }))].sort(byOrder);
    const box = new Map(top.filter(x => x.group).map(x => [x.group.id, x.pots]));
    for (const p of pots) if (ids.has(p.group)) box.get(p.group).push(p);
    return top;
  });
}
/** The items of a tab's list (or of one group's pots) as { id, kind, order }, without the one that's moving. */
function itemsIn(owner, into, skip) {
  const top = listOf(owner);
  const list = into ? (top.find(x => x.group && x.group.id === into)?.pots || []).map(p => ({ id: p.id, kind: 'pot', order: +p.order || 0 }))
    : top.map(x => (x.group ? { id: x.group.id, kind: 'group', order: +x.group.order || 0 } : { id: x.pot.id, kind: 'pot', order: +x.pot.order || 0 }));
  return list.filter(x => x.id !== skip);
}
/**
 * Orders for k things going in at place `at` of a list: between their neighbours. Two neighbours with no room between
 * them (the same order) number the whole list again, 1, 2, 3… (renumber: [[item, order]]).
 */
function ordersAt(list, at, k = 1) {
  const prev = list[at - 1], next = list[at];
  if (prev && next && !(next.order - prev.order > 1e-6 * (k + 1))) {
    return { orders: Array.from({ length: k }, (_, i) => at + 1 + i), renumber: list.map((x, i) => [x, i < at ? i + 1 : i + 1 + k]) };
  }
  const a = prev ? prev.order : null, b = next ? next.order : null;
  const orders = Array.from({ length: k }, (_, i) => (a != null && b != null ? a + (b - a) * (i + 1) / (k + 1) : a != null ? a + i + 1 : b != null ? b - (k - i) : i + 1));
  return { orders, renumber: [] };
}
/**
 * Changes to pots and groups made in one go, with what was there before (for Undo). Every pot's box colour is fixed as
 * it is first: a pot without one goes by its place, so moving pots about would otherwise change other pots' colours.
 */
function batch() {
  const potsNow = vals('pots'), groupsNow = vals('groups'), pf = {}, gf = {};
  const b = {
    pot(id, patch) { if (potsNow[id] || pf[id]) pf[id] = { ...(pf[id] || potsNow[id]), ...patch }; },
    group(id, patch) { gf[id] = patch === null ? null : { ...(gf[id] || groupsNow[id] || {}), ...patch }; },
    fixColours() { for (const [id, c] of potColours()) if (potsNow[id] && !Number.isInteger(potsNow[id].colour)) b.pot(id, { colour: c }); },
    item(x, patch) { (x.kind === 'group' ? b.group : b.pot)(x.id, patch); },
    write() {
      const clean = o => (o == null ? null : JSON.parse(JSON.stringify(o)));
      const undo = {};
      if (Object.keys(pf).length) { undo.pots = Object.fromEntries(Object.keys(pf).map(id => [id, potsNow[id] ?? null])); store.setFields('pots', Object.fromEntries(Object.entries(pf).map(([k, v]) => [k, clean(v)]))); }
      if (Object.keys(gf).length) { undo.groups = Object.fromEntries(Object.keys(gf).map(id => [id, groupsNow[id] ?? null])); store.setFields('groups', Object.fromEntries(Object.entries(gf).map(([k, v]) => [k, clean(v)]))); }
      return undo;
    },
  };
  return b;
}
/**
 * Moves a pot or a group ({ pot: id } or { group: id }) to a new place on its tab. into: a group's id (for a pot), or
 * null for the tab's own list; before: the pot or group it goes in front of there, or null for the end. Returns undo
 * (null when there's nothing to move).
 */
export function moveTo(what, { into = null, before = null } = {}) {
  const moving = what.pot ? getPot(what.pot) : getGroup(what.group);
  if (!moving) return null;
  if (what.group) into = null;                                 // groups don't go inside groups
  if (into && getGroup(into)?.owner !== moving.owner) return null;
  const list = itemsIn(moving.owner, into, moving.id);
  let at = before ? list.findIndex(x => x.id === before) : list.length;
  if (at < 0) at = list.length;
  const b = batch(), { orders, renumber } = ordersAt(list, at);
  b.fixColours();
  for (const [x, o] of renumber) b.item(x, { order: o });
  if (what.pot) b.pot(moving.id, { order: orders[0], group: into || undefined });
  else b.group(moving.id, { order: orders[0] });
  return b.write();
}
/** Pots leaving a group go back into the tab's list just after it, in the order they were in. */
function outOf(b, group, ids) {
  if (!ids.length) return;
  const list = itemsIn(group.owner, null, null).filter(x => !ids.includes(x.id));
  const at = list.findIndex(x => x.id === group.id) + 1;
  const { orders, renumber } = ordersAt(list, at, ids.length);
  for (const [x, o] of renumber) b.item(x, { order: o });
  ids.forEach((id, i) => b.pot(id, { order: orders[i], group: undefined }));
}
/** A new group, where the first of its pots was (else at the end). { name, owner, sticker, potIds } → { id, undo } */
export function addGroup({ name, owner, sticker, potIds = [] }) {
  const id = newGroupId(owner, name), top = listOf(owner), chosen = new Set(potIds);
  const first = top.find(x => x.pot && chosen.has(x.pot.id));
  const order = first ? first.order : Math.max(0, ...top.map(x => x.order)) + 1;
  const b = batch();
  b.group(id, { name: name.trim(), owner, order, ...(sticker ? { sticker } : {}) });
  for (const p of allPots()) if (p.owner === owner && chosen.has(p.id)) b.pot(p.id, { group: id });   // each keeps its order
  return { id, undo: b.write() };
}
/** A group's name, sticker and pots (ticked ones in, the rest out, back into the list just after it). Returns undo. */
export function saveGroup(id, { name, sticker, potIds }) {
  const g = getGroup(id);
  if (!g) return null;
  const b = batch(), want = new Set(potIds);
  b.group(id, { name: name.trim(), sticker: sticker || undefined });
  const mine = allPots().filter(p => p.owner === g.owner);
  const leaving = mine.filter(p => p.group === id && !want.has(p.id)).map(p => p.id);
  if (leaving.length) { b.fixColours(); outOf(b, g, leaving); }
  for (const p of mine) if (want.has(p.id) && p.group !== id) b.pot(p.id, { group: id });
  return b.write();
}
/** A group goes; its pots stay, in its place in the list. Returns undo. */
export function deleteGroup(id) {
  const g = getGroup(id);
  if (!g) return null;
  const b = batch(), ids = (listOf(g.owner).find(x => x.group && x.group.id === id)?.pots || []).map(p => p.id);
  if (ids.length) { b.fixColours(); outOf(b, g, ids); }
  b.group(id, null);
  return b.write();
}

// ── Years ────────────────────────────────────────────────────────────────
const Y = y => 'y' + y;
export const dataYears = () => memo('years', () => store.docsLike('y').filter(d => /^y\d{4}$/.test(d))
  .map(d => +d.slice(1)).filter(y => Object.keys(vals(Y(y))).length).sort((a, b) => a - b));
export const potYear = (potId, y) => vals(Y(y))['py:' + potId] || null;
export function setPotYear(potId, y, data) { store.setField(Y(y), 'py:' + potId, data == null ? null : JSON.parse(JSON.stringify(data))); }

/** The years to choose from: every year with something in it, and this year. */
export function yearTabs() {
  const ys = new Set(dataYears());
  ys.add(nowYear());
  return [...ys].sort((a, b) => a - b);
}
/** A year started with nothing in it yet still has a tab (Honey Pots ignores this field). */
export const openYear = y => store.setField(Y(y), 'open', { at: Date.now() });
/** Does year y have any yearly pots of its own? */
export const yearHasPots = y => Object.keys(vals(Y(y))).some(k => k.startsWith('py:') && getPot(k.slice(3)));

// ── Everything in one pass: each row's money by month, and each month's total ──
const cellValue = c => r2(c && c.done && c.amt != null ? c.amt : (c && c.plan) || 0);
/** Money taken out that shows in the sheet's cell (typed here, or the spreadsheet's own minus amounts). */
export const inCell = (k, w) => k.startsWith('w:s-') || /^Taken out \(from the spreadsheet\)/.test(w?.note || '');
function index() {
  return memo('index', () => {
    const pots = vals('pots');
    const money = {};    // rowKey → { a: { ym: n }, b: {…} }: each month's cell (minus = taken out)
    const extra = {};    // rowKey → { a: { ym: n }, b: {…} }: outside the cells: put in by hand (+), spent (−)
    const pyYears = {};  // yearly potId → Set of its years
    const goalYears = {};// ongoing potId → Set of calendar years with money
    const month = { a: {}, b: {} };   // each month's cells across pots, kept-apart pots aside
    const shared = { a: {}, b: {} };  // the same, for the shared pots only (each person's part)
    const add = (box, key, s, ym, n) => { const r = box[key] || (box[key] = { a: {}, b: {} }); r[s][ym] = r2((r[s][ym] || 0) + n); };
    const put = (potId, y, s, ym, n, cell) => {
      const pot = pots[potId];
      if (!pot || !n || (s !== 'a' && s !== 'b') || !/^\d{4}-\d{2}$/.test(ym || '')) return;
      const key = pot.type === 'year' ? `${potId}|${y}` : `${potId}|g`;
      if (pot.type === 'year') (pyYears[potId] || (pyYears[potId] = new Set())).add(y);
      else (goalYears[potId] || (goalYears[potId] = new Set())).add(yearOfYM(ym));
      add(cell ? money : extra, key, s, ym, n);
      if (cell && !apartFor(pot, s)) {
        month[s][ym] = r2((month[s][ym] || 0) + n);
        if (pot.owner === 'j') shared[s][ym] = r2((shared[s][ym] || 0) + n);
      }
    };
    for (const y of dataYears()) {
      for (const [k, v] of Object.entries(vals(Y(y)))) {
        if (k.startsWith('py:')) { const id = k.slice(3); if (pots[id]?.type === 'year') (pyYears[id] || (pyYears[id] = new Set())).add(y); }
        else if (k.startsWith('c:')) { const [, id, s, ym] = k.split(':'); put(id, y, s, ym, cellValue(v), true); }
        else if (k.startsWith('w:') && v) for (const s of ['a', 'b']) put(v.pot, y, s, v.ym, -(+v[s] || 0), inCell(k, v));
        else if (k.startsWith('d:') && v) for (const s of ['a', 'b']) put(v.pot, y, s, v.ym, +v[s] || 0, false);
      }
    }
    return { money, extra, pyYears, goalYears, month, shared };
  });
}
const hasMoneyIn = (m, y) => !!m && ['a', 'b'].some(s => Object.entries(m[s]).some(([ym, n]) => ym.startsWith(y + '-') && n));

/**
 * The rows of year y's sheet, in pot order: each yearly pot's y, its other years with money in y's
 * months (saved early for next year, or late for last year), next year's too when `next` is on;
 * and the ongoing pots that run through y. Finished (archived) pots only show in years with money.
 */
export function rowsFor(y, { next = false } = {}) {
  return memo(`rows:${y}:${next}`, () => {
    const ix = index(), rows = [];
    for (const pot of allPots()) {
      if (pot.type === 'year') {
        for (const py of [...(ix.pyYears[pot.id] || [])].sort((a, b) => a - b)) {
          const key = `${pot.id}|${py}`, inY = hasMoneyIn(ix.money[key], y);
          const show = pot.archived ? inY : py === y || inY || (next && py === y + 1);
          if (show) rows.push({ key, pot, py, slots: slotsOf(pot), other: py !== y });
        }
      } else {
        const ys = [...(ix.goalYears[pot.id] || [])];
        const key = `${pot.id}|g`;
        const show = pot.archived ? hasMoneyIn(ix.money[key], y)
          : ys.length ? Math.min(...ys) <= y : (pot.since == null || pot.since <= y);
        if (show) rows.push({ key, pot, py: null, slots: slotsOf(pot), other: false });
      }
    }
    return rows;
  });
}
/** The rows for one or more years side by side (each pot-year once), in pot order. */
export function rowsForYears(years, { next = false } = {}) {
  const order = new Map(allPots().map((p, i) => [p.id, i])), seen = new Map();
  for (const y of years) {
    for (const r of rowsFor(y, { next: next && y === years[years.length - 1] })) {
      if (!seen.has(r.key)) seen.set(r.key, { ...r, other: r.py != null && !years.includes(r.py) });
    }
  }
  return [...seen.values()].sort((a, b) => order.get(a.pot.id) - order.get(b.pot.id) || (a.py ?? 0) - (b.py ?? 0));
}
export const rowKeyOf = (pot, py) => `${pot.id}|${pot.type === 'year' ? py : 'g'}`;
export function rowFromKey(key) {
  const [id, py] = key.split('|'), pot = getPot(id);
  return pot ? { key, pot, py: py === 'g' ? null : +py, slots: slotsOf(pot), other: false } : null;
}

/** One person's money in a row's month (minus when money was taken out). */
export const monthValue = (row, s, ym) => index().money[row.key]?.[s]?.[ym] || 0;
/** One person's money in every month of a row: { 'YYYY-MM': n } (for the Gantt chart's boxes). */
export const rowMonths = (row, s) => index().money[row.key]?.[s] || {};
const extrasOf = (pot, s) => (pot.extras || []).filter(x => x && x.slot === s).reduce((t, x) => t + (+x.amt || 0), 0);
/** What was there before the months: a yearly pot's brought-over money; an ongoing pot's starting money. */
const startOf = (row, s) => (row.py != null ? +(potYear(row.pot.id, row.py)?.carry?.[s] || 0) : +(row.pot.start?.[s] || 0) + extrasOf(row.pot, s));
export function targetOf(row, s) {
  const t = row.py != null ? potYear(row.pot.id, row.py)?.target : row.pot.goal, v = t?.[s];
  return v == null || v === '' ? null : +v;
}
/**
 * A row's figures for one of you on a sheet showing the months first…last: earlier (brought over, and
 * months before), later (months after), total (everything), target (the Amount) and diff (total − target).
 * outside = money outside the cells (put in by hand or spent, in Honey Pots): [{ ym, n }].
 */
export function rowFigures(row, s, first, last) {
  const ix = index(), months = ix.money[row.key]?.[s] || {}, extra = ix.extra[row.key]?.[s] || {};
  let earlier = startOf(row, s), later = 0, inYear = 0;
  for (const [ym, n] of [...Object.entries(months), ...Object.entries(extra)]) {
    if (ym < first) earlier += n; else if (ym > last) later += n; else inYear += n;
  }
  const total = r2(earlier + inYear + later), target = targetOf(row, s);
  const outside = Object.entries(extra).map(([ym, n]) => ({ ym, n })).sort((a, b) => a.ym.localeCompare(b.ym));
  return { earlier: r2(earlier), later: r2(later), inYear: r2(inYear), total, target, diff: target != null ? r2(total - target) : null, outside };
}

// ── When a pot's money is needed (save it by a date) ─────────────────────
// A yearly pot's dates are that year's: py.due = [{ id, ym, amt }] (car insurance, $1,200 by March).
// An ongoing pot's are on the pot: pot.due. The amounts add up: everything due by a date has to be in by then.
export function duesOf(row) {
  const list = row.py != null ? potYear(row.pot.id, row.py)?.due : row.pot.due;
  return [...(list || [])].filter(d => d && /^\d{4}-\d{2}$/.test(d.ym || '')).sort((a, b) => a.ym.localeCompare(b.ym));
}
/** A shared pot's dates are split by your Amounts (half each unless you both have one). */
function shareOf(row, s) {
  if (row.pot.owner !== 'j') return 1;
  const t = row.py != null ? potYear(row.pot.id, row.py)?.target : row.pot.goal;
  const a = +(t?.a || 0), b = +(t?.b || 0), sa = a > 0 && b > 0 ? a / (a + b) : 0.5;
  return s === 'a' ? sa : 1 - sa;
}
/** Money in by the end of a month (like Honey Pots, money spent doesn't count against it: that's what the dates are for). */
function moneyBy(row, s, ym) {
  const ix = index();
  let t = startOf(row, s);
  for (const [m, n] of Object.entries(ix.money[row.key]?.[s] || {})) if (m <= ym) t += n;
  for (const [m, n] of Object.entries(ix.extra[row.key]?.[s] || {})) if (m <= ym && n > 0) t += n;
  return r2(t);
}
/**
 * How far one of you has got with a row by a month (this month unless said): the months up to it and money
 * brought over. { target, have, share (0…), reached } — reached: the money's in by then (a row turns green once its Total reaches the Amount).
 */
export function progress(row, s, ym = nowYM()) {
  const target = targetOf(row, s), have = moneyBy(row, s, ym);
  return { target, have, share: target > 0 ? Math.max(0, have / target) : 0, reached: target > 0 && have >= target - 0.5 };
}
/** For one of you: the first date the money won't be there by, else the last date. { due, need, have, short, ok } or null. */
export function dueStatus(row, s) {
  let cum = 0, last = null;
  for (const d of duesOf(row)) {
    cum = r2(cum + (+d.amt || 0));
    const need = r2(cum * shareOf(row, s)), have = moneyBy(row, s, d.ym), short = r2(Math.max(0, need - have));
    last = { due: d, need, have, short, ok: short < 0.5 };
    if (!last.ok) return last;
  }
  return last;
}
export function setDue(row, due) {
  if (row.py != null) setPotYear(row.pot.id, row.py, { ...(potYear(row.pot.id, row.py) || { target: {} }), due: due.length ? due : undefined });
  else savePot({ ...getPot(row.pot.id), due: due.length ? due : undefined });
}

// ── Each month's savings, and whether the pots add up to it ──────────────
export function monthTotal(slot, ym) {
  const t = vals('totals'), own = t[`${slot}:${ym}`];
  if (own != null) return { amt: +own, own: true };
  let best = null;
  for (const k of Object.keys(t)) { const [s, m] = k.split(':'); if (s === slot && m < ym && (!best || m > best)) best = m; }
  return best ? { amt: +t[`${slot}:${best}`], own: false } : { amt: null, own: false };
}
/** Sets one month's savings, like a cell in the sheet: the month after keeps what it had. */
export function setSavings(slot, ym, amt) {
  const cur = monthTotal(slot, ym), next = addMonths(ym, 1);
  const fields = { [`${slot}:${ym}`]: amt };
  if (!monthTotal(slot, next).own && cur.amt != null) fields[`${slot}:${next}`] = cur.amt;
  store.setFields('totals', fields);
}
/**
 * One person's month: { savings, own, inPots, shared, left } (shared = their part of the shared pots, in inPots;
 * left = savings not in a pot yet; minus = too much in pots).
 */
export function monthCheck(slot, ym) {
  const ix = index(), t = monthTotal(slot, ym), inPots = r2(ix.month[slot][ym] || 0);
  return { savings: t.amt, own: t.own, inPots, shared: r2(ix.shared[slot][ym] || 0), left: t.amt == null ? null : r2(t.amt - inPots) };
}

// ── Changing things ──────────────────────────────────────────────────────
/**
 * One person's money in a row's month, as typed in the sheet (null clears it). A minus amount is
 * money taken out that month; a minus amount that was in the cell before gives way to the new amount.
 */
export function setMonth(row, s, ym, v) {
  const pot = row.pot, docY = pot.type === 'year' ? row.py : yearOfYM(ym), byDoc = {};
  const set = (y, k, val) => { (byDoc[y] || (byDoc[y] = {}))[k] = val; };
  const other = s === 'a' ? 'b' : 'a';
  for (const y of pot.type === 'year' ? [row.py] : dataYears()) {
    for (const [k, w] of Object.entries(vals(Y(y)))) {
      if (!k.startsWith('w:') || !w || !inCell(k, w) || w.pot !== pot.id || w.ym !== ym || !+w[s]) continue;
      if (+w[other]) { const nw = { ...w }; delete nw[s]; set(y, k, nw); } else set(y, k, null);
    }
  }
  const ck = `c:${pot.id}:${s}:${ym}`, cur = vals(Y(docY))[ck];
  if (v != null && v > 0) { const c = { ...(cur || {}), plan: r2(v) }; delete c.amt; set(docY, ck, c); }
  else if (cur) set(docY, ck, null);
  if (v != null && v < 0) set(docY, `w:s-${pot.id}-${s}-${ym}`, { pot: pot.id, ym, [s]: r2(-v), note: 'Taken out' });
  for (const [y, f] of Object.entries(byDoc)) store.setFields(Y(y), f);
}

const totalTarget = t => r2(Object.values(t || {}).reduce((x, v) => x + (+v || 0), 0));
/** A single date that was the whole Amount stays the whole Amount when the Amount changes. */
function keepDue(due, before, after) {
  if (!due || due.length !== 1 || !near(+due[0].amt || 0, before) || !(after > 0)) return due;
  return [{ ...due[0], amt: after }];
}
/** One person's Amount (the target) for a row; null clears it. */
export function setTarget(row, s, amt) {
  if (row.py != null) {
    const py = JSON.parse(JSON.stringify(potYear(row.pot.id, row.py) || {}));
    const before = totalTarget(py.target);
    py.target = py.target || {};
    if (amt == null) delete py.target[s]; else py.target[s] = amt;
    py.due = keepDue(py.due, before, totalTarget(py.target));
    setPotYear(row.pot.id, row.py, py);
  } else {
    const pot = getPot(row.pot.id), goal = { ...(pot.goal || {}) }, before = totalTarget(goal);
    if (amt == null) delete goal[s]; else goal[s] = amt;
    savePot({ ...pot, goal, due: keepDue(pot.due, before, totalTarget(goal)) });
  }
}

/**
 * A new pot, or a new year of a yearly pot that's already there (same name and people).
 * target: { a?, b? }; due: [{ id, ym, amt }]. Returns the row key.
 */
export function addPot({ name, owner, type, year, target, due, separate, sticker, group }) {
  const have = findPot(owner, type, name);
  if (have && type === 'year') {
    if (!potYear(have.id, year)) setPotYear(have.id, year, { target, ...(due?.length ? { due } : {}) });
    return `${have.id}|${year}`;
  }
  const id = newPotId(owner, name);
  const order = Math.max(0, ...Object.values(vals('pots')).map(p => +p.order || 0), ...allGroups().map(g => +g.order || 0)) + 1;   // at the end (of its group too)
  const inGroup = group && getGroup(group)?.owner === owner ? group : null;
  const pot = { name: name.trim(), owner, type, order, ...(inGroup ? { group: inGroup } : {}), ...(separate ? { separate } : {}), ...(sticker ? { sticker } : {}) };
  if (type === 'goal') Object.assign(pot, { goal: target, since: year, ...(due?.length ? { due } : {}) });
  savePot({ id, ...pot });
  if (type === 'year') setPotYear(id, year, { target, ...(due?.length ? { due } : {}) });
  return type === 'year' ? `${id}|${year}` : `${id}|g`;
}

/**
 * Each pot's box colour (0–8, the same on every tab and year): a duplicate keeps the one picked for it (pot.colour),
 * every other pot goes by its place among the pots without one, so a duplicate never shifts anyone else's colour.
 */
export function potColours() {
  return memo('colours', () => {
    const m = new Map();
    let i = 0;
    for (const p of allPots()) m.set(p.id, Number.isInteger(p.colour) ? p.colour : i++);
    return m;
  });
}

/** A month moved on (or back) by whole years. */
const shiftYM = (ym, years) => addMonths(ym, 12 * years);
/** A year label moved on by whole years: "2026–27" → "2027–28", "Christmas 2026" → "Christmas 2027". */
export function shiftLabel(label, years) {
  if (!label || !years) return label;
  return String(label)
    .replace(/\b(?:19|20)\d{2}\b/g, y => String(+y + years))
    .replace(/([–-])(\d{2})\b/g, (m, dash, yy) => dash + String((((+yy + years) % 100) + 100) % 100).padStart(2, '0'));
}

/**
 * Duplicates a row into its own year or another one. to: the year; from: where it comes from (a yearly pot's own
 * year; for an ongoing pot, the year on screen). Months, dates and a year label move on by the years between.
 *  - A yearly pot into a year it doesn't have yet: the same pot gets that year (like starting a new year, but with
 *    its months), so "Health 2026" makes "Health 2027".
 *  - Otherwise (the same year, a year it already has, or an ongoing pot): a new pot "<name> copy" just after it in
 *    the list, in a box colour of its own (so nobody else's colour moves). An ongoing pot's copy starts that much later.
 * Copied: the people, sticker (given) and kept apart, the Amount(s), dates and (months: true, as it starts) every
 * month's amount as the sheet shows it; months: false leaves the months empty, just the name and Amount. Not copied: money brought over or there at the start, money taken out or put in by hand, Honey Pots'
 * ticks, and a yearly pot's other years. Returns { key, name, year, copy (a new pot?), undo }.
 */
export function duplicateRow(row, { sticker, to, from, months = true } = {}) {
  const pot = getPot(row.pot.id), yearly = pot.type === 'year';
  from = yearly ? row.py : (from ?? nowYear());
  to = to ?? from;
  const shift = to - from, undo = {}, byDoc = {};
  const put = (doc, k, v) => { (byDoc[doc] || (byDoc[doc] = {}))[k] = v; (undo[doc] || (undo[doc] = {}))[k] = null; };
  const moveDue = due => (due?.length ? { due: due.map(d => ({ ...d, id: uid(), ym: shiftYM(d.ym, shift) })) } : {});
  // Every month's amount as the sheet shows it, moved on by the years between; dest(ym): the year document it goes in.
  const copyMonths = (id, years, dest) => {
    if (!months) return;
    for (const y of years) for (const [k, c] of Object.entries(vals(Y(y)))) {
      if (!k.startsWith(`c:${pot.id}:`)) continue;
      const v = cellValue(c), [, , s, ym] = k.split(':'), m = shiftYM(ym, shift);
      if (v > 0) put(Y(dest(m)), `c:${id}:${s}:${m}`, { plan: v });
    }
  };
  const write = () => { for (const [doc, f] of Object.entries(byDoc)) store.setFields(doc, f); };
  const py = yearly ? potYear(pot.id, from) || {} : null;
  const yearOf = p => ({ target: { ...(p.target || {}) }, ...(p.label ? { label: shiftLabel(p.label, shift) } : {}), ...moveDue(p.due) });

  if (yearly && shift && !potYear(pot.id, to)) {   // the same pot, another year
    put(Y(to), 'py:' + pot.id, yearOf(py));
    copyMonths(pot.id, [from], () => to);
    write();
    return { key: `${pot.id}|${to}`, name: pot.name, year: to, copy: false, undo };
  }

  let name = `${pot.name} copy`;
  for (let n = 2; findPot(pot.owner, pot.type, name); n++) name = `${pot.name} copy ${n}`;
  const id = newPotId(pot.owner, name);
  // Just after it, in its group if it's in one (pots and groups share the order on a tab).
  const inGroup = groupOf(pot)?.id || null, sibs = itemsIn(pot.owner, inGroup, null);
  const { orders, renumber } = ordersAt(sibs, sibs.findIndex(x => x.id === pot.id) + 1), order = orders[0];
  for (const [x, o] of renumber) {   // only when two had the same order
    const doc = x.kind === 'group' ? 'groups' : 'pots', cur = vals(doc)[x.id];
    if (!cur) continue;
    (undo[doc] || (undo[doc] = {}))[x.id] = cur;
    store.setField(doc, x.id, { ...cur, order: o });
  }
  const colour = ((potColours().get(pot.id) ?? 0) + 4) % 9;
  undo.pots = { ...(undo.pots || {}), [id]: null };
  const next = { id, name, owner: pot.owner, type: pot.type, order, colour, ...(inGroup ? { group: inGroup } : {}), ...(pot.separate ? { separate: pot.separate } : {}), ...(sticker || pot.sticker ? { sticker: sticker || pot.sticker } : {}) };
  // An ongoing copy without its months shows from the year it was made for (its months would say when, otherwise).
  const since = pot.since != null ? pot.since + shift : months ? null : to;
  if (!yearly) Object.assign(next, { goal: { ...(pot.goal || {}) }, ...(since != null ? { since } : {}), ...moveDue(pot.due) });
  savePot(next);
  if (yearly) { put(Y(to), 'py:' + id, yearOf(py)); copyMonths(id, [from], () => to); }
  else copyMonths(id, dataYears(), m => yearOfYM(m));
  write();
  return { key: yearly ? `${id}|${to}` : `${id}|g`, name, year: to, copy: true, undo };
}

/** Copies yearly pots from one year into another: names, Amounts and dates (a year on), never the months. */
export function copyYear(from, to, ids) {
  const fields = {};
  for (const id of ids) {
    const py = potYear(id, from);
    if (!py || potYear(id, to)) continue;
    const n = { target: { ...(py.target || {}) } };
    if (py.due?.length) n.due = py.due.map(d => ({ ...d, id: uid(), ym: addMonths(d.ym, 12 * (to - from)) }));
    fields['py:' + id] = n;
  }
  store.setFields(Y(to), fields);
  return Object.keys(fields).length;
}

// Removing things gives back what was there, so Undo can put it back: { doc: { key: value } }.
const isPots = (pot, k, v) => k === 'py:' + pot.id || k.startsWith(`c:${pot.id}:`) || ((k.startsWith('w:') || k.startsWith('d:')) && v && v.pot === pot.id);
function wipe(doc, keys, undo) {
  if (!keys.length) return;
  const v = vals(doc);
  undo[doc] = { ...(undo[doc] || {}), ...Object.fromEntries(keys.map(k => [k, v[k]])) };
  store.setFields(doc, Object.fromEntries(keys.map(k => [k, null])));
}
/** A yearly pot's one year: its Amount, dates and months. A pot with no years left goes too. */
export function removePotYear(row) {
  const undo = {}, doc = Y(row.py);
  wipe(doc, Object.entries(vals(doc)).filter(([k, v]) => isPots(row.pot, k, v)).map(([k]) => k), undo);
  if (!index().pyYears[row.pot.id]?.size) wipe('pots', [row.pot.id], undo);
  return undo;
}
/** A pot in every year. */
export function deletePot(pot) {
  const undo = {};
  for (const y of dataYears()) wipe(Y(y), Object.entries(vals(Y(y))).filter(([k, v]) => isPots(pot, k, v)).map(([k]) => k), undo);
  wipe('pots', [pot.id], undo);
  return undo;
}
/** A whole year: its pots' years, every month in it, and its savings amounts. */
export function deleteYear(y) {
  const undo = {}, doc = Y(y);
  // Next January keeps the savings amount it had (it may have been carrying on from this year's).
  for (const s of ['a', 'b']) {
    const jan = ymOf(y + 1, 1), t = monthTotal(s, jan);
    if (!t.own && t.amt != null) { undo.totals = { ...(undo.totals || {}), [`${s}:${jan}`]: null }; store.setField('totals', `${s}:${jan}`, t.amt); }
  }
  const t = vals('totals');
  wipe('totals', Object.keys(t).filter(k => String(k.split(':')[1]).startsWith(y + '-')), undo);
  wipe(doc, Object.keys(vals(doc)), undo);
  // Yearly pots with no years left go too.
  const left = index().pyYears;
  wipe('pots', allPots().filter(p => p.type === 'year' && !left[p.id]?.size).map(p => p.id), undo);
  return undo;
}
export function restore(undo) { for (const [doc, f] of Object.entries(undo)) store.setFields(doc, f); }
