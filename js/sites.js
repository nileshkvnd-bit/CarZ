// Where buildings and roadside walls stand. Shared by the model builder and the collision grid, so they always agree.
import { hash } from './math.js?v=car4';
import { place, LENGTH, ROADS, jointNear } from './route.js?v=car4';
import * as TR from './terrain.js?v=car4';
import { DOG_GATES, TUNNELS } from './course.js?v=car4';
// s, lateral offset, wall colour, roof 0 tiles / 1 tin, width along the road, depth, shop?
export const HOUSES = [[616, 13, '#d9c9a4', 0, 9, 7, 0], [642, 14, '#8fb3b0', 1, 10, 6.5, 1], [662, -13.5, '#e7e0cf', 0, 9, 7, 0], [684, 13, '#d8a07a', 0, 11, 7, 1], [706, -13, '#c5cf9a', 1, 9, 6.5, 1], [728, 14, '#ece6d8', 0, 10, 7.5, 0], [752, -14, '#d9b26a', 0, 10, 7, 0], [778, 13, '#a9c0d0', 1, 9, 6.5, 1], [800, -12.5, '#e3d2c0', 0, 8, 6.5, 0], [506, -17, '#e7dcc2', 1, 12, 6, 0], [545, 18, '#cfd8c4', 1, 11, 6, 0]];
export const FACTORY = { s: 462, l: 29, w: 52, d: 15 };
/** Places that do something, or are worth stopping at. l = where the building stands, stop = where a bike pulls up. w along the road, d deep. */
export const PLACES = [
  { id: 'f-town', kind: 'fuel', name: 'Kandewatta Filling Station', s: 3092, l: 19, stop: 10.5, w: 22, d: 16 },
  { id: 'f-beach', kind: 'fuel', name: 'Beach Road Fuel', s: 4176, l: 15, stop: 8.5, w: 14, d: 12 },
  { id: 'f-village', kind: 'fuel', name: 'Village Fuel', s: 571, l: 15, stop: 8.5, w: 14, d: 12 },
  { id: 't-town', kind: 'tyre', name: 'Nimal Tyre House', s: 3150, l: -12.5, stop: -6.5, w: 11, d: 8 },
  { id: 't-beach', kind: 'tyre', name: 'Palm Tyre Works', s: 4560, l: 12.5, stop: 6.5, w: 9, d: 7 },
  { id: 't-village', kind: 'tyre', name: 'Village Tyre Works', s: 827, l: 12.5, stop: 6.5, w: 9, d: 7 },
  { id: 'c-town', kind: 'cover', name: 'Lanka Shield Insurance', s: 3178, l: -12.2, stop: -6.2, w: 9, d: 9 },
  { id: 'e-town', kind: 'food', name: 'Rice and Curry', s: 3216, l: 8.4, stop: 5.4, w: 5, d: 3.2 },
  { id: 'e-town2', kind: 'food', name: 'Kottu Corner', s: 3352, l: -8.4, stop: -5.4, w: 5, d: 3.2 },
  { id: 'e-beach', kind: 'food', name: 'Fish Roti Stall', s: 4392, l: -8.4, stop: -5.4, w: 5, d: 3.2 },
  { id: 'e-track', kind: 'food', name: 'Coconut Stall', s: 5506, l: 8.4, stop: 5.4, w: 5, d: 3.2 },
  { id: 'e-village', kind: 'food', name: 'Village Tea Shop', s: 642, l: 14, stop: 6, w: 10, d: 7, built: true },
  { id: 'g-town', kind: 'guest', name: 'Hillside Guest House', s: 3392, l: 15, stop: 7, w: 15, d: 9 },
  { id: 'g-beach', kind: 'guest', name: 'Seashell Guest House', s: 4508, l: -15, stop: -7, w: 15, d: 9 },
  { id: 'v-tea', kind: 'view', name: 'Tea Valley View', s: 334, l: -8, stop: -5, w: 6, d: 4 },
  { id: 'v-coast', kind: 'view', name: 'Coast View', s: 3812, l: -8, stop: -5, w: 6, d: 4 },
  { id: 'v-light', kind: 'view', name: 'Lighthouse Point', s: 7196, l: 0, stop: 0, w: 8, d: 8, built: true },
  { id: 'v-summit', kind: 'view', name: 'The Summit', s: LENGTH - 14, l: 6, stop: 2, w: 8, d: 8, built: true },
]; for (const p of PLACES) { const q = place(p.s, p.stop, {}); p.x = q.x; p.z = q.z; p.y = q.y; }
/** Police checkpoints: the line across the road. */
export const POSTS = [{ s: 474, name: 'Factory checkpoint' }, { s: 4340, name: 'Beach checkpoint' }, { s: 5440, name: 'Jungle checkpoint' }]; for (const p of POSTS) { const q = place(p.s, 0, {}); p.x = q.x; p.z = q.z; }
/** Postcards left beside the roads, a few of them further off: s and lateral offset. */
export const CARDS = [[88, 4.6], [262, -4.4], [402, 5], [560, -12], [752, 6.5], [905, -4.6], [1062, 4.9], [1190, -4.8], [1330, 5.2], [1512, -4.6], [1655, 5], [3040, -7], [3262, 6.4], [3470, -5], [3640, 5], [3905, -5], [4120, 5.4], [4318, -17], [4470, -24], [4610, 8], [4850, -5], [5080, 6], [5300, -6.5], [7110, 3.4]].map(([s, l]) => { const q = place(s, l, {}); return { s, l, x: q.x, z: q.z, h: q.h }; });
/** Two-storey shop houses along both sides of the town street: s, lateral offset, width, depth, storeys, colours, sign. */
export const SHOPS = (() => { const out = [], held = [...PLACES.filter(p => p.s > 3000 && p.s < 3440).map(p => [p.s, p.w / 2 + 1.5, Math.sign(p.l)]), [3262, 6, 1], [3292, 5, -1]]; let n = 0;
  for (const side of [1, -1]) for (let s = side > 0 ? 3062 : 3066; s < 3424;) { const w = 7.5 + Math.round(hash(n, side + 2, 5) * 7) * 0.5, c = s + w / 2, no = held.find(h => h[2] === side && Math.abs(h[0] - c) < h[1] + w / 2); if (no) { s = no[0] + no[1] + 0.2; continue; } if (hash(n, side + 9) > 0.12) out.push({ s: c, l: side * 12.2, w, d: 9, two: hash(n, 6) > 0.3, col: n % 9, sign: n, n }); n++; s += w + 0.35; } return out; })();
