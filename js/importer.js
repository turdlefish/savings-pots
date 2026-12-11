// Bringing in the spreadsheet's Savings Pots sheet. Savings_Pots/tools/make-seed.js (Honey Pots' converter, then
// one change) turns the .xlsx into Savings_Pots/private/savings-pots-seed.json, which only the dev server hands out
// (GET /__seed); the website never has it. Only its pots, years and monthly savings come in here (not the
// budget or owings). The seed calls Adri "a" and Joe "b"; if it's the other way round in your space,
// everything is swapped as it comes in. Bringing it in again rewrites the same pots and months.

import * as store from './store.js';
import { person } from './people.js';
import { esc, openDialog, closeDialog, toast } from './ui.js';

let seedP = null;
export function seedAvailable() {
  if (!seedP) seedP = fetch('/__seed', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(s => (s && s.pots && s.years ? s : null)).catch(() => null);
  return seedP;
}

const SW = { a: 'b', b: 'a' };
const sw = s => SW[s] || s;
const swapMap = m => (m && typeof m === 'object' ? Object.fromEntries(Object.entries(m).map(([k, v]) => [sw(k), v])) : m);

/** The seed's pots, years and savings, with persons a and b swapped when `swap`. */
function sheetPart(seed, swap) {
  const S = swap ? sw : (s => s), M = swap ? swapMap : (m => m);
  const pots = {};
  for (const [id, p] of Object.entries(seed.pots)) {
    const n = { ...p, owner: S(p.owner) };
    if (p.goal) n.goal = M(p.goal);
    if (p.start) n.start = M(p.start);
    pots[id] = n;   // its Honey Pots emoji stays: a pot whose name has no sticker of its own gets it as one
  }
  const years = {};
  for (const [y, f] of Object.entries(seed.years)) {
    const nf = {};
    for (const [k, v] of Object.entries(f)) {
      if (k.startsWith('c:')) { const [c, id, s, ym] = k.split(':'); nf[`${c}:${id}:${S(s)}:${ym}`] = v; }
      else if (k.startsWith('py:')) nf[k] = { ...v, target: M(v.target), ...(v.carry ? { carry: M(v.carry) } : {}) };
      // Money taken out: the sheet's own minus amounts show in their cells; the converter's "Used before…"
      // ones (so a goal's total matches the sheet's Balance) only count in the pot's total.
      else if (k.startsWith('w:')) nf[k] = M(v);
      else if (k.startsWith('d:')) nf[k] = M(v);
    }
    years[y] = nf;
  }
  const totals = Object.fromEntries(Object.entries(seed.totals || {}).map(([k, v]) => { const [s, ym] = k.split(':'); return [`${S(s)}:${ym}`, v]; }));
  return { pots, years, totals };
}

export async function importSheet(ctx) {
  const seed = await seedAvailable();
  if (!seed) return toast('No spreadsheet import found');
  const meName = person(store.me()).name.toLowerCase();
  const guess = meName.startsWith(String(seed.people.b).toLowerCase()) ? 'b' : 'a';
  const nPots = Object.keys(seed.pots).length, years = Object.keys(seed.years).join(', ');
  const el = openDialog(`<h3>Bring in the spreadsheet</h3>
    <p class="muted">The Savings Pots sheet from “${esc(seed.source || 'the spreadsheet')}”: ${nPots} pots across ${esc(years)}, and each month’s savings.</p>
    <div class="field"><span>Which one is you?</span><div class="seg" id="im-who">${['a', 'b'].map(k => `<button type="button" data-who="${k}" aria-pressed="${k === guess}">I’m ${esc(seed.people[k])}</button>`).join('')}</div></div>
    <p class="hint">It adds to what’s here. Bringing it in again only rewrites the same pots and months.</p>
    <div class="btns"><span class="grow"></span><button class="btn ghost" data-cancel>Cancel</button><button class="btn primary" data-go>Bring it in</button></div>`);
  el.onclick = e => {
    const w = e.target.closest('[data-who]');
    if (w) { el.querySelectorAll('#im-who [data-who]').forEach(x => x.setAttribute('aria-pressed', String(x === w))); return; }
    if (e.target.closest('[data-cancel]')) return closeDialog();
    if (!e.target.closest('[data-go]')) return;
    const iAm = el.querySelector('#im-who [aria-pressed="true"]').dataset.who;
    const part = sheetPart(seed, iAm !== store.me());
    let n = 0;
    const put = (doc, fields) => { if (Object.keys(fields).length) { store.setFields(doc, fields); n += Object.keys(fields).length; } };
    put('pots', part.pots);
    for (const [y, f] of Object.entries(part.years)) put('y' + y, f);
    put('totals', part.totals);
    closeDialog();
    toast(`Brought in ${n} things from the spreadsheet`);
    ctx.render();
  };
}
