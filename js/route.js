// The road: built from segments of [length m, turn degrees (+ = right), grade %], sampled once per metre.
// World axes: the ride heads towards +z, y is up, and the rider's right-hand side is -x.
import { clamp, lerp, smooth } from './math.js?v=car3';

export const SECTIONS = [
  { id: 'tea', name: 'Tea estates', from: 0 },
  { id: 'factory', name: 'Tea factory', from: 385 },
  { id: 'village', name: 'Village', from: 600 },
  { id: 'falls', name: 'Waterfall', from: 835 },
  { id: 'bridge', name: 'Stone bridge', from: 985 },
  { id: 'forest', name: 'Misty forest', from: 1040 },
  { id: 'summit', name: 'Summit climb', from: 1400 },
  // the loop road, then the lighthouse road
  { id: 'town', name: 'Kandewatta town', from: 3000 },
  { id: 'down', name: 'Coast hill', from: 3440 },
  { id: 'beach', name: 'Beach road', from: 4120 },
  { id: 'jungle', name: 'Jungle track', from: 4660 },
  { id: 'cape', name: 'Lighthouse', from: 7000 },
];

const SEGMENTS = [
  // tea estates
  [55, 0, 0], [60, 32, 3], [60, -50, 5], [50, 0, 3], [70, 58, -4], [60, -58, -6], [35, 0, -3],
  // factory straight
  [160, 10, 0.4], [50, 28, 2],
  // village street
  [60, -22, 1], [170, -14, -0.5],
  // down into the gorge
  [55, 46, -6], [55, -58, -8], [45, 22, -3], [55, 0, 0],
  // misty forest
  [60, 50, 5], [60, -60, 6], [60, 45, 2], [50, -20, -5], [60, 50, 6], [70, -62, 6],
  // summit climb
  [60, 50, 7], [60, -72, 8], [60, 72, 8], [50, -58, 7], [60, 36, 5], [50, 0, 0.5],
];

export const ROAD_HALF = 2.5;       // half width of the tar
export const VERGE = 1.9;           // rideable grass beyond the tar
export const LENGTH = SEGMENTS.reduce((a, s) => a + s[0], 0);
export const FINISH = LENGTH - 24;  // finish line
export const PAD = 60;              // straight run-on before the start and after the end
export const START_Y = 120;

const N = LENGTH + PAD * 2 + 1;
const X = new Float64Array(N), Z = new Float64Array(N), Y = new Float64Array(N), HD = new Float64Array(N), K = new Float64Array(N), GR = new Float64Array(N);

function blur(a, r, passes) {
  for (let p = 0; p < passes; p++) {
    const src = a.slice(); let sum = 0;
    const g = i => src[clamp(i, 0, N - 1)];
    for (let i = -r; i <= r; i++) sum += g(i);
    for (let i = 0; i < N; i++) { a[i] = sum / (2 * r + 1); sum += g(i + r + 1) - g(i - r); }
  }
}

(function build() {
  let i = PAD;
  for (const [len, turn, grade] of SEGMENTS) for (let k = 0; k < len; k++, i++) { K[i] = -turn * Math.PI / 180 / len; GR[i] = grade / 100; }
  blur(K, 9, 2); blur(GR, 14, 2);
  let h = 0, x = 0, z = -PAD, y = START_Y;
  for (let j = 0; j < N; j++) {
    X[j] = x; Z[j] = z; Y[j] = y; HD[j] = h;
    h += K[j]; x += Math.sin(h - K[j] / 2); z += Math.cos(h - K[j] / 2); y += GR[j];
  }
})();

