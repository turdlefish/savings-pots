// The two of you (each person's own "profile" document), plus little per-browser choices.

import * as store from './store.js';
import { NS } from './config.js';

export const COLORS = ['#F290B5', '#7FB2EC', '#62C29A', '#AE96E8', '#F4A47C', '#E7B23A', '#E0607E', '#5BA8B5'];
export const SHARED_COLOR = '#F2B33D';

export function person(slot) {
  const f = store.read(store.keyFor(slot, 'profile'), {}).fields || {};
  const fallback = slot === store.me() ? 'Me' : 'Partner';
  return { slot, name: f.name?.v || fallback, color: f.color?.v || COLORS[slot === 'a' ? 0 : 1], here: !!f.name };
}
export const nameOf = slot => person(slot).name;
/** "Adri’s", or "Your" for someone called You (the example pots). */
export const namesOf = slot => { const n = nameOf(slot); return /^you$/i.test(n) ? 'Your' : `${n}’s`; };
/** You first, then your partner. */
export const bothSlots = () => [store.me(), store.partner()];
/** a / b / j (shared) → a name. */
export const ownerName = o => (o === 'j' ? 'Shared' : nameOf(o));
export const ownerColor = o => (o === 'j' ? SHARED_COLOR : person(o).color);
export function saveProfile(fields) { store.setFields('profile', fields); }

// Per-browser choices (which year, whose pots…), never synced.
export function pref(key, fallback) {
  try { const v = localStorage.getItem(NS + ':pref:' + key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
}
export function setPref(key, value) { try { localStorage.setItem(NS + ':pref:' + key, JSON.stringify(value)); } catch (e) {} }

// Light or dark (per browser): 'auto' follows the computer or phone. A new browser starts on Day (index.html keeps
// the look a browser that was already signed in before 1.14 had: like the device).
export const DEFAULT_THEME = 'light';
export function applyTheme() {
  const t = pref('theme', DEFAULT_THEME);
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}
export const isDark = () => (document.documentElement.dataset.theme
  ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
