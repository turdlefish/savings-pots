// The guide: what Savings Pots is, how to use it, and a little about it. Opened from ? at the top, from
// "What is Savings Pots?" on the first screen, and by itself when someone opens the example pots.
// Short sections, each with a sticker; the quick start comes first.

import { APP, VERSION } from './config.js';
import { openDialog, closeDialog, toast, copyText } from './ui.js';
import { sticker } from './stickers.js';

export const WEBSITE = 'https://turdlefish.github.io/savings-pots/';

const SECTIONS = [
  { id: 'start', stk: 'svg:sparkles', title: 'Quick start', steps: true, items: [
    'Pick a tab at the top: <b>you</b>, <b>your partner</b>, or <b>Shared</b> (the pots you save for together).',
    'Type what you put away each month in <b>Savings</b>.',
    '<b>＋ Add a pot</b>, give it an <b>Amount</b> (what it needs), then type how much goes in each month.',
    'Watch <b>Leftover</b>: a ✓ means every dollar saved that month has a pot.',
  ] },
  { id: 'sheet', stk: 'svg:calendar', title: 'Reading the sheet', items: [
    '<b>In pots</b> is what your pots take each month; <b>Leftover</b> is what’s still free (orange when the pots take more than you save).',
    'For each pot: <b>Amount</b> is what it needs, <b>Total</b> is what it has, and <b>±</b> is how far off it is. A sticker means it’s done, with any extra under it in green.',
    'A pot turns <b>green</b>, with a highlighter swipe on its name, once its Total reaches its Amount.',
    'Scrolling, the heading, the Savings / In pots / Leftover rows and the columns on the left stay put.',
    'The see-through boxes show the months each pot is saved in. <b>Before</b> and <b>After</b> are its money in other years.',
    'This month is circled in pen. It goes green with a ✓ when every pot this month is ticked paid in Honey Pots.',
    'A little flag marks the month a pot’s money is needed by: green if it’ll be there, red if it’s short.',
    'Tap a month’s name to highlight it down the sheet in lilac; tap it again to take that off.',
  ] },
  { id: 'type', stk: 'svg:pencil', title: 'Typing', items: [
    'Click a month and type. It saves when you leave the cell.',
    'Enter and the arrow keys move like a spreadsheet; Escape takes back what you typed.',
    'A minus amount is money taken out of the pot that month.',
    'A row copied from Google Sheets pastes in across the months.',
  ] },
  { id: 'pots', stk: 'svg:piggy', title: 'Pots', items: [
    '<b>Each year</b> pots (Health 2026) get a new Amount every year. <b>Ongoing</b> pots (a house deposit) keep one Amount until it’s reached.',
    'Tap a pot’s name to rename it, change its sticker or Amount, say when the money is <b>needed by</b>, or keep it <b>apart</b> (its own account).',
    '<b>⧉ Duplicate</b> makes a copy just below, or puts the pot into another year: with its months, or just its name and Amount. Removing or deleting a pot has Undo straight after.',
    'On <b>Shared</b>, each pot has a row for each of you, in your own colour: your name on washi tape, and your boxes in your colour.',
    '<b>Move a pot</b>: hold its name and drag it up or down (on a phone, hold it a moment first). Undo straight after.',
    '<b>＋ Group</b> puts pots under one name, like an offset account’s sub-accounts: its row adds them up, ▾ folds them away. Pick its pots in the group, pick a group in a pot, or drag a pot in or out (on the line under a group: a little to the right is in, to the left is out).',
  ] },
  { id: 'years', stk: 'svg:star', title: 'Years and views', items: [
    'The years are along the top. <b>＋</b> starts the next one and copies the pots you tick.',
    '<b>2 years</b> shows two side by side; the buttons over the names show both years’ pots, or just one year’s. <b>＋ next year’s pots</b> brings them in so you can save early.',
    '<b>Fortnightly</b> shows every month’s amount as a fortnight’s, just to look at.',
    'On a phone, <b>‹</b> at the top of the names folds them to just the stickers.',
  ] },
  { id: 'look', stk: 'svg:palette', title: 'Make it yours', items: [
    'The circles at the top right: your name and colour, six palettes, grid, dots or plain paper, day or night, the boxes as soft boxes or washi tape, the sticker a pot gets when it’s done (or just a tick), and encouraging stickers.',
    'A pot’s own sticker: tap its name, then <b>Change</b> by the sticker.',
    'The sun or moon at the top switches between day and night.',
  ] },
  { id: 'two', stk: 'svg:heart', title: 'The two of you', items: [
    'You share one space code (the same one as your other apps); your partner joins with it on the first screen.',
    'Changes show on the other’s phone or computer within a few seconds. Each of you only changes your own copy, so you can’t overwrite each other.',
  ] },
];

const section = s => `<section class="gsec" id="g-${s.id}">
  <h4>${sticker(s.stk, { cls: 'gsk', key: 'g' + s.id, max: 8 })}<span>${s.title}</span></h4>
  <${s.steps ? 'ol' : 'ul'}>${s.items.map(t => `<li>${t}</li>`).join('')}</${s.steps ? 'ol' : 'ul'}>
</section>`;

const about = () => `<section class="gsec" id="g-about">
  <h4>${sticker('svg:jar', { cls: 'gsk', key: 'gabout', max: 8 })}<span>About</span></h4>
  <p>${APP} ${VERSION}: your savings pots, month by month, for saving together. It began as a spreadsheet.</p>
  <p>Your pots live in your own space, which only opens with your space code. Nobody else can see them, and the website is kept out of search engines.</p>
  <p class="gsite"><b>${WEBSITE.replace(/^https:\/\//, '').replace(/\/$/, '')}</b> <button type="button" class="linkbtn" data-copysite>📋 Copy link</button></p>
</section>`;

/**
 * The guide. opts.example: opened by the example pots (says what they are, offers your own sheet: onOwn);
 * opts.welcome: from the first screen (offers the example pots: onTry).
 */
export function guideDialog(opts = {}) {
  const lead = opts.example
    ? `<p class="glead">👀 These are <b>example pots</b> for “You” and “Partner”. Have a play: type in the months, tap a pot’s name, switch tabs. Nothing here is saved.</p>`
    : `<p class="glead">Your savings pots for the year, month by month, like a spreadsheet you both share.</p>`;
  const el = openDialog(`<h3 class="dh">How ${APP} works</h3>
    ${lead}
    <nav class="gtoc" aria-label="Sections">${[...SECTIONS, { id: 'about', title: 'About' }].map(s => `<button type="button" data-goto="g-${s.id}">${s.title}</button>`).join('')}</nav>
    ${SECTIONS.map(section).join('')}${about()}
    <div class="btns">
      ${opts.example ? '<button type="button" class="btn ghost" data-own>Start our own sheet</button>' : ''}
      ${opts.welcome ? '<button type="button" class="btn ghost" data-try>👀 Try the example pots</button>' : ''}
      <span class="grow"></span><button type="button" class="btn primary" data-close>${opts.example ? 'Let’s look' : 'Got it'}</button>
    </div>`, { wide: true });
  el.addEventListener('click', async e => {
    const go = e.target.closest('[data-goto]');
    if (go) { el.querySelector('#' + go.dataset.goto)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest('[data-copysite]')) { toast((await copyText(WEBSITE)) ? 'Website link copied' : 'Select the address to copy it'); return; }
    if (e.target.closest('[data-own]')) { closeDialog(); opts.onOwn?.(); return; }
    if (e.target.closest('[data-try]')) { closeDialog(); opts.onTry?.(); return; }
    if (e.target.closest('[data-close]')) closeDialog();
  });
  return el;
}
