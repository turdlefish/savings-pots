// Small shared helpers: escaping, numbers and months, the dialog and the toast.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
export const near = (a, b) => Math.abs(a - b) < 0.005;

/** 1,234 or 1,234.50 (cents only when there are some), like the spreadsheet: no $ sign. */
export function num(n, { sign = false } = {}) {
  n = r2(n);
  const cents = !near(n, Math.round(n));
  const s = Math.abs(n).toLocaleString('en-AU', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  return (n < 0 ? '−' : sign && n > 0 ? '+' : '') + s;
}
/** $1,234 (for sentences). */
export const money = n => (r2(n) < 0 ? '−$' : '$') + num(Math.abs(n));

/** "$1,234.50", "1234.5", "−20", "1.2k" → number (null when there's no number, NaN when it isn't one). */
export function parseMoney(s) {
  if (typeof s === 'number') return s;
  let t = String(s ?? '').trim().toLowerCase().replace(/[$,\s]/g, '').replace(/[−–]/g, '-');
  if (!t || t === '-') return null;
  if (/^\(.*\)$/.test(t)) t = '-' + t.slice(1, -1);      // (550) from a spreadsheet = −550
  let mult = 1;
  if (t.endsWith('k')) { mult = 1000; t = t.slice(0, -1); }
  const n = Number(t);
  return isFinite(n) ? r2(n * mult) : NaN;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const slug = s => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pot';

// ── Months (always this computer's own day, never UTC) ───────────────────
const pad = n => String(n).padStart(2, '0');
export const thisYM = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MON = MONTHS.map(m => m.slice(0, 3));
export const monShort = ym => MON[+ym.slice(5, 7) - 1];
export const ymLabel = ym => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

// ── Dialog (a card in the middle on a computer, from the bottom on a phone) ──
const dlgEl = () => document.getElementById('dlg');
let onDlgClose = null;
export function openDialog(html, { onClose, wide = false } = {}) {
  const d = dlgEl();
  d.innerHTML = `<div class="dialog${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  d.hidden = false;
  onDlgClose = onClose || null;
  const f = d.querySelector('[autofocus]') || d.querySelector('input:not([type=checkbox]):not([type=radio]),textarea');
  if (f && matchMedia('(pointer: fine)').matches) setTimeout(() => { f.focus(); if (f.select) f.select(); }, 20);
  return d.firstElementChild;
}
export function closeDialog() {
  const d = dlgEl();
  if (d.hidden) return;
  d.hidden = true; d.innerHTML = '';
  const f = onDlgClose; onDlgClose = null;
  if (f) f();
  document.dispatchEvent(new Event('dialogclosed'));
}
export const dialogOpen = () => !dlgEl().hidden;

/** A yes/no question. Resolves true/false. */
export function confirmDialog({ title, text = '', yes = 'Yes', no = 'Cancel', danger = false }) {
  return new Promise(resolve => {
    let done = false;
    const el = openDialog(`<h3>${esc(title)}</h3>${text ? `<p class="muted">${text}</p>` : ''}
      <div class="btns"><button class="btn ghost" data-no>${esc(no)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(yes)}</button></div>`,
      { onClose: () => { if (!done) { done = true; resolve(false); } } });
    el.onclick = e => {
      if (e.target.closest('[data-yes]')) { done = true; resolve(true); closeDialog(); }
      if (e.target.closest('[data-no]')) { done = true; resolve(false); closeDialog(); }
    };
  });
}

// ── Toast (with an optional button, e.g. Undo) ───────────────────────────
let toastT;
export function toast(text, act) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(text)}</span>${act ? `<button>${esc(act.label)}</button>` : ''}`;
  el.hidden = false;
  if (act) el.querySelector('button').onclick = () => { el.hidden = true; act.run(); };
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, act ? 7000 : 2800);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
}
