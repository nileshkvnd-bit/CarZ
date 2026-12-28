// Every surface is painted here at start-up: colour maps with matching normal maps, a noise tile and a foliage atlas.
import { THREE } from './gfx.js?v=car3';
import { rng, fbm, noise, ridge, hash, clamp, lerp, smooth } from './math.js?v=car3';

let N = 512;
const layer = () => ({ c: new Float32Array(N * N * 3), h: new Float32Array(N * N) });
const fill = (L, fn) => { for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const r = fn(x / N, y / N); L.c[i * 3] = r[0]; L.c[i * 3 + 1] = r[1]; L.c[i * 3 + 2] = r[2]; L.h[i] = r[3]; } return L; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Stamp one leaf or blade, wrapping at the tile edges. Newer leaves cover older ones and cast a small dark rim. */
function stamp(L, cx, cy, len, wid, ang, col, lift, vein = 0.75) {
  const ca = Math.cos(ang), sa = Math.sin(ang), R = Math.ceil(len) + 1;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const a = (i * ca + j * sa) / len, b = (j * ca - i * sa) / wid; if (a < -1 || a > 1) continue;
    const edge = (1 - a * a) * (1 - 0.35 * a), r = Math.abs(b) / (edge + 1e-4); if (r > 1.25) continue;
    const k = (((cy + j) % N + N) % N | 0) * N + (((cx + i) % N + N) % N | 0);
    if (r > 1) { for (let q = 0; q < 3; q++) L.c[k * 3 + q] *= 0.8; continue; }
    const s = (0.78 + 0.3 * (1 - r) + b * 0.14) * (Math.abs(b) < 0.09 ? vein : 1);
    for (let q = 0; q < 3; q++) L.c[k * 3 + q] = col[q] * s;
    L.h[k] = lift + 0.16 * (1 - r * r) + b * 0.06;
  }
}
/** Distance to nearest and second-nearest scattered point, tiling with period p. */
function cells(x, y, p, seed) {
  let a = 9, b = 9, id = 0; const xi = Math.floor(x), yi = Math.floor(y);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const wx = ((xi + i) % p + p) % p, wy = ((yi + j) % p + p) % p, d = Math.hypot(xi + i + hash(wx, wy, seed) - x, yi + j + hash(wx, wy, seed + 5) - y); if (d < a) { b = a; a = d; id = hash(wx, wy, seed + 9); } else if (d < b) b = d; }
  return [a, b, id];
}
function finish(L, strength, aniso) {
  const map = new Uint8Array(N * N * 4), nrm = new Uint8Array(N * N * 4), w = i => (i + N) % N, S = strength * N / 512;
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const dx = (L.h[y * N + w(x - 1)] - L.h[y * N + w(x + 1)]) * S, dy = (L.h[w(y - 1) * N + x] - L.h[w(y + 1) * N + x]) * S, l = 1 / Math.hypot(dx, dy, 1), ao = clamp(0.62 + L.h[i] * 0.55, 0.35, 1.05);
    for (let k = 0; k < 3; k++) map[i * 4 + k] = clamp(L.c[i * 3 + k] * ao) * 255; map[i * 4 + 3] = clamp(L.h[i]) * 255;
    nrm[i * 4] = (dx * l * 0.5 + 0.5) * 255; nrm[i * 4 + 1] = (dy * l * 0.5 + 0.5) * 255; nrm[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nrm[i * 4 + 3] = 255;
  }
  return { map: tile(map, N, aniso, true), nrm: tile(nrm, N, aniso, false) };
}
function tile(data, n, aniso, srgb) {
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

export function* makeTextures(q, aniso) {
  N = q.tex; const T = {}, r = rng(77), S = N / 512, pick = a => a[r() * a.length | 0], any = () => r() * N;
  // worn tar: chips of stone in dark binder, cracks, patches
  let L = fill(layer(), (x, y) => { const [d, , id] = cells(x * 110, y * 110, 110, 3), [a, b] = cells(x * 4 + fbm(x * 12, y * 12, 3, 12, 6) * 0.5, y * 4 + fbm(x * 12, y * 12, 3, 12, 7) * 0.5, 4, 8), n = fbm(x * 5, y * 5, 5, 5, 4), chip = smooth(0.55, 0.25, d), crack = smooth(0.035, 0.0, b - a) * smooth(0.42, 0.6, fbm(x * 3, y * 3, 3, 3, 15)); const g = lerp(0.24, 0.36, n) + chip * (id - 0.35) * 0.2; return [g * 1.03 * (1 - crack * 0.6), g * (1 - crack * 0.6), g * 0.95 * (1 - crack * 0.6), 0.45 + chip * 0.13 - crack * 0.6 + n * 0.15]; });
  T.tar = finish(L, 2.6, aniso); yield 'tar';
  // red-brown hill-country earth with pebbles
  L = fill(layer(), (x, y) => { const n = fbm(x * 6, y * 6, 6, 6, 21), m = fbm(x * 40, y * 40, 3, 40, 22), [d, , id] = cells(x * 26, y * 26, 26, 23), peb = id > 0.72 ? smooth(0.34, 0.16, d) : 0; let c = mix3([0.29, 0.17, 0.1], [0.52, 0.34, 0.21], n * 0.75 + m * 0.3); c = mix3(c, mix3([0.42, 0.38, 0.34], [0.62, 0.55, 0.47], m), peb * 0.85); return [...c, n * 0.4 + m * 0.22 + peb * 0.4]; });
  for (let i = 0; i < 70; i++) stamp(L, any(), any(), (4 + r() * 8) * S, (2 + r() * 2.5) * S, r() * 6.3, pick([[0.42, 0.3, 0.16], [0.5, 0.4, 0.2], [0.3, 0.2, 0.12]]), 0.6);
  T.soil = finish(L, 4.5, aniso); yield 'soil';
  // meadow grass
  L = fill(layer(), (x, y) => { const n = fbm(x * 7, y * 7, 4, 7, 31); return [0.13 + 0.07 * n, 0.16 + 0.08 * n, 0.06, n * 0.25]; });
  for (let i = 0; i < 8200; i++) { const t = i / 8200, b = 0.55 + 0.6 * r(), dry = r() ** 3; stamp(L, any(), any(), (6 + r() * 9) * S, (0.9 + r() * 0.5) * S + 0.35, 1.57 + (r() - 0.5) * 2.4, [lerp(0.27, 0.56, dry) * b, lerp(0.42, 0.5, dry) * b, lerp(0.12, 0.24, dry) * b], 0.15 + t * 0.6, 0.95); }
  T.grass = finish(L, 3.2, aniso); yield 'grass';
  // forest floor
  L = fill(layer(), (x, y) => { const n = fbm(x * 8, y * 8, 5, 8, 41); return [0.1 + 0.12 * n, 0.075 + 0.085 * n, 0.045 + 0.05 * n, n * 0.25]; });
  for (let i = 0; i < 1500; i++) stamp(L, any(), any(), (8 + r() * 13) * S, (3 + r() * 5) * S, r() * 6.3, pick([[0.44, 0.27, 0.13], [0.53, 0.36, 0.18], [0.33, 0.2, 0.11], [0.26, 0.17, 0.1], [0.4, 0.36, 0.17], [0.25, 0.29, 0.12]]).map(v => v * (0.6 + r() * 0.5)), 0.2 + i / 1500 * 0.55);
  T.litter = finish(L, 4, aniso); yield 'litter';
  // gneiss: folded bands, cracks, lichen
  L = fill(layer(), (x, y) => { const w = fbm(x * 4, y * 4, 4, 4, 51), n = fbm(x * 9, y * 9, 5, 9, 52), band = 0.5 + 0.5 * Math.sin((y + w * 0.45) * 6.283 * 5), [a, b] = cells(x * 5 + n * 0.35, y * 5 + w * 0.35, 5, 53), crack = smooth(0.06, 0, b - a), lich = smooth(0.58, 0.72, fbm(x * 11, y * 11, 4, 11, 54)); let c = mix3([0.31, 0.29, 0.27], [0.52, 0.49, 0.45], band * 0.35 + n * 0.6); c = mix3(c, [0.6, 0.62, 0.5], lich * 0.45); const k = 1 - crack * 0.6; return [c[0] * k, c[1] * k, c[2] * k, 0.25 + n * 0.55 + band * 0.12 - crack * 0.5]; });
  T.rock = finish(L, 6, aniso); yield 'rock';
  // tea canopy: dense small glossy leaves, bright at the tips
  L = fill(layer(), () => [0.05, 0.09, 0.03, 0.05]);
  for (let i = 0; i < 2600; i++) { const t = i / 2600, tip = t > 0.72 ? r() : 0, b = 0.5 + 0.55 * t; stamp(L, any(), any(), (9 + r() * 8) * S, (3.6 + r() * 2.6) * S, r() * 6.3, [lerp(0.16, 0.5, tip) * b, lerp(0.34, 0.66, tip) * b, lerp(0.08, 0.16, tip) * b], 0.1 + t * 0.7, 1.2); }
  T.tea = finish(L, 4, aniso); yield 'tea';
  // bark, plaster, clay tiles, corrugated iron and masonry
  L = fill(layer(), (x, y) => { const w = fbm(x * 5, y * 5, 3, 5, 61), rd = Math.abs(noise(x * 26 + w * 3, y * 5, 0, 62) * 2 - 1), e = smooth(0, 0.06, Math.min(x, 1 - x)), n = fbm(x * 30, y * 30, 3, 30, 63), h = lerp(0.5, rd, e); const c = mix3([0.17, 0.13, 0.1], [0.46, 0.4, 0.33], h * 0.7 + n * 0.3); return [...c, h * 0.8 + n * 0.2]; });
  T.bark = finish(L, 5, aniso);
  L = fill(layer(), (x, y) => { const n = fbm(x * 5, y * 5, 6, 5, 71), st = smooth(0.52, 0.75, fbm(x * 9, y * 3, 4, 0, 72)) * smooth(0, 0.1, Math.min(x, 1 - x, y, 1 - y)), g = fbm(x * 60, y * 60, 2, 60, 73); return [0.9 - st * 0.22 - n * 0.1, 0.88 - st * 0.24 - n * 0.1, 0.83 - st * 0.3 - n * 0.1, 0.5 + g * 0.18 + n * 0.12]; });
  T.plaster = finish(L, 2.2, aniso); yield 'plaster';
  L = fill(layer(), (x, y) => { const row = Math.floor(y * 12), fy = y * 12 - row, col = Math.floor(x * 14 + (row % 2) * 0.5), fx = x * 14 + (row % 2) * 0.5 - col, k = hash(col % 14, row, 81), n = fbm(x * 24, y * 24, 3, 24, 82), arch = 1 - (fx * 2 - 1) ** 2, moss = smooth(0.55, 0.75, fbm(x * 6, y * 6, 4, 6, 83)); let c = mix3([0.44, 0.19, 0.11], [0.66, 0.34, 0.2], k * 0.6 + n * 0.4); c = mix3(c, [0.28, 0.27, 0.17], moss * 0.55); const lip = smooth(0, 0.16, fy) * 0.55 + 0.45; return [c[0] * lip, c[1] * lip, c[2] * lip, arch * 0.42 + (1 - fy) * 0.38 * lip + n * 0.1]; });
  T.tiles = finish(L, 7, aniso);
  L = fill(layer(), (x, y) => { const w = 0.5 + 0.5 * Math.cos(x * 6.283 * 14), n = fbm(x * 6, y * 6, 5, 6, 91), rust = smooth(0.48, 0.68, fbm(x * 4, y * 4, 5, 4, 92)); let c = mix3([0.5, 0.51, 0.5], [0.68, 0.69, 0.68], n); c = mix3(c, mix3([0.4, 0.2, 0.1], [0.55, 0.3, 0.16], n), rust * 0.85); return [...c, w * 0.7 + n * 0.08]; });
  T.tin = finish(L, 7, aniso); yield 'tin';
  L = fill(layer(), (x, y) => { const n = fbm(x * 8, y * 8, 4, 8, 101), [a, b, id] = cells(x * 7 + n * 0.25, y * 9, 63, 102), mort = smooth(0.09, 0.02, b - a), moss = smooth(0.52, 0.7, fbm(x * 5, y * 5, 4, 5, 103)); let c = mix3([0.36, 0.34, 0.31], [0.6, 0.57, 0.52], id * 0.7 + n * 0.3); c = mix3(c, [0.29, 0.34, 0.15], moss * 0.6); c = mix3(c, [0.25, 0.23, 0.2], mort * 0.8); const e = smooth(0, 0.03, Math.min(x, 1 - x, y, 1 - y)); return [...c, lerp(0.4, 0.75 - mort * 0.6 + n * 0.2, e)]; });
  T.stone = finish(L, 5, aniso); yield 'stone';
  const M = 256, d = new Uint8Array(M * M * 4);
  for (let y = 0, i = 0; y < M; y++) for (let x = 0; x < M; x++, i += 4) { const a = x / M, b = y / M; d[i] = fbm(a * 4, b * 4, 6, 4, 111) * 255; d[i + 1] = fbm(a * 9, b * 9, 5, 9, 112) * 255; d[i + 2] = fbm(a * 20, b * 20, 4, 20, 113) * 255; d[i + 3] = noise(a * 80, b * 80, 80, 114) * 255; }
  T.noise = tile(d, M, 1, false); yield 'noise';
  T.leaves = foliage(q.atlas, aniso); return T;
}

/** Cells of the 4 x 4 foliage atlas. */
export const LEAF = { broad: 0, fine: 1, cloud: 2, fern: 3, frond: 4, banana: 5, grass: 6, tea: 7, bloom: 8, lantana: 9, reed: 10, moss: 11, gum: 12, ground: 13, silver: 14, dry: 15 };
export const leafUV = c => { const e = 0.004; return [(c % 4) / 4 + e, 1 - ((c >> 2) + 1) / 4 + e, (c % 4 + 1) / 4 - e, 1 - (c >> 2) / 4 - e]; };
function foliage(size, aniso) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true }), S = size / 4, r = rng(909), mean = [];
  const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
  function leaf(x, y, ang, len, wid, h, s, l, ribs = false) {
    g.save(); g.translate(x, y); g.rotate(ang); const f = g.createLinearGradient(0, -wid, 0, wid); f.addColorStop(0, hsl(h, s, l * 1.22)); f.addColorStop(0.48, hsl(h, s, l)); f.addColorStop(0.53, hsl(h + 4, s, l * 0.7)); f.addColorStop(1, hsl(h + 2, s, l * 0.92)); g.fillStyle = f;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.2, -wid * 1.15, len * 0.68, -wid, len, 0); g.bezierCurveTo(len * 0.68, wid, len * 0.2, wid * 1.15, 0, 0); g.fill();
    g.strokeStyle = hsl(h - 8, s * 0.8, l * 1.55, 0.7); g.lineWidth = Math.max(0.5, wid * 0.08); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.95, 0);
    if (ribs) for (let i = 1; i < 8; i++) { const a = len * i / 9; g.moveTo(a, 0); g.lineTo(a + len * 0.08, -wid * 0.55 * Math.sin(i / 8 * 3)); g.moveTo(a, 0); g.lineTo(a + len * 0.08, wid * 0.55 * Math.sin(i / 8 * 3)); } g.stroke(); g.restore();
  }
  const twig = (x0, y0, x1, y1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * S * 0.1, (y0 + y1) / 2, x1, y1); g.stroke(); };
  /** Rounded spray of leaves on twigs, dark inside and bright outside. */
  const spray = (n, len, wid, h, s, l, vary = 14, R = 0.4) => {
    for (let i = 0; i < 11; i++) { const a = r() * 6.28, d = S * R * (0.5 + r() * 0.4); twig(S / 2, S * 0.52, S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * 0.007, '#40331f'); }
    for (let i = 0; i < n; i++) { const t = i / n, a = r() * 6.28, d = Math.sqrt(r()) * S * R * (0.8 + 0.25 * Math.sin(a * 5 + 1)), b = lerp(0.5, 1.2, t) * (0.85 + r() * 0.3); leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.9, S * len * (0.7 + r() * 0.5), S * wid * (0.8 + r() * 0.4), h + (r() - 0.5) * vary, s, l * b); }
  };
  const cell = (c, avg, fn) => { mean[c] = avg; g.save(); g.beginPath(); g.rect((c % 4) * S + 1, (c >> 2) * S + 1, S - 2, S - 2); g.clip(); g.translate((c % 4) * S, (c >> 2) * S); fn(); g.restore(); };
  const blades = (n, h, s, l, spread, w, seed = 0) => { for (let i = 0; i < n; i++) { const x = S * (0.5 + (r() - 0.5) * spread * 0.55), H = S * (0.4 + r() * 0.56), dx = (r() - 0.5) * S * spread * 0.8, b = l * (0.55 + 0.7 * i / n), gr = g.createLinearGradient(0, S, 0, S - H); gr.addColorStop(0, hsl(h, s, b * 0.45)); gr.addColorStop(1, hsl(h - 14 * r(), s, b * 1.35)); g.fillStyle = gr; g.beginPath(); g.moveTo(x - S * w, S); g.quadraticCurveTo(x - S * w + dx * 0.25, S - H * 0.6, x + dx, S - H); g.quadraticCurveTo(x + S * w + dx * 0.3, S - H * 0.55, x + S * w, S); g.fill(); if (seed && i % 4 === 0) leaf(x + dx, S - H, -1.57 + dx / S, -S * 0.12, S * 0.014, 42, 40, 52); } };
  cell(0, [58, 78, 30], () => spray(150, 0.15, 0.036, 98, 40, 25)); cell(1, [70, 88, 38], () => spray(560, 0.055, 0.013, 86, 36, 29)); cell(2, [62, 72, 36], () => spray(360, 0.062, 0.021, 80, 32, 25, 40)); cell(12, [84, 98, 66], () => spray(210, 0.16, 0.016, 92, 22, 36, 16)); cell(14, [92, 106, 78], () => spray(300, 0.13, 0.011, 88, 18, 40, 12)); cell(15, [110, 82, 44], () => spray(130, 0.11, 0.03, 36, 46, 34, 20));
  cell(3, [52, 84, 26], () => { twig(S / 2, S, S / 2, S * 0.03, S * 0.013, '#5b4a24'); for (let i = 0; i < 27; i++) for (const q of [-1, 1]) { const y = S * (0.95 - i * 0.034), L = S * 0.46 * Math.sin(Math.PI * ((i + 4) / 32) ** 0.8), a = q > 0 ? -0.32 : Math.PI + 0.32; for (let k = 0; k < 12; k++) { const t = k / 12, px = S / 2 + Math.cos(a) * L * t, py = y + Math.sin(a) * L * t; leaf(px, py, a - q * 0.9, S * 0.04 * (1.1 - t), S * 0.008, 96, 46, 24 + r() * 9); leaf(px, py, a + q * 0.9, S * 0.04 * (1.1 - t), S * 0.008, 100, 46, 21 + r() * 8); } } });
  cell(4, [80, 96, 40], () => { twig(S / 2, S, S / 2, S * 0.02, S * 0.016, '#8a8446'); for (let i = 0; i < 27; i++) for (const q of [-1, 1]) { const y = S * (0.97 - i * 0.0345), L = S * 0.5 * Math.sin(Math.PI * ((i + 4) / 34) ** 0.75); leaf(S / 2, y, q > 0 ? -0.62 : Math.PI + 0.62, L, S * 0.0125, 82, 42, 25 + r() * 12); } });
  cell(5, [84, 118, 44], () => { leaf(S / 2, S * 0.99, -Math.PI / 2, S * 0.97, S * 0.2, 88, 50, 34, true); g.strokeStyle = '#b9c47a'; g.lineWidth = S * 0.014; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, S * 0.05); g.stroke(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 13; i++) { const q = i % 2 ? 1 : -1, y = S * (0.12 + r() * 0.72); g.beginPath(); g.moveTo(S * (0.5 + q * 0.03), y); g.lineTo(S * (0.5 + q * 0.34), y - S * 0.07); g.lineTo(S * (0.5 + q * 0.34), y - S * (0.045 - r() * 0.03)); g.fill(); } });
  cell(6, [72, 90, 34], () => blades(90, 84, 44, 31, 0.95, 0.009)); cell(10, [112, 112, 58], () => blades(80, 66, 38, 40, 0.9, 0.007, 1));
  cell(7, [62, 104, 34], () => { for (let i = 0; i < 9; i++) { const x = S * (0.5 + (i - 4) * 0.085), H = S * (0.55 + r() * 0.35); twig(S * 0.5 + (x - S / 2) * 0.5, S, x, S - H, S * 0.009, '#5d6a2c'); for (let k = 0; k < 9; k++) { const t = 0.2 + k / 10, tip = k > 6 ? 1 : 0; for (const q of [-1, 1]) leaf(lerp(S * 0.5 + (x - S / 2) * 0.5, x, t), S - H * t, -1.57 + q * (1.05 - t * 0.55), S * (0.17 - t * 0.055), S * 0.034, tip ? 78 : 102, tip ? 62 : 46, tip ? 42 : 24 + r() * 8); } } });
  cell(8, [66, 74, 38], () => { spray(190, 0.12, 0.03, 90, 34, 23, 14); for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = S * 0.32 * Math.sqrt(r()); for (let k = 0; k < 16; k++) leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, r() * 6.3, S * 0.055, S * 0.019, 350, 74, 36 + r() * 16); } });
  cell(9, [66, 86, 36], () => { spray(170, 0.12, 0.04, 96, 40, 26, 14); for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = S * 0.36 * Math.sqrt(r()), h = pick2([28, 46, 335, 12]); for (let k = 0; k < 12; k++) { g.fillStyle = hsl(h + r() * 14, 88, 58 + r() * 12); g.beginPath(); g.arc(S / 2 + Math.cos(a) * d + (r() - 0.5) * S * 0.045, S / 2 + Math.sin(a) * d + (r() - 0.5) * S * 0.04, S * 0.0075, 0, 7); g.fill(); } } });
  cell(11, [96, 104, 66], () => { for (let i = 0; i < 260; i++) { const x = r() * S, L = S * (0.2 + r() * 0.75) * (1 - Math.abs(x / S - 0.5) * 1.4); g.strokeStyle = hsl(74 + r() * 20, 24, 26 + r() * 22); g.lineWidth = S * 0.005; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * S * 0.09, L * 0.4, x - (r() - 0.5) * S * 0.09, L * 0.7, x + (r() - 0.5) * S * 0.06, L); g.stroke(); } });
  cell(13, [60, 86, 32], () => { for (let i = 0; i < 26; i++) { const a = -1.57 + (r() - 0.5) * 2.7, d = S * (0.15 + r() * 0.35); twig(S / 2, S, S / 2 + Math.cos(a) * d, S * 0.95 + Math.sin(a) * d, S * 0.007, '#4c5a2a'); leaf(S / 2 + Math.cos(a) * d, S * 0.95 + Math.sin(a) * d, a + (r() - 0.5) * 0.7, S * (0.16 + r() * 0.12), S * (0.05 + r() * 0.03), 104, 44, 22 + r() * 13, true); } });
  function pick2(a) { return a[r() * a.length | 0]; }
  // fill the gaps with the average leaf colour, so mip levels do not turn the edges black
  const im = g.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4, o = ((size - 1 - y) * size + x) * 4, a = im[i + 3] / 255, m = mean[(y / S | 0) * 4 + (x / S | 0)]; for (let k = 0; k < 3; k++) out[o + k] = im[i + k] * a + m[k] * (1 - a); out[o + 3] = im[i + 3]; }
  const t = new THREE.DataTexture(out, size, size); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
