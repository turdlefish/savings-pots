// First visit: join with the space code you use in your other apps (the usual way), carry on with
// Honey Pots' space when this browser already has it, or start a new space.

import * as store from './store.js';
import { canSync } from './config.js';
import { COLORS, saveProfile } from './people.js';
import { esc, toast, copyText } from './ui.js';
import { exampleDocs } from './examples.js';
import { guideDialog } from './guide.js';

/** Honey Pots' sign-in in this same browser (the websites share one address), if there is one. */
function honeyPotsSession() {
  try { const s = JSON.parse(localStorage.getItem('pots:session') || 'null'); return s && s.space && (s.slot === 'a' || s.slot === 'b') ? s : null; } catch (e) { return null; }
}

export function runOnboarding(done) {
  const el = document.getElementById('ob');
  el.hidden = false;
  let peek = null, code = '', slot = null;
  const hp = canSync() ? honeyPotsSession() : null;

  const screens = {
    welcome: () => `<div class="obcard">
      <div class="obicon" aria-hidden="true">${ICON}</div>
      <h1>Savings Pots</h1>
      <p class="muted">Your savings pots for the year, month by month, like a spreadsheet you both share.</p>
      ${canSync() ? `${hp ? '<button class="btn primary block" data-ob="hp">Use the same space as Honey Pots</button><div class="or">or</div>' : ''}
        <form id="ob-join"><input class="inp" id="ob-code" placeholder="Space code, e.g. sunny-otter-misty-fern-482913" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="btn ${hp ? 'ghost' : 'primary'}">Find</button></form>
        <p class="err" id="ob-err" hidden></p>
        <button class="btn ghost block" data-ob="new">Start a new space instead</button>`
      : `<p class="note">This page isn’t connected to the database yet, so for now it keeps everything in this browser.</p>
        <button class="btn primary block" data-ob="new">Start</button>`}
      <div class="obtry">
        <button class="btn ghost block" data-ob="example">👀 Try it with example pots</button>
        <button class="linkbtn" data-ob="guide">What is Savings Pots?</button>
      </div></div>`,
    who: () => {
      const opt = s => {
        const p = peek[s] || peek.other[s];
        if (!p) return `<button class="btn ghost block" data-ob-slot="${s}" data-new="1">I’m new here (person ${s.toUpperCase()})</button>`;
        return `<button class="btn block" data-ob-slot="${s}" ${peek[s] ? 'data-existing="1"' : ''}>I’m ${esc(p.name)}</button>`;
      };
      return `<div class="obcard"><h1>Who are you?</h1><p class="muted">Space <b>${esc(code)}</b></p>${opt('a')}${opt('b')}<p class="err" id="ob-err" hidden></p><button class="btn ghost" data-ob="welcome">Back</button></div>`;
    },
    name: () => `<div class="obcard"><h1>What should we call you?</h1>
      <form id="ob-name"><input class="inp" id="ob-nick" placeholder="Your name" autocomplete="given-name"><button class="btn primary">Continue</button></form>
      <button class="btn ghost" data-ob="welcome">Back</button></div>`,
    created: () => `<div class="obcard"><h1>Your space is ready</h1>
      <p class="muted">${canSync() ? 'Send this code to your partner. They put it in on the first screen.' : 'This is your space’s code.'}</p>
      <div class="code">${esc(store.getSession().space)}</div>
      <div class="btns">${canSync() ? '<button class="btn ghost" data-ob="copy">Copy code</button>' : ''}<button class="btn primary" data-ob="enter">Start</button></div></div>`,
  };
  const show = name => { el.innerHTML = screens[name](); const f = el.querySelector('input'); if (f && matchMedia('(pointer: fine)').matches) f.focus(); };
  const err = text => { const e = el.querySelector('#ob-err'); if (e) { e.hidden = false; e.textContent = text; } };
  const finish = (opts = {}) => { el.hidden = true; el.innerHTML = ''; done(opts); };
  /** The example pots: a pretend space only in this browser, with the guide open on top. */
  const tryExamples = () => { store.startExample(exampleDocs(new Date().getFullYear())); finish({ example: true }); };

  /** Into a space as one of you: your profile here comes from your other apps' when you're new here. */
  async function enter(space, s, btn) {
    if (btn) btn.disabled = true;
    try { peek = peek || await store.peekSpace(space); } catch (e) { if (btn) btn.disabled = false; return err('Couldn’t reach the server. Check your connection and try again.'); }
    if (!peek[s] && !peek.other[s]) { code = space; slot = s; return show('name'); }
    store.setSession({ space, slot: s, joined: Date.now() });
    if (!peek[s]) {
      const p = peek.other[s];
      saveProfile({ name: p.name, color: p.color || COLORS[s === 'a' ? 0 : 1] });
      toast(`Welcome, ${p.name}`);
    }
    await store.pull({ full: true });
    finish();
  }

  el.addEventListener('click', async e => {
    const go = e.target.closest('[data-ob]')?.dataset.ob;
    if (go === 'new') { slot = 'a'; code = ''; return show('name'); }
    if (go === 'example') return tryExamples();
    if (go === 'guide') { guideDialog({ welcome: true, onTry: tryExamples }); return; }
    if (go === 'copy') { toast((await copyText(store.getSession().space)) ? 'Code copied' : 'Select the code to copy it'); return; }
    if (go === 'enter') return finish();
    if (go === 'hp') return enter(hp.space, hp.slot, e.target.closest('button'));
    if (go) return show(go);

    const b = e.target.closest('[data-ob-slot]');
    if (!b) return;
    slot = b.dataset.obSlot;
    if (b.dataset.new) return show('name');
    return enter(code, slot, b);
  });

  el.addEventListener('submit', async e => {
    e.preventDefault();
    if (e.target.id === 'ob-join') {
      code = store.normalizeCode(el.querySelector('#ob-code').value);
      if (!code) return;
      const btn = e.target.querySelector('button');
      btn.disabled = true; btn.textContent = 'Looking…';
      try {
        peek = await store.peekSpace(code);
        if (!peek.a && !peek.b && !peek.other.a && !peek.other.b) err('We couldn’t find a space with that code. Check the spelling?');
        else return show('who');
      } catch (ex) { err('Couldn’t reach the server. Check your connection and try again.'); }
      btn.disabled = false; btn.textContent = 'Find';
    }
    if (e.target.id === 'ob-name') {
      const name = el.querySelector('#ob-nick').value.trim();
      if (!name) return;
      if (!code) {
        store.setSession({ space: store.makeSpaceCode(), slot: 'a', joined: Date.now() });
        saveProfile({ name, color: COLORS[0] });
        return show('created');
      }
      store.setSession({ space: code, slot, joined: Date.now() });
      saveProfile({ name, color: COLORS[slot === 'a' ? 0 : 1] });
      await store.pull({ full: true });
      finish();
    }
  });

  show('welcome');
}

export const ICON = '<svg viewBox="0 0 64 64"><rect x="19" y="9" width="26" height="8" rx="3" fill="#F7A9C4"/><path d="M20 17h24l3.2 4.4c1.2 1.6 1.8 3.5 1.8 5.5V45a9 9 0 0 1-9 9H24a9 9 0 0 1-9-9V26.9c0-2 .6-3.9 1.8-5.5z" fill="var(--surface)" stroke="#E7C98A" stroke-width="2.4"/><path d="M16 33c5 3 9-2 16 0s11 3 16 0v12a9 9 0 0 1-9 9H24a9 9 0 0 1-9-9z" fill="#FFC23D"/><path d="M22 38h20M22 44h20M28 34v16M36 34v16" stroke="#fff" stroke-width="1.6" opacity=".85"/></svg>';
