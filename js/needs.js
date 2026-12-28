// What a road trip asks of the rider: petrol in the tank and air in the tyres. Pure simulation, so the tests run it too.
// Nobody is ever stuck: an empty bike can be pushed, a friend or a passing driver can give a little petrol, and a flat tyre can be ridden slowly.
import { clamp, rng } from './math.js?v=car4';
import { reliefAt } from './course.js?v=car4';
import { PLACES } from './sites.js?v=car4';
import { DT, rpm } from './physics.js?v=car4';
import { PRICE, COVER } from './purse.js?v=car4';
import { MENU, ROOM } from './body.js?v=car4';
import { dark } from './clock.js?v=car4';

const IDLE = 3.5e-4, FILL = 4, PATCH = 5, WAIT = 12; // litres a second at idle and from the pump; seconds to mend a tyre and for a driver to stop
export const HELP = 1.5, GIFT = 1; // litres from a passing driver, and from a friend
/** Chance of a puncture per metre. */
const NAIL = { tar: 1.6e-5, earth: 1.3e-4, grass: 9e-5, sand: 2e-5, mud: 9e-5, bush: 2.6e-4 };
/** The nearest place the bike has stopped at, or null. */
export function placeAt(b, kinds = null) { let best = null, d = 1e9; for (const p of PLACES) { if (kinds && !kinds.includes(p.kind)) continue; const e = Math.hypot(p.x - b.x, p.z - b.z); if (e < (p.kind === 'fuel' ? 9.5 : p.kind === 'view' ? 12 : 8) && e < d) { d = e; best = p; } } return best; }
/** Which tyres the rider should be warned about: 1 front, 2 rear, 3 both. */
export const soft = b => (b.leakF || b.airF < 0.8 ? 1 : 0) | (b.leakR || b.airR < 0.8 ? 2 : 0);
export const flat = b => Math.min(b.airF, b.airR) < 0.45;

