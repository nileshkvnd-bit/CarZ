// Bodies are modelled as blended volumes (signed distance fields), turned into a mesh with surface nets,
// and weighted to bones by how close each bone's volumes are.
import { THREE } from './gfx.js';
import { clamp, lerp } from './math.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * One tapered capsule from a to b. bone = index, ra/rb = radii, col = linear colour.
 * o: k blend radius, wide/deep = cross-section stretch, side = axis of "wide", m = surface id, cut = carve instead of add, fold = cloth folds.
 */
export function vol(bone, a, b, ra, rb, col, o = {}) {
  const d = sub(b, a), len2 = dot(d, d), dir = len2 > 1e-9 ? unit(d) : [0, 1, 0]; let side = o.side || [1, 0, 0];
  side = unit(sub(side, dir.map(v => v * dot(side, dir)))); if (!Number.isFinite(side[0]) || Math.hypot(...side) < 0.5) side = unit(cross(dir, [0, 0, 1]));
  return { bone, a, d, len2, dir, side, third: cross(dir, side), ra, rb, col, k: 0.03, wide: 1, deep: 1, m: 0, fold: 0, bias: 0, ...o };
}
function dist(v, x, y, z) {
  const px = x - v.a[0], py = y - v.a[1], pz = z - v.a[2], t = v.len2 ? clamp((px * v.d[0] + py * v.d[1] + pz * v.d[2]) / v.len2) : 0;
  const qx = px - v.d[0] * t, qy = py - v.d[1] * t, qz = pz - v.d[2] * t;
  const s = (qx * v.side[0] + qy * v.side[1] + qz * v.side[2]) / v.wide, u = (qx * v.third[0] + qy * v.third[1] + qz * v.third[2]) / v.deep, w = qx * v.dir[0] + qy * v.dir[1] + qz * v.dir[2];
  let r = v.ra + (v.rb - v.ra) * t; if (v.fold) { const an = Math.atan2(u, s); r += v.fold * (Math.sin(an * 13 + t * 3) + 0.6 * Math.sin(an * 23 - t * 5)) * (0.25 + t); }
  return (Math.sqrt(s * s + u * u + w * w) - r) * Math.min(v.wide, v.deep, 1);
}

