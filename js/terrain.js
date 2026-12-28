// Height of the land. One smooth cross-section per stretch of road, detail noise, a stream gorge and the road bed.
import { clamp, lerp, smooth, fbm, ridge, noise } from './math.js?v=car5';
import { at, place, project, projectNear, spine, bounds, Z_MIN, Z_MAX, ROAD_HALF, VERGE, within, tarAt, ROADS, JOINTS, T_LIGHT } from './route.js?v=car5';
import { PLACES } from './sites.js?v=car5';

export const STEP = 2.5;
export const X0 = Math.floor(bounds.x0 - 190), Z0 = Math.floor(Z_MIN - 60) - 640; // whole 160 m tiles further south than the hill road alone
export const NX = 577, NZ = Math.ceil((Z_MAX + 170 - Z0) / STEP) + 1;
const H = new Float32Array(NX * NZ);
/** Per vertex: road distance, used for shading and planting. */
export const roadD = new Float32Array(NX * NZ), roadS = new Float32Array(NX * NZ);

// ---- stream: crosses under the bridge. u runs along it, upstream is +x (the rider's left).
export const BRIDGE_S = 1012, BRIDGE_LEN = 30;
const bp = at(BRIDGE_S, {});
export const FALL_U = 47, FALL_H = 27, WATER_Y = bp.y - 6.2;
export const stream = {
  /** Centre line of the stream at x. */
  z(x) { const d = x - bp.x; return bp.z + Math.sin(d * 0.045) * 5 * smooth(8, 40, Math.abs(d)) + 0.05 * d; },
  half: 4.2,
  y(x) { const d = x - bp.x; return WATER_Y - clamp(d, -400, 0) * -0.05 + (d > FALL_U ? FALL_H + (d - FALL_U) * 0.12 : clamp(d, 0, FALL_U) * 0.018); },
};
export const fall = { x: bp.x + FALL_U, z: stream.z(bp.x + FALL_U), top: WATER_Y + FALL_H, bottom: WATER_Y + 0.85 };