// ---- the network. Every road has its own stretch of s, so one number says which road and how far along it.
/** id, name, s0 = s of the first sample, from/to = the part people ride, off/n = where its samples are in the shared arrays, open = it ends in the open. */
export const ROADS = [];
export { G as G_ROADS };
const G = { X: [], Z: [], Y: [], HD: [], K: [], GR: [] };
function addRoad(r, a) { r.off = G.X.length; r.n = a.X.length; r.end = r.s0 + r.n - 1; for (const k in G) for (const v of a[k]) G[k].push(v); r.i = ROADS.length; ROADS.push(r); return r; }
export const JOIN_S = -40; // the hill road and the loop road meet head on here, behind the start line
const hill = addRoad({ id: 'hill', name: 'Hill road', s0: -PAD, from: 4, to: LENGTH - 8, lo: PAD + JOIN_S, open: true }, { X, Z, Y, HD, K, GR });
/** A smooth road through points [x, z, y], one sample per metre. Its two ends stay exactly where they are asked to be. */
function lay(pts) {
  const D = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), P = [pts[0].map((v, i) => 2 * v - pts[1][i]), ...pts, pts[pts.length - 1].map((v, i) => 2 * v - pts[pts.length - 2][i])];
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 200; k++) D.push([0, 1, 2].map(j => cr(P[i - 1][j], P[i][j], P[i + 1][j], P[i + 2][j], k / 200))); D.push(pts[pts.length - 1]);
  let len = 0; const L = [0]; for (let i = 1; i < D.length; i++) L.push(len += Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1])); const n = Math.round(len), x = [], z = [], y = []; for (let k = 0, i = 0; k <= n; k++) { const at = k / n * len; while (i < L.length - 2 && L[i + 1] < at) i++; const t = clamp((at - L[i]) / (L[i + 1] - L[i] || 1)); x.push(lerp(D[i][0], D[i + 1][0], t)); z.push(lerp(D[i][1], D[i + 1][1], t)); y.push(lerp(D[i][2], D[i + 1][2], t)); }
  const ease = (a, r, passes) => { for (let p = 0; p < passes; p++) { const s = a.slice(), g = i => (i < 0 ? 2 * s[0] - s[-i] : i > n ? 2 * s[n] - s[2 * n - i] : s[i]); for (let i = 0; i <= n; i++) { let q = 0; for (let j = -r; j <= r; j++) q += g(i + j); a[i] = q / (2 * r + 1); } } }; ease(x, 7, 2); ease(z, 7, 2); ease(y, 22, 2);
  const h = [], K2 = [], GR2 = []; for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = x[b] - x[a], dz = z[b] - z[a]; let q = Math.atan2(dx, dz); if (i) while (q - h[i - 1] > Math.PI) q -= Math.PI * 2; if (i) while (q - h[i - 1] < -Math.PI) q += Math.PI * 2; h.push(q); GR2.push((y[b] - y[a]) / Math.hypot(dx, dz)); } for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 2), b = Math.min(n, i + 2); K2.push((h[b] - h[a]) / (b - a)); }
  return { X: x, Z: z, Y: y, HD: h, K: K2, GR: GR2 };
}
export function roadOf(s) { for (let i = ROADS.length - 1; i > 0; i--) if (s >= ROADS[i].s0 - 0.5) return ROADS[i]; return ROADS[0]; }
const sampleArr = (a, f) => { const i = f | 0; return lerp(a[i], a[i + 1], f - i); };

