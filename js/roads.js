// How far it is along the roads. Used by the map, the wallet and the tests.
import { ROADS, JOIN_S, T_VILLAGE, T_LIGHT, roadOf } from './route.js?v=car1';
/** Metres along the roads between two places, taking the shorter way round. */
const NODES = { start: [[0, JOIN_S], [1, 3000]], village: [[0, T_VILLAGE], [1, ROADS[1].end]], light: [[1, T_LIGHT], [2, ROADS[2].s0]] };
export function roadDistance(a, b) {
  const ra = roadOf(a).i, rb = roadOf(b).i, D = {}; let best = ra === rb ? Math.abs(a - b) : 1e9; for (const n in NODES) { const e = NODES[n].find(q => q[0] === ra); D[n] = e ? Math.abs(e[1] - a) : 1e9; }
  for (let i = 0; i < 3; i++) for (const n in NODES) for (const m in NODES) for (const p of NODES[n]) for (const q of NODES[m]) if (p[0] === q[0]) D[m] = Math.min(D[m], D[n] + Math.abs(p[1] - q[1]));
  for (const n in NODES) for (const p of NODES[n]) if (p[0] === rb) best = Math.min(best, D[n] + Math.abs(p[1] - b)); return best;
}
