// Moving pots about, like a to-do list: hold a pot's name (or a group's) and drag it up or down the sheet.
// On a computer, press and drag. On a phone, hold it a moment until it lifts, then drag (a quick swipe still scrolls).
// A line shows where it will go. On the line under a group's pots there are two places at the same height: it goes
// further in when it's going into the group (drag a little to the right) and stays out when it's not (to the left),
// like making a subtask. Near the top or bottom the sheet scrolls along. Escape puts it back.
// Rows are found by their data-item ("pot:<id>" or "grp:<id>") and data-in (the group a pot is in), from grid.js.

const HOLD_MS = 380;      // a finger: how long to hold before it lifts
const SLOP_TOUCH = 9;     // a finger that moves further than this before then is scrolling
const SLOP_MOUSE = 6;     // a mouse that moves this far while pressed starts dragging
const IN_X = 46;          // drag right past this (from the sheet's left edge) to go into a group, at the same height

let drag = null;          // { state: 'wait' | 'on', ... }
let quietUntil = 0;       // the click that ends a drag isn't a tap on the name
/** Whether a pot or group is being dragged (the sheet isn't redrawn under it till it's dropped). */
export const dragging = () => !!(drag && drag.state === 'on');

/** host: the scrolling sheet. onMove({ kind, id, into }, { into, before }) when something's dropped somewhere new. */
export function mountReorder(host, { onMove, onIdle }) {
  host.addEventListener('pointerdown', e => {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('[data-gfold], input, a')) return;
    const th = e.target.closest('tr[data-item] > th.c-name');
    const tr = th && th.parentElement, t = tr && tr.closest('table.grid');
    if (!t || !host.contains(t)) return;
    const key = tr.dataset.item;
    drag = { state: 'wait', id: e.pointerId, touch: e.pointerType !== 'mouse', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t, tr, key,
      item: { kind: key.startsWith('grp:') ? 'group' : 'pot', id: key.slice(4), into: tr.dataset.in || null } };
    if (drag.touch) drag.timer = setTimeout(() => begin(), HOLD_MS);
    addEventListener('pointermove', move, { passive: false });
    addEventListener('pointerup', up);
    addEventListener('pointercancel', cancel);
    addEventListener('keydown', key2);
  });
  // A finger that's dragging mustn't scroll the sheet as well; nor bring up the long-press menu.
  host.addEventListener('touchmove', e => { if (dragging()) e.preventDefault(); }, { passive: false });
  host.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
  addEventListener('click', e => { if (performance.now() < quietUntil) { e.preventDefault(); e.stopPropagation(); } }, true);

  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX; drag.y = e.clientY;
    const dist = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
    if (drag.state === 'wait') {
      if (drag.touch) { if (dist > SLOP_TOUCH) end(); return; }   // scrolling, not holding
      if (dist > SLOP_MOUSE) begin(); else return;
    }
    e.preventDefault();
    place();
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.state === 'on') {
      quietUntil = performance.now() + 450;
      const gap = drag.gap;
      const item = drag.item;
      end();
      if (gap && !gap.noop) onMove(item, gap.to);
      return;
    }
    end();
  }
  function cancel(e) { if (drag && (!e || e.pointerId === drag.id)) { if (drag.state === 'on') quietUntil = performance.now() + 450; end(); } }
  function key2(e) { if (e.key === 'Escape' && drag) { e.preventDefault(); cancel(); } }

  /** It lifts: the rows fade, a sticker of it follows the pointer, and the places it can go are worked out. */
  function begin() {
    if (!drag || drag.state !== 'wait') return;
    drag.state = 'on';
    clearTimeout(drag.timer);
    if (drag.touch && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
    const { t, key } = drag;
    drag.rows = [...t.querySelectorAll('tbody tr[data-item]')].filter(r => r.dataset.item === key || (drag.item.kind === 'group' && r.dataset.in === drag.item.id));
    drag.rows.forEach(r => r.classList.add('dragsrc'));
    host.classList.add('dragon');
    drag.gaps = gapsFor(t, drag.item);
    const ghost = document.createElement('div');
    ghost.className = 'dragghost';
    const btn = drag.tr.querySelector('.pname') || t.querySelector(`tr[data-item="${CSS.escape(key)}"] .pname`);
    ghost.innerHTML = btn ? btn.innerHTML : '';
    document.body.appendChild(ghost);
    const line = document.createElement('div');
    line.className = 'dropline';
    host.appendChild(line);
    Object.assign(drag, { ghost, line });
    document.activeElement && document.activeElement.blur && host.contains(document.activeElement) && document.activeElement.blur();
    place();
    roll();
  }

  /** Follows the pointer: the sticker moves with it and the line goes to the nearest place. */
  function place() {
    if (!drag || drag.state !== 'on') return;
    const { t, ghost, line } = drag;
    ghost.style.transform = `translate(${drag.x + 14}px, ${drag.y - 22}px) rotate(-3deg)`;
    const tt = t.getBoundingClientRect(), hr = host.getBoundingClientRect();
    const y = drag.y - tt.top, wantIn = drag.x - hr.left > IN_X;
    // The nearest place; where two are at the same height (just under a group's pots), in or out by how far right.
    let bd = Infinity;
    for (const g of drag.gaps) bd = Math.min(bd, Math.abs(g.y - y));
    const close = drag.gaps.filter(g => Math.abs(g.y - y) <= bd + 2);
    const best = close.find(g => (g.indent === 1) === wantIn) || close[0] || null;
    drag.gap = best;
    if (!best) { line.hidden = true; return; }
    line.hidden = false;
    const inset = 8 + best.indent * 36;   // into a group: from where its pots' line comes down
    line.classList.toggle('noop', !!best.noop);
    line.style.cssText = `top:${tt.top - hr.top + host.scrollTop - host.clientTop + best.y - 1.5}px;left:${host.scrollLeft + inset}px;width:${Math.max(40, host.clientWidth - inset - 14)}px`;
  }

  /** Near the top (under what stays put) or the bottom, the sheet scrolls along while it's held there. */
  function roll() {
    if (!drag || drag.state !== 'on') return;
    const hr = host.getBoundingClientRect();
    const top = hr.top + (parseFloat(host.style.getPropertyValue('--frozen-h')) || 0) + 30, bottom = hr.bottom - 40;
    let v = 0;
    if (drag.y < top) v = -Math.min(18, 2 + (top - drag.y) / 3);
    else if (drag.y > bottom) v = Math.min(18, 2 + (drag.y - bottom) / 3);
    if (v) { const was = host.scrollTop; host.scrollTop += v; if (host.scrollTop !== was) place(); }
    drag.raf = requestAnimationFrame(roll);
  }

  function end() {
    if (!drag) return;
    clearTimeout(drag.timer);
    cancelAnimationFrame(drag.raf);
    if (drag.rows) drag.rows.forEach(r => r.classList.remove('dragsrc'));
    if (drag.ghost) drag.ghost.remove();
    if (drag.line) drag.line.remove();
    host.classList.remove('dragon');
    removeEventListener('pointermove', move, { passive: false });
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', cancel);
    removeEventListener('keydown', key2);
    const was = drag.state;
    drag = null;
    if (was === 'on' && onIdle) onIdle();
  }
}

