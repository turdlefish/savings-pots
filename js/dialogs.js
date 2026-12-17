// The pop-up cards: a pot (new or changed), starting a year, deleting one, and you/your space.

import * as M from './model.js';
import * as store from './store.js';
import { CONFIG, VERSION, canSync } from './config.js';
import { person, nameOf, ownerName, COLORS, saveProfile, pref, setPref, DEFAULT_THEME } from './people.js';
import { PALETTES, PAPERS, currentPalette, currentPaper, applyLook, paletteCard } from './theme.js';
import { esc, num, parseMoney, money, uid, ymLabel, openDialog, closeDialog, confirmDialog, toast, copyText } from './ui.js';
import { seedAvailable, importSheet } from './importer.js';
import { CATEGORIES, DONE_STYLES, potSticker, groupSticker, sticker, stickerInner } from './stickers.js';

/** The sticker picker's tiles for one category. */
const stickerGrid = id => (CATEGORIES.find(c => c.id === id) || CATEGORIES[0]).items
  .map(k => `<button type="button" class="stkbtn" data-stk="${esc(k)}" aria-label="Sticker">${stickerInner(k)}</button>`).join('');

const seg = (name, options, cur) => `<div class="seg" role="group" data-seg="${name}">${options.map(([k, l]) =>
  `<button type="button" data-v="${esc(k)}" aria-pressed="${String(k) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
const segVal = (el, name) => el.querySelector(`[data-seg="${name}"] [aria-pressed="true"]`)?.dataset.v;

/**
 * A pot: { row } changes one that's there, { owner } makes a new one in that block.
 * ctx: { year, showNext(), render() }.
 */