const sp = {};
function landHill(x, z) {
  spine(z, sp); const s = sp.s, u = -(x - sp.x), a = Math.abs(u); // u > 0 on the rider's right
  const n1 = fbm(x * 0.0085 + 3, z * 0.0085, 4, 0, 1), n2 = fbm(x * 0.045, z * 0.045, 3, 0, 2);
  let h = sp.y;
  const tea = 1 - smooth(350, 430, s), fac = within(s, 390, 600, 30), vil = within(s, 600, 835, 30), gor = within(s, 860, 1055, 35), forr = within(s, 1055, 1400, 40), top = smooth(1385, 1470, s);
  // rounded tea hills: up on the right, falling away on the left
  const up = smooth(5, 105, u), dn = smooth(6, 125, -u);
  h += tea * (up * (30 + 30 * n1) + smooth(70, 190, u) * 26 - dn * (34 + 26 * n1) + (n1 - 0.5) * 16 * smooth(8, 50, a));
  h += fac * (smooth(38, 150, u) * 40 * (0.5 + n1) - smooth(34, 150, -u) * 46 * (0.4 + n1) + (n1 - 0.5) * 8 * smooth(20, 60, a));
  h += vil * (smooth(34, 150, a) * 34 * (n1 + 0.25) + (n1 - 0.5) * 7 * smooth(16, 50, a));
  h += gor * (smooth(9, 60, a) * 24 * (0.5 + n1) + (n2 - 0.5) * 5 * smooth(6, 20, a));
  h += forr * (-smooth(5, 120, u) * 56 * (0.4 + n1) + smooth(5, 90, -u) * 52 * (0.45 + n1) + (n2 - 0.5) * 6 * smooth(5, 18, a));
  h += top * (-smooth(6, 150, a) * (92 + 44 * n1) - smooth(5, 40, a) * 6 + (ridge(x * 0.012, z * 0.012, 4, 5) - 0.4) * 24 * smooth(10, 60, a));
  // the summit knoll drops off on every side
  const e = smooth(1735, 1900, s + Math.max(0, z - Z_MAX) * 1.4); h -= e * 110;
  h += (n2 - 0.5) * 2.4 * smooth(4, 14, a);
  return h;
}
// ---- the lowland east and south of the hill road: heights drawn from the loop road itself and a few fixed points, then hills, then the coast
export const SEA = 40; const tl = at(T_LIGHT, {}), CAPE_Z = tl.z - 15, CAPE_X = tl.x;
/** How much a place belongs to the headland, 0..1. */
export const capeAt = (x, z) => smooth(52, 20, Math.abs(z - CAPE_Z + (x - CAPE_X) * 0.03)) * smooth(CAPE_X + 22, CAPE_X + 62, x);
/** The shoreline: sea to the east of it. */
export const coastX = z => 733 + 7 * Math.sin(z * 0.017) + 5 * Math.sin(z * 0.041 + 2) + 22 * smooth(230, 420, z) - 20 * smooth(-330, -520, z) + 186 * smooth(44, 14, Math.abs(z - CAPE_Z)) + 10 * (noise(z * 0.05, 3, 0, 40) - 0.5);
/** 1 where the hill road shapes the land, 0 where the loop does. */
export const hillside = (x, z) => { spine(z, sp); const t = smooth(330, 420, z) * smooth(660, 600, z); return smooth(-85, 15, z) * smooth(sp.x + lerp(235, 92, t), sp.x + lerp(135, 40, t), x); };
const PINS = [[-120, -60, 168], [-190, -30, 186], [-90, -200, 150], [-200, -250, 185], [-110, -380, 146], [-250, -450, 180], [-60, -520, 128], [60, -560, 112], [180, -560, 98], [330, -560, 84], [480, -560, 66], [600, -480, 54], [680, -400, 46], [110, -130, 98], [110, -260, 96], [200, -250, 88], [200, -40, 74], [170, 90, 75], [180, 220, 74], [190, 300, 82], [90, 420, 106], [70, 480, 112], [320, -120, 66], [330, 60, 62], [440, -200, 60], [480, 0, 54], [580, -120, 50], [600, 60, 48], [210, 560, 128], [190, 700, 144], [260, 500, 112], [330, 560, 110], [480, 420, 86], [480, 560, 92], [600, 380, 64], [640, 540, 66], [700, 330, 48], [260, 900, 142], [420, 1000, 118], [600, 900, 84], [260, 1250, 130], [500, 1300, 98], [230, 1600, 60], [420, 1650, 70], [680, 1500, 60]];
for (const r of ROADS.slice(1)) for (let q = r.s0; q < r.end; q += 14) { at(q, sp); PINS.push([sp.x, sp.z, sp.y]); }
function land(x, z) {
  const w = hillside(x, z); if (w >= 1) return landHill(x, z); let a = 0, b = 0; for (const p of PINS) { const d = (x - p[0]) ** 2 + (z - p[1]) ** 2 + 60, k = 1 / (d * Math.sqrt(d)); a += k * p[2]; b += k; } let h = a / b;
  const q = project(x, z), d = q.d, own = q.s > 2500, town = own ? within(q.s, 3030, 3420, 30) : 0, flat = own ? lerp(within(q.s, 4120, 4660, 40) ? 20 : 8, 34, town) : 20, n1 = fbm(x * 0.0085 + 3, z * 0.0085, 4, 0, 1), n2 = fbm(x * 0.045, z * 0.045, 3, 0, 2), inland = smooth(30, 190, coastX(z) - x);
  h += ((n1 - 0.46) * 46 * smooth(flat, flat + 95, d) + (n2 - 0.5) * 6 * smooth(flat - 2, flat + 16, d)) * lerp(0.12, 1, inland) + smooth(-40, -260, x) * smooth(120, 0, z) * 24;
  const c = coastX(z) - x, sand = SEA + (c > 0 ? c * 0.075 + smooth(20, 34, c) * 0.9 : Math.max(-9, c * 0.075)); h = lerp(sand, h, smooth(26, 90, c)); // beach, then dunes, then land
  const e = capeAt(x, z); if (e > 0) { const k = coastX(z) - x, rock = SEA + 13.5 * smooth(-6, 15, k) * lerp(smooth(CAPE_X + 26, CAPE_X + 130, x), 1, 0.1) - 7 * smooth(4, -14, k) + (ridge(x * 0.05, z * 0.05, 3, 44) - 0.4) * 5 * smooth(-8, 6, k); h = lerp(h, rock, e); }
  return w > 0 ? lerp(h, landHill(x, z), w) : h;
}
function carve(x, z, h) {
  const d = x - bp.x, h0 = h; if (Math.abs(z - bp.z) > 75 || d > 185) return h;
  const dz = Math.abs(z - stream.z(x)), wy = stream.y(x), wob = (noise(x * 0.23, z * 0.23, 0, 8) - 0.5) * 2.2;
  // cliff around the waterfall
  const cl = smooth(FALL_U - 3, FALL_U + 3.5, d + wob + smooth(4, 46, dz) * -15) * smooth(64, 34, dz);
  h = lerp(h, Math.max(h, wy + 1.5 + dz * 0.25), cl);
  const wall = lerp(1.05, 2.6, smooth(4, 14, Math.abs(d)) * smooth(FALL_U + 25, FALL_U - 20, d));
  const w = stream.half + wob * 0.4, bed = wy - 1.1 + smooth(0, w, dz) * 0.95;
  const bank = wy + 0.05 + Math.max(0, dz - w) / wall * 1.35;
  return lerp(dz < w ? bed : Math.min(h, bank), h0, smooth(130, 180, d)); // the stream rises from a spring a little way above the fall
}

/** Ground under and beside the road, as the rider feels it. */
const pq = {}, pj = {};
function ownY(s, lat) {
  at(s, pq); const a = Math.abs(lat);
  const camber = -0.022 * Math.min(a, ROAD_HALF) - pq.k * lat * -1.6 * smooth(3.2, 2, a); // banked into bends
  return pq.y + camber - smooth(ROAD_HALF - 0.1, ROAD_HALF + 0.9, a) * 0.1;
}
export function roadY(s, lat) {
  if (s > 2500) for (const j of JOINTS) { const e = Math.abs(s - j.s); if (e > 17) continue; const own = ownY(s, lat); place(s, lat, pj); const q = projectNear(pj.x, pj.z, j.on), y = ownY(q.s, clamp(q.lat, -9, 9)); return lerp(own, y, smooth(17, 7, e)); } // where a side road comes in it lies in the plane of the road it meets
  return ownY(s, lat);
}