const QUICK = { papers: 2.6, drop: 1.2, parcel: 1.2, cover: 2, eat: 3, room: 1.4 }; // seconds; the engine may keep running
export function makeNeeds(dice = 1) {
  /** Pay for what has gone into the tank. */
  const bill = (b, J) => (n.purse && J.kind === 'fuel' ? -n.purse.move(-(b.fuel - J.from) * PRICE.litre, 'Petrol') : 0);
  const luck = rng(dice ^ 0x51ed27), n = {
    /** set by the game: a friend who could be given petrol, or null */ gift: null, /** the wallet; without one everything is free, as in the lesson */ purse: null, police: null, job: null, safe: 450, low: false, held: false, inHole: false, /** set by the ride: minutes on the clock */ time: () => 600,
    /** A meal or a bed, for somebody who has stopped at `at`: { kind, place, meal } or null. */
    service(at) { const w = n.purse, p = w && placeAt(at, ['food', 'guest']); if (!p) return null; if (p.kind === 'food') { const meal = MENU[p.id]; return meal && w.body.wants(meal) ? { kind: 'eat', place: p, meal } : null; } return w.body.sleep < 0.6 || dark(n.time()) > 0.5 ? { kind: 'room', place: p } : null; },
    /** Pay and have it. A meal and a bed are always given: the bill stops at the credit limit. */
    serve(o) { if (o.kind === 'eat') { const cost = n.purse.fine(o.meal.cost, o.meal.name); n.purse.body.eat(o.meal); return { cost, name: o.meal.name }; } return { cost: n.purse.fine(ROOM, 'A night at ' + o.place.name), name: o.place.name }; },
    /** What the action button would do here: { kind, place } or null. */
    offer(b) {
      if (b.crash || Math.abs(b.v) > 0.5 || b.air) return null; const w = n.purse, here = placeAt(b), p = placeAt(b, ['fuel', 'tyre']), law = w && n.police?.offer(b); if (law) return { kind: 'papers', place: null };
      if (w?.parcel && here?.id === w.parcel.to) return { kind: 'drop', place: here };
      if (p?.kind === 'fuel' && b.fuel < b.spec.tank - 0.15 && (!w || w.litres(b.fuel) > 0.05)) return { kind: 'fuel', place: p }; if (p?.kind === 'tyre' && Math.min(b.airF, b.airR) < 0.98) return { kind: 'tyre', place: p };
      if (w && here?.kind === 'cover' && w.cover < COVER * 0.8) return { kind: 'cover', place: here }; const inn = n.service(b); if (inn) return inn; const order = w?.order(here); if (order) return { kind: 'parcel', place: here, order };
      return b.fuel <= 0 ? { kind: 'help', place: null } : null;
    },
    begin(b, o) { const quick = QUICK[o.kind]; if (b.running && !quick) { b.running = false; b.events.push({ type: 'engineOff', why: 'stop', rpm: rpm(b) }); } b.gear = 0; n.job = { ...o, t: 0, from: b.fuel, need: quick || (o.kind === 'fuel' ? Math.min(b.spec.tank - b.fuel, n.purse ? n.purse.litres(b.fuel) : 99) / FILL : o.kind === 'tyre' ? PATCH : WAIT) }; b.events.push({ type: 'job', kind: o.kind }); },
    step(b, inp, env) {
      const say = (type, d) => b.events.push({ type, ...d }), S = b.spec, v = Math.abs(b.v), press = inp.use && !n.held; n.held = Boolean(inp.use);
      if (b.running) b.fuel = Math.max(0, b.fuel - (Math.max(0, b.load) * b.we * S.thirst + IDLE) * DT); if (!n.low && b.fuel < S.reserve) { n.low = true; say('reserve'); } else if (n.low && b.fuel > S.reserve + 0.2) n.low = false;
      // tyres: a nail lets the air out over about half a minute
      n.safe = Math.max(0, n.safe - v * DT); if (env.nails !== false && !n.safe && !b.leakF && !b.leakR && !b.air && !b.crash && v > 2) { const hole = reliefAt(b.s, b.lat) < -0.03 && v > 11, hit = hole && !n.inHole; n.inHole = hole; if (luck() < (NAIL[b.surf] || 0) * v * DT + (hit ? 0.05 : 0)) n.puncture(b, luck() < 0.6 ? 'R' : 'F'); }
      if (b.leakF) b.airF = Math.max(0, b.airF - b.leakF * DT); if (b.leakR) b.airR = Math.max(0, b.airR - b.leakR * DT);
      const J = n.job; if (press) { if (J) { n.job = null; say('jobEnd', { kind: J.kind, done: J.kind === 'fuel', cost: bill(b, J) }); } else { const o = n.offer(b), g = n.gift?.(); if (o && (o.kind !== 'help' || !g)) n.begin(b, o); else if (g) say('give', { id: g.id }); } return; } if (!J) return;
      if (v > 0.6 || b.crash || (J.place && placeAt(b, [J.place.kind]) !== J.place)) { n.job = null; say('jobEnd', { kind: J.kind, done: false, cost: bill(b, J) }); return; } J.t += DT;
      if (J.kind === 'fuel') b.fuel = Math.min(S.tank, b.fuel + FILL * DT); if (J.t < J.need) return; n.job = null; if (J.kind === 'tyre') n.mend(b); if (J.kind === 'help') b.fuel += HELP; const w = n.purse, end = { kind: J.kind, done: true };
      if (J.kind === 'fuel') { if (!w || S.tank - b.fuel < 0.05) b.fuel = S.tank; end.cost = bill(b, J); } if (J.kind === 'tyre' && w) end.cost = -w.move(-PRICE.patch, 'Tyre mended'); if (J.kind === 'cover') end.done = w.insure(); if (J.kind === 'parcel') { w.take(J.order); end.order = J.order; } if (J.kind === 'drop') end.pay = w.deliver(); if (J.kind === 'eat' || J.kind === 'room') Object.assign(end, n.serve(J)); if (J.kind === 'papers') Object.assign(end, n.police.checked(w)); say('jobEnd', end);
    },
    puncture(b, w) { b['leak' + w] = 0.035 + luck() * 0.03; b.events.push({ type: 'puncture', wheel: w }); }, mend(b) { b.airF = b.airR = 1; b.leakF = b.leakR = 0; n.safe = 700; },
    save: b => [b.fuel, b.airF, b.airR, b.leakF, b.leakR].map(x => +x.toFixed(3)), load(b, a) { if (!Array.isArray(a) || a.length !== 5 || !a.every(Number.isFinite)) return; b.fuel = clamp(a[0], 0, b.spec.tank); b.airF = clamp(a[1]); b.airR = clamp(a[2]); b.leakF = clamp(a[3], 0, 0.1); b.leakR = clamp(a[4], 0, 0.1); },
  }; return n;
}