/** Centre line at distance s. h = heading (forward is sin h, cos h), k = curvature (+ turns left), grade = rise per metre. */
export function at(s, out = {}) {
  const r = roadOf(s), f = r.off + clamp(s - r.s0, 0, r.n - 1.001);
  out.s = s; out.x = sampleArr(G.X, f); out.z = sampleArr(G.Z, f); out.y = sampleArr(G.Y, f);
  out.h = sampleArr(G.HD, f); out.k = sampleArr(G.K, f); out.grade = sampleArr(G.GR, f);
  return out;
}
/** World position at distance s and lateral offset lat (+ = right of centre). */
export function place(s, lat, out = {}) {
  at(s, out); out.x -= Math.cos(out.h) * lat; out.z += Math.sin(out.h) * lat; return out;
}
/** The loop: from the start line through the town, down to the sea, along the beach and up the jungle track to the village. */
export const T_VILLAGE = 588; // where the jungle track comes out on the hill road
const tv = at(T_VILLAGE, {});
const loop = addRoad({ id: 'loop', name: 'Loop road', s0: 3000, lo: 0, cut: 6 }, lay([[0, JOIN_S, START_Y], [0, -75, 120], [0, -160, 119], [-14, -250, 117.5], [2, -335, 116], [58, -398, 114.5], [140, -412, 110], [212, -372, 103], [285, -352, 95.5], [345, -400, 88], [415, -442, 80], [488, -408, 72], [530, -335, 63.5], [600, -300, 55.5], [664, -245, 47.5], [686, -150, 44.4], [678, -45, 44], [690, 65, 44], [676, 165, 44.4], [622, 232, 48], [545, 238, 54], [482, 192, 60.5], [412, 190, 67], [372, 250, 73.5], [398, 328, 80.5], [372, 400, 87.5], [298, 412, 94], [240, 372, 98], [176, 388, 103], [158, 462, 108.5], [122, 528, 114], [66, tv.z + 9, tv.y - 0.9], [tv.x, tv.z, tv.y]]));
loop.from = loop.s0 + 6; loop.to = loop.end - 8;
/** The short road out to the lighthouse. */
export const T_LIGHT = loop.s0 + 1275; const tl = at(T_LIGHT, {});
const cape = addRoad({ id: 'cape', name: 'Lighthouse road', s0: 7000, lo: 6, open: true }, lay([[tl.x, tl.z, tl.y], [tl.x + 40, tl.z - 2, tl.y + 0.6], [tl.x + 88, tl.z - 16, tl.y + 4], [tl.x + 140, tl.z - 10, tl.y + 8.5], [tl.x + 182, tl.z - 18, tl.y + 10.5], [tl.x + 206, tl.z - 20, tl.y + 10.8]]));
cape.from = cape.s0 + 8; cape.to = cape.end - 10;
/** Side roads that run into another road: s on the side road, on = s on the road it meets, side = which side of it (+ right). */
export const JOINTS = [{ s: loop.end, on: T_VILLAGE, side: -1 }, { s: cape.s0, on: T_LIGHT, side: -1 }];
/** Metres to the nearest side road, measured along the road that s is on. */
/** True on the few metres of ground where a side road opens on to another. */
export const mouth = (s, lat) => { for (const j of JOINTS) { if (Math.abs(s - j.s) < 9) return Math.abs(lat) < ROAD_HALF + 1.2; if (Math.abs(s - j.on) < 3.4) return lat * j.side > 0; } return false; };
export const jointNear = s => { let d = 1e9; for (const j of JOINTS) d = Math.min(d, Math.abs(j.on - s), Math.abs(j.s - s)); return d; };

// ---- nearest road point: the samples are grouped in blocks, and each 16 m square of the map remembers which blocks can hold the answer
const BL = 24, blocks = [];
for (const r of ROADS) for (let i = r.off + r.lo, z1 = r.off + r.n - 1 - (r.cut || 0); i <= z1; i += BL) { const e = Math.min(z1, i + BL - 1); // a side road is only counted from the edge of the road it meets, so riders going straight on stay on theirs
  let x = 0, z = 0, m = 0; for (let k = i; k <= e; k++) { x += G.X[k]; z += G.Z[k]; } x /= e - i + 1; z /= e - i + 1; for (let k = i; k <= e; k++) m = Math.max(m, Math.hypot(G.X[k] - x, G.Z[k] - z)); blocks.push({ r, i, e, x, z, m }); }
const cells = new Map(), CS = 16, near = { s: 0, lat: 0, d: 0 };
function around(x, z) { const i = Math.floor(x / CS), j = Math.floor(z / CS), k = i * 100003 + j; let c = cells.get(k); if (c) return c; const cx = (i + 0.5) * CS, cz = (j + 0.5) * CS, half = CS * 0.7072; let top = 1e9; for (const b of blocks) { b.q = Math.hypot(b.x - cx, b.z - cz); top = Math.min(top, b.q + b.m); } c = blocks.filter(b => b.q - b.m <= top + half * 2); cells.set(k, c); return c; }
/** Nearest road point; the result object is reused. */
export function project(x, z) {
  let best = 1e18, bi = 0, r = null; for (const b of around(x, z)) { const w = Math.hypot(b.x - x, b.z - z) - b.m; if (w > 0 && w * w > best) continue; for (let i = b.i; i <= b.e; i++) { const dx = G.X[i] - x, dz = G.Z[i] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; r = b.r; } } }
  return aim(x, z, bi, r, best);
}
function aim(x, z, bi, r, best) { const dx = x - G.X[bi], dz = z - G.Z[bi], sh = Math.sin(G.HD[bi]), ch = Math.cos(G.HD[bi]); near.s = r.s0 + bi - r.off + clamp(dx * sh + dz * ch, -1, 1); near.lat = -dx * ch + dz * sh; near.d = Math.sqrt(best); return near; }
/** The same on one known road, close to a known place on it. */
export function projectNear(x, z, s, reach = 24) { const r = roadOf(s), c = r.off + Math.round(s - r.s0); let best = 1e18, bi = c; for (let i = Math.max(r.off, c - reach); i <= Math.min(r.off + r.n - 1, c + reach); i++) { const d = (G.X[i] - x) ** 2 + (G.Z[i] - z) ** 2; if (d < best) { best = d; bi = i; } } return aim(x, z, bi, r, best); }

