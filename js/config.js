// Where Savings Pots keeps its shared data.
//
// The same Supabase project and key/value table as Human Being, Human Doing,
// Property Inspect and Honey Pots. Every row here is "sheet:<space code>:…",
// so it never mixes with Honey Pots' "pots:" rows, even though the documents
// inside look the same (pots, y<year>, totals). Pointing NS at "pots" one day
// would make this page show Honey Pots' own pots.

const isLocalHost = ['localhost', '[::1]'].includes(location.hostname) || /^127\./.test(location.hostname);

// `?mock` (local dev only) points sync at dev-server.js's pretend table instead
// of the real database; `?mock=0` switches back.
try {
  const q = new URLSearchParams(location.search);
  if (q.get('mock') === '0') localStorage.removeItem('sheet:mock');
  else if (q.has('mock')) localStorage.setItem('sheet:mock', '1');
} catch (e) { /* storage blocked: stay on the real database */ }

let mockFlag = false;
try { mockFlag = localStorage.getItem('sheet:mock') === '1'; } catch (e) {}

export const APP = 'Savings Pots';
export const VERSION = '1.6.1';
// The row prefix in the shared table (and in this browser's storage).
export const NS = 'sheet';

export const CONFIG = {
  supabaseUrl: 'https://njywijcqspkwebfqesjx.supabase.co',
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5qeXdpamNxc3Brd2ViZnFlc2p4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyNTAwODcsImV4cCI6MjA4OTgyNjA4N30.2dAP4tXOr1ukQy8Q3_GkMjKhOfnwSCMnTjp9ofd79ls',
  table: 'tb_store',
  mock: isLocalHost && mockFlag,
  // The database's space lock covers "sheet:" rows since 2026-12-11 (Timeblock_app/supabase-space-lock.sql):
  // only a request with your space code in its x-space header can read or write them. With live: false
  // everything would stay on this device (or in the dev server's pretend table with ?mock).
  live: true,
  isLocalHost,
  pollMs: 30000,             // check for your partner's changes while the page is on screen
  fullCheckMs: 10 * 60000,   // every row's stamp, in case a wrong clock hid a change
};

export const apiBase = () => (CONFIG.mock ? location.origin : CONFIG.supabaseUrl);
export const canSync = () => CONFIG.mock || CONFIG.live;
