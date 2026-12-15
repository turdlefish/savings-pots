// Example pots for someone new to try, from the first screen: a pretend space that lives only in this browser
// and is never sent anywhere (store.startExample). "You" and "Partner", with this year's pots showing each kind
// of thing the sheet does: a pot that's done (green), one that's short, one needed by a month (its flag), one
// saved early for next year, an ongoing pot that runs on into next year, and two shared pots.
// The documents look just like real ones (model.js): pots, y<year> (py: and c: fields), totals, profiles.

import { COLORS } from './people.js';

const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
/** A pot's months from..to of year y, the same amount each month: { 'c:<pot>:<slot>:<YYYY-MM>': { plan } }. */
const cells = (pot, slot, y, from, to, plan) => {
  const out = {};
  for (let m = from; m <= to; m++) out[`c:${pot}:${slot}:${ym(y, m)}`] = { plan };
  return out;
};

/** Every document of the example space, as { '<slot>:<doc>': { field: value } }, for the year Y (this year). */
export function exampleDocs(Y) {
  const pots = {
    'p-a-holiday':   { name: 'Holiday', owner: 'a', type: 'year', order: 1, sticker: 'svg:plane' },
    'p-a-car-rego':  { name: 'Car rego', owner: 'a', type: 'year', order: 2, sticker: 'svg:car' },
    'p-a-christmas': { name: 'Christmas', owner: 'a', type: 'year', order: 3, sticker: 'svg:gift' },
    'p-a-japan':     { name: 'Japan trip', owner: 'a', type: 'year', order: 4, sticker: 'svg:suitcase' },
    'p-a-rainy-day': { name: 'Rainy day fund', owner: 'a', type: 'goal', order: 5, sticker: 'svg:umbrella', goal: { a: 5000 }, start: { a: 2000 }, since: Y },
    'p-b-laptop':    { name: 'New laptop', owner: 'b', type: 'year', order: 6, sticker: 'svg:laptop' },
    'p-b-gym':       { name: 'Gym', owner: 'b', type: 'year', order: 7, sticker: 'svg:dumbbell' },
    'p-b-camera':    { name: 'Camera', owner: 'b', type: 'year', order: 8, sticker: 'svg:camera' },
    'p-j-weekend':   { name: 'Weekend away', owner: 'j', type: 'year', order: 9, sticker: 'svg:palm' },
    'p-j-home':      { name: 'Home deposit', owner: 'j', type: 'goal', order: 10, sticker: 'svg:house', goal: { a: 15000, b: 15000 }, start: { a: 4000, b: 3000 }, since: Y },
  };
  const thisYear = {
    'py:p-a-holiday': { target: { a: 2400 } }, ...cells('p-a-holiday', 'a', Y, 1, 12, 200),                    // done by December
    'py:p-a-car-rego': { target: { a: 850 }, due: [{ id: 'ex-rego', ym: ym(Y, 11), amt: 850 }] },               // needed by November
    ...cells('p-a-car-rego', 'a', Y, 1, 10, 85),
    'py:p-a-christmas': { target: { a: 600 } }, ...cells('p-a-christmas', 'a', Y, 3, 12, 50),                  // $100 short
    ...cells('p-a-rainy-day', 'a', Y, 1, 12, 150),                                                             // ongoing
    'py:p-b-laptop': { target: { b: 1800 } }, ...cells('p-b-laptop', 'b', Y, 1, 12, 150),
    'py:p-b-gym': { target: { b: 720 } }, ...cells('p-b-gym', 'b', Y, 1, 12, 60),
    'py:p-b-camera': { target: { b: 1200 } }, ...cells('p-b-camera', 'b', Y, 5, 12, 100),                      // $400 more to plan
    'py:p-j-weekend': { target: { a: 600, b: 600 } }, ...cells('p-j-weekend', 'a', Y, 1, 12, 50), ...cells('p-j-weekend', 'b', Y, 1, 12, 50),
    ...cells('p-j-home', 'a', Y, 1, 12, 400), ...cells('p-j-home', 'b', Y, 1, 12, 350),
  };
  const nextYear = {
    // Next year's trip, saved for early: a yearly pot keeps all its months in its own year, even last year's.
    'py:p-a-japan': { target: { a: 3000 } }, ...cells('p-a-japan', 'a', Y, 9, 12, 250), ...cells('p-a-japan', 'a', Y + 1, 1, 8, 250),
    ...cells('p-a-rainy-day', 'a', Y + 1, 1, 8, 150),
    ...cells('p-j-home', 'a', Y + 1, 1, 12, 400), ...cells('p-j-home', 'b', Y + 1, 1, 12, 350),
  };
  return {
    'a:profile': { name: 'You', color: COLORS[0] },
    'b:profile': { name: 'Partner', color: COLORS[1] },
    'a:pots': pots,
    [`a:y${Y}`]: thisYear,
    [`a:y${Y + 1}`]: nextYear,
    'a:totals': { [`a:${ym(Y, 1)}`]: 1200, [`b:${ym(Y, 1)}`]: 900 },   // what each of you saves a month
  };
}