/** Mesh a list of volumes at the given cell size. */
export function meshVolumes(V, cell, { skin = 0.03 } = {}) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ext = v => Math.max(v.ra, v.rb) * Math.max(v.wide, v.deep, 1) + v.fold * 2;
  for (const v of V) if (!v.cut) for (let i = 0; i < 3; i++) { const e = ext(v) + cell * 3, q = v.a[i] + v.d[i]; lo[i] = Math.min(lo[i], v.a[i] - e, q - e); hi[i] = Math.max(hi[i], v.a[i] + e, q + e); }
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz).fill(1);
  for (const v of V) { // each volume only touches the cells around it
    const e = ext(v) + v.k + cell * 2.5, r = [0, 1, 2].map(i => [Math.max(0, Math.floor((Math.min(v.a[i], v.a[i] + v.d[i]) - e - lo[i]) / cell)), Math.min(n[i] - 1, Math.ceil((Math.max(v.a[i], v.a[i] + v.d[i]) + e - lo[i]) / cell))]);
    for (let c = r[2][0]; c <= r[2][1]; c++) for (let b = r[1][0]; b <= r[1][1]; b++) for (let a = r[0][0]; a <= r[0][1]; a++) {
      const i = (c * ny + b) * nx + a, d = dist(v, lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell), f = F[i];
      if (v.cut) { const h = Math.max(v.k - Math.abs(f + d), 0) / v.k; F[i] = Math.max(f, -d) + h * h * v.k * 0.25; } else { const h = Math.max(v.k - Math.abs(f - d), 0) / v.k; F[i] = Math.min(f, d) - h * h * v.k * 0.25; }
    }
  }
  // surface nets: one vertex in every cell the surface passes through
  const id = new Int32Array(F.length).fill(-1), P = [], I = [], N = [], sx = nx, sz = nx * ny, corner = [0, 1, sx, sx + 1, sz, sz + 1, sz + sx, sz + sx + 1];
  for (let c = 0; c < nz - 1; c++) for (let b = 0; b < ny - 1; b++) for (let a = 0; a < nx - 1; a++) {
    const i = (c * ny + b) * nx + a; let inside = 0; for (let q = 0; q < 8; q++) if (F[i + corner[q]] < 0) inside++; if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (let q = 0; q < 8; q++) for (const bit of [1, 2, 4]) { if (q & bit) continue; const f0 = F[i + corner[q]], f1 = F[i + corner[q | bit]]; if (f0 < 0 === f1 < 0) continue; const t = f0 / (f0 - f1); x += (q & 1) + (bit === 1 ? t : 0); y += (q >> 1 & 1) + (bit === 2 ? t : 0); z += (q >> 2) + (bit === 4 ? t : 0); m++; }
    x /= m; y /= m; z /= m; id[i] = P.length / 3; P.push(lo[0] + (a + x) * cell, lo[1] + (b + y) * cell, lo[2] + (c + z) * cell);
    const g = (p, q) => F[i + corner[q]] - F[i + corner[p]]; // gradient of the trilinear cell
    const gx = lerp(lerp(g(0, 1), g(2, 3), y), lerp(g(4, 5), g(6, 7), y), z), gy = lerp(lerp(g(0, 2), g(1, 3), x), lerp(g(4, 6), g(5, 7), x), z), gz = lerp(lerp(g(0, 4), g(1, 5), x), lerp(g(2, 6), g(3, 7), x), y), l = Math.hypot(gx, gy, gz) || 1; N.push(gx / l, gy / l, gz / l);
  }
  const face = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let c = 1; c < nz - 1; c++) for (let b = 1; b < ny - 1; b++) for (let a = 1; a < nx - 1; a++) {
    const i = (c * ny + b) * nx + a, s = F[i] < 0;
    if (s !== F[i + 1] < 0) face(id[i - sx - sz], id[i - sz], id[i], id[i - sx], !s);
    if (s !== F[i + sx] < 0) face(id[i - 1 - sz], id[i - 1], id[i], id[i - sz], !s);
    if (s !== F[i + sz] < 0) face(id[i - 1 - sx], id[i - sx], id[i], id[i - 1], !s);
  }
  const count = P.length / 3, C = new Float32Array(count * 3), S = new Float32Array(count), SI = new Uint16Array(count * 4), SW = new Float32Array(count * 4), solid = V.filter(v => !v.cut), D = new Float32Array(solid.length), nb = Math.max(...solid.map(p => p.bone)) + 1, W = new Float32Array(nb), far = skin * 4.7 + 0.03;
  // bounding sphere of each volume, to skip the ones that cannot matter at a vertex
  const B = solid.map(p => { const s = Math.min(p.wide, p.deep, 1); return [p.a[0] + p.d[0] / 2, p.a[1] + p.d[1] / 2, p.a[2] + p.d[2] / 2, (Math.sqrt(p.len2) / 2 + ext(p) + far / s) ** 2]; });
  for (let v = 0; v < count; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let best = 1e9, top = null; W.fill(0);
    for (let i = 0; i < solid.length; i++) { const p = solid[i], q = B[i], ex = x - q[0], ey = y - q[1], ez = z - q[2]; if (ex * ex + ey * ey + ez * ez > q[3]) { D[i] = 9; continue; } const d = D[i] = dist(p, x, y, z); if (d - p.bias < best) { best = d - p.bias; top = p; } const k = Math.exp(-Math.max(d, 0) / skin); if (k > 0.01 && k > W[p.bone]) W[p.bone] = k; }
    let sum = 0; solid.forEach((p, i) => { if (Math.round(p.m) !== Math.round(top.m) || D[i] - p.bias - best > 0.4) return; const k = Math.exp(-Math.max(0, D[i] - p.bias - best) * (p.m === 3 ? 45 : 900)); sum += k; for (let q = 0; q < 3; q++) C[v * 3 + q] += p.col[q] * k; }); for (let q = 0; q < 3; q++) C[v * 3 + q] /= sum; S[v] = top.m;
    const e = []; for (let b = 0; b < nb; b++) if (W[b]) e.push([b, W[b]]); e.sort((a, b) => b[1] - a[1]); e.length = Math.min(4, e.length); const tot = e.reduce((a, q) => a + q[1], 0) || 1; if (!e.length) e.push([top.bone, 1]); e.forEach(([b, k], i) => { SI[v * 4 + i] = b; SW[v * 4 + i] = k / tot; });
  }
  return { P, N, C, S, SI, SW, I };
}
/** Blended distance to a list of volumes at one point; negative inside. */
export function field(V, x, y, z) { let F = 1; for (const v of V) { const d = dist(v, x, y, z); if (v.cut) { const h = Math.max(v.k - Math.abs(F + d), 0) / v.k; F = Math.max(F, -d) + h * h * v.k * 0.25; } else { const h = Math.max(v.k - Math.abs(F - d), 0) / v.k; F = Math.min(F, d) - h * h * v.k * 0.25; } } return F; }
/** Small smooth ball (eyes, noses) attached to one bone. */
export function ball(bone, c, r, colour, m = 5) { const g = new THREE.SphereGeometry(r, 14, 10), P = [...g.attributes.position.array], N = [...g.attributes.normal.array], n = P.length / 3, C = [], S = [], SI = [], SW = []; for (let i = 0; i < n; i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]].map(v => v / r); C.push(...(typeof colour === 'function' ? colour(p) : colour)); S.push(m); SI.push(bone, 0, 0, 0); SW.push(1, 0, 0, 0); for (let q = 0; q < 3; q++) P[i * 3 + q] += c[q]; } return { P, N, C, S, SI, SW, I: [...g.index.array] }; }

export function join(parts) {
  const g = new THREE.BufferGeometry(), I = []; let off = 0; const all = { P: [], N: [], C: [], S: [], SI: [], SW: [] };
  for (const p of parts) { for (const k in all) for (let i = 0; i < p[k].length; i++) all[k].push(p[k][i]); for (const i of p.I) I.push(i + off); off += p.P.length / 3; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(all.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(all.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(all.C, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(all.S, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(all.SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(all.SW, 4)); g.setIndex(I); return g;
}
