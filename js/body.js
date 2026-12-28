// The rider's own needs: food, water and sleep, each 1 when full. They change the pay and the walk, never how the bike handles, and nobody comes to harm.
import { clamp } from './math.js?v=car1';
import { DT } from './physics.js?v=car1';
import { RATE } from './clock.js?v=car1';
const USE = { food: 1 / 1200, water: 1 / 900, sleep: 1 / 1080 }, SLOW = 0.4; // of a full store, for each minute on the game's clock; the share used while asleep
export const LOW = 0.25, WORN = 0.03, ROOM = 800;
/** What each food stall serves. */
export const MENU = {
  'e-town': { name: 'Rice and curry', cost: 350, food: 0.8, water: 0.4 }, 'e-town2': { name: 'Kottu and a cold drink', cost: 400, food: 0.75, water: 0.5 }, 'e-beach': { name: 'Fish roti and tea', cost: 250, food: 0.55, water: 0.4 },
  'e-track': { name: 'King coconut', cost: 120, food: 0.15, water: 0.9 }, 'e-village': { name: 'Tea and buns', cost: 180, food: 0.45, water: 0.6 } };
export function makeBody(saved) {
  const num = (i, d) => (Array.isArray(saved) && Number.isFinite(saved[i]) ? clamp(saved[i]) : d), B = {
    food: num(0, 0.85), water: num(1, 0.85), sleep: num(2, 1),
    /** Something has run out: no tips, and a slower walk. */ get worn() { return Math.min(B.food, B.water, B.sleep) <= WORN; },
    /** Worth buying here? Only when most of it would do some good. */
    wants: m => B.food < 1 - m.food * 0.6 || B.water < 1 - m.water * 0.6,
    eat(m) { B.food = clamp(B.food + m.food); B.water = clamp(B.water + m.water); },
    /** One step awake, or lying down: bed 1 in a room, 2 outdoors. */
    step(ev, bed = 0) { for (const k in USE) { const was = B[k]; if (k === 'sleep' && bed) { const top = bed === 1 ? 1 : 0.65; if (was < top) B.sleep = Math.min(top, was + DT / 60); continue; } B[k] = Math.max(0, was - USE[k] * RATE * DT); for (const [at, bad] of [[LOW, false], [WORN, true]]) if (was > at && B[k] <= at) ev.push({ type: 'body', what: k, bad }); } },
    /** The night, or a few hours, passed over. Breakfast comes with a room. */
    pass(min, bed) { B.food = Math.max(0.12, B.food - USE.food * min * SLOW); B.water = Math.max(0.12, B.water - USE.water * min * SLOW); if (bed) B.sleep = Math.max(B.sleep, bed === 1 ? 1 : 0.65); else B.sleep = Math.max(0, B.sleep - USE.sleep * min); if (bed === 1) { B.food = Math.max(B.food, 0.7); B.water = Math.max(B.water, 0.8); } },
    save: () => [B.food, B.water, B.sleep].map(x => +x.toFixed(3)),
  }; return B;
}
