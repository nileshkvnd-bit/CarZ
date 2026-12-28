// The one place the simulation asks about the world: what is under a wheel, and what is solid.
// It takes plain x, z positions, so the road layout behind it can change without touching the physics.
import { clamp, lerp, smooth, noise } from './math.js?v=car5';
import { at, place, project, LENGTH, ROAD_HALF, tarAt, mouth } from './route.js?v=car5';
import * as TR from './terrain.js?v=car5';
import { moundAt, reliefAt, onMud, DOG_GATES, TUNNELS } from './course.js?v=car5';
import { HOUSES, FACTORY, wallRuns, PLACES, POSTS, SHOPS, CLOCK, LIGHT, BOATS } from './sites.js?v=car5';

let tea = null; /** The planted fields are laid out with the ground mesh; it hands the lookup over here. */
export const setTea = fn => { tea = fn; };
const amp = { tar: 0.005, earth: 0.02, grass: 0.036, sand: 0.028, mud: 0.022, bush: 0.05 };
/** The land mesh has a crease every 2.5 m; a tyre rolls over them rounded off. */
const soft = (x, z) => (TR.height(x + 0.55, z) + TR.height(x - 0.55, z) + TR.height(x, z + 0.55) + TR.height(x, z - 0.55)) / 4;
/** Fills o with { y, s, lat, d, surf, water }. */
export function ground(x, z, o) {
  const q = project(x, z);
  const s = q.s, lat = q.lat, a = Math.abs(lat), end = (s > LENGTH + 48 && s < 2500) || s > 7207; o.s = s; o.lat = lat; o.d = q.d; o.water = 0;
  const bridge = Math.abs(s - TR.BRIDGE_S) < TR.BRIDGE_LEN / 2 + 1; let y, fx, fz;
  if (!end && q.d < 7 && (bridge ? a < 3.8 : a < 6.9)) {
    const road = TR.roadY(s, lat) + moundAt(s, lat) + reliefAt(s, lat); y = road; if (!bridge && a > 4.2) { const h = lerp(TR.height(x, z), soft(x, z), smooth(4.4, 6.6, a)), e = Math.max(h + 0.02, road - 0.12); y = a < 5.2 ? lerp(road, e, a - 4.2) : lerp(e, h, (a - 5.2) / 1.7); }
    o.surf = a > ROAD_HALF + 0.05 && !mouth(s, lat) ? 'grass' : onMud(s, lat) ? 'mud' : tarAt(s) > 0.55 && moundAt(s, lat) < 0.03 ? 'tar' : 'earth'; fx = s; fz = lat;
  } else {
    y = soft(x, z); o.surf = TR.sandAt(x, z) > 0.5 ? 'sand' : tea && tea(x, z) > 0.52 ? 'bush' : 'grass'; fx = x; fz = z; if (y < TR.SEA && TR.coastX(z) - x < 30) o.water = TR.SEA - y;
    if (Math.abs(z - TR.stream.z(x)) < 9 && Math.abs(z - TR.fall.z) < 80) o.water = Math.max(0, TR.stream.y(x) - y);
  }
  const k = amp[o.surf]; o.y = y + (noise(fx * 1.3, fz * 1.6, 0, 12) - 0.5) * k + (noise(fx * 3.1, fz * 3, 0, 13) - 0.5) * k * 0.4; return o;
}

