// The look (per browser, never synced): six palettes, each a Day and a Night that belong together; the paper
// (grid, dots or plain); and Day / Night / the same as this device (people.js). The palettes were made in the
// theme mockup (Savings_Pots/mockups/theme-mockup.html) and sent back on 2026-12-15
// (mockups/your-palettes-2026-12-15.json).
//
// Each palette is a few colours; everything else the stylesheet uses is mixed from them here.
//   bg: the paper · paper2: the top strip and headings · surface: pop-ups · gridc / grid: the grid's colour and strength
//   ink / muted: writing · accent: this month's circle · focus · done: green for done · under / over: short / past it
//   fill: the soft boxes (%) · wmix: the washi tape (%) · sv / inp / left: how much of each person's colour their
//   Savings, In pots and Leftover rows get (%) · zebra: every other pot's shading (%) · c: the nine box colours (never green)

import { pref, applyTheme, isDark } from './people.js';

export const PALETTES = [
  { id: 'honey', name: 'Honey',
    day:   { bg: '#F4F0E7', paper2: '#F7E4BA', surface: '#F9F2DD', gridc: '#C86F29', grid: 0.09, ink: '#3C201C', muted: '#87503C', accent: '#E0654F', focus: '#7B61D1', done: '#90D090', under: '#B46A10', over: '#D9533D', fill: 25, wmix: 60, sv: 25, inp: 12, left: 12, zebra: 5,
             c: ['#F7B582', '#F0CF64', '#8FC5EA', '#B8A6E6', '#F2A5C2', '#F59E8C', '#A2B3F0', '#D9C29C', '#DDA6DC'] },
    night: { bg: '#140E0B', paper2: '#271C16', surface: '#1A130F', gridc: '#E3D2C0', grid: 0.06, ink: '#EDE6E0', muted: '#B39781', accent: '#FF9F8C', focus: '#CDBDF8', done: '#44970C', under: '#F8C57C', over: '#FF9F8C', fill: 10, wmix: 25, sv: 15, inp: 7, left: 7, zebra: 8,
             c: ['#FFC39C', '#FFE18F', '#A3D6F7', '#CDBDF8', '#FFB8D2', '#FFADA0', '#B9C6FA', '#EAD7B5', '#ECBDEC'] } },
  { id: 'sakura', name: 'Sakura',
    day:   { bg: '#FFF8F7', paper2: '#FCEBEC', surface: '#FFFFFF', gridc: '#D88A9C', grid: 0.13, ink: '#4B3236', muted: '#7F5D63', accent: '#E0507A', focus: '#C24F86', done: '#86D0A2', under: '#B5651D', over: '#D64A5A', fill: 25, wmix: 60, sv: 25, inp: 12, left: 12, zebra: 5,
             c: ['#F7A6BC', '#FFD08F', '#A9D3F2', '#C9B3F1', '#F6B3D6', '#FFB9A3', '#B7C1F6', '#E8C9AE', '#E3AEE6'] },
    night: { bg: '#181116', paper2: '#31212D', surface: '#271C25', gridc: '#FFC2D6', grid: 0.06, ink: '#FCEEF2', muted: '#DEBBC7', accent: '#FF8EAE', focus: '#FFB8CF', done: '#2BA650', under: '#FFCC8C', over: '#FF98A8', fill: 10, wmix: 25, sv: 15, inp: 7, left: 7, zebra: 7,
             c: ['#FFB8CA', '#FFDCA0', '#B5DCF7', '#D8C4FA', '#FFC2E2', '#FFC2B0', '#C6CEFB', '#F2D8BF', '#EEC0F0'] } },
  { id: 'matcha', name: 'Matcha',
    day:   { bg: '#FBF8EA', paper2: '#EAF4C8', surface: '#FFF9E0', gridc: '#B2BF93', grid: 0.23, ink: '#4D5733', muted: '#A7B96F', accent: '#C8574F', focus: '#5E8A45', done: '#ADE2A2', under: '#A86A14', over: '#C9483F', fill: 25, wmix: 60, sv: 25, inp: 12, left: 12, zebra: 5,
             c: ['#F3B4A6', '#F2D372', '#A6CDE8', '#C3B4E8', '#F2B2C8', '#F6C09A', '#AFC0EE', '#D8C6A0', '#E0B3D9'] },
    night: { bg: '#0E110D', paper2: '#1D2117', surface: '#161A14', gridc: '#DFDCD7', grid: 0.06, ink: '#E5E3D7', muted: '#C1C08A', accent: '#FF9E8C', focus: '#C4E3A8', done: '#298E4D', under: '#F5C77E', over: '#FF9C92', fill: 10, wmix: 25, sv: 15, inp: 7, left: 7, zebra: 8,
             c: ['#FFC2B4', '#FFE08F', '#B3DAF4', '#D2C5F6', '#FFC1D6', '#FFCBA8', '#BFCDF8', '#E9D9B5', '#EEC4E8'] } },
  { id: 'sora', name: 'Sora',
    day:   { bg: '#F5F9FE', paper2: '#E7F0FA', surface: '#FFFFFF', gridc: '#6E93C4', grid: 0.12, ink: '#2D3A4B', muted: '#5A6A81', accent: '#EF6F7B', focus: '#4D7DD0', done: '#7FCFA0', under: '#B26C1C', over: '#D54F55', fill: 25, wmix: 60, sv: 25, inp: 12, left: 12, zebra: 5,
             c: ['#FFB59E', '#FFDD86', '#9DD1F4', '#B8ADF1', '#F7ADCB', '#FFC4A0', '#A8BEF6', '#DFD0AE', '#CDB4EE'] },
    night: { bg: '#121721', paper2: '#1B2231', surface: '#181F2F', gridc: '#AAC8FF', grid: 0.06, ink: '#EEF3FB', muted: '#B8C5DE', accent: '#FF9AA2', focus: '#A9C8FF', done: '#008539', under: '#F7C67E', over: '#FF9AA2', fill: 10, wmix: 25, sv: 15, inp: 7, left: 7, zebra: 7,
             c: ['#FFC2AE', '#FFE39A', '#ADDAF8', '#C9C0F7', '#FFBDD7', '#FFD0B2', '#B8CBFA', '#E9DCBE', '#DCC6F3'] } },
  { id: 'lavender', name: 'Lavender',
    day:   { bg: '#FAF7FD', paper2: '#F0E9F8', surface: '#FFFFFF', gridc: '#957CC6', grid: 0.1, ink: '#3A3247', muted: '#695E7C', accent: '#DF5F7F', focus: '#8B68D6', done: '#80CE9F', under: '#AE6918', over: '#D3515B', fill: 25, wmix: 60, sv: 25, inp: 12, left: 12, zebra: 5,
             c: ['#F7B2C6', '#FFE09A', '#A7D3F1', '#C7B5F1', '#F3B5DB', '#FFBEA6', '#B2BCF4', '#E2CEB5', '#D8B2EB'] },
    night: { bg: '#141118', paper2: '#272131', surface: '#1C1929', gridc: '#D0B8CA', grid: 0.06, ink: '#E8E1E8', muted: '#C0AFD7', accent: '#FF9CB3', focus: '#D5C2FF', done: '#00991F', under: '#F7C67E', over: '#FF9CB3', fill: 10, wmix: 25, sv: 15, inp: 7, left: 7, zebra: 8,
             c: ['#FFBFD1', '#FFE6A6', '#B4DBF6', '#D6C7F8', '#FBC3E4', '#FFCBB6', '#C1C9F9', '#ECDDC7', '#E5C3F2'] } },
  { id: 'mocha', name: 'Mocha',
    day:   { bg: '#FBF6EE', paper2: '#F2E7D8', surface: '#FFFDF8', gridc: '#A07A55', grid: 0.1, ink: '#45352A', muted: '#775F4C', accent: '#D2603F', focus: '#9C6B45', done: '#86C994', under: '#A9620F', over: '#C94C38', fill: 25, wmix: 60, sv: 25, inp: 12, left: 12, zebra: 5,
             c: ['#F8B48A', '#EFCB6E', '#97C4E3', '#C0AEE3', '#F0A9BE', '#F4A592', '#AAB6EA', '#DCC09A', '#D9A9CF'] },
    night: { bg: '#120F0D', paper2: '#2C231C', surface: '#211C17', gridc: '#FFD9B0', grid: 0.06, ink: '#FAF0E4', muted: '#D8C3AC', accent: '#FFA287', focus: '#F0C899', done: '#16883A', under: '#F8C67C', over: '#FFA08C', fill: 10, wmix: 26, sv: 15, inp: 7, left: 7, zebra: 7,
             c: ['#FFC6A0', '#FFE095', '#AFD5F2', '#D2C3F2', '#FFBFD0', '#FFBBA8', '#BEC9F6', '#ECD5B5', '#EBC1E2'] } },
];
export const DEFAULT_PALETTE = 'sakura';   // a new browser's (one signed in before 1.14 keeps Matcha: index.html)
export const PAPERS = [['grid', 'Grid'], ['dots', 'Dots'], ['plain', 'Plain']];