export function potDialog({ row = null, owner = null, focus = null, group = null }, ctx) {
  const isNew = !row;
  const y = ctx.year;
  const pot = row?.pot;
  const py = row && row.py != null ? M.potYear(pot.id, row.py) : null;
  const target = (row ? (row.py != null ? py?.target : pot.goal) : null) || {};
  const dues = row ? M.duesOf(row) : [];
  const due = dues[0] || null;
  let who = isNew ? owner : pot.owner;
  let kind = isNew ? 'year' : pot.type;
  const title = isNew ? 'New pot' : `${pot.name}${row.py != null ? ` ${py?.label || row.py}` : ''}`;
  const otherYears = row && row.py != null ? M.dataYears().filter(yy => yy !== row.py && M.potYear(pot.id, yy)) : [];
  // Duplicate to a year: the year tabs and the one after. Its own year (a yearly pot's, else the one on screen) makes a copy just below.
  const ownYear = row ? (row.py ?? y) : y;
  const tabs = M.yearTabs(), dupYears = [...tabs, Math.max(...tabs) + 1];
  const dupHint = !row ? '' : row.py != null
    ? `${ownYear}: a copy just below. Another year: ${pot.name} in that year (a copy if it’s there already). Its months move along with it.`
    : `${ownYear}: a copy just below. Another year: a copy that starts that many years later.`;
  let dupMonths = pref('dupMonths', true) !== false;   // with its months, or just the name and Amount (remembered here)

  const amountsHtml = () => (who === 'j' ? [store.me(), store.partner()] : [who]).map(s =>
    `<label class="amt"><span>${who === 'j' ? esc(nameOf(s)) : 'Amount'}</span><input data-amt="${s}" inputmode="decimal" autocomplete="off" placeholder="0" value="${target[s] != null ? num(target[s]) : ''}"></label>`).join('');
  // Kept apart: its own account, so it isn't part of that person's monthly savings (a shared pot can be for one of you).
  const apartHtml = () => {
    const slots = who === 'j' ? [store.me(), store.partner()] : [who], was = s => (pot ? M.apartFor(pot, s) : false);
    if (slots.length === 1) return `<label class="check"><input type="checkbox" data-apart="${slots[0]}" ${was(slots[0]) ? 'checked' : ''}> Kept apart <small class="hint">its own account, not counted in each month’s savings</small></label>`;
    return `<div class="field"><span>Kept apart <small class="hint">(its own account, not counted in that person’s monthly savings)</small></span>
      <div class="checks">${slots.map(s => `<label class="check"><input type="checkbox" data-apart="${s}" ${was(s) ? 'checked' : ''}> ${esc(nameOf(s))}</label>`).join('')}</div></div>`;
  };

  // The group it's in (when that tab has groups): None, or one of them.
  let grp = isNew ? (group || '') : (M.groupOf(pot)?.id || '');
  const groupHtml = () => {
    const gs = M.groupsOf(who);
    if (!gs.length) return '';
    if (!gs.some(g => g.id === grp)) grp = '';
    return `<span>Group</span><div class="grpchips">${[['', 'None'], ...gs.map(g => [g.id, g.name])].map(([id, l]) =>
      `<button type="button" class="chip" data-grpv="${esc(id)}" aria-pressed="${id === grp}">${esc(l)}</button>`).join('')}</div>`;
  };

  // Its sticker: picked here, else one from its name.
  let chosen = pot?.sticker || null;
  const preview = name => {
    const k = chosen || potSticker({ name, emoji: pot?.emoji });
    return k === 'none' ? '<span class="muted small">No sticker</span>' : sticker(k, { cls: 'tsk big', key: pot?.id || 'new', max: 6 });
  };

  const el = openDialog(`<h3 class="dh">${esc(title)}${isNew ? '' : '<button type="button" class="linkbtn dupbtn" data-dup aria-expanded="false" title="A copy just below, or this pot in another year, with its Amount and months">⧉ Duplicate</button>'}</h3>
    ${isNew ? '' : `<div class="dupto" id="pf-dupto" hidden>
      <span class="dupl">Duplicate</span>
      ${seg('dupwhat', [['months', 'With its months'], ['empty', 'Name & Amount only']], dupMonths ? 'months' : 'empty')}
      <span class="dupl">to</span>
      <div class="dupyears">${dupYears.map(yy => `<button type="button" class="chip" data-dupyear="${yy}" aria-pressed="${yy === ownYear}">${yy}${row.py != null && yy !== ownYear && M.potYear(pot.id, yy) ? ' · copy' : ''}</button>`).join('')}</div>
      <small class="hint">${esc(dupHint)}</small></div>`}
    <form id="pf" autocomplete="off">
      <label class="field"><span>Name</span><input id="pf-name" value="${esc(pot?.name || '')}" placeholder="e.g. Car insurance" ${!focus || focus === 'name' ? 'autofocus' : ''}></label>
      <div class="field"><span>Sticker</span>
        <div class="stkrow"><button type="button" class="stkcur" data-stkopen aria-label="Change the sticker" id="pf-stk">${preview(pot?.name || '')}</button>
          <button type="button" class="linkbtn" data-stkopen>Change</button></div>
        <div class="stkpick" id="pf-pick" hidden>
          <div class="stktabs">${CATEGORIES.map((c, i) => `<button type="button" data-cat="${c.id}" aria-pressed="${i === 0}">${esc(c.label)}</button>`).join('')}</div>
          <div class="stkgrid" id="pf-grid">${stickerGrid(CATEGORIES[0].id)}</div>
          <button type="button" class="linkbtn" data-stk="none">No sticker</button>
        </div></div>
      ${isNew ? `<div class="field"><span>Whose</span>${seg('who', [[store.me(), nameOf(store.me())], [store.partner(), nameOf(store.partner())], ['j', 'Shared']], who)}</div>
        <div class="field"><span>Kind</span>${seg('kind', [['year', 'Each year'], ['goal', 'Ongoing']], kind)}
          <small class="hint" id="pf-kindhint"></small></div>
        <div class="field" id="pf-yearf"><span>Year</span>${seg('year', [[y, y], [y + 1, y + 1]], y)}</div>` : ''}
      <div class="field" id="pf-grpf">${groupHtml()}</div>
      <div class="field"><span id="pf-amtlabel">${who === 'j' ? 'Amount each' : 'Amount'}</span><div class="amts" id="pf-amts">${amountsHtml()}</div></div>
      <div class="field"><span>Needed by <small class="hint">(optional)</small></span>
        <div class="duef"><input type="month" id="pf-due" value="${esc(due?.ym || '')}" ${focus === 'due' ? 'autofocus' : ''}>
        <input id="pf-dueamt" inputmode="decimal" placeholder="the whole Amount" value="${due ? num(due.amt) : ''}" aria-label="How much by then"></div></div>
      <div id="pf-apartf">${apartHtml()}</div>
      ${!isNew && kind === 'goal' ? `<label class="check"><input type="checkbox" id="pf-done" ${pot.archived ? 'checked' : ''}> Finished <small class="hint">only shows in the years it has money</small></label>` : ''}
      <p class="err" id="pf-err" hidden></p>
      <div class="btns">
        ${isNew ? '' : row.py != null
          ? `<button type="button" class="btn ghost warn" data-remove>Remove from ${row.py}</button>${otherYears.length ? '<button type="button" class="btn ghost warn" data-delete>Every year</button>' : ''}`
          : '<button type="button" class="btn ghost warn" data-delete>Delete pot</button>'}
        <span class="grow"></span>
        <button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">${isNew ? 'Add' : 'Save'}</button>
      </div>
    </form>`);

  const hint = () => {
    const h = el.querySelector('#pf-kindhint');
    if (h) h.textContent = kind === 'year' ? 'A new Amount every year, like Health 2026, Health 2027.' : 'One Amount until it’s reached, like a house deposit.';
    const yf = el.querySelector('#pf-yearf');
    if (yf) yf.hidden = kind !== 'year';
  };
  hint();
  const err = t => { const e = el.querySelector('#pf-err'); e.hidden = !t; e.textContent = t || ''; };

  el.querySelector('#pf-name').addEventListener('input', e => { if (!chosen) el.querySelector('#pf-stk').innerHTML = preview(e.target.value); });
  el.addEventListener('click', e => {
    if (e.target.closest('[data-stkopen]')) { const p = el.querySelector('#pf-pick'); p.hidden = !p.hidden; return; }
    const cat = e.target.closest('[data-cat]');
    if (cat) {
      el.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', String(x === cat)));
      el.querySelector('#pf-grid').innerHTML = stickerGrid(cat.dataset.cat);
      return;
    }
    const sk = e.target.closest('[data-stk]');
    if (sk) {
      chosen = sk.dataset.stk;
      el.querySelector('#pf-stk').innerHTML = preview(el.querySelector('#pf-name').value);
      el.querySelector('#pf-pick').hidden = true;
      return;
    }
    const b = e.target.closest('[data-seg] [data-v]');
    if (b) {
      b.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const name = b.parentElement.dataset.seg;
      if (name === 'who') {
        who = b.dataset.v;
        el.querySelector('#pf-amts').innerHTML = amountsHtml();
        el.querySelector('#pf-apartf').innerHTML = apartHtml();
        el.querySelector('#pf-amtlabel').textContent = who === 'j' ? 'Amount each' : 'Amount';
        el.querySelector('#pf-grpf').innerHTML = groupHtml();
      }
      if (name === 'kind') { kind = b.dataset.v; hint(); }
      if (name === 'dupwhat') { dupMonths = b.dataset.v === 'months'; setPref('dupMonths', dupMonths); }
      return;
    }
    const gv = e.target.closest('[data-grpv]');
    if (gv) { grp = gv.dataset.grpv; el.querySelectorAll('[data-grpv]').forEach(x => x.setAttribute('aria-pressed', String(x === gv))); return; }
    if (e.target.closest('[data-cancel]')) return closeDialog();
    const dupBtn = e.target.closest('[data-dup]');
    if (dupBtn) {   // shows (or hides) the years to duplicate to
      const p = el.querySelector('#pf-dupto');
      p.hidden = !p.hidden; dupBtn.setAttribute('aria-expanded', String(!p.hidden));
      return;
    }
    const dy = e.target.closest('[data-dupyear]');
    if (dy) {
      const to = +dy.dataset.dupyear;
      const made = M.duplicateRow(row, { sticker: pot.sticker || potSticker(pot), to, from: ownYear, months: dupMonths });
      closeDialog();
      const what = dupMonths ? '' : ' (name and Amount only)';
      const said = !made.copy ? `${pot.name} ${to} added${dupMonths ? ', with its months' : what}`
        : to === ownYear ? `Duplicated ${pot.name}${what}` : `Duplicated ${pot.name} into ${to}${what}`;
      toast(said, { label: 'Undo', run: () => M.restore(made.undo) });
      if (to !== ownYear && to !== ctx.year) ctx.setYear(to);   // go and see it there
      // A new pot opens so it can be renamed straight away (the same pot in another year needs no new name).
      if (made.copy) { const copy = M.rowFromKey(made.key); if (copy) setTimeout(() => potDialog({ row: copy, focus: 'name' }, ctx), 0); }
      return;
    }
    if (e.target.closest('[data-remove]')) {
      const undo = M.removePotYear(row);
      closeDialog();
      toast(`Removed ${pot.name} ${row.py}`, { label: 'Undo', run: () => M.restore(undo) });
      return;
    }
    if (e.target.closest('[data-delete]')) {
      confirmDialog({ title: `Delete ${pot.name}?`, text: `It goes from every year${row.py != null ? ` (${[row.py, ...otherYears].sort().join(', ')})` : ''}, with all its months.`, yes: 'Delete', danger: true })
        .then(ok => { if (!ok) return; const undo = M.deletePot(pot); toast(`Deleted ${pot.name}`, { label: 'Undo', run: () => M.restore(undo) }); });
    }
  });

  el.querySelector('#pf').addEventListener('submit', e => {
    e.preventDefault();
    const name = el.querySelector('#pf-name').value.trim();
    if (!name) return err('It needs a name.');
    const amts = {};
    for (const inp of el.querySelectorAll('[data-amt]')) {
      const v = parseMoney(inp.value);
      if (Number.isNaN(v)) return err('An Amount isn’t a number.');
      if (v != null) amts[inp.dataset.amt] = v;
    }
    const dueYM = el.querySelector('#pf-due').value.trim();
    if (dueYM && !/^\d{4}-\d{2}$/.test(dueYM)) return err('Needed by: pick a month.');
    let dueAmt = parseMoney(el.querySelector('#pf-dueamt').value);
    if (Number.isNaN(dueAmt)) return err('How much by then isn’t a number.');
    const whole = Object.values(amts).reduce((t, v) => t + v, 0);
    if (dueAmt == null) dueAmt = whole;
    if (dueYM && !(dueAmt > 0)) return err('Needed by: put in an Amount, or how much by then.');
    const dueList = dueYM ? [{ id: due?.id || uid(), ym: dueYM, amt: dueAmt }, ...dues.slice(1)] : dues.slice(1);
    const ap = [...el.querySelectorAll('[data-apart]')].filter(x => x.checked).map(x => x.dataset.apart);
    const apart = !ap.length ? undefined : ap.length === (who === 'j' ? 2 : 1) ? true : Object.fromEntries(ap.map(s => [s, true]));

    if (isNew) {
      const year = kind === 'year' ? +segVal(el, 'year') : y;
      const existing = M.findPot(who, kind, name);
      if (existing && kind === 'year' && M.potYear(existing.id, year)) return err(`${existing.name} ${year} is already there.`);
      if (existing && kind === 'goal') return err(`There’s already an ongoing ${existing.name} for ${ownerName(who)}.`);
      M.addPot({ name, owner: who, type: kind, year, target: amts, due: dueList, separate: apart, sticker: chosen || undefined, group: grp || undefined });
      if (kind === 'year' && year === y + 1) ctx.showNext();
      closeDialog();
      toast(`Added ${name}${kind === 'year' ? ` ${year}` : ''}`);
      return;
    }
    // Changes to a pot that's there.
    const cur = M.getPot(pot.id);
    const done = el.querySelector('#pf-done');
    const next = { ...cur, name, separate: apart, sticker: chosen || undefined, archived: done ? done.checked || undefined : cur.archived };
    if (row.py == null) { next.goal = amts; next.due = dueList.length ? dueList : undefined; }
    M.savePot(next);
    if (row.py != null) M.setPotYear(pot.id, row.py, { ...(M.potYear(pot.id, row.py) || {}), target: amts, due: dueList.length ? dueList : undefined });
    // Into a group (at the end of its pots), or out of one (just after it).
    const was = M.groupOf(cur)?.id || '';
    if (grp !== was) {
      const top = M.listOf(cur.owner), at = top.findIndex(x => x.group && x.group.id === was), after = top[at + 1];
      M.moveTo({ pot: pot.id }, grp ? { into: grp, before: null } : { into: null, before: after ? (after.group || after.pot).id : null });
    }
    closeDialog();
  });
}