// ---- solid things, in a grid of 8 m cells. Circles: { x, z, r }. Boxes: { x, z, h, w (across), l (along) }, half sizes.
const CELL = 8, grid = new Map(), key = (i, j) => i * 4099 + j;
export function addSolid(o) { const R = o.r ?? Math.hypot(o.w, o.l); for (let i = Math.floor((o.x - R) / CELL); i <= Math.floor((o.x + R) / CELL); i++) for (let j = Math.floor((o.z - R) / CELL); j <= Math.floor((o.z + R) / CELL); j++) { const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(o); } }
/** Depth of a circle (x, z, r) inside a solid; writes the way out to n. 0 = not touching. */
export function touch(o, x, z, r, n) {
  if (o.r !== undefined) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), e = o.r + r - d; if (e <= 0) return 0; n.x = d > 1e-6 ? dx / d : 1; n.z = d > 1e-6 ? dz / d : 0; return e; }
  const c = Math.cos(o.h), s = Math.sin(o.h), dx = x - o.x, dz = z - o.z, u = dx * c - dz * s, v = dx * s + dz * c, cu = clamp(u, -o.w, o.w), cv = clamp(v, -o.l, o.l); let nu = u - cu, nv = v - cv, d = Math.hypot(nu, nv), e;
  if (d > 1e-6) { e = r - d; if (e <= 0) return 0; nu /= d; nv /= d; } else if (o.w - Math.abs(u) < o.l - Math.abs(v)) { nu = Math.sign(u) || 1; nv = 0; e = o.w - Math.abs(u) + r; } else { nv = Math.sign(v) || 1; nu = 0; e = o.l - Math.abs(v) + r; }
  n.x = nu * c + nv * s; n.z = -nu * s + nv * c; return e;
}
const best = { x: 0, z: 0 }, tmp = { x: 0, z: 0 };
/** Deepest contact with anything fixed near (x, z). Returns { e, n, o } or null. */
export function hit(x, z, r) {
  const a = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return null; let e = 0, w = null; for (const o of a) { const d = touch(o, x, z, r, tmp); if (d > e) { e = d; w = o; best.x = tmp.x; best.z = tmp.z; } } return w && { e, n: best, o: w };
}
/** True where a bike can be stood up safely. */
export function clear(x, z, r = 0.9) { return !hit(x, z, r); }
export const EDGE = { x0: TR.X0 + 12, x1: TR.X0 + (TR.NX - 1) * TR.STEP - 12, z0: TR.Z0 + 12, z1: TR.Z0 + (TR.NZ - 1) * TR.STEP - 12 };

let done = false; /** Call once, after the terrain heights exist. */
export function buildSolids() {
  if (done) return; done = true;
  const p = {}, box = (s, l, w, len, kind, turn = 0) => { place(s, l, p); addSolid({ x: p.x, z: p.z, h: p.h + turn, w, l: len, kind }); };
  for (const [s, l, , , w, d] of HOUSES) box(s, l + Math.sign(l) * -0.85, d / 2 + 1, w / 2 + 0.15, 'house');
  box(FACTORY.s, FACTORY.l, FACTORY.d / 2 + 0.5, FACTORY.w / 2 + 0.5, 'house'); box(733, -13, 3.2, 3.2, 'house'); for (const e of [-2.4, 2.4]) for (const f of [-2.4, 2.4]) { place(LENGTH - 6, 9.5, p); addSolid({ x: p.x + Math.cos(p.h) * e + Math.sin(p.h) * f, z: p.z - Math.sin(p.h) * e + Math.cos(p.h) * f, r: 0.16, kind: 'post' }); }
  for (const g of DOG_GATES) for (const o of [-1.7, 1.7]) box(g.s + o, g.side * 5.4, 0.25, 0.25, 'post');
  for (const x of [1, -1]) box(TR.BRIDGE_S, x * 3.55, 0.3, TR.BRIDGE_LEN / 2 + 0.4, 'wall');
  for (const t of TUNNELS) for (let o = -t.half; o < t.half; o += 3) for (const x of [1, -1]) box(t.s + o + 1.5, x * (t.wide + 0.45), 0.45, 1.6, 'wall');
  const post = (s, l, r, kind = 'post') => { place(s, l, p); addSolid({ x: p.x, z: p.z, r, kind }); };
  for (const h of SHOPS) box(h.s, h.l, h.d / 2, h.w / 2, 'house'); box(CLOCK.s, CLOCK.l, 1.3, 1.3, 'house'); post(LIGHT.s, LIGHT.l, 2.6, 'house'); for (const [s, l, t] of BOATS) box(s, l, 0.5, 3.4, 'post', t);
  for (const q of PLACES) { const e = Math.sign(q.l); if (q.built) continue; if (q.kind === 'fuel') { box(q.s, q.l + e * (q.d / 2 - 2.2), 1.9, q.w * 0.3, 'house'); for (const o of [-0.22, 0.22]) box(q.s + o * q.w, q.stop + e * 2.4, 0.4, 0.75, 'post'); } else if (q.kind === 'tyre') { box(q.s, q.l + e * 1.2, q.d / 2 - 1.2, q.w / 2, 'house'); } else if (q.kind === 'food') box(q.s, q.l, q.d / 2 - 0.4, q.w / 2, 'house'); else if (q.kind === 'guest' || q.kind === 'cover') box(q.s, q.l, q.d / 2, q.w / 2, 'house'); }
  for (const q of POSTS) { box(q.s, 8.2, 1.3, 1.5, 'house'); for (const [o, l] of [[-7, 3.7], [7, -3.7]]) post(q.s + o, l, 0.3); }
  for (const w of wallRuns()) box(w.s, w.l, 0.26, 1.03, 'wall');
}
export { at, project };