/** Land further than this from any road is worked out every 10 m and filled in between. */
export const FAR = 150;
/** Petrol stations, workshops and guest houses stand on level ground. */
function pad(s, lat, h) { for (const p of PLACES) { if (p.built || p.kind === 'view' || lat * p.l < 0) continue; const e = Math.abs(s - p.s) - p.w / 2; if (e > 6) continue; const a = Math.abs(lat), k = smooth(6, 1.5, e) * smooth(7, 1.5, a - Math.abs(p.l) - p.d / 2) * smooth(4.2, 6.4, a); if (k > 0) h = lerp(h, at(p.s, pq).y, k); } return h; }
function point(x, z, k) {
  const q = project(x, z), d = q.d, s = q.s, lat = q.lat; let h = land(x, z);
  if (s < 2500) { if (d < 26) h = lerp(h, roadY(s, clamp(lat, -4, 4)), smooth(17, ROAD_HALF + VERGE + 0.6, d)); }
  else if (d < 95) { const y = roadY(s, clamp(lat, -4, 4)), o = Math.max(0, d - 5.4), wild = within(s, 4690, 5588, 30); h = clamp(h, y - o * 0.62, y + o * lerp(0.55, 0.8, wild)); h = lerp(h, y, smooth(lerp(15, 10, wild), ROAD_HALF + VERGE + 0.6, d)); } // cuttings and embankments
  h = carve(x, z, h); if (d < 38) h = pad(s, lat, h);
  // keep the coarse mesh just below the fine road ribbon
  if (d < ROAD_HALF + VERGE + STEP) h -= 0.16 * smooth(ROAD_HALF + VERGE + STEP, ROAD_HALF + VERGE - 0.4, d);
  H[k] = h; roadD[k] = d; roadS[k] = s;
}
export function build() {
  for (let j = 0; j < NZ; j += 4) for (let i = 0; i < NX; i += 4) point(X0 + i * STEP, Z0 + j * STEP, j * NX + i);
  for (let j = 0; j < NZ; j += 4) for (let i = 0; i < NX; i += 4) {
    const jm = Math.min(4, NZ - 1 - j), im = Math.min(4, NX - 1 - i), whole = jm === 4 && im === 4, c = [j * NX + i, j * NX + i + im, (j + jm) * NX + i, (j + jm) * NX + i + im], far = whole && Math.min(...c.map(k => roadD[k])) > FAR;
    for (let v = 0; v < 4 && j + v < NZ; v++) for (let u = 0; u < 4 && i + u < NX; u++) { if (!u && !v) continue; const k = (j + v) * NX + i + u; if (!far) { point(X0 + (i + u) * STEP, Z0 + (j + v) * STEP, k); continue; } const f = u / 4, g = v / 4; for (const A of [H, roadD]) A[k] = lerp(lerp(A[c[0]], A[c[1]], f), lerp(A[c[2]], A[c[3]], f), g); roadS[k] = roadS[c[0]]; }
  }
}
/** Height of the terrain mesh (without the road ribbon). */
export function height(x, z) {
  const fx = clamp((x - X0) / STEP, 0, NX - 1.001), fz = clamp((z - Z0) / STEP, 0, NZ - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i;
  const a = H[k], b = H[k + 1], c = H[k + NX], d = H[k + NX + 1];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const hAt = (i, j) => H[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)];
export function normal(x, z, o, e = 1.5) {
  const dx = height(x - e, z) - height(x + e, z), dz = height(x, z - e) - height(x, z + e), l = Math.hypot(dx, 2 * e, dz);
  o.x = dx / l; o.y = 2 * e / l; o.z = dz / l; return o;
}

/** Surface under a wheel. */
export function surface(s, lat, mud) {
  const a = Math.abs(lat);
  if (mud) return 'mud';
  if (a > ROAD_HALF + 0.05) return 'grass';
  return tarAt(s) > 0.55 ? 'tar' : 'earth';
}
/** Fine bumps the suspension feels, in metres. Rough earth and grass shake more than tar. */
export function bump(s, lat, surf) {
  const amp = surf === 'tar' ? 0.006 : surf === 'earth' ? 0.02 : surf === 'mud' ? 0.016 : 0.034;
  return (noise(s * 1.7, lat * 2.1, 0, 12) - 0.5) * amp + (noise(s * 4.3, lat * 4, 0, 13) - 0.5) * amp * 0.5;
}
export { place };
/** Open sand: near the sea and off the road. */
export const sandAt = (x, z) => { const c = coastX(z) - x; return c > 60 ? 0 : smooth(46, 34, c + (noise(x * 0.12, z * 0.12, 0, 41) - 0.5) * 14) * (1 - capeAt(x, z)); };