/** The road as a function of z, softened: terrain uses it as its spine. */
const ZN = Math.ceil(Z[N - 1] + PAD) + 2, XS = new Float64Array(N), YS = new Float64Array(N);
export const Z_MIN = Z[0], Z_MAX = Z[N - 1];
const byZ = new Float64Array(ZN);
(function spine() {
  XS.set(X); YS.set(Y); blur(XS, 40, 3); blur(YS, 24, 2);
  let i = 0; for (let k = 0; k < ZN; k++) { const z = k - PAD; while (i < N - 2 && Z[i + 1] < z) i++; byZ[k] = clamp(i + clamp((z - Z[i]) / (Z[i + 1] - Z[i])), 0, N - 1.001); }
})();
export function spine(z, out = {}) {
  const f = clamp(z + PAD, 0, ZN - 1.001), k = f | 0, q = lerp(byZ[k], byZ[k + 1], f - k), i = q | 0, t = q - i;
  out.x = lerp(XS[i], XS[i + 1], t); out.y = lerp(YS[i], YS[i + 1], t); out.s = q - PAD; return out;
}

export function sectionAt(s) { let r = SECTIONS[0]; for (const q of SECTIONS) if (s >= q.from) r = q; return r; }
/** Soft membership 0..1 of a stretch of road. */
export const within = (s, a, b, f = 25) => smooth(a - f, a + f, s) * (1 - smooth(b - f, b + f, s));

/** Tar in the estates and village, broken tar and earth in the forest, gravel near the top. 1 = tar, 0 = earth. */
export const tarAt = s => (s > 2500 ? (s < 6500 ? 1 - 0.95 * within(s, 4690, loop.end - 30, 22) : 0.92 - 0.3 * smooth(7060, 7120, s)) : tarHill(s));
const tarHill = s => 1 - 0.85 * within(s, 1075, 1395, 20) - 0.35 * smooth(1400, 1480, s);

/** True when the next `len` metres are free of sharp bends and steep drops. Used before any dog chase. */
export function gentleAhead(s, len = 150, way = 1) {
  const r = roadOf(s), o = {}; if (Math.min(s, s + len * way) < r.from || Math.max(s, s + len * way) > r.to) return false;
  for (let d = 0; d <= len; d += 2) { at(s + d * way, o); if (Math.abs(o.k) > 1 / 45 || o.grade * way < -0.05) return false; }
  return true;
}
export const bounds = (() => { let a = 1e9, b = -1e9; for (const x of X) { a = Math.min(a, x); b = Math.max(b, x); } return { x0: a, x1: b }; })();
/** Weather and light were written for the hill road. The other roads borrow the mood of a place on it; the value runs on without a jump where roads meet. */
const MOOD = [[3000, JOIN_S], [3200, 330], [3500, 560], [4000, 760], [4500, 800], [4900, 900], [loop.end - 260, 900], [loop.end - 40, T_VILLAGE + 60], [loop.end, T_VILLAGE]];
export function mood(s) { if (s < 2500) return s; if (s > 6500) return lerp(MOOD[3][1], MOOD[4][1], clamp((T_LIGHT - 4000) / 500)); for (let i = 1; i < MOOD.length; i++) if (s <= MOOD[i][0]) return lerp(MOOD[i - 1][1], MOOD[i][1], (s - MOOD[i - 1][0]) / (MOOD[i][0] - MOOD[i - 1][0])); return T_VILLAGE; }
