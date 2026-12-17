// The sheet: one row per pot, the months across, like the spreadsheet. Three tabs: each of you (your own pots,
// with your Savings, In pots and Leftover each month, and one line for your part of the shared pots) and
// Shared (the shared pots, a row each, in each person's colour). One year or two side by side; amounts a month,
// or the same as a fortnight's. A pot whose months gone by reach its Amount turns green and gets a "done"
// sticker; one on its way gets an encouraging one.
// Cells are typed into like a spreadsheet: arrows and Enter move, Escape takes the typing back, and a row or
// block copied from Google Sheets can be pasted in.

import * as M from './model.js';
import * as store from './store.js';
import { ownerColor, nameOf, namesOf, person } from './people.js';
import { esc, num, parseMoney, monShort, ymLabel, money, toast, near, r2 } from './ui.js';
import { potSticker, groupSticker, sticker, doneSticker, cheerSticker } from './stickers.js';
import { mountReorder, dragging } from './reorder.js';

let host = null, state = null, on = null;
let rowsByKey = new Map();
let restoring = false, justFocused = false;

/** A month's amount as a fortnight's (26 fortnights in 12 months). */
const perFortnight = v => r2(v * 12 / 26);

/**
 * The Gantt chart's boxes for one person's row: from the first month with money to the last. Three or more empty
 * months in a row start a new box. months: { 'YYYY-MM': amount } (every month, not just the ones on screen).
 */
const monthIndex = ym => +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1;
function runsOf(months) {
  const runs = [];
  for (const ym of Object.keys(months).filter(m => months[m] > 0).sort()) {
    const last = runs[runs.length - 1];
    if (last && monthIndex(ym) - monthIndex(last.to) <= 3) last.to = ym;
    else runs.push({ from: ym, to: ym });
  }
  return runs;
}
const monYr = ym => `${monShort(ym)} ’${ym.slice(2, 4)}`;

export function mountGrid(el, handlers) {
  host = el; on = handlers;
  host.addEventListener('click', onClick);
  host.addEventListener('focusin', onFocus);
  host.addEventListener('mouseup', e => { if (justFocused && e.target === document.activeElement) e.preventDefault(); justFocused = false; });
  host.addEventListener('keydown', onKey);
  host.addEventListener('change', e => { const inp = e.target.closest('input[data-k]'); if (inp) commit(inp); });
  host.addEventListener('paste', onPaste);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  // The fonts only start coming once the sheet is drawn, after that first "ready": measure again as each lot comes in.
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => measure());
  let rz = 0;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(measure); });
  // Hold & drag a pot or a group to move it (reorder.js); the sheet waits to redraw till it's dropped.
  mountReorder(host, { onMove: (item, to) => on.move(item, to), onIdle: () => on.idle && on.idle() });
}
export const isDragging = dragging;

/**
 * st: { year, who: 'a' | 'b' | 'j', span: 1 | 2, per: 'month' | 'fortnight', next, done, cheer (till the money's in), boxes: 'off' | 'soft' | 'washi',
 *       fold (the names column shows just the stickers), paid: { planned, done, paid, known } (Honey Pots, this month),
 *       potYears: 'both' | 'first' | 'second' (with 2 years: both years' pots, or just one year's),
 *       marks: ['YYYY-MM'] (months highlighted down the sheet), foldGroups: [groupId] (groups with their pots folded away) }
 */
