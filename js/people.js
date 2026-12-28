// People: one anatomical recipe driven by joint positions, dressed as the rider, villagers and tea pluckers.
import { THREE, lin } from './gfx.js?v=car5';
import { vol, meshVolumes, ball, join } from './sdf.js?v=car5';
import { makeRig } from './rig.js?v=car5';
import { lerp, damp } from './math.js?v=car5';
import { JACKET, HELMET, SKIN as TONE, tidy } from './looks.js?v=car5';

export const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, shL: 5, elL: 6, wrL: 7, shR: 8, elR: 9, wrR: 10, hiL: 11, knL: 12, anL: 13, hiR: 14, knR: 15, anR: 16 };
const both = (l, r = p => [-p[0], p[1], p[2]]) => [...l, ...l.map(r)];
/** Modelled on the saddle, so bent knees and elbows keep their shape. */
export const RIDE = [[0, 0.97, -0.21], [0, 1.09, -0.15], [0, 1.27, -0.035], [0, 1.445, 0.07], [0, 1.535, 0.115], ...both([[0.172, 1.405, 0.035], [0.27, 1.2, 0.165], [0.285, 1.065, 0.345]]), ...both([[0.087, 0.945, -0.175], [0.105, 0.69, 0.165], [0.118, 0.33, -0.05]])];
const STAND = [[0, 0.93, 0], [0, 1.06, 0.005], [0, 1.24, 0], [0, 1.43, -0.012], [0, 1.53, 0], ...both([[0.168, 1.385, -0.01], [0.215, 1.12, -0.03], [0.245, 0.885, 0.035]]), ...both([[0.088, 0.9, 0], [0.096, 0.49, 0.015], [0.1, 0.085, -0.02]])];

const SKIN = [lin('#6b4226'), lin('#7d4e2e'), lin('#5a3620'), lin('#8a5a38')];
export const LOOKS = {
  rider: { skin: 1, shirt: lin('#59626a'), trim: lin('#c23a16'), shorts: lin('#3b4a63'), shoe: lin('#1d1b19'), glove: lin('#1b1b1c'), helmet: lin('#ece9e0'), stripe: lin('#c23a16') },
  plucker: { skin: 0, fem: 1, top: lin('#c4483a'), skirt: lin('#3f6b8c'), scarf: lin('#d8b34a'), basket: 1 }, plucker2: { skin: 2, fem: 1, top: lin('#6a8f4a'), skirt: lin('#a8473a'), scarf: lin('#e4ddd0'), basket: 1 },
  saree: { skin: 1, fem: 1, top: lin('#7a2f6b'), skirt: lin('#d08a2e'), sash: lin('#d08a2e') }, saree2: { skin: 3, fem: 1, top: lin('#f0e8da'), skirt: lin('#2f7f78'), sash: lin('#2f7f78') },
  sarong: { skin: 0, shirt: lin('#e6e0d2'), skirt: lin('#3d5f86'), band: lin('#a33a2c') }, sarong2: { skin: 2, shirt: lin('#7f98a6'), skirt: lin('#8c5a34'), band: lin('#e0c060'), grey: 1 },
  police: { skin: 1, uniform: 1, shirt: lin('#a08a5c'), shorts: lin('#8a7449'), shoe: lin('#17130f'), belt: lin('#e9e4d6'), cap: lin('#7c683f') },
};
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Standing bodies are modelled with the arms held out, so sleeves never join the shirt; animateStander lets them hang. */
const SPREAD = STAND.map((p, i) => { const s = i >= 5 && i < 11 ? (i - 5) / 3 | 0 : -1; if (s < 0 || (i - 5) % 3 === 0) return p; const o = STAND[5 + s * 3], a = s ? -0.75 : 0.75, x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * Math.cos(a) - y * Math.sin(a), o[1] + x * Math.sin(a) + y * Math.cos(a), p[2]]; });