export const CLOCK = { s: 3262, l: 9.5 }, LIGHT = { s: 7206, l: -9 }, BOATS = [[4306, -31, 0.4], [4322, -35, 0.15], [4340, -30, -0.3], [4448, -33, 0.25], [4462, -37, 0.5]];
const a = {}, b = {};
/** Two-metre pieces of stone wall (or posts) wherever the ground falls away beside the road. */
export function roadside() {
  const out = [], run1 = (s, side) => { place(s, side * 4.4, a); place(s, side * 9.5, b); const drop = TR.height(b.x, b.z) - TR.height(a.x, a.z), run = hash(Math.floor(s / 22), side + 3), l = side * 4.62; if (drop < -0.9 && run > 0.38) out.push({ s, l, wall: true }); else if (drop < -0.4 && s % 6 === 0 && (s < 1430 || s > 2500)) out.push({ s, l, wall: false }); };
  const shut = (s, side) => PLACES.some(p => (Math.sign(p.l) === side || !p.l) && Math.abs(p.s - s) < p.w / 2 + 2.5) || jointNear(s) < 9;
  for (let s = 12; s < LENGTH - 6; s += 2) { if (Math.abs(s - TR.BRIDGE_S) < 17 || TUNNELS.some(t => Math.abs(s - t.s) < t.half + 2)) continue; for (const side of [1, -1]) {
    if (DOG_GATES.some(g => g.side === side && Math.abs(g.s - s) < 16) || HOUSES.some(h => Math.sign(h[1]) === side && Math.abs(h[0] - s) < h[4] / 2 + 1) || shut(s, side)) continue; run1(s, side);
  } }
  for (const r of ROADS.slice(1)) for (let s = r.from + 14; s < r.to; s += 2) for (const side of [1, -1]) if (!shut(s, side) && !(s > 3040 && s < 3430) && !(s > 5230 && s < 5600 && s % 44 > 30)) run1(s, side);
  return out;
}
export const wallRuns = () => roadside().filter(w => w.wall);