export function renderGrid(st) {
  state = st;
  const boxes = st.boxes === 'soft' || st.boxes === 'washi' ? st.boxes : null;
  const years = st.span === 2 ? [st.year, st.year + 1] : [st.year];
  const months = years.flatMap(y => M.monthsOf(y)), first = months[0], last = months[months.length - 1];
  const sec = st.who, slots = sec === 'j' ? [store.me(), store.partner()] : [sec];
  const only = years.length > 1 && (st.potYears === 'first' || st.potYears === 'second') ? years[st.potYears === 'first' ? 0 : 1] : null;
  const rows = M.rowsForYears(years, { next: st.next && st.span === 1 })
    .filter(r => r.pot.owner === sec && (only == null || r.py == null || r.py === only));
  rowsByKey = new Map(rows.map(r => [r.key, r]));

  // Every row's figures, and whether any has money before or after the months shown (then those columns show).
  const figs = new Map();
  let early = false, late = false;
  for (const r of rows) for (const s of r.slots) {
    if (!slots.includes(s)) continue;
    const f = M.rowFigures(r, s, first, last);
    figs.set(r.key + '|' + s, f);
    if (!near(f.earlier, 0)) early = true;
    if (!near(f.later, 0)) late = true;
  }
  const by = rows.some(r => M.duesOf(r).length);
  const g = {
    years, months, first, last, now: M.nowYM(), fn: st.per === 'fortnight', early, late, by, figs, boxes, paid: st.paid || null,
    marks: new Set(st.marks || []),   // months you tapped: highlighted down their column
    colour: M.potColours(),   // each pot's box colour, the same on every tab and year
    span: 4 + (by ? 1 : 0) + (early ? 1 : 0) + months.length + (late ? 1 : 0),
  };
  const yLabel = years.length > 1 ? `${years[0]}–${String(years[1]).slice(2)}` : String(years[0]);

  const cols = `<colgroup><col class="w-name"><col class="w-num"><col class="w-num"><col class="w-diff">${by ? '<col class="w-by">' : ''}${early ? '<col class="w-out">' : ''}${months.map(() => '<col class="w-m">').join('')}${late ? '<col class="w-out">' : ''}</colgroup>`;
  const foldTitle = st.fold ? 'Show the names' : 'Fold the names: just the stickers';
  const head = `<thead><tr>
    <th class="c-name" scope="col">${years.length > 1 ? yearPick(years, st.potYears) : `<span class="yhead">${yLabel}</span>`}${g.fn ? '<span class="perlabel">per fortnight</span>' : ''}<button class="foldbtn" data-fold aria-pressed="${!!st.fold}" title="${foldTitle}" aria-label="${foldTitle}">${st.fold ? '›' : '‹'}</button></th>
    <th class="c-num c-amt" scope="col">Amount</th><th class="c-num c-tot" scope="col">Total</th>
    <th class="c-diff" scope="col" title="Total take away Amount, and stickers">±</th>${by ? '<th class="c-by" scope="col" title="When the money is needed">By</th>' : ''}
    ${early ? `<th class="c-num c-out" scope="col" title="Brought over, and money put in before ${years[0]}">Before<small>${years[0]}</small></th>` : ''}
    ${months.map(ym => `<th class="c-m${cls(g, ym)}${paidCls(g, ym)}" scope="col" data-ym="${ym}"${paidTitle(g, ym)}>${ym.endsWith('-01') && years.length > 1 ? `<span class="ytape" style="--yc:var(--c${yearC(+ym.slice(0, 4))})">${ym.slice(0, 4)}</span>` : ''}<span class="mn">${monShort(ym)}</span>${markBtn(g, ym)}</th>`).join('')}
    ${late ? `<th class="c-num c-out" scope="col" title="Money already planned for these pots after ${years[years.length - 1]}">After<small>${years[years.length - 1]}</small></th>` : ''}
  </tr></thead>`;

  const gap = `<tr class="gap fz"><td colspan="${g.span}"></td></tr>`;
  const people = sec === 'j' ? slots.map(x => personRows(x, g, { shared: true }) + gap).join('') : personRows(sec, g) + gap;
  const pots = listRows(rows, slots, sec, g, st);
  const sharedLine = sec === 'j' ? '' : sharedRow(sec, g);
  const secName = sec === 'j' ? 'Shared pots' : nameOf(sec);
  const body = `<tbody class="blk" data-sec="${sec}" style="--pc:${esc(ownerColor(sec))}">
      <tr class="sec-h"><th class="c-name" scope="rowgroup" title="${esc(secName)}"><span class="tape"><span class="lf">${esc(secName)}</span><span class="ls">${esc(sec === 'j' ? 'S' : secName[0])}</span></span>${sticker('svg:sparkles', { cls: 'doodle', key: 'sec' + sec, max: 10 })}</th><td colspan="${g.span - 1}"></td></tr>
      ${people}${pots}${sharedLine}
      <tr class="add"><th class="c-name"><span class="addbtns"><button class="addbtn" data-add="${sec}" title="Add a pot">＋<span class="lf"> Add a pot</span></button><button class="addbtn grpbtn" data-addgrp="${sec}" title="Put some pots under a name">＋ Group</button></span></th><td colspan="${g.span - 1}"></td></tr>
    </tbody>`;

  // Keep the cell you're in, and where the sheet is scrolled to.
  const act = document.activeElement;
  const keep = act && host.contains(act) && act.dataset && act.dataset.k
    ? { k: act.dataset.k, s: act.selectionStart, e: act.selectionEnd, v: act.value, edited: act.value !== (act.dataset.orig ?? '') } : null;
  const sx = host.scrollLeft, sy = host.scrollTop;
  host.innerHTML = `<table class="grid${by ? '' : ' noby'}${g.fn ? ' fn' : ''}${years.length > 1 ? ' two' : ''}${boxes ? ` bx bx-${boxes}` : ''}">${cols}${head}${body}</table>`;
  measure();
  host.scrollLeft = sx; host.scrollTop = sy;
  if (keep) {
    const n = host.querySelector(`input[data-k="${CSS.escape(keep.k)}"]`);
    if (n) {
      restoring = true;
      if (keep.edited) n.value = keep.v;
      n.focus({ preventScroll: true });
      try { n.setSelectionRange(keep.s, keep.e); } catch (e) {}
      restoring = false;
    }
  }
}

/** The parts that stay put while you scroll, measured: after each render, once the fonts are in, and when the window changes size. */
function measure() {
  const t = host && host.querySelector('table.grid');
  if (!t) return;
  frozenAt(t);
  frozenRows(t);
  drawMarks(t);
}
/**
 * A highlighted month: a highlighter stroke down its whole column, on the paper under the sheet's numbers, so it
 * scrolls with the month (and slides under the names and figures that stay put). The heading and the rows that stay
 * put are marked on themselves (they cover what scrolls under them).
 */
