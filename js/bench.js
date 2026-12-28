// Where people can sit: the two benches at each roadside viewpoint, looking out over the rail.
import { PLACES } from './sites.js?v=car5';
import { place } from './route.js?v=car5';
import * as TR from './terrain.js?v=car5';
let list = null;
/** [{ x, y (the ground under the feet), z, h (the way a sitter looks) }]. Needs the terrain. */
export function benches() {
  if (list) return list; list = []; for (const p of PLACES) if (p.kind === 'view' && !p.built) { const q = place(p.s, p.l, {}), f = Math.sign(p.l), y = TR.height(q.x, q.z) + 0.05; for (const z of [-1.5, 1.5]) for (const e of [-0.42, 0.42]) list.push({ x: q.x - f * 0.64 * Math.cos(q.h) + Math.sin(q.h) * (z + e), z: q.z + f * 0.64 * Math.sin(q.h) + Math.cos(q.h) * (z + e), y, h: q.h - f * Math.PI / 2 }); } return list;
}
/** The nearest free place on a bench within r metres, or null. taken: people already sitting. */
export function benchAt(x, z, r = 1.7, taken = []) { let best = null, d = r; for (const b of benches()) { const e = Math.hypot(b.x - x, b.z - z); if (e < d && !taken.some(t => Math.hypot(t.x - b.x, t.z - b.z) < 0.5)) { d = e; best = b; } } return best; }
