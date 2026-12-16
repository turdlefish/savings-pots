// Start-up, the top bar (the years, one or two at a time, whose pots, a month or a fortnight, day or night),
// and redrawing when anything changes. The palette, paper and Gantt chart (off, soft boxes or washi tape) are
// in Settings; the names column folds to just the stickers; this month's circle shows when Honey Pots has
// every pot ticked paid.

import * as store from './store.js';
import * as M from './model.js';
import { CONFIG, APP } from './config.js';
import { runOnboarding, ICON } from './onboarding.js';
import { person, pref, setPref, isDark } from './people.js';
import { applyLook } from './theme.js';
import { mountGrid, renderGrid, isDragging } from './grid.js';
import { potDialog, newYearDialog, settingsDialog, groupDialog } from './dialogs.js';
import { esc, closeDialog, dialogOpen, toast } from './ui.js';
import { sticker } from './stickers.js';
import { startPaid, onPaid, monthPaid } from './paid.js';
import { guideDialog } from './guide.js';

/** Out of the example pots, back to the first screen (they only ever lived in this browser). */
const leaveExamples = () => { store.signOut(); location.reload(); };
const openGuide = () => guideDialog({ example: store.isExample(), onOwn: leaveExamples });

const topEl = document.getElementById('top');
const sheetEl = document.getElementById('sheet');
const state = {
  year: +pref('year', M.nowYear()),
  who: pref('who', null),                       // 'a' | 'b' | 'j' (set to you once you're in)
  span: pref('span', 1) === 2 ? 2 : 1,          // one year, or two side by side
  per: pref('per', 'month') === 'fortnight' ? 'fortnight' : 'month',
  next: !!pref('next', false),
  done: pref('doneSticker', 'mix'),             // 'mix', a sticker key, or 'off'
  cheer: pref('cheerTill', false) === true,      // encouraging stickers on done pots, till their months come in
  boxes: ['off', 'soft', 'washi'].includes(pref('boxes', 'washi')) ? pref('boxes', 'washi') : 'washi',   // the Gantt chart
  fold: !!pref('fold', false),                  // the names column folded to just the stickers (phones)
  potYears: ['first', 'second'].includes(pref('potYears', 'both')) ? pref('potYears', 'both') : 'both',   // 2 years: whose year's pots
  marks: (Array.isArray(pref('marks', [])) ? pref('marks', []) : []).filter(m => /^\d{4}-\d{2}$/.test(m)),   // highlighted months (this device)
  foldGroups: Array.isArray(pref('foldGroups', [])) ? pref('foldGroups', []) : [],   // groups with their pots folded away (this device)
  get paid() { return monthPaid(this.who, M.nowYM()); },   // Honey Pots' ticks for this month, on this tab
};

applyLook();
// Day/night following the phone or computer: redraw the sheet once there is one (not on the first screen).
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applyLook(); if (store.getSession()) render(); });

const ctx = {
  get year() { return state.year; },
  setYear(y) { state.year = y; setPref('year', y); render(); toThisMonth(); },
  showNext() { if (!state.next) { state.next = true; setPref('next', true); } render(); },
  setLook(patch) { Object.assign(state, patch); render(); },
  render: () => render(),
};