function drawMarks(t) {
  host.querySelectorAll('.mkcol').forEach(n => n.remove());
  const ths = t.querySelectorAll('thead th.c-m.mk');
  if (!ths.length) return;
  const hr = host.getBoundingClientRect(), tr = t.getBoundingClientRect();
  const top = tr.top - hr.top + host.scrollTop - host.clientTop;
  for (const th of ths) {
    const r = th.getBoundingClientRect(), d = document.createElement('div');
    d.className = 'mkcol';
    d.style.cssText = `left:${r.left - hr.left + host.scrollLeft - host.clientLeft}px;top:${top}px;width:${r.width}px;height:${tr.height}px`;
    host.appendChild(d);
  }
}
/**
 * Scrolling across, Amount, Total and ± stay put right after the names, where they really are (a column grows to fit
 * what's in it, like the names column with a long name, so it can be wider than it's set to be).
 * Without room for the names and those three side by side (a phone, unless the names are folded), the three still stay
 * put: they slide over the names as you scroll across and stop where the names end, leaving a strip of the names
 * (each pot's sticker and first letters) beside them, so the months get as much room as with the names alone.
 * Back at the left the whole names show again.
 */
function frozenAt(t) {
  const w = [...t.querySelectorAll('col')].slice(0, 4).map(c => parseFloat(getComputedStyle(c).width) || 0);
  const names = w[0], figs = w[1] + w[2] + w[3], room = host.clientWidth;
  const strip = names + figs > room * 2 / 3;
  const u = parseFloat(getComputedStyle(host).getPropertyValue('--u')) || 18;   // a square of the grid paper
  let x = strip ? Math.max(names - figs, u * 4) : names;                            // where Amount stays
  const on = names > 0 && x + figs <= Math.max(names, room * 0.75);
  [['--f-amt', 1], ['--f-tot', 2], ['--f-diff', 3]].forEach(([k, i]) => { t.style.setProperty(k, x + 'px'); x += w[i]; });
  t.classList.toggle('fcon', on);
  t.classList.toggle('fstrip', on && strip);
  host.style.setProperty('--frozen-w', (on ? Math.max(names, x) : names) + 'px');
}
/**
 * Scrolling down, each person's Savings, In pots and Leftover, and the dotted line under them, stay put under the
 * heading: each row sticks where it starts, counted from the first of them. Not when they'd take up most of the sheet
 * (a short window, or a phone on its side): then they scroll with the rest.
 */
function frozenRows(t) {
  const rows = [...t.querySelectorAll('tbody tr.fz')];
  if (!rows.length) return;
  const head = t.tHead ? t.tHead.getBoundingClientRect().height : 0;
  const top0 = rows[0].getBoundingClientRect().top, block = rows[rows.length - 1].getBoundingClientRect().bottom - top0;
  const on = head + block <= host.clientHeight * 0.6;
  for (const r of rows) r.style.setProperty('--ft', (head + r.getBoundingClientRect().top - top0) + 'px');
  t.classList.toggle('fzon', on);
  host.style.setProperty('--frozen-h', (on ? head + block : head) + 'px');
}

/** This month, the first month of a year when two years show side by side, and a month you highlighted. */
const cls = (g, ym) => (ym === g.now ? ' now' : '') + (g.years.length > 1 && ym.endsWith('-01') && ym > g.first ? ' ys' : '') + (g.marks.has(ym) ? ' mk' : '');
/** A month's heading is a button: tap it to highlight the month down the sheet, tap it again to take that off. */
const markBtn = (g, ym) => {
  const on = g.marks.has(ym), t = on ? `Take the highlight off ${ymLabel(ym)}` : `Highlight ${ymLabel(ym)}`;
  return `<button type="button" class="mbtn" data-mark="${ym}" aria-pressed="${on}" title="${t}" aria-label="${t}"></button>`;
};
/** Each year has a colour of its own (its pots' year tags, its washi tape in the heading, its button above the names). */
export const yearC = y => [2, 4, 1, 3, 0][((y % 5) + 5) % 5];
/** With 2 years: both years' pots, or just the first's or the second's (ongoing pots show either way). */
function yearPick(years, cur = 'both') {
  const opts = [['both', 'Both', `Both years’ pots: ${years[0]} and ${years[1]}`], ['first', String(years[0]), `Just ${years[0]}’s pots`], ['second', String(years[1]), `Just ${years[1]}’s pots`]];
  return `<span class="ypick" role="group" aria-label="Which year’s pots">${opts.map(([k, l, t]) => `<button data-potyears="${k}" aria-pressed="${(cur || 'both') === k}" title="${t}"${k === 'both' ? '' : ` style="--yc:var(--c${yearC(+l)})"`}><span class="yl">${l}</span><span class="ys">${k === 'both' ? 'Both' : '’' + l.slice(2)}</span></button>`).join('')}</span>`;
}
/** This month's circle, once every pot planned for it is ticked paid in Honey Pots (on this tab). */
const paidCls = (g, ym) => (ym === g.now && g.paid && g.paid.paid ? ' paid' : '');
function paidTitle(g, ym) {
  const p = g.paid;
  if (ym !== g.now || !p || !p.known || !p.planned) return '';
  return ` title="${esc(p.paid ? 'Paid: every pot this month is ticked in Honey Pots' : `${p.done} of ${p.planned} pots ticked paid in Honey Pots this month`)}"`;
}

