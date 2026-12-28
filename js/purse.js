// The wallet: money, licence, insurance, the parcel being carried and the postcards found. Pure rules, no graphics, so the tests run them.
// Nobody can be ruined: petrol for the next few kilometres and a mended tyre are always given on credit, and fines stop at a limit.
import { PLACES, CARDS } from './sites.js?v=car2';
import { roadDistance } from './roads.js?v=car2';
import { DT } from './physics.js?v=car2';
import { clamp, hash } from './math.js?v=car2';
import { makeBody } from './body.js?v=car2';

export const PRICE = { litre: 320, patch: 400, cover: 1500, run: 2500, lapsed: 1500, noise: 500, card: 100, set: 2000, lift: 150 };
export const START = 2500, FLOOR = -3000, CREDIT = 2.5, COVER = 45 * 60, SOON = 5 * 60; // rupees; the lowest a fine can take you; litres filled on credit; seconds of riding a policy lasts; when to warn
export const rs = n => (n < 0 ? '\u2212' : '') + 'Rs\u00a0' + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+$)/g, ',');
const GIVES = ['food', 'guest', 'cover'], WHAT = ['Lunch packets', 'A box of tea', 'Spare parts', 'Clean linen', 'A birthday cake', 'Coconut sweets', 'School books', 'A clay pot'];
export const placeOf = id => PLACES.find(p => p.id === id) || null;

export function makePurse(saved) {
  const num = (v, a, b, d) => (Number.isFinite(v) ? clamp(v, a, b) : d), s = saved && typeof saved === 'object' ? saved : {};
  const w = {
    cash: Math.round(num(s.cash, FLOOR * 2, 1e7, START)), cover: num(s.cover, 0, COVER, 25 * 60), done: num(s.done, 0, 1e6, 0) | 0, cards: new Set((Array.isArray(s.cards) ? s.cards : []).filter(i => Number.isInteger(i) && i >= 0 && i < CARDS.length)), log: (Array.isArray(s.log) ? s.log : []).filter(e => Array.isArray(e) && typeof e[0] === 'string' && Number.isFinite(e[1])).slice(-12).map(e => [e[0].slice(0, 60), e[1]]), parcel: null, changed: false, /** the rider's food, water and sleep */ body: makeBody(s.body),
    get insured() { return w.cover > 0; },
    move(n, why) { n = Math.round(n); if (!n) return 0; w.cash += n; w.log.push([why, n]); if (w.log.length > 12) w.log.shift(); w.changed = true; return n; },
    /** A fine never takes a rider below the floor. Returns what was really paid. */
    fine(n, why) { return -w.move(-Math.min(n, Math.max(0, w.cash - FLOOR)), why); },
    /** How many litres can be paid for, with the first few always on credit. */
    litres: fuel => Math.max(Math.max(0, w.cash) / PRICE.litre, CREDIT - fuel),
    /** The parcel waiting at a place, or null. The same place offers the same parcel until something has been delivered. */
    order(p) {
      if (w.parcel || !p || !GIVES.includes(p.kind)) return null; const i = PLACES.indexOf(p), to = PLACES.filter(q => q !== p && q.kind !== 'view' && roadDistance(p.s, q.s) > 600); if (!to.length) return null; const q = to[Math.floor(hash(i, w.done, 7) * to.length) % to.length], d = roadDistance(p.s, q.s);
      return { from: p.id, to: q.id, what: WHAT[Math.floor(hash(i, w.done, 3) * WHAT.length) % WHAT.length], d: Math.round(d), pay: Math.round((250 + d * 0.36) / 10) * 10, par: Math.round(d / 10 + 25), t: 0, knocks: 0 };
    },
    take(o) { w.parcel = { ...o }; w.changed = true; },
    /** What the parcel is worth now: a tip while it is quick, less when late or dropped. */
    worth(o = w.parcel) { if (!o) return 0; const late = clamp((o.t - o.par) / o.par), k = (o.t <= o.par ? (w.body.worn ? 1 : 1.25) : 1 - 0.35 * late) * Math.max(0.4, 1 - 0.2 * o.knocks); return Math.round(o.pay * k / 10) * 10; },
    deliver() { const o = w.parcel; if (!o) return null; const n = w.worth(o); w.parcel = null; w.done++; w.move(n, 'Delivered to ' + placeOf(o.to).name); return { n, tip: o.t <= o.par && !w.body.worn, knocks: o.knocks, to: placeOf(o.to).name }; },
    drop() { w.parcel = null; w.changed = true; },
    insure() { if (w.cash < PRICE.cover) return false; w.move(-PRICE.cover, 'Insurance renewed'); w.cover = COVER; return true; },
    /** After each step of the ride. ev = its events; new ones are added. */
    step(b, ev) {
      w.body.step(ev, b.bed);
      if (b.running && Math.abs(b.v) > 1 && w.cover > 0) { const was = w.cover; w.cover = Math.max(0, was - DT); if (was > SOON && w.cover <= SOON) ev.push({ type: 'cover', left: SOON }); if (!w.cover) ev.push({ type: 'cover', left: 0 }); }
      const o = w.parcel; if (o) { o.t += DT; if (ev.some(e => e.type === 'crash')) { o.knocks++; ev.push({ type: 'knock', worth: w.worth() }); } }
      if (!b.crash) for (let i = 0; i < CARDS.length; i++) { const c = CARDS[i]; if (w.cards.has(i) || Math.abs(c.x - b.x) > 1.9 || Math.abs(c.z - b.z) > 1.9 || Math.hypot(c.x - b.x, c.z - b.z) > 1.9) continue; w.cards.add(i); w.move(PRICE.card, 'Postcard found'); const all = w.cards.size === CARDS.length; if (all) w.move(PRICE.set, 'All the postcards'); ev.push({ type: 'card', i, n: w.cards.size, all }); }
    },
    save: () => ({ cash: w.cash, cover: Math.round(w.cover), done: w.done, cards: [...w.cards], log: w.log, parcel: w.parcel, body: w.body.save() }),
  };
  const o = s.parcel; if (o && placeOf(o.from) && placeOf(o.to) && placeOf(o.to).kind !== 'view' && [o.d, o.pay, o.par, o.t, o.knocks].every(Number.isFinite)) w.parcel = { from: o.from, to: o.to, what: WHAT.includes(o.what) ? o.what : WHAT[0], d: clamp(o.d, 0, 9000), pay: clamp(o.pay, 0, 3600), par: clamp(o.par, 30, 1200), t: Math.max(0, o.t), knocks: clamp(o.knocks | 0, 0, 9) };
  return w;
}