/**
 * Every place the item can go, as a line's height on the sheet (from the table's top) and where that is:
 * { y, indent: 0 | 1, to: { into: groupId | null, before: id | null }, noop } — noop: where it is already.
 * Groups only go between the tab's own items (never inside another group).
 */
function gapsFor(t, item) {
  const tt = t.getBoundingClientRect().top;
  const blocks = [];
  for (const tr of t.querySelectorAll('tbody tr[data-item]')) {
    const key = tr.dataset.item, last = blocks[blocks.length - 1], r = tr.getBoundingClientRect();
    if (last && last.key === key) { last.bottom = r.bottom - tt; continue; }
    blocks.push({ key, kind: key.startsWith('grp:') ? 'group' : 'pot', id: key.slice(4), into: tr.dataset.in || null, top: r.top - tt, bottom: r.bottom - tt, shut: tr.classList.contains('gshut') });
  }
  const top = blocks.filter(b => !b.into);
  const kids = id => blocks.filter(b => b.into === id);
  const extentBottom = b => (b.kind === 'group' ? Math.max(b.bottom, ...kids(b.id).map(k => k.bottom)) : b.bottom);
  const self = b => b.kind === item.kind && b.id === item.id;
  const gaps = [];
  // The tab's own list: before each item, and after the last.
  const where = top.findIndex(self);
  top.forEach((b, i) => gaps.push({ y: b.top, indent: 0, to: { into: null, before: b.id }, noop: !item.into && where >= 0 && (i === where || i === where + 1) }));
  if (top.length) gaps.push({ y: extentBottom(top[top.length - 1]), indent: 0, to: { into: null, before: null }, noop: !item.into && where === top.length - 1 });
  let out = gaps;
  if (item.kind === 'pot') {
    for (const g of top.filter(b => b.kind === 'group')) {
      const list = kids(g.id), at = list.findIndex(self), mine = item.into === g.id;
      if (g.shut || !list.length) { gaps.push({ y: g.bottom, indent: 1, to: { into: g.id, before: null }, noop: mine }); continue; }
      list.forEach((k, i) => gaps.push({ y: k.top, indent: 1, to: { into: g.id, before: k.id }, noop: mine && (i === at || i === at + 1) }));
      gaps.push({ y: list[list.length - 1].bottom, indent: 1, to: { into: g.id, before: null }, noop: mine && at === list.length - 1 });
    }
  } else {
    // A group can't go inside itself: no places within its own rows.
    const me = top.find(self);
    if (me) { const a = me.top, z = extentBottom(me); out = gaps.filter(g => g.y <= a + 0.5 || g.y >= z - 0.5); }
  }
  // The line across the sheet above and under a group (grid.js): a place at either edge of it moves to its middle, so
  // "the end of the group" and "after the group" are at the same height again (in or out by how far right).
  const lines = [...t.querySelectorAll('tbody tr.gdiv')].map(tr => { const r = tr.getBoundingClientRect(); return { a: r.top - tt, z: r.bottom - tt }; });
  for (const g of out) { const l = lines.find(l => g.y >= l.a - 0.5 && g.y <= l.z + 0.5); if (l) g.y = (l.a + l.z) / 2; }
  return out;
}