/**
 * A group: { group } changes one, { owner } makes one on that tab. Its name, sticker, and which of the tab's pots are
 * in it (ticked; in the tab's order). Deleting a group keeps its pots: they go where it was.
 */
export function groupDialog({ group = null, owner = null }, ctx) {
  const isNew = !group, who = isNew ? owner : group.owner;
  const list = M.listOf(who).flatMap(x => (x.pot ? [x.pot] : x.pots)).filter(p => !p.archived || (group && p.group === group.id));
  let chosen = group?.sticker || null;
  const preview = name => sticker(chosen || groupSticker({ name }), { cls: 'tsk big', key: group?.id || 'newgrp', max: 6 });
  const elsewhere = p => { const g = M.groupOf(p); return g && g.id !== group?.id ? g : null; };
  const el = openDialog(`<h3 class="dh">${isNew ? 'New group' : esc(group.name)}</h3>
    <form id="gf" autocomplete="off">
      <label class="field"><span>Name</span><input id="gf-name" value="${esc(group?.name || '')}" placeholder="e.g. Home loan offset" autofocus></label>
      <div class="field"><span>Sticker</span>
        <div class="stkrow"><button type="button" class="stkcur" data-stkopen aria-label="Change the sticker" id="gf-stk">${preview(group?.name || '')}</button>
          <button type="button" class="linkbtn" data-stkopen>Change</button></div>
        <div class="stkpick" id="gf-pick" hidden>
          <div class="stktabs">${CATEGORIES.map((c, i) => `<button type="button" data-cat="${c.id}" aria-pressed="${i === 0}">${esc(c.label)}</button>`).join('')}</div>
          <div class="stkgrid" id="gf-grid">${stickerGrid(CATEGORIES[0].id)}</div>
        </div></div>
      <div class="field"><span>Its pots</span>
        ${list.length ? `<div class="picklist">${list.map(p => { const o = elsewhere(p); return `<label class="pick"><input type="checkbox" data-id="${esc(p.id)}" ${group && p.group === group.id ? 'checked' : ''}><span>${esc(p.name)}</span>${o ? `<span class="muted small">in ${esc(o.name)}</span>` : ''}</label>`; }).join('')}</div>`
          : '<p class="muted small">No pots here yet: add some, then pick them here.</p>'}
        ${isNew ? '' : '<button type="button" class="linkbtn" data-newin>＋ Add a new pot to it</button>'}</div>
      <p class="err" id="gf-err" hidden></p>
      <div class="btns">
        ${isNew ? '' : '<button type="button" class="btn ghost warn" data-delgrp>Delete group</button>'}
        <span class="grow"></span>
        <button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">${isNew ? 'Add' : 'Save'}</button>
      </div>
    </form>`);
  const err = t => { const e = el.querySelector('#gf-err'); e.hidden = !t; e.textContent = t || ''; };
  el.querySelector('#gf-name').addEventListener('input', e => { if (!chosen) el.querySelector('#gf-stk').innerHTML = preview(e.target.value); });
  el.addEventListener('click', e => {
    if (e.target.closest('[data-stkopen]')) { const p = el.querySelector('#gf-pick'); p.hidden = !p.hidden; return; }
    const cat = e.target.closest('[data-cat]');
    if (cat) {
      el.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', String(x === cat)));
      el.querySelector('#gf-grid').innerHTML = stickerGrid(cat.dataset.cat);
      return;
    }
    const sk = e.target.closest('[data-stk]');
    if (sk) { chosen = sk.dataset.stk; el.querySelector('#gf-stk').innerHTML = preview(el.querySelector('#gf-name').value); el.querySelector('#gf-pick').hidden = true; return; }
    if (e.target.closest('[data-cancel]')) return closeDialog();
    if (e.target.closest('[data-newin]')) { closeDialog(); setTimeout(() => potDialog({ owner: who, group: group.id }, ctx), 0); return; }
    if (e.target.closest('[data-delgrp]')) {
      confirmDialog({ title: `Delete ${group.name}?`, text: 'Its pots stay, where the group was.', yes: 'Delete', danger: true })
        .then(ok => { if (!ok) return; const undo = M.deleteGroup(group.id); if (undo) toast(`Deleted ${group.name}`, { label: 'Undo', run: () => M.restore(undo) }); });
    }
  });
  el.querySelector('#gf').addEventListener('submit', e => {
    e.preventDefault();
    const name = el.querySelector('#gf-name').value.trim();
    if (!name) return err('It needs a name.');
    const potIds = [...el.querySelectorAll('[data-id]:checked')].map(x => x.dataset.id);
    if (isNew) {
      const made = M.addGroup({ name, owner: who, sticker: chosen || undefined, potIds });
      closeDialog();
      toast(`Added ${name}${potIds.length ? ` with ${potIds.length} pot${potIds.length === 1 ? '' : 's'}` : ''}`, { label: 'Undo', run: () => M.restore(made.undo) });
      return;
    }
    M.saveGroup(group.id, { name, sticker: chosen, potIds });
    closeDialog();
  });
}