const cellInput = (k, col, v, label, extra = '') => {
  const shown = v == null || (v === 0 && !k.startsWith('t|')) ? '' : num(v);
  return `<input data-k="${esc(k)}" data-col="${col}" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${esc(label)}"${extra ? ` class="${extra}"` : ''} value="${shown}" data-orig="${shown}">`;
};
/** A month's cell: typed into (a month), or read-only (as a fortnight's). pre: a flag on the month money is needed by. */
function monthCell(g, ym, k, v, label, extra = '', mark = '', pre = '') {
  if (g.fn) return `<td class="c-m ro fnc${cls(g, ym)}${mark}${extra ? ' ' + extra : ''}">${pre}${v ? `<span class="v">${num(perFortnight(v))}</span>` : ''}</td>`;
  return `<td class="c-m${cls(g, ym)}${mark}">${pre}${cellInput(k, ym, v, label, extra)}</td>`;
}

/** A person's Savings (typed in), what's In pots, and what's Leftover each month, with the sums. */
function personRows(s, g, { shared = false } = {}) {
  const checks = g.months.map(ym => ({ ym, ...M.monthCheck(s, ym) }));
  const sum = f => checks.reduce((t, c) => t + (f(c) || 0), 0);
  const who = nameOf(s);
  // Folded, each label is a sticker: a piggy for Savings, a honey jar for In pots, a coin for Leftover.
  const STK = { Savings: 'svg:piggy', 'In pots': 'svg:jar', Leftover: 'svg:coin' };
  // On Shared each of you has these three rows too, in your own colour, your name on washi tape by Savings.
  const pc = shared ? ` style="--pc:${esc(person(s).color)}"` : '';
  const tag = label => (shared && label === 'Savings' ? `<span class="pill" style="--wc:${esc(person(s).color)}">${esc(who)}</span>` : '');
  const lead = (label, total, extra = '') => `<th class="c-name" scope="row" title="${shared ? `${esc(namesOf(s))} ${label.toLowerCase()}` : label}"><div class="nm"><span class="plabel"><span class="lf">${label}</span>${sticker(STK[label], { cls: 'tsk lsk', key: 'lbl' + label + s, max: 7 })}</span>${tag(label)}</div></th><td class="c-num c-amt"></td><td class="c-num c-tot ro ${extra}">${total}</td><td class="c-diff"></td>${g.by ? '<td class="c-by"></td>' : ''}${g.early ? '<td class="c-num c-out"></td>' : ''}`;
  const tail = g.late ? '<td class="c-num c-out"></td>' : '';
  const stateOf = c => (c.savings == null ? '' : near(c.left, 0) ? 'ok' : c.left > 0 ? 'under' : 'over');
  const show = v => (g.fn ? perFortnight(v) : v);
  const leftText = c => (c.savings == null ? '' : near(c.left, 0) ? (c.savings ? '✓' : '') : num(show(c.left)));
  const leftTitle = c => (c.savings == null ? '' : near(c.left, 0) ? 'All in pots' : c.left > 0 ? `${money(c.left)} a month not in a pot yet` : `${money(-c.left)} a month more in pots than saved`);
  const yearLeft = sum(c => c.left);
  const savingsCells = checks.map(c => (g.fn
    ? `<td class="c-m ro fnc${cls(g, c.ym)}${c.own ? '' : ' inh'}">${c.savings == null ? '' : num(perFortnight(c.savings))}</td>`
    : `<td class="c-m${cls(g, c.ym)}">${cellInput(`t|${s}|${c.ym}`, c.ym, c.savings, `${namesOf(s)} savings, ${ymLabel(c.ym)}`, c.own ? '' : 'inh')}</td>`)).join('');
  return `<tr class="pr sv fz"${pc}>${lead('Savings', num(sum(c => c.savings)))}${savingsCells}${tail}</tr>
    <tr class="pr ro-row fz"${pc}>${lead('In pots', num(sum(c => c.inPots)))}${checks.map(c =>
      `<td class="c-m ro${cls(g, c.ym)}">${c.inPots ? num(show(c.inPots)) : ''}</td>`).join('')}${tail}</tr>
    <tr class="pr ro-row last fz"${pc}>${lead('Leftover', near(yearLeft, 0) ? '' : num(yearLeft), near(yearLeft, 0) ? '' : yearLeft > 0 ? 'under' : 'over')}${checks.map(c =>
      `<td class="c-m ro left ${stateOf(c)}${cls(g, c.ym)}" title="${esc(leftTitle(c))}">${leftText(c)}</td>`).join('')}${tail}</tr>`;
}