function topbar() {
  const tabs = M.yearTabs();
  if (!tabs.includes(state.year)) state.year = tabs.includes(M.nowYear()) ? M.nowYear() : tabs[tabs.length - 1];
  if (!['a', 'b', 'j'].includes(state.who)) state.who = store.me();
  const me = person(store.me()), them = person(store.partner());
  const nextY = state.year + 1, newY = Math.max(...tabs) + 1;
  const seg = (attr, cur, opts, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${opts.map(([k, l]) =>
    `<button data-${attr}="${k}" aria-pressed="${String(cur) === String(k)}">${esc(l)}</button>`).join('')}</div>`;
  topEl.innerHTML = `
    <span class="brand">${ICON}<span>${esc(APP)}</span></span>
    <nav class="years" aria-label="Year">${tabs.map(y => `<button data-year="${y}" aria-current="${y === state.year}"${state.span === 2 && y === nextY ? ' class="also"' : ''}>${y}</button>`).join('')}<button class="addyear" data-newyear title="Start ${newY}" aria-label="Start ${newY}">＋</button></nav>
    ${seg('span', state.span, [[1, '1 year'], [2, '2 years']], 'Years shown')}
    ${seg('who', state.who, [[store.me(), me.name], [store.partner(), them.name], ['j', 'Shared']], 'Whose pots')}
    ${seg('per', state.per, [['month', 'Monthly'], ['fortnight', 'Fortnightly']], 'Amounts')}
    ${state.span === 1 && M.yearHasPots(nextY) ? `<button class="chip" data-next aria-pressed="${state.next}" title="Show ${nextY}’s pots on ${state.year}’s sheet too, to save into them early">＋ ${nextY} pots</button>` : ''}
    <span class="spacer"></span>
    ${CONFIG.mock && !store.isExample() ? '<span class="mock">test server</span>' : ''}
    ${store.isExample() ? '' : `<span class="sync" id="syncDot" data-state="${esc(store.getStatus().state)}" title="Sync: ${esc(store.getStatus().state)}"></span>`}
    <button class="helpbtn" data-help title="How ${esc(APP)} works" aria-label="How ${esc(APP)} works">?</button>
    <button class="themebtn" data-theme title="${isDark() ? 'Day' : 'Night'}" aria-label="Switch to ${isDark() ? 'day' : 'night'}">${sticker(isDark() ? 'svg:sun' : 'svg:moon', { key: 'theme', max: 8 })}</button>
    <button class="duo" data-settings aria-label="You, your partner, the look and sync"><span style="background:${esc(me.color)}">${esc(me.name[0])}</span>${them.here ? `<span style="background:${esc(them.color)}">${esc(them.name[0])}</span>` : ''}</button>`;
}

/** In the example pots, a strip under the top bar says so, with the way to your own sheet. */
function exampleBar() {
  let bar = document.getElementById('exbar');
  if (!store.isExample()) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'exbar'; sheetEl.parentElement.insertBefore(bar, sheetEl); }
  bar.innerHTML = `<span>👀 <b>Example pots</b> to try: type in the months, tap a pot’s name. Nothing here is saved.</span>
    <span class="exbtns"><button class="linkbtn" data-help>How it works</button><button class="btn primary sm" data-own>Start our own sheet</button></span>`;
}
document.addEventListener('click', e => {
  if (e.target.closest('#exbar [data-own]')) leaveExamples();
  else if (e.target.closest('#exbar [data-help]')) openGuide();
});

function render() {
  try {
    document.documentElement.classList.toggle('fold', state.fold);
    exampleBar();
    topbar();
    renderGrid(state);
  } catch (e) {
    console.error(e);
    sheetEl.innerHTML = `<div class="oops">Something went wrong drawing the sheet.<br><small>${esc(e.message)}</small></div>`;
  }
}

/** On this year's sheet on a phone, the months scroll so this month is in sight (a computer starts at the left). */
function toThisMonth() {
  if (state.year !== M.nowYear() || window.innerWidth >= 900) return;
  const th = sheetEl.querySelector('thead th.now'), name = sheetEl.querySelector('thead th.c-name');
  if (!th || !name) return;
  const left = parseFloat(sheetEl.style.getPropertyValue('--frozen-w')) || name.offsetWidth;   // the names (and the figures, when they stay put)
  const room = sheetEl.clientWidth - left;
  if (th.offsetLeft + th.offsetWidth > sheetEl.scrollLeft + sheetEl.clientWidth) sheetEl.scrollLeft = Math.max(0, th.offsetLeft - left - room / 3);
}

// Redraw at most once a frame. Your partner's changes wait while you're typing in a cell or in a pop-up.
// And no redraw in the middle of a click: leaving a cell you typed in saves it as the mouse goes down (or a finger
// touches), and redrawing before it comes up again would swap the year tab or button under it, so the click would
// be lost. The redraw waits for the press to end (or a second and a half, for a press that never comes up).
let queued = false, waiting = false, pressed = false, owed = false, pressTimer = null;
document.addEventListener('pointerdown', () => { pressed = true; clearTimeout(pressTimer); pressTimer = setTimeout(released, 1500); }, true);
function released() {
  clearTimeout(pressTimer);
  if (!pressed) return;
  pressed = false;
  if (owed) { owed = false; schedule('local'); }
}
document.addEventListener('pointerup', released, true);
document.addEventListener('pointercancel', released, true);
function schedule(source) {
  if (pressed || isDragging()) { owed = true; return; }   // never under a press, or a pot that's being dragged
  const a = document.activeElement;
  const typing = a && a.matches && a.matches('#sheet input[data-k]') && a.value !== (a.dataset.orig ?? '');
  if (source === 'remote' && (typing || dialogOpen())) { waiting = true; return; }
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}
const caughtUp = () => { if (waiting) { waiting = false; schedule('local'); } };
sheetEl.addEventListener('focusout', () => setTimeout(caughtUp, 0));
document.addEventListener('dialogclosed', caughtUp);

topEl.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.year) return ctx.setYear(+t.dataset.year);
  if (t.hasAttribute('data-newyear')) return newYearDialog(ctx);
  if (t.dataset.span) { state.span = +t.dataset.span; setPref('span', state.span); return render(); }
  if (t.dataset.who) { state.who = t.dataset.who; setPref('who', state.who); return render(); }
  if (t.dataset.per) { state.per = t.dataset.per; setPref('per', state.per); return render(); }
  if (t.hasAttribute('data-next')) { state.next = !state.next; setPref('next', state.next); return render(); }
  if (t.hasAttribute('data-theme')) { setPref('theme', isDark() ? 'light' : 'dark'); applyLook(); return render(); }
  if (t.hasAttribute('data-settings')) settingsDialog(ctx);
  if (t.hasAttribute('data-help')) openGuide();
});
mountGrid(sheetEl, {
  openPot: (row, opts = {}) => potDialog({ row, focus: opts.focus }, ctx),
  addPot: owner => potDialog({ owner }, ctx),
  showShared: () => { state.who = 'j'; setPref('who', 'j'); render(); },
  toggleFold: () => { state.fold = !state.fold; setPref('fold', state.fold); render(); },
  setPotYears: v => { state.potYears = ['first', 'second'].includes(v) ? v : 'both'; setPref('potYears', state.potYears); render(); },
  toggleMark: ym => { state.marks = state.marks.includes(ym) ? state.marks.filter(m => m !== ym) : [...state.marks, ym].sort(); setPref('marks', state.marks); render(); },
  // Groups: tap the name to change it, ▾ to fold its pots away; ＋ Group makes one.
  openGroup: id => { const g = M.getGroup(id); if (g) groupDialog({ group: g }, ctx); },
  addGroup: owner => groupDialog({ owner }, ctx),
  toggleGroupFold: id => { state.foldGroups = state.foldGroups.includes(id) ? state.foldGroups.filter(x => x !== id) : [...state.foldGroups, id]; setPref('foldGroups', state.foldGroups); render(); },
  // A pot or group dropped somewhere new (held & dragged): moved, with Undo.
  move: (item, to) => {
    const what = item.kind === 'group' ? M.getGroup(item.id) : M.getPot(item.id);
    if (!what) return;
    const was = item.kind === 'pot' ? M.groupOf(what) : null, into = to.into ? M.getGroup(to.into) : null;
    const undo = M.moveTo(item.kind === 'group' ? { group: item.id } : { pot: item.id }, to);
    if (!undo) return;
    const said = into && into.id !== was?.id ? `${what.name} is in ${into.name} now` : was && !into ? `${what.name} is out of ${was.name}` : `Moved ${what.name}`;
    toast(said, { label: 'Undo', run: () => M.restore(undo) });
  },
  idle: () => { if (owed) { owed = false; schedule('local'); } },
});
document.getElementById('dlg').addEventListener('mousedown', e => { if (e.target.id === 'dlg') closeDialog(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && dialogOpen()) closeDialog(); });
store.on((doc, source) => schedule(source));
onPaid(() => schedule('remote'));
store.onStatus(st => { const d = document.getElementById('syncDot'); if (d) { d.dataset.state = st.state; d.title = 'Sync: ' + st.state; } });

function start(opts = {}) {
  document.getElementById('app').hidden = false;
  if (opts.example) { state.who = store.me(); state.year = M.nowYear(); state.span = 1; }   // the examples start on "You", this year
  render();
  toThisMonth();
  store.startSync().then(() => render());
  startPaid();
  if (opts.example) openGuide();   // the quick start, on top of the example pots
}

// On a computer, two fingers spreading on the touchpad zoom the whole tab in (a pinch, not the browser's zoom, so
// there's no zoom sign by the address): everything gets bigger and scrolling sideways moves the whole page, so the
// names and figures no longer stay put. A page can't undo that itself, so while it lasts a note says how (as in
// Honey Pots). Not on a phone or tablet, where pinching is normal.
function watchPinchZoom() {
  const vv = window.visualViewport;
  if (!vv || !window.matchMedia('(pointer: fine)').matches) return;
  const keys = /Mac/i.test(navigator.platform || '') ? '⌘ 0' : 'Ctrl + 0';
  const note = document.createElement('div');
  note.className = 'zoomnote'; note.hidden = true; note.setAttribute('role', 'status');
  note.innerHTML = `<span>🔍 Zoomed in · <b>${keys}</b> fits the window</span><button type="button" aria-label="Hide this note">✕</button>`;
  document.body.appendChild(note);
  let shut = false;
  note.querySelector('button').onclick = () => { shut = true; place(); };
  function place() {
    const zoomed = vv.scale > 1.01;
    if (!zoomed) shut = false;                     // zoom in again later and it comes back
    note.hidden = !zoomed || shut;
    if (note.hidden) return;
    // Fixed things stay on the unzoomed page, so move it to the bottom middle of the part you can see, at its usual size.
    note.style.transform = `translate(${vv.offsetLeft + vv.width / 2}px, ${vv.offsetTop + vv.height - 18 / vv.scale}px) scale(${1 / vv.scale}) translate(-50%, -100%)`;
  }
  vv.addEventListener('resize', place);
  vv.addEventListener('scroll', place);
  place();
}
watchPinchZoom();

if (store.getSession()) start();
else runOnboarding(start);