/** Starting the year after the last one: last year's yearly pots, ticked, to copy over (never the months). */
export function newYearDialog(ctx) {
  const to = Math.max(...M.yearTabs()) + 1, from = to - 1;
  const pots = M.allPots().filter(p => p.type === 'year' && !p.archived && M.potYear(p.id, from));
  const groups = [store.me(), 'j', store.partner()].map(o => ({ o, list: pots.filter(p => p.owner === o) })).filter(g => g.list.length);
  const amountOf = p => { const t = M.potYear(p.id, from)?.target || {}; const v = Object.values(t).reduce((x, n) => x + (+n || 0), 0); return v ? num(v) : ''; };
  const el = openDialog(`<h3>Start ${to}</h3>
    ${pots.length ? `<p class="muted">Copy ${from}’s pots into ${to}, with their Amounts and dates. The months start empty.</p>
      <div class="picklist">${groups.map(g => `<div class="pick-h">${esc(ownerName(g.o))} <button type="button" class="linkbtn" data-all="${g.o}">Untick all</button></div>
        ${g.list.map(p => `<label class="pick"><input type="checkbox" data-id="${esc(p.id)}" data-o="${g.o}" checked><span>${esc(p.name)}</span><span class="num">${amountOf(p)}</span></label>`).join('')}`).join('')}</div>`
      : `<p class="muted">${from} has no yearly pots to copy, so ${to} starts empty.</p>`}
    <div class="btns"><span class="grow"></span><button class="btn ghost" data-cancel>Cancel</button><button class="btn primary" data-go>Start ${to}</button></div>`, { wide: true });
  const label = () => { const n = el.querySelectorAll('[data-id]:checked').length; el.querySelector('[data-go]').textContent = n ? `Start ${to} with ${n} pot${n === 1 ? '' : 's'}` : `Start ${to} empty`; };
  label();
  el.addEventListener('change', label);
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-all]');
    if (a) {
      const boxes = [...el.querySelectorAll(`[data-o="${a.dataset.all}"]`)], on = !boxes.every(b => b.checked);
      boxes.forEach(b => { b.checked = on; });
      a.textContent = on ? 'Untick all' : 'Tick all';
      return label();
    }
    if (e.target.closest('[data-cancel]')) return closeDialog();
    if (!e.target.closest('[data-go]')) return;
    const ids = [...el.querySelectorAll('[data-id]:checked')].map(b => b.dataset.id);
    const n = ids.length ? M.copyYear(from, to, ids) : 0;
    if (!n) M.openYear(to);
    closeDialog();
    ctx.setYear(to);
    toast(n ? `${to} started with ${n} pot${n === 1 ? '' : 's'}` : `${to} started`);
  });
}