/** On a person's tab: one line with their part of the shared pots each month (it's in their In pots). */
function sharedRow(s, g) {
  if (!M.allPots().some(p => p.owner === 'j')) return '';
  const vals = g.months.map(ym => M.monthCheck(s, ym).shared), total = vals.reduce((t, v) => t + v, 0);
  return `<tr class="pot sharedline">
    <th class="c-name" scope="row"><div class="nm"><button class="pname" data-goshared title="See the shared pots">${sticker('svg:heart', { cls: 'tsk', key: 'shared' + s, max: 7 })}<span class="pn">Shared pots</span><span class="tag">${esc(namesOf(s))} part</span></button></div></th>
    <td class="c-num c-amt"></td><td class="c-num c-tot ro">${total ? num(total) : ''}</td><td class="c-diff"></td>${g.by ? '<td class="c-by"></td>' : ''}${g.early ? '<td class="c-num c-out"></td>' : ''}
    ${g.months.map((ym, i) => `<td class="c-m ro${cls(g, ym)}">${vals[i] ? num(g.fn ? perFortnight(vals[i]) : vals[i]) : ''}</td>`).join('')}
    ${g.late ? '<td class="c-num c-out"></td>' : ''}
  </tr>`;
}

/** A pot's sticker, name, and its year when that isn't clear from the sheet. */
function nameButton(r, g) {
  const label = r.py != null ? M.potYear(r.pot.id, r.py)?.label : null;
  const showYear = r.py != null && (g.years.length > 1 || r.other || !g.years.includes(r.py));
  const yc = r.py != null ? ` style="--yc:var(--c${yearC(r.py)})"` : '';
  const yr = showYear ? `<span class="yr"${yc}>${esc(label || r.py)}</span>` : label ? `<span class="yr soft"${yc}>${esc(label)}</span>` : '';
  const k = potSticker(r.pot);
  // A pot without a sticker shows its first letter when the names are folded.
  const mark = k === 'none' ? `<span class="pini" aria-hidden="true">${esc((r.pot.name || '?').trim()[0] || '?')}</span>` : sticker(k, { cls: 'tsk', key: r.pot.id, max: 7 });
  return `<button class="pname" data-pot="${esc(r.key)}" title="${esc(r.pot.name)}">${mark}<span class="pn">${esc(r.pot.name)}</span>${yr}</button>`;
}
const APART = '<span class="tag" title="Kept apart: not counted in this person’s In pots">apart</span>';

/**
 * The pots in their tab's order: the groups and the pots outside one. A group's row has its pots' sums, with its pots
 * under it (unless it's folded). A group shows when one of its pots is on this sheet, or while it has none yet.
 * A line across the sheet goes above each group and under its last pot, so it's clear where it starts and ends
 * (one line between two groups, and none above a group that's first, under the dotted line).
 */
function listRows(rows, slots, sec, g, st) {
  const byPot = new Map();
  for (const r of rows) { if (!byPot.has(r.pot.id)) byPot.set(r.pot.id, []); byPot.get(r.pot.id).push(r); }
  const shut = new Set(st.foldGroups || []);
  const line = `<tr class="gdiv" aria-hidden="true"><td colspan="${g.span}"></td></tr>`;
  let i = 0, html = '', lined = true;   // lined: what's just above is a line already (the dotted one, or a group's)
  for (const item of M.listOf(sec)) {
    if (item.pot) {
      for (const r of byPot.get(item.pot.id) || []) { html += potRows(r, i++, slots, sec, g); lined = false; }
      continue;
    }
    const kids = item.pots.flatMap(p => byPot.get(p.id) || []);
    if (!kids.length && item.pots.length) continue;
    const folded = shut.has(item.group.id);
    if (!lined) html += line;
    html += groupRows(item.group, kids, slots, sec, g, { folded, count: item.pots.length });
    if (!folded) kids.forEach((r, n) => { html += potRows(r, i++, slots, sec, g, item.group.id, n === kids.length - 1); });
    html += line;
    lined = true;
  }
  return html;
}