export const currentPalette = () => PALETTES.find(p => p.id === pref('palette', DEFAULT_PALETTE)) || PALETTES.find(p => p.id === DEFAULT_PALETTE);
export const currentPaper = () => { const k = pref('paper', 'grid'); return PAPERS.some(([id]) => id === k) ? k : 'grid'; };

// ── Colour sums ──
const hex = h => { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const toHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v * t + B[i] * (1 - t))); };   // t = how much of a
const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r}, ${g}, ${b}, ${+a.toFixed(3)})`; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Every colour the stylesheet uses, from one palette's Day or Night. */
export function varsOf(p, dark, paper = 'grid') {
  const v = {
    '--bg': p.bg, '--paper2': p.paper2, '--surface': p.surface,
    '--grid': paper === 'grid' ? rgba(p.gridc, p.grid) : 'transparent',
    '--grid2': rgba(p.gridc, clamp(p.grid * 2, 0.16, 0.5)),
    '--ink': p.ink, '--muted': p.muted, '--faint': mix(p.ink, p.bg, 0.45),
    '--onpastel': dark ? mix(p.bg, '#000000', 0.8) : p.ink,
    '--line': mix(p.ink, p.bg, 0.12), '--line2': mix(p.ink, p.bg, 0.2), '--chip': mix(p.ink, p.paper2, dark ? 0.08 : 0.06),
    '--zebra': rgba(p.ink, p.zebra / 100), '--hover': rgba(p.ink, dark ? 0.08 : 0.09),
    '--focus': p.focus, '--circle': p.accent, '--nowtint': dark ? 'rgba(255, 255, 255, .035)' : rgba(p.accent, 0.06),
    '--ok': dark ? p.done : mix(p.done, p.ink, 0.45), '--ok-bg': mix(p.done, p.surface, dark ? 0.3 : 0.35),
    '--under': p.under, '--under-bg': mix(p.under, p.surface, 0.2), '--over': p.over, '--over-bg': mix(p.over, p.surface, 0.18),
    '--done': p.done, '--fill': p.fill + '%', '--wmix': p.wmix + '%',
    '--tint-sv': p.sv + '%', '--tint-pr': p.inp + '%', '--tint-left': p.left + '%',
  };
  p.c.forEach((c, i) => { v['--c' + i] = c; });
  return v;
}

/** Day or Night (people.js), then this palette and paper onto the page. */
export function applyLook() {
  applyTheme();
  const root = document.documentElement, dark = isDark(), paper = currentPaper();
  const p = currentPalette()[dark ? 'night' : 'day'];
  root.classList.toggle('paper-dots', paper === 'dots');
  for (const [k, v] of Object.entries(varsOf(p, dark, paper))) root.style.setProperty(k, v);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', p.paper2));
}

/** A palette's little card for Settings: its paper, top strip, grid, three box colours, this month's circle. */
export function paletteCard(p, on) {
  const m = p[isDark() ? 'night' : 'day'];
  const style = `--pbg:${m.bg};--pst:${m.paper2};--pgr:${rgba(m.gridc, Math.max(m.grid, 0.12))};--b1:${m.c[0]};--b2:${m.c[2]};--b3:${m.c[4]};--pac:${m.accent};--pink:${m.ink}`;
  return `<button type="button" class="pal" data-pal="${p.id}" aria-pressed="${on}" style="${style}">
    <span class="pal-prev" aria-hidden="true"><i></i><i></i><i></i><b></b><em>Aa</em></span><span class="pal-name">${p.name}</span></button>`;
}