/** The dress of a player: see looks.js. */
function dressed(look) { const o = tidy(look), [a, b] = JACKET[o.jacket].map(lin), t = o.gear; return { ...LOOKS.rider, style: t, fem: o.who === 'f' ? 1 : 0, skin: TONE[o.skin], shirt: a, trim: b, helmet: lin(HELMET[o.helmet]), stripe: b, shorts: lin(t === 'town' ? '#2f3f5c' : t === 'trail' ? '#3a3d40' : '#232527'), glove: lin(t === 'town' ? '#5b3d26' : '#1b1b1c'), shoe: lin(t === 'town' ? '#4a3020' : '#1d1b19') }; }
function sculpt(kind, coarse, look) {
  const L = kind === 'rider' ? dressed(look) : LOOKS[kind], ride = L.style, open = ride === 'town', jk = open ? 1 : 1.25, J = kind === 'rider' ? RIDE : SPREAD, sk = SKIN[L.skin], f = L.fem ? 0.9 : 1, cloth = L.shirt || L.top, V = [], C = (b, a, c, r0, r1, col, o) => V.push(vol(b, a, c, r0, r1, col, { m: kind === 'rider' && (b < 3 && b > 0 || b === 5 || b === 6 || b === 8 || b === 9) ? jk : 1, k: 0.02, bias: 0.004, ...o })), K = (b, a, c, r0, r1, o) => V.push(vol(b, a, c, r0, r1, sk, o));
  const up = new THREE.Vector3(...J[2]).sub(new THREE.Vector3(...J[0])).normalize(), T = (p, x, y, z) => { const s = [0, -up.z, up.y]; return [p[0] + x, p[1] + up.y * y + s[1] * z, p[2] + up.z * y + s[2] * z]; }; // torso frame: x across, y along the spine, z to the front
  // torso and clothes
  C(0, T(J[0], 0, -0.02, 0), T(J[0], 0, 0.05, 0), 0.118 * f, 0.112 * f, L.shorts || L.skirt, { wide: 1.32, deep: 0.98, k: 0.05 });
  C(1, T(J[1], 0, -0.03, 0), T(J[1], 0, 0.08, 0), 0.105 * f, 0.112 * f, cloth, { wide: 1.26, deep: 0.9, k: 0.05, fold: 0.002 });
  C(2, T(J[2], 0, -0.05, 0), T(J[2], 0, 0.085, -0.005), 0.122 * f, 0.118 * f, cloth, { wide: 1.34 * (L.fem ? 0.92 : 1), deep: 0.88, k: 0.06 });
  if (L.fem) for (const s of [1, -1]) C(2, T(J[2], s * 0.062, 0.02, 0.052), T(J[2], s * 0.062, 0.015, 0.058), 0.054, 0.052, cloth, { k: 0.08 });
  C(2, T(J[2], 0.1, 0.13, -0.02), T(J[2], -0.1, 0.13, -0.02), 0.056 * f, 0.056 * f, cloth, { k: 0.05 });
  if (kind === 'rider') { // riding jacket: collar, chest panel, armour at the shoulders
    C(3, add(J[3], [0, -0.035, -0.012]), add(J[3], [0, 0.012, 0]), 0.07 * f, 0.062 * f, L.shirt.map(v => v * 0.7), { k: 0.02 }); C(2, T(J[2], 0, 0.1, -0.115), T(J[2], 0, -0.02, -0.105), 0.055, 0.045, cloth, { wide: 1.5, deep: 0.5, k: 0.03 }); C(0, T(J[0], 0, 0.055, 0), T(J[0], 0, 0.085, 0), 0.122 * f, 0.122 * f, L.shirt.map(v => v * 0.75), { wide: 1.3, deep: 0.98, k: 0.012, bias: 0.006 });
    if (L.fem) C(0, T(J[0], 0, 0, -0.012), T(J[0], 0, -0.03, 0), 0.114, 0.112, L.shorts, { wide: 1.4, deep: 0.98, k: 0.05 }); if (open) { C(3, add(J[3], [0, -0.022, 0.004]), add(J[3], [0, 0.012, 0.01]), 0.074 * f, 0.064 * f, L.trim, { m: 1, k: 0.01, bias: 0.012, fold: 0.0015 }); C(2, add(J[3], [0.012, -0.05, 0.062]), add(J[3], [-0.012, -0.05, 0.062]), 0.019, 0.019, L.trim, { m: 1, k: 0.012, bias: 0.01 }); } // a scarf
  }
  K(3, add(J[3], [0, -0.03, -0.01]), add(J[4], [0, 0.02, 0]), 0.052 * f, 0.048 * f, { k: 0.03 });
  // limbs
  for (const s of [0, 1]) {
    const sh = J[5 + s * 3], el = J[6 + s * 3], wr = J[7 + s * 3], hi = J[11 + s * 3], kn = J[12 + s * 3], an = J[13 + s * 3], b = 5 + s * 3, l = 11 + s * 3, x = s ? -1 : 1;
    C(b, sh, mix(sh, el, 0.62), 0.064 * f, 0.056 * f, cloth, { k: 0.045, fold: 0.0015 }); K(b, mix(sh, el, 0.5), el, 0.045 * f, 0.038 * f); K(b, mix(sh, el, 0.35), mix(sh, el, 0.6), 0.048 * f, 0.046 * f, { k: 0.03 });
    K(b + 1, el, mix(el, wr, 0.35), 0.039 * f, 0.042 * f); K(b + 1, mix(el, wr, 0.3), wr, 0.041 * f, 0.027 * f); if (kind === 'rider') { C(b, mix(sh, el, 0.5), el, 0.057, 0.054, cloth, { k: 0.03, fold: 0.002 }); C(b + 1, el, mix(el, wr, 0.4), 0.054, 0.05, cloth, { k: 0.03, fold: 0.002 }); C(b + 1, mix(el, wr, 0.35), mix(el, wr, 0.84), 0.05, 0.041, cloth, { k: 0.02, fold: 0.002 }); C(b + 2, mix(el, wr, 0.78), mix(el, wr, 0.98), 0.044, 0.038, L.glove, { k: 0.01, bias: 0.004 }); }
    if (kind === 'rider') { // fist closed round the grip, which runs along x
      const h = add(wr, [0, -0.012, 0.035]); C(b + 2, wr, h, 0.036, 0.036, L.glove, { k: 0.02, wide: 1.3 }); for (let i = 0; i < 4; i++) { const px = h[0] + x * (0.03 - i * 0.02); C(b + 2, [px, h[1] + 0.012, h[2] + 0.012], [px, h[1] - 0.004, h[2] + 0.042], 0.0135, 0.013, L.glove, { k: 0.007, bias: 0 }); C(b + 2, [px, h[1] - 0.004, h[2] + 0.042], [px, h[1] - 0.034, h[2] + 0.034], 0.013, 0.0115, L.glove, { k: 0.007, bias: 0 }); } C(b + 2, [h[0] - x * 0.035, h[1], h[2]], [h[0] - x * 0.045, h[1] - 0.02, h[2] + 0.04], 0.014, 0.012, L.glove, { k: 0.01 });
    } else { const h = add(wr, [x * 0.006, -0.075, 0.012]); K(b + 2, wr, h, 0.024, 0.03, { k: 0.02, wide: 0.62, deep: 1.1 }); for (let i = 0; i < 4; i++) K(b + 2, add(h, [0, -0.01, -0.024 + i * 0.016]), add(h, [-x * 0.008, -0.078 + Math.abs(i - 1.5) * 0.009, -0.02 + i * 0.016]), 0.0095, 0.0075, { k: 0.007 }); K(b + 2, add(wr, [0, -0.03, 0.025]), add(wr, [-x * 0.01, -0.085, 0.05]), 0.0105, 0.0085, { k: 0.012 }); }
    if (L.uniform) { C(l, mix(hi, kn, 0.5), kn, 0.082, 0.068, L.shorts, { k: 0.03, fold: 0.002 }); C(l + 1, kn, add(an, [0, 0.03, 0]), 0.068, 0.058, L.shorts, { k: 0.03, fold: 0.003 }); C(l + 2, add(an, [0, -0.045, -0.045]), add(an, [x * 0.006, -0.056, 0.13]), 0.043, 0.035, L.shoe, { k: 0.02, wide: 1.12, deep: 0.92 }); C(b, mix(sh, el, 0.1), add(mix(sh, el, 0.16), [0, 0.004, 0]), 0.069, 0.069, L.cap, { k: 0.01, bias: 0.004 }); }
    if (!L.skirt) { C(l, hi, mix(hi, kn, 0.8), 0.098, 0.078, L.shorts, { k: 0.05, fold: 0.002 }); C(l, mix(hi, kn, 0.7), mix(hi, kn, 0.86), 0.08, 0.078, L.shorts, { k: 0.02, fold: 0.002 }); }
    K(l, hi, kn, 0.078, 0.05, { k: 0.04 }); if (kind === 'rider') { C(l, mix(hi, kn, 0.6), kn, 0.084, 0.068, L.shorts, { k: 0.03, fold: 0.002 }); C(l + 1, kn, mix(kn, an, 0.5), 0.068, 0.064, L.shorts, { k: 0.03, fold: 0.003 }); C(l + 1, mix(kn, an, 0.42), mix(kn, an, 0.98), 0.066, 0.05, L.shoe, { k: 0.012, bias: 0.006 }); } K(l + 1, kn, mix(kn, an, 0.1), 0.05, 0.047, { k: 0.03 }); const cd = new THREE.Vector3(...an).sub(new THREE.Vector3(...kn)).normalize(), back = [0, cd.z * 0.022, -Math.abs(cd.y) * 0.022]; // calf muscle sits behind the shin
    K(l + 1, add(mix(kn, an, 0.18), back), add(mix(kn, an, 0.4), back), 0.045, 0.044, { k: 0.04 }); K(l + 1, kn, an, 0.042, 0.029, { k: 0.03 });
    const F = (z, y, xx = 0) => add(an, [x * xx, y, z]);
    if (kind === 'rider') { C(l + 2, F(-0.045, -0.045), F(0.03, -0.045), 0.043, 0.043, L.shoe, { k: 0.03 }); C(l + 2, F(0.03, -0.052), F(0.135, -0.062, 0.006), 0.043, 0.037, L.shoe, { k: 0.03, wide: 1.15, deep: 0.9 }); C(l + 2, F(-0.05, -0.078), F(0.14, -0.082, 0.006), 0.036, 0.036, lin('#26231f'), { k: 0.008, wide: 1.1, deep: 0.38, bias: 0.001 }); C(l + 2, F(-0.01, 0.03), F(0.01, -0.02), 0.047, 0.045, L.shoe, { k: 0.02 }); }
    else { K(l + 2, F(-0.03, -0.045), F(0.06, -0.052), 0.032, 0.03, { k: 0.03 }); K(l + 2, F(0.05, -0.055), F(0.135, -0.066, 0.008), 0.03, 0.019, { k: 0.03, wide: 1.35, deep: 0.85 }); }
  }
  if (L.skirt) { const hem = L.fem ? 0.14 : 0.24; for (const s of [1, -1]) { C(s > 0 ? 11 : 14, [s * 0.055, 0.92, 0], [s * 0.062, 0.5, 0.01], 0.112, 0.112, L.skirt, { k: 0.06, fold: 0.003 }); C(s > 0 ? 12 : 15, [s * 0.062, 0.52, 0.01], [s * 0.062, hem + 0.06, 0], 0.11, 0.108, L.skirt, { k: 0.06, fold: 0.005 }); } C(0, [0, 0.99, 0], [0, 1.01, 0], 0.112, 0.11, L.band || L.skirt, { wide: 1.28, deep: 1, k: 0.02, bias: 0.008 }); }
  if (L.uniform) { C(0, [0, 1.005, 0], [0, 1.03, 0], 0.115, 0.115, L.belt, { wide: 1.3, deep: 0.95, k: 0.008, bias: 0.01 }); C(2, [0.1, 1.44, 0.03], [-0.11, 1.04, 0.075], 0.016, 0.016, L.belt, { k: 0.008, bias: 0.022, deep: 0.6 }); for (const s of [1, -1]) C(2, [s * 0.07, 1.3, 0.1], [s * 0.07, 1.26, 0.105], 0.034, 0.034, L.cap, { k: 0.008, bias: 0.004, deep: 0.5 }); }
  if (L.sash) { C(2, [0.12, 1.42, 0.02], [-0.1, 1.12, 0.09], 0.05, 0.06, L.sash, { wide: 1.4, deep: 0.55, k: 0.02, bias: 0.012, fold: 0.002 }); C(2, [0.12, 1.42, 0], [0.11, 0.95, -0.12], 0.052, 0.07, L.sash, { wide: 1.4, deep: 0.45, k: 0.02, bias: 0.012, fold: 0.003 }); }
  if (L.basket) { const br = lin('#a87b42'); V.push(vol(2, [0, 1.36, -0.23], [0, 1.02, -0.215], 0.15, 0.105, br, { m: 1, k: 0.01, fold: 0.003, bias: 0.01 }), vol(2, [0, 1.42, -0.23], [0, 1.47, -0.23], 0.13, 0.12, lin('#6f9a3a'), { m: 3, k: 0.03 })); C(4, [0, 1.655, 0.05], [0, 1.4, -0.12], 0.014, 0.014, br, { k: 0.005 }); }
  // trim is meshed on its own, so its edges stay crisp: shoulder armour
  const TR = []; if (kind === 'rider') for (const s of [0, 1]) { const sh = J[5 + s * 3], el = J[6 + s * 3], hi = J[11 + s * 3], kn = J[12 + s * 3], an = J[13 + s * 3], x = s ? -1 : 1, Z = (b, a, c, r0, r1, col, o) => TR.push(vol(b, a, c, r0, r1, col, { m: 1, k: 0.01, ...o }));
    if (ride === 'trail') { Z(12 + s * 3, add(kn, [0, 0.03, 0.03]), add(mix(kn, an, 0.3), [0, 0.01, 0.03]), 0.062, 0.05, L.trim, { deep: 0.9 }); if (!s) { const gc = lin('#1f2123'), zc = L.fem ? 0.022 : 0; for (const q of [1, -1]) Z(2, T(J[2], q * 0.048, 0.09, 0.082 + zc * 0.5), T(J[2], q * 0.046, 0.0, 0.094 + zc), 0.062, 0.058, gc, { wide: 1.1, deep: 0.55, k: 0.03, m: 4 }); Z(2, T(J[2], 0, -0.03, 0.092), T(J[2], 0, -0.09, 0.09), 0.066, 0.05, gc, { wide: 1.3, deep: 0.5, k: 0.02, m: 4 }); Z(2, T(J[2], 0.045, 0.085, 0.112 + zc), T(J[2], -0.045, 0.085, 0.112 + zc), 0.014, 0.014, L.trim, { deep: 0.6, m: 4 }); Z(2, T(J[2], 0, 0.1, -0.112), T(J[2], 0, -0.07, -0.112), 0.07, 0.05, gc, { wide: 1.35, deep: 0.5, k: 0.02, m: 4 }); } }
    if (ride !== 'town') Z(5 + s * 3, add(sh, [x * 0.012, 0.022, 0]), add(mix(sh, el, 0.2), [x * 0.01, 0.006, 0]), 0.066, 0.058, L.trim, { m: 1.02 }); }
  const body = meshVolumes(V, coarse ? (kind === 'rider' ? 0.016 : 0.023) : 0.0125, { skin: 0.022 });

  // head at a finer resolution, facing +z
  const h = J[4], H = [], Q = (a, c, r0, r1, col, o) => H.push(vol(4, add(h, a), add(h, c), r0, r1, col, { k: 0.018, ...o })), lip = sk.map((v, i) => v * [0.95, 0.6, 0.6][i]);
  Q([0, 0.1, -0.012], [0, 0.106, -0.022], 0.083, 0.081, sk, { wide: 0.92, deep: 1, k: 0.04 }); Q([0, 0.085, 0.03], [0, 0.11, 0.028], 0.063, 0.062, sk, { k: 0.04 }); Q([0, 0.032, 0.03], [0, 0.008, 0.055], 0.052, 0.027 * (L.fem ? 0.9 : 1.05), sk, { wide: 1.05, k: 0.03 });
  for (const s of [1, -1]) { Q([s * 0.036, 0.062, 0.058], [s * 0.045, 0.055, 0.044], 0.02, 0.022, sk, { k: 0.025 }); Q([s * 0.012, 0.101, 0.086], [s * 0.045, 0.1, 0.07], 0.0095, 0.009, sk, { k: 0.016 }); H.push(vol(4, add(h, [s * 0.03, 0.083, 0.094]), add(h, [s * 0.032, 0.083, 0.092]), 0.0145, 0.0145, sk, { cut: true, k: 0.012 })); Q([s * 0.02, 0.0935, 0.083], [s * 0.042, 0.0925, 0.076], 0.0065, 0.006, sk, { k: 0.006 }); Q([s * 0.076, 0.085, -0.008], [s * 0.079, 0.06, -0.004], 0.017, 0.011, sk, { wide: 0.45, k: 0.01 }); Q([s * 0.012, 0.047, 0.094], [s * 0.013, 0.047, 0.092], 0.0085, 0.0085, sk, { k: 0.008 }); }
  Q([0, 0.092, 0.087], [0, 0.056, 0.106], 0.0085, 0.0115, sk, { k: 0.012 }); Q([-0.017, 0.0235, 0.088], [0.017, 0.0235, 0.088], 0.0055, 0.0055, lip, { k: 0.006, bias: 0.002 }); Q([-0.013, 0.0135, 0.0865], [0.013, 0.0135, 0.0865], 0.0062, 0.0062, lip, { k: 0.006, bias: 0.002 }); Q([0, -0.06, -0.012], [0, 0.03, -0.01], 0.047 * f, 0.047 * f, sk, { k: 0.02 });
  const hair = L.grey ? lin('#a9a49b') : lin('#17120f'), G = (a, c, r0, r1, col, o) => Q(a, c, r0, r1, col, { m: 2, k: 0.01, bias: 0.002, ...o }), br = (s) => Q([s * 0.016, 0.1055, 0.0945], [s * 0.046, 0.107, 0.08], 0.0042, 0.003, hair, { m: 2, k: 0.003, bias: 0.004 }); br(1); br(-1);
  if (false) { // CAR: no helmet, driver shows hair/face: shell, chin bar, dark visor behind the opening, peak and stripe
    const S2 = [], q2 = (a, c, r0, r1, col, o) => S2.push(vol(4, add(h, a), add(h, c), r0, r1, col, { m: 4, k: 0.02, ...o })); q2([0, 0.098, -0.022], [0, 0.104, 0.006], 0.129, 0.127, L.helmet, { wide: 0.97, k: 0.03 }); q2([0, 0.03, -0.03], [0, 0.022, 0.012], 0.106, 0.103, L.helmet, { wide: 1.02, k: 0.05 });
    for (const s of [1, -1]) q2([s * 0.09, 0.022, 0.01], [s * 0.036, 0.006, 0.102], 0.04, 0.036, L.helmet, { k: 0.035 }); q2([0.034, 0.004, 0.102], [-0.034, 0.004, 0.102], 0.036, 0.036, L.helmet, { k: 0.035 });
    S2.push(vol(4, add(h, [0.05, 0.093, 0.125]), add(h, [-0.05, 0.093, 0.125]), 0.05, 0.05, sk, { cut: true, k: 0.005 })); for (const s of [1, -1]) S2.push(vol(4, add(h, [s * 0.055, 0.093, 0.105]), add(h, [s * 0.135, 0.097, 0.03]), 0.05, 0.032, sk, { cut: true, k: 0.005 })); for (const s of [0.02, -0.02]) S2.push(vol(4, add(h, [s, 0.002, 0.15]), add(h, [s * 1.5, 0.004, 0.147]), 0.007, 0.006, sk, { cut: true, k: 0.004 }));
    const S3 = [], q3 = (a, c, r0, r1, o) => S3.push(vol(4, add(h, a), add(h, c), r0, r1, L.stripe, { m: 4, k: 0.01, ...o })); if (!open) q3([0, 0.2, -0.105], [0, 0.224, -0.02], 0.024, 0.026, { wide: 1.5, deep: 0.36 }); q3([0, 0.224, -0.02], [0, 0.205, 0.075], 0.026, 0.03, { wide: 1.6, deep: 0.36 }); if (ride === 'trail') q3([0, 0.182, 0.085], [0, 0.192, 0.158], 0.052, 0.046, { wide: 1.65, deep: 0.13, k: 0.02 }); else if (open) q3([0, 0.165, 0.09], [0, 0.15, 0.135], 0.045, 0.035, { wide: 1.9, deep: 0.14, k: 0.02 });
    const visor = ball(4, add(h, [0, 0.094, 0.004]), 0.1262, () => [0.012, 0.014, 0.018], 5); for (let i = 0; i < visor.P.length; i += 3) visor.P[i] = (visor.P[i] - h[0]) * 0.95 + h[0]; const nk = [vol(3, add(h, [0, -0.07, -0.012]), add(h, [0, 0.01, -0.01]), 0.05, 0.052, L.shirt.map(v => v * 0.5), { m: 1, k: 0.02 })];
    const plait = L.fem ? [vol(4, add(h, [0, -0.01, -0.105]), add(h, [0, -0.1, -0.135]), 0.032, 0.028, hair, { m: 2, k: 0.015 }), vol(3, add(h, [0.004, -0.1, -0.135]), add(h, [-0.004, -0.19, -0.165]), 0.027, 0.016, hair, { m: 2, k: 0.012 })] : null;
    if (open) { // open-face helmet with a small peak: the face shows, held by a strap under the chin
      const S4 = [], q4 = (a, c, r0, r1, col, o) => S4.push(vol(4, add(h, a), add(h, c), r0, r1, col, { m: 4, k: 0.02, ...o })); q4([0, 0.1, -0.024], [0, 0.108, -0.008], 0.119, 0.117, L.helmet, { wide: 0.97, k: 0.03 }); q4([0, 0.035, -0.045], [0, 0.03, -0.03], 0.096, 0.092, L.helmet, { wide: 1.02, k: 0.05 });
      S4.push(vol(4, add(h, [0, 0.075, 0.125]), add(h, [0, -0.05, 0.12]), 0.094, 0.11, sk, { cut: true, k: 0.006 })); for (const s of [1, -1]) S4.push(vol(4, add(h, [s * 0.07, 0.06, 0.075]), add(h, [s * 0.075, -0.06, 0.06]), 0.045, 0.06, sk, { cut: true, k: 0.006 }), vol(4, add(h, [s * 0.083, 0.03, -0.005]), add(h, [s * 0.045, -0.012, 0.03]), 0.007, 0.007, L.shoe, { m: 1, k: 0.004 }));
      var parts = [meshVolumes(H.filter(v => v.m !== 2 || v.ra < 0.05), coarse ? 0.0085 : 0.006, { skin: 0.02 }), meshVolumes(S4, coarse ? 0.009 : 0.006, { skin: 0.02 }), meshVolumes(S3, coarse ? 0.0085 : 0.006, { skin: 0.02 })];
    } else parts = [meshVolumes(S2, coarse ? 0.009 : 0.006, { skin: 0.02 }), meshVolumes(S3, coarse ? 0.0085 : 0.006, { skin: 0.02 }), meshVolumes(nk, 0.014, { skin: 0.02 }), visor]; if (plait) parts.push(meshVolumes(plait, coarse ? 0.0105 : 0.007, { skin: 0.02 }));
  } else { G([0, 0.112, -0.03], [0, 0.112, -0.035], 0.0905, 0.09, hair, { wide: 0.95, k: 0.006 }); H.push(vol(4, add(h, [0, 0.085, 0.085]), add(h, [0, 0.03, 0.07]), 0.058, 0.075, sk, { cut: true, k: 0.004 }));
    const face = H.filter(v => !(v.m === 2 && v.ra > 0.05) && !(v.cut && v.k === 0.004)), hr = H.filter(v => (v.m === 2 && v.ra > 0.05) || (v.cut && v.k === 0.004)); if (L.fem) hr.push(vol(4, add(h, [0, 0.07, -0.13]), add(h, [0, 0.055, -0.135]), 0.042, 0.04, hair, { m: 2, k: 0.02 })); if (L.scarf) { hr.length = 0; hr.push(vol(4, add(h, [0, 0.115, -0.022]), add(h, [0, 0.115, -0.03]), 0.097, 0.096, L.scarf, { m: 1, fold: 0.002 }), vol(4, add(h, [0, 0.06, -0.1]), add(h, [0, -0.08, -0.11]), 0.05, 0.075, L.scarf, { m: 1, k: 0.05, deep: 0.5, fold: 0.003 }), vol(4, add(h, [0, 0.075, 0.085]), add(h, [0, 0.03, 0.07]), 0.062, 0.08, sk, { cut: true, k: 0.004 })); }
    if (L.cap) hr.push(vol(4, add(h, [0, 0.128, -0.018]), add(h, [0, 0.142, -0.016]), 0.097, 0.099, L.belt, { m: 1, k: 0.006 }), vol(4, add(h, [0, 0.182, -0.075]), add(h, [0, 0.2, 0.045]), 0.092, 0.092, L.cap, { m: 1, wide: 1.14, deep: 0.42, k: 0.014 }), vol(4, add(h, [0, 0.142, 0.07]), add(h, [0, 0.12, 0.122]), 0.054, 0.044, L.shoe, { m: 1, wide: 1.45, deep: 0.3, k: 0.004 }), vol(4, add(h, [0, 0.168, 0.088]), add(h, [0, 0.176, 0.088]), 0.014, 0.014, lin('#d8b44a'), { m: 4, k: 0.003 }));
    parts = [meshVolumes(face, coarse ? (kind === 'rider' ? 0.0085 : 0.0105) : 0.006, { skin: 0.02 }), meshVolumes(hr, coarse ? 0.0105 : 0.0065, { skin: 0.02 })]; }
  for (const s of [1, -1]) parts.push(ball(4, add(h, [s * 0.031, 0.0825, 0.0755]), 0.0118, p => (p[2] > 0.72 ? [0.012, 0.008, 0.006] : [0.3, 0.26, 0.22])));
  if (TR.length) parts.push(meshVolumes(TR, coarse ? 0.014 : 0.0105, { skin: 0.02 })); return { geo: join([body, ...parts]), J };
}
const cache = {}, worn = []; // the last few outfits stay ready, so changing back is instant
export function makePerson(kind, coarse = false, look = null) {
  const key = kind === 'rider' ? 'rider.' + Object.values(tidy(look)).slice(0, 5).join('.') : kind, c = cache[key] || (cache[key] = sculpt(kind, coarse, look)), R = makeRig(c.geo, c.J); R.kind = kind; R.key = key;
  if (kind === 'rider') { const i = worn.indexOf(key); if (i >= 0) worn.splice(i, 1); worn.push(key); if (worn.length > 10) { const old = worn.shift(); cache[old].geo.dispose(); delete cache[old]; } } return R;
}