/** A group's row (one for each of you on Shared): its name, how many pots, and their sums. Tap the name to change it. */
function groupRows(grp, kids, slots, sec, g, { folded, count }) {
  const shared = sec === 'j', rowSlots = shared ? slots : [sec];
  const show = v => (g.fn ? perFortnight(v) : v);
  return rowSlots.map((s, j) => {
    const mine = kids.filter(r => r.slots.includes(s)), figs = mine.map(r => g.figs.get(r.key + '|' + s)).filter(Boolean);
    const add = f => figs.reduce((t, x) => t + (+f(x) || 0), 0);
    const amt = add(x => x.target), tot = add(x => x.total), early = add(x => x.earlier), late = add(x => x.later), d = r2(tot - amt);
    let diff = '', dc = '';
    if (amt > 0) { if (d < -0.5) { diff = num(d); dc = 'under'; } else { diff = d >= 0.5 ? num(d, { sign: true }) : '✓'; dc = 'ok'; } }
    else if (!near(d, 0)) { diff = num(d, { sign: true }); dc = 'more'; }
    const whose = shared ? `<span class="pill" style="--wc:${esc(person(s).color)}">${esc(nameOf(s))}</span>` : '';
    const title = folded ? `Show the pots in ${grp.name}` : `Fold the pots in ${grp.name} away`;
    const name = j === 0 ? `<button type="button" class="gfold" data-gfold="${esc(grp.id)}" aria-expanded="${!folded}" title="${esc(title)}" aria-label="${esc(title)}">${folded ? '▸' : '▾'}</button><button class="pname gname" data-grp="${esc(grp.id)}" title="${esc(grp.name)}">${sticker(groupSticker(grp), { cls: 'tsk', key: grp.id, max: 7 })}<span class="pn">${esc(grp.name)}</span><span class="gcount" title="${count} pot${count === 1 ? '' : 's'}">${count}</span></button>` : '';
    const cells = g.months.map(ym => { const v = mine.reduce((t, r) => t + M.monthValue(r, s, ym), 0); return `<td class="c-m ro${cls(g, ym)}">${near(v, 0) ? '' : num(show(v))}</td>`; }).join('');
    return `<tr class="grp${folded ? ' gshut' : ''}${shared ? ` pp ${j === 0 ? 'p1' : 'p2'}` : ''}" data-item="grp:${esc(grp.id)}"${shared ? ` style="--pp:${esc(person(s).color)}"` : ''}>
      <th class="c-name" scope="row"><div class="nm">${name}${whose}</div></th>
      <td class="c-num c-amt ro">${amt ? num(amt) : ''}</td><td class="c-num c-tot ro">${tot ? num(tot) : ''}</td>
      <td class="c-diff ${dc}"${amt > 0 && d >= 0.5 ? ` title="${esc(`${money(d)} past ${money(amt)}`)}"` : ''}>${diff}</td>
      ${g.by ? '<td class="c-by"></td>' : ''}${g.early ? `<td class="c-num c-out ro">${near(early, 0) ? '' : `<span class="v">${num(early)}</span>`}</td>` : ''}
      ${cells}
      ${g.late ? `<td class="c-num c-out ro">${near(late, 0) ? '' : `<span class="v">${num(late)}</span>`}</td>` : ''}
    </tr>`;
  }).join('');
}

