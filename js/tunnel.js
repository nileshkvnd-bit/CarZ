// Stone road tunnels: an arched lining, a portal wall at each end, and an earth bank over the top.
import { THREE, Mesh3, U } from './gfx.js?v=car1';
import { at, place } from './route.js?v=car1';
import * as TR from './terrain.js?v=car1';
import { TUNNELS } from './course.js?v=car1';
import { hash, lerp, smooth } from './math.js?v=car1';

export function makeTunnels(grp, stone, turf) {
  const p = {};
  for (const T of TUNNELS) {
    const S = new Mesh3(), G = new Mesh3(), W = T.wide, spring = 2.5, rise = T.high - spring, n = 18, step = 1.5, m = Math.round(T.half * 2 / step);
    // lining, seen from inside: straight walls, then half an ellipse. World space, following the road.
    const prof = []; prof.push([W, -0.5]); prof.push([W, 1]); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; prof.push([Math.cos(a) * W, spring + Math.sin(a) * rise]); } prof.push([-W, 1]); prof.push([-W, -0.5]);
    const spot = (s, x, y) => { place(s, -x, p); at(s, q); return [p.x, q.y + y, p.z]; }, q = {}; let base = S.size, len = 0;
    for (let k = 0; k <= m; k++) { const s = T.s - T.half + k * step; at(s, q); const h = q.h, ends = Math.min(k, m - k) * step, d = lerp(0.62, 1, smooth(9, 0, ends)); len = 0; prof.forEach(([x, y], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; if (i) len += Math.hypot(x - prof[i - 1][0], y - prof[i - 1][1]); const damp = 0.82 + 0.18 * hash(i, k, 5), w = spot(s, x, y); S.v(...w, nx * Math.cos(h), ny, -nx * Math.sin(h), len * 0.42, k * step * 0.42, 0, [d * damp, d * damp, d * damp * 0.97]); }); }
    const c = prof.length; for (let k = 0; k < m; k++) for (let i = 0; i < c - 1; i++) { const a = base + k * c + i; S.q(a, a + c, a + c + 1, a + 1); }
    // portals: a wall with the arch cut out, a ring of dressed stones, and a coping
    for (const e of [-1, 1]) {
      const s = T.s + e * T.half, h = at(s, {}).h, top = T.high + 1.15, half = W + 3.1, N = [Math.sin(h) * e, 0, Math.cos(h) * e], shade = [0.95, 0.94, 0.9], z = e * 0.0; base = S.size; const inner = prof.slice(), outer = inner.map(([x, y]) => { if (y <= 1.01) return [Math.sign(x) * half, y < 0 ? -4 : y]; const k = Math.max(Math.abs(x) / half, (y - 0.2) / (top - 0.2)); return [x / k, 0.2 + (y - 0.2) / k]; }); for (const x of [half, -half]) { let b = 0, bd = 1e9; outer.forEach((o, i) => { const d = Math.hypot(o[0] - x, o[1] - top); if (d < bd) { bd = d; b = i; } }); outer[b] = [x, top]; } // square corners
      inner.forEach((v, i) => { S.v(...spot(s + z, ...v), ...N, v[0] * 0.42, v[1] * 0.42, 0, shade); S.v(...spot(s + z, ...outer[i]), ...N, outer[i][0] * 0.42, outer[i][1] * 0.42, 0, shade); }); for (let i = 0; i < c - 1; i++) { const a = base + i * 2; S.q(a, a + 1, a + 3, a + 2); }
      const m4 = new THREE.Matrix4(), put = (x, y, sx, sy, sz, rz, col) => { const st = S.p.length; S.paint(...col); S.box(0, 0, 0, sx, sy, sz, [0, 0, rz], 0.5); const w = spot(s + e * 0.06, x, y); S.move(m4.makeRotationY(h).setPosition(...w), st); }; const stones = 17; for (let i = 0; i < stones; i++) { const a = (i + 0.5) / stones * Math.PI, sh = 0.78 + hash(i, e + 3) * 0.3; put(Math.cos(a) * (W + 0.22), spring + Math.sin(a) * (rise + 0.22), 0.5, 0.58, 0.34, a, [sh, sh * 0.98, sh * 0.92]); } for (let y = 0; y < 5; y++) for (const x of [1, -1]) { const sh = 0.75 + hash(y, x + 2, e) * 0.3; put(x * (W + 0.22), 0.25 + y * 0.52, 0.5, 0.48, 0.34, 0, [sh, sh, sh * 0.94]); } put(0, top + 0.08, half * 2 + 0.3, 0.24, 0.6, 0, [0.85, 0.84, 0.8]);
    }
    // the bank: grass from the ground beside the road, up over the crown
    const rows = 13, cols = Math.round(T.half * 2 / 2); for (let k = 0; k <= cols; k++) { const s = T.s - (T.half - 0.25) + k / cols * (T.half - 0.25) * 2; at(s, q); const h = q.h; for (let i = 0; i <= rows; i++) { const u = i / rows * 2 - 1, x = u * 11.5, crown = T.high + 0.75 + hash(i, k, 8) * 0.3, y0 = TR.height(...(place(s, -x, p), [p.x, p.z])) - q.y - 0.4, y = lerp(y0, Math.max(crown, y0), smooth(1, 0.42, Math.abs(u))), w = spot(s, x, y), sh = 0.8 + hash(i, k, 9) * 0.3; G.v(...w, 0, 1, 0, w[0] * 0.3, w[2] * 0.3, 0, [sh, sh, sh]); } } for (let k = 0; k < cols; k++) for (let i = 0; i < rows; i++) { const a = k * (rows + 1) + i; G.q(a, a + rows + 1, a + rows + 2, a + 1); }
    const gg = G.build(); gg.computeVertexNormals(); { const nn = gg.attributes.normal; if (nn.getY(rows >> 1) < 0) { for (let i = 0; i < nn.array.length; i++) nn.array[i] *= -1; } }
    for (const [g, M] of [[S.build(), stone], [gg, turf]]) { const o = new THREE.Mesh(g, M); o.castShadow = o.receiveShadow = true; g.computeBoundingSphere(); grp.add(o); }
  }
}
/** Tell the shaders where the nearest tunnel is, so daylight fades inside it. */
export function lightTunnel(s) { let b = null, d = 1e9; for (const t of TUNNELS) { const e = Math.abs(t.s - s); if (e < d) { d = e; b = t; } } if (!b || d > 400) { U.uTunL.value.set(0, 1, 1); return; } const a = at(b.s, {}); U.uTun.value.set(a.x, a.y, a.z, a.h); U.uTunL.value.set(b.half, b.wide + 0.3, b.high + 0.4); }