const E = new THREE.Euler(), q = () => new THREE.Quaternion(), v = () => new THREE.Vector3(), tQ = q(), P = v(), pole = v(), H1 = v();
/** Standing people: breathing, waving, plucking. t = own time, act = 'idle' | 'wave' | 'pluck'. */
export function animateStander(R, t, act, w) {
  const b = R.bones, S = Math.sin, sway = S(t * 0.7) * 0.012; w = w ?? 1;
  const bend = act === 'pluck' ? 0.28 + S(t * 0.6) * 0.05 : 0.02;
  b[0].position.set(sway, 0.93 + S(t * 1.7) * 0.002 - bend * 0.03, -bend * 0.18); b[0].quaternion.setFromEuler(E.set(bend * 0.35, S(t * 0.33) * 0.05, sway * 0.6));
  R.follow(1, 0, tQ.setFromEuler(E.set(bend * 0.7, S(t * 0.33) * 0.06, 0))); R.follow(2, 1, tQ.setFromEuler(E.set(bend + S(t * 1.7) * 0.012, S(t * 0.4) * 0.08, 0))); R.follow(3, 2, tQ.setFromEuler(E.set(bend * 0.8, S(t * 0.4) * 0.12, 0))); const look = act === 'pluck' ? 0.25 : 0; R.follow(4, 3, tQ.setFromEuler(E.set(bend * 0.4 + look, act === 'wave' ? 0.1 * S(t) : S(t * 0.4) * 0.3, 0)));
  for (const s of [0, 1]) { const x = s ? -1 : 1, a = 5 + s * 3, l = 11 + s * 3; R.follow(a, 2); R.follow(l, 0);
    H1.fromArray(STAND[a + 2]).add(P.set(sway, S(t * 1.7 + s) * 0.004, S(t * 0.7 + s * 2) * 0.012)); pole.set(x * 0.6, 0, -1); let hq = q0i;
    if (act === 'wave' && s === 0) { H1.lerp(P.set(0.36 + S(t * 7) * 0.09, 1.72, 0.1), w); pole.set(1, -0.6, -0.2); hq = tQ.setFromEuler(E.set(-0.2, 0, Math.PI * 0.95 * w + S(t * 7) * 0.25)); }
    if (act === 'stop' && s === 1) { H1.lerp(P.set(-0.2 + S(t * 2.1) * 0.012, 1.74, 0.3), w); pole.set(-1, -0.3, 0.2); hq = tQ.setFromEuler(E.set(Math.PI * 0.92 * w, 0, 0)); }
    if (act === 'on' && s === 1) { const c = S(t * 5.4); H1.lerp(P.set(-0.34 + c * 0.05, 1.3 + c * 0.07, 0.3 - c * 0.16), w); pole.set(-1, -0.8, -0.2); hq = tQ.setFromEuler(E.set(1.9 + c * 0.5, 0, 0)); }
    if (act === 'pluck') { const ph = t * 5.2 + s * Math.PI, c = Math.max(0, S(ph)); H1.set(x * (0.14 + 0.05 * S(t * 1.1 + s * 2)), 0.9 + c * 0.13, 0.4 - c * 0.08); if (S(t * 0.9 + s * 3) > 0.93) H1.set(x * 0.2, 1.42, -0.1); pole.set(x, -0.3, -0.3); hq = tQ.setFromEuler(E.set(-1.1, 0, x * 0.3)); }
    R.reach(a, a + 1, a + 2, H1, pole); b[a + 2].quaternion.copy(hq);
    R.reach(l, l + 1, l + 2, R.rest[l + 2], pole.set(x * 0.15, 0, 1)); b[l + 2].quaternion.identity(); }
}
const q0i = q();