/** A pot's row (one for each of you on Shared). In a group: inGroup is its id, and last whether it's the group's last pot (└). */
function potRows(r, i, slots, sec, g, inGroup = null, last = false) {
  const rowSlots = r.slots.filter(s => slots.includes(s)), shared = sec === 'j';
  return rowSlots.map((s, j) => {
    const f = g.figs.get(r.key + '|' + s), due = M.dueStatus(r, s), first = j === 0;
    const p = M.progress(r, s);
    // Done once the Total reaches the Amount, like the spreadsheet: the row goes green and ± gets the done sticker.
    // With encouraging stickers on, a done pot whose months are still to come gets one of those until the money's in.
    // Past the Amount, how far past goes under the sticker in green (+1,519), noted like a shortfall is.
    const full = f.target > 0 && f.diff != null && f.diff > -0.5;
    let diff = '', diffCls = '', diffTitle = '';
    if (f.diff != null && f.target > 0) {
      if (full) {
        const past = f.diff >= 0.5 ? f.diff : 0;
        diffCls = past ? 'stuck ok past' : 'stuck ok';
        diffTitle = past ? `Done: ${money(past)} past ${money(f.target)}`
          : p.reached ? `Done: ${money(p.have)} in of ${money(f.target)}` : `Done: the months add up to ${money(f.target)} (${money(p.have)} in so far)`;
        const stk = state.cheer && !p.reached ? sticker(cheerSticker(r.key + s, p.share), { cls: 'ssk cheer', key: r.key + s + 'c', max: 10 })
          : state.done === 'off' ? '<span class="tick">✓</span>' : sticker(doneSticker(r.key + s, state.done), { cls: 'ssk', key: r.key + s + 'd', max: 10 });
        const pv = num(past, { sign: true });   // a long one (+12,345.67) a little smaller, to stay in the 3 squares
        diff = past ? `<span class="plus">${stk}<span class="pv${pv.length > 9 ? ' long' : ''}">${pv}</span></span>` : stk;
      } else {
        diff = num(f.diff); diffCls = 'under';
        diffTitle = `${money(-f.diff)} more to plan to reach ${money(f.target)}`;
      }
    } else if (f.diff != null) { diff = near(f.diff, 0) ? '' : num(f.diff, { sign: true }); diffCls = 'more'; }
    let byCell = '';
    if (due) {
      const dy = M.yearOfYM(due.due.ym), own = r.py ?? g.years[0];
      const text = monShort(due.due.ym) + (dy !== own ? ` ’${String(dy).slice(2)}` : '');
      const title = due.ok ? `${money(due.need)} by ${ymLabel(due.due.ym)}: there by then` : `${money(due.need)} by ${ymLabel(due.due.ym)}: short ${money(due.short)}`;
      byCell = `<button class="due ${due.ok ? 'ok' : 'over'}" data-due="${esc(r.key)}" title="${esc(title)}">${text}</button>`;
    }
    const dueYM = due ? due.due.ym : null;
    // Money outside the months (spent from the pot, or put in by hand in Honey Pots) still counts in the Total.
    const outside = f.outside.map(o => `${money(Math.abs(o.n))} ${o.n < 0 ? 'spent' : 'put in'} in ${ymLabel(o.ym)}`).join(', ');
    const whose = shared ? `<span class="pill" style="--wc:${esc(person(s).color)}">${esc(nameOf(s))}</span>` : '';
    const apart = M.apartFor(r.pot, s) ? APART : '';
    const label = `${r.pot.name}${shared ? ` (${nameOf(s)})` : ''}`;
    // The Gantt chart's boxes (when it's on): every month of this row, so a box can run on past the months shown.
    const runs = g.boxes ? runsOf(M.rowMonths(r, s)) : [];
    const runIn = runs.find(x => x.from < g.first && x.to >= g.first), runOut = runs.find(x => x.to > g.last && x.from <= g.last);
    const cells = g.months.map(ym => {
      const v = M.monthValue(r, s, ym), run = runs.find(x => ym >= x.from && ym <= x.to);
      let mark = run ? ` b${ym === run.from ? ' bs' : ''}${ym === run.to ? ' be' : ''}${dueYM && ym > dueYM && run.from <= dueYM ? ' late' : ''}` : '';
      // Two years side by side: a yearly pot's months outside its own year are faded (its other year has a row of its own).
      if (g.years.length > 1 && r.py != null && M.yearOfYM(ym) !== r.py) mark += ' oy';
      let flag = '';
      if (ym === dueYM) { mark += ' hasflag'; flag = `<span class="flag ${due.ok ? 'ok' : 'bad'}" aria-hidden="true"></span>`; }
      return monthCell(g, ym, `c|${r.key}|${s}|${ym}`, v, `${label}, ${ymLabel(ym)}`, v < 0 ? 'neg' : '', mark, flag);
    }).join('');
    const before = near(f.earlier, 0) ? '' : `<span class="v">${num(f.earlier)}</span>`, after = near(f.later, 0) ? '' : `<span class="v">${num(f.later)}</span>`;
    const rowCls = `pot z${i % 2}${shared ? ` pp ${first ? 'p1' : 'p2'}` : ''}${r.other ? ' other' : ''}${full ? ' reached' : ''}${inGroup ? ` ingrp${last ? ' glast' : ''}` : ''}`;
    const c = g.colour.get(r.pot.id) ?? i;
    // On Shared each row's boxes are in that person's colour, so whose row it is shows across the months too.
    const bc = shared ? esc(person(s).color) : `var(--c${c % 9})`;
    return `<tr class="${rowCls}" data-item="pot:${esc(r.pot.id)}"${inGroup ? ` data-in="${esc(inGroup)}"` : ''} style="--bc:${bc};--pat:var(--pat${c % 3})${shared ? `;--pp:${esc(person(s).color)}` : ''}">
      <th class="c-name" scope="row"><div class="nm">${first ? nameButton(r, g) : ''}${apart}${whose}</div></th>
      <td class="c-num c-amt">${cellInput(`a|${r.key}|${s}`, 'amt', f.target, `${label} amount`)}</td>
      <td class="c-num c-tot ro${outside ? ' outside' : ''}"${outside ? ` title="${esc('Counts ' + outside + ' too')}"` : ''}>${f.total ? num(f.total) : ''}</td>
      <td class="c-diff ${diffCls}" title="${esc(diffTitle)}">${diff}</td>
      ${g.by ? `<td class="c-by">${byCell}</td>` : ''}
      ${g.early ? `<td class="c-num c-out ro${runIn ? ' stub-l' : ''}"${runIn ? ` title="Saving since ${esc(ymLabel(runIn.from))}"` : ''}>${runIn ? `<em class="from">${monYr(runIn.from)}</em>` : ''}${before}</td>` : ''}
      ${cells}
      ${g.late ? `<td class="c-num c-out ro${runOut ? ' stub-r' : ''}"${runOut ? ` title="Saving until ${esc(ymLabel(runOut.to))}"` : ''}>${after}${runOut ? `<em class="to">${monYr(runOut.to)}</em>` : ''}</td>` : ''}
    </tr>`;
  }).join('');
}

// ── Typing in the sheet ──────────────────────────────────────────────────
/** Saves what's typed in a cell. true = saved, false = nothing changed, 'bad' = not a number. */
function commit(inp, { quiet = false } = {}) {
  const raw = inp.value.trim(), orig = inp.dataset.orig ?? '';
  const v = parseMoney(raw), before = parseMoney(orig);
  if (Number.isNaN(v)) { inp.value = orig; if (!quiet) toast('That isn’t an amount'); return 'bad'; }
  if ((v == null && before == null) || (v != null && before != null && near(v, before))) { inp.value = orig; return false; }
  const p = inp.dataset.k.split('|');
  let saved = v;
  try {
    if (p[0] === 't') { saved = v ?? 0; M.setSavings(p[1], p[2], saved); }   // an empty month = nothing saved that month
    else {
      const key = p[1] + '|' + p[2], row = rowsByKey.get(key) || M.rowFromKey(key);
      if (!row) return false;
      if (p[0] === 'a') M.setTarget(row, p[3], v);
      else M.setMonth(row, p[3], p[4], v);
    }
  } catch (err) {
    console.error(err);
    inp.value = orig;
    if (!quiet) toast(err.message || 'Couldn’t save that');
    return false;
  }
  const shown = saved == null ? '' : num(saved);
  inp.value = shown; inp.dataset.orig = shown;
  return true;
}