/** You, your partner, the space code, and the bigger things (bringing in the spreadsheet, deleting a year). */
export async function settingsDialog(ctx) {
  const me = person(store.me()), them = person(store.partner()), sp = store.getSession().space;
  const seed = await seedAvailable();
  const st = store.getStatus();
  const syncText = !canSync() ? 'Only on this device for now' : { synced: 'Up to date', saving: 'Saving…', error: 'Can’t reach the server', offline: 'Offline', idle: 'Starting…' }[st.state] || st.state;
  const el = openDialog(`<h3>Savings Pots</h3>
    <div class="field"><span>Your name</span><input id="sd-name" value="${esc(me.here ? me.name : '')}" placeholder="Your name"></div>
    <div class="field"><span>Your colour</span><div class="swatches">${COLORS.map(c => `<button type="button" class="sw" data-color="${c}" style="--c:${c}" aria-pressed="${c === me.color}" aria-label="Colour ${c}"></button>`).join('')}</div></div>
    <div class="field"><span>Your partner</span><div class="muted">${them.here ? esc(them.name) : 'Hasn’t joined yet'}</div></div>
    ${canSync() && !store.isExample() ? `<div class="field"><span>Space code</span><div class="coderow"><code>${esc(sp)}</code><button type="button" class="btn ghost sm" data-copy>Copy</button></div>
      <small class="hint">Your partner joins with this code (the same one as your other apps).</small></div>` : ''}
    ${store.isExample() ? '<div class="field"><span>Example pots</span><div class="muted">Only in this browser: nothing is saved or sent anywhere.</div></div>'
      : `<div class="field"><span>Sync</span><div class="coderow"><span class="muted">${esc(syncText)}${CONFIG.mock ? ' · test server' : ''}</span>${canSync() ? '<button type="button" class="btn ghost sm" data-sync>Sync now</button>' : ''}</div></div>`}
    <div class="field"><span>Look</span>${seg('theme', [['auto', 'Same as this device'], ['light', 'Day'], ['dark', 'Night']], pref('theme', DEFAULT_THEME))}</div>
    <div class="field"><span>Palette</span><div class="pal-grid" id="sd-pals">${PALETTES.map(p => paletteCard(p, p.id === currentPalette().id)).join('')}</div></div>
    <div class="field"><span>Paper</span>${seg('paper', PAPERS, currentPaper())}</div>
    <div class="field"><span>Gantt chart</span>${seg('boxes', [['off', 'Off'], ['soft', 'Soft box'], ['washi', 'Washi tape']], pref('boxes', 'washi'))}
      <small class="hint">A box over the months each pot is saved in</small></div>
    <div class="field"><span>Sticker when a pot is done</span>
      <div class="donepick">${[...DONE_STYLES, ['off', 'Just a tick']].map(([k, l]) => `<button type="button" data-donestk="${esc(k)}" aria-pressed="${pref('doneSticker', 'mix') === k}">${k === 'off' ? '<span class="justtick">✓</span>'
        : k === 'mix' ? `<span class="mixprev">${sticker('svg:check', { cls: 'ssk', key: 'm1', max: 8 })}${sticker('word:butter:yay!', { cls: 'ssk', key: 'm2', max: 8 })}</span>` : sticker(k, { cls: 'ssk', key: k, max: 6 })}<small>${esc(l)}</small></button>`).join('')}</div></div>
    <label class="check"><input type="checkbox" id="sd-cheer" ${pref('cheerTill', false) === true ? 'checked' : ''}> Encouraging stickers until the money’s in <small class="hint">on done pots whose months are still to come</small></label>
    <div class="morebtns">
      ${seed && !store.isExample() ? '<button type="button" class="btn ghost" data-import>📥 Bring in the spreadsheet</button>' : ''}
      ${store.isExample() ? '' : `<button type="button" class="btn ghost warn" data-delyear>Delete ${ctx.year}…</button>`}
      <button type="button" class="btn ghost" data-signout>${store.isExample() ? 'Leave the examples' : 'Sign out of this browser…'}</button>
    </div>
    <div class="btns"><small class="hint">Version ${esc(VERSION)}</small><span class="grow"></span><button class="btn primary" data-done>Done</button></div>`);
  el.querySelector('#sd-cheer').addEventListener('change', e => { setPref('cheerTill', e.target.checked); ctx.setLook({ cheer: e.target.checked }); });
  el.addEventListener('click', async e => {
    const c = e.target.closest('[data-color]');
    if (c) { el.querySelectorAll('[data-color]').forEach(x => x.setAttribute('aria-pressed', String(x === c))); saveProfile({ color: c.dataset.color }); return; }
    const th = e.target.closest('[data-seg="theme"] [data-v]');
    if (th) {
      th.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === th)));
      setPref('theme', th.dataset.v); applyLook(); ctx.render();
      el.querySelector('#sd-pals').innerHTML = PALETTES.map(p => paletteCard(p, p.id === currentPalette().id)).join('');   // the cards in Day or Night
      return;
    }
    const pal = e.target.closest('[data-pal]');
    if (pal) {
      el.querySelectorAll('[data-pal]').forEach(x => x.setAttribute('aria-pressed', String(x === pal)));
      setPref('palette', pal.dataset.pal); applyLook(); ctx.render();
      return;
    }
    const pp = e.target.closest('[data-seg="paper"] [data-v]');
    if (pp) {
      pp.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === pp)));
      setPref('paper', pp.dataset.v); applyLook();
      return;
    }
    const bx = e.target.closest('[data-seg="boxes"] [data-v]');
    if (bx) {
      bx.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === bx)));
      setPref('boxes', bx.dataset.v); ctx.setLook({ boxes: bx.dataset.v });
      return;
    }
    const ds = e.target.closest('[data-donestk]');
    if (ds) {
      el.querySelectorAll('[data-donestk]').forEach(x => x.setAttribute('aria-pressed', String(x === ds)));
      setPref('doneSticker', ds.dataset.donestk); ctx.setLook({ done: ds.dataset.donestk });
      return;
    }
    if (e.target.closest('[data-copy]')) { toast((await copyText(sp)) ? 'Code copied' : 'Select the code to copy it'); return; }
    if (e.target.closest('[data-sync]')) { store.syncNow().then(ok => toast(ok ? 'Up to date' : 'Couldn’t sync')); return; }
    if (e.target.closest('[data-import]')) { closeDialog(); importSheet(ctx); return; }
    if (e.target.closest('[data-delyear]')) { closeDialog(); deleteYearDialog(ctx); return; }
    if (e.target.closest('[data-signout]')) {
      if (store.isExample()) { store.signOut(); location.reload(); return; }   // the examples were only ever here
      const ok = await confirmDialog({ title: 'Sign out of this browser?', text: canSync() ? 'Your pots stay in your space. You can join again with the space code.' : 'Everything here is only on this device, so it would all go.', yes: 'Sign out', danger: true });
      if (ok) { store.signOut(); location.reload(); }
      return;
    }
    if (e.target.closest('[data-done]')) closeDialog();
  });
  el.querySelector('#sd-name').addEventListener('change', e => { const n = e.target.value.trim(); if (n) { saveProfile({ name: n }); ctx.render(); } });
}

export async function deleteYearDialog(ctx) {
  const y = ctx.year;
  const n = M.allPots().filter(p => M.potYear(p.id, y)).length;
  const ok = await confirmDialog({
    title: `Delete ${y}?`,
    text: `Its ${n} pot${n === 1 ? '' : 's'}, every amount in its months, and its savings amounts all go. You can undo straight after.`,
    yes: `Delete ${y}`, danger: true,
  });
  if (!ok) return;
  const undo = M.deleteYear(y);
  const left = M.yearTabs();
  ctx.setYear(left.includes(y) ? y : left.filter(v => v < y).pop() ?? left[0]);
  toast(`Deleted ${y}`, { label: 'Undo', run: () => { M.restore(undo); ctx.setYear(y); } });
}