function onClick(e) {
  if (e.target.closest('[data-fold]')) { on.toggleFold(); return; }
  const mk = e.target.closest('[data-mark]');
  if (mk) { on.toggleMark(mk.dataset.mark); return; }
  const py = e.target.closest('[data-potyears]');
  if (py) { on.setPotYears(py.dataset.potyears); return; }
  const p = e.target.closest('[data-pot]');
  if (p) { const r = rowsByKey.get(p.dataset.pot); if (r) on.openPot(r); return; }
  const d = e.target.closest('[data-due]');
  if (d) { const r = rowsByKey.get(d.dataset.due); if (r) on.openPot(r, { focus: 'due' }); return; }
  const gf = e.target.closest('[data-gfold]');
  if (gf) { on.toggleGroupFold(gf.dataset.gfold); return; }
  const gn = e.target.closest('[data-grp]');
  if (gn) { on.openGroup(gn.dataset.grp); return; }
  const ag = e.target.closest('[data-addgrp]');
  if (ag) { on.addGroup(ag.dataset.addgrp); return; }
  const a = e.target.closest('[data-add]');
  if (a) { on.addPot(a.dataset.add); return; }
  if (e.target.closest('[data-goshared]')) { on.showShared(); return; }
  if (e.target.closest('td.fnc')) toast('Amounts per fortnight are to look at. Switch to Monthly to change them.');
}

function onFocus(e) {
  const inp = e.target.closest('input[data-k]');
  if (!inp || restoring) return;
  justFocused = true;
  inp.select();
}

const rowsWithInputs = () => [...host.querySelectorAll('tbody tr')].filter(t => t.querySelector('input[data-k]'));
function vertical(inp, dir) {
  const trs = [...host.querySelectorAll('tbody tr')];
  for (let i = trs.indexOf(inp.closest('tr')) + dir; i >= 0 && i < trs.length; i += dir) {
    const t = trs[i].querySelector(`input[data-col="${inp.dataset.col}"]`);
    if (t) return t;
  }
  return null;
}
function horizontal(inp, dir) {
  const ins = [...inp.closest('tr').querySelectorAll('input[data-k]')];
  return ins[ins.indexOf(inp) + dir] || null;
}

function onKey(e) {
  const inp = e.target.closest('input[data-k]');
  if (!inp) return;
  const len = inp.value.length, all = inp.selectionStart === 0 && inp.selectionEnd === len;
  let to = null;
  switch (e.key) {
    case 'Enter':
      e.preventDefault();
      to = vertical(inp, e.shiftKey ? -1 : 1);
      if (!to) { commit(inp); inp.select(); return; }
      break;
    case 'ArrowDown': to = vertical(inp, 1); break;
    case 'ArrowUp': to = vertical(inp, -1); break;
    case 'ArrowLeft': if (!all && inp.selectionEnd !== 0) return; to = horizontal(inp, -1); break;
    case 'ArrowRight': if (!all && inp.selectionStart !== len) return; to = horizontal(inp, 1); break;
    case 'Escape':
      e.preventDefault(); e.stopPropagation();
      inp.value = inp.dataset.orig ?? ''; inp.select();
      return;
    default: return;
  }
  if (to) { e.preventDefault(); to.focus(); }
}

/** A row or block copied from a spreadsheet fills the cells from here: across, then down. */
function onPaste(e) {
  const inp = e.target.closest('input[data-k]');
  if (!inp) return;
  const text = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
  const lines = text.replace(/\r/g, '').split('\n');
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  if (lines.length <= 1 && !(lines[0] || '').includes('\t')) return;   // one value: an ordinary paste
  e.preventDefault();
  const years = state.span === 2 ? [state.year, state.year + 1] : [state.year];
  const order = ['amt', ...years.flatMap(y => M.monthsOf(y))], start = order.indexOf(inp.dataset.col);
  const trs = rowsWithInputs();
  let i = trs.indexOf(inp.closest('tr')), n = 0, bad = 0;
  for (const line of lines) {
    const tr = trs[i++];
    if (!tr) break;
    line.split('\t').forEach((cell, j) => {
      const col = order[start + j], t = col && tr.querySelector(`input[data-col="${col}"]`);
      if (!t) return;
      t.value = cell.trim();
      const res = commit(t, { quiet: true });
      if (res === 'bad') bad++; else if (res) n++;
    });
  }
  toast(bad ? `Pasted ${n} cell${n === 1 ? '' : 's'} (${bad} ${bad === 1 ? 'wasn’t an amount' : 'weren’t amounts'})` : n ? `Pasted ${n} cell${n === 1 ? '' : 's'}` : 'Nothing changed');
}
