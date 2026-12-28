// Dogs and cattle: sculpted volumes on a 20-bone skeleton. Paws are placed by gait and solved with IK, so feet do not skate.
import { THREE, lin } from './gfx.js?v=car1';
import { vol, meshVolumes, ball, join } from './sdf.js?v=car1';
import { makeRig } from './rig.js?v=car1';
import { clamp, lerp, smooth, damp, TAU } from './math.js?v=car1';

// bones: 0 pelvis 1 chest 2 neck 3 head 4 jaw 5 tail 6 tail tip 7 ears, then four legs of (upper, lower, paw): FL 8, FR 11, HL 14, HR 17
const DOGS = [{ coat: lin('#b07a45'), belly: lin('#e2cda6'), dark: lin('#4a2f1c') }, { coat: lin('#3a2c22'), belly: lin('#c79a62'), dark: lin('#1a1410') }];
const mirror = p => [-p[0], p[1], p[2]];

function dogSpec(i) {
  const c = DOGS[i], fur = { m: 3, k: 0.05 }, J = [[0, 0.5, -0.2], [0, 0.49, 0.17], [0, 0.56, 0.27], [0, 0.7, 0.37], [0, 0.675, 0.4], [0, 0.55, -0.31], [0, 0.66, -0.42], [0, 0.76, 0.35]];
  const F = [[0.075, 0.45, 0.2], [0.08, 0.25, 0.165], [0.08, 0.035, 0.19]], H = [[0.075, 0.47, -0.22], [0.085, 0.28, -0.155], [0.085, 0.035, -0.27]]; J.push(...F, ...F.map(mirror), ...H, ...H.map(mirror));
  const V = [], A = (b, p, q, r0, r1, col = c.coat, o) => V.push(vol(b, p, q, r0, r1, col, { ...fur, ...o }));
  A(1, [0, 0.475, 0.19], [0, 0.485, 0.02], 0.112, 0.105, c.coat, { wide: 0.82, deep: 1.12 }); A(0, [0, 0.495, 0.0], [0, 0.505, -0.21], 0.085, 0.088, c.coat, { wide: 0.86 }); A(1, [0, 0.4, 0.17], [0, 0.425, 0.0], 0.065, 0.05, c.belly, { k: 0.05, bias: 0.004 });
  A(2, [0, 0.53, 0.23], [0, 0.68, 0.335], 0.082, 0.06); A(2, [0, 0.47, 0.265], [0, 0.6, 0.335], 0.055, 0.04, c.belly, { bias: 0.003 });
  A(3, [0, 0.715, 0.365], [0, 0.71, 0.395], 0.064, 0.06, c.coat, { k: 0.03 }); A(3, [0, 0.695, 0.42], [0, 0.677, 0.515], 0.038, 0.024, c.belly, { k: 0.035 }); A(3, [0, 0.713, 0.42], [0, 0.693, 0.505], 0.024, 0.017, c.dark, { k: 0.02 }); A(4, [0, 0.665, 0.42], [0, 0.652, 0.495], 0.02, 0.013, c.belly, { k: 0.012 });
  for (const s of [1, -1]) { A(7, [s * 0.042, 0.752, 0.352], [s * 0.066, 0.822, 0.345], 0.026, 0.009, c.dark, { k: 0.02, wide: 1.15, deep: 0.4 }); A(3, [s * 0.034, 0.7, 0.385], [s * 0.03, 0.69, 0.415], 0.034, 0.028, c.coat, { k: 0.03 }); }
  A(5, [0, 0.545, -0.29], [0, 0.655, -0.41], 0.028, 0.022, c.coat, { k: 0.03 }); A(6, [0, 0.655, -0.415], [0, 0.745, -0.37], 0.024, 0.012, c.belly, { k: 0.02 });
  for (const s of [0, 1]) { const M = p => (s ? mirror(p) : p), f = 8 + s * 3, h = 14 + s * 3;
    A(f, M([0.07, 0.47, 0.17]), M(F[1]), 0.058, 0.03); A(f + 1, M(F[1]), M([0.08, 0.06, 0.178]), 0.028, 0.018); A(f + 2, M([0.08, 0.04, 0.178]), M([0.08, 0.02, 0.215]), 0.021, 0.02, c.belly, { k: 0.02 });
    A(h, M([0.065, 0.48, -0.2]), M(H[1]), 0.078, 0.038); A(h + 1, M(H[1]), M([0.085, 0.17, -0.275]), 0.034, 0.018); A(h + 1, M([0.085, 0.17, -0.275]), M([0.085, 0.05, -0.272]), 0.0185, 0.017); A(h + 2, M([0.085, 0.038, -0.275]), M([0.085, 0.02, -0.235]), 0.021, 0.02, c.belly, { k: 0.02 }); }
  const eye = p => (p[2] > 0.75 ? [0.01, 0.006, 0.004] : [0.13, 0.055, 0.015]); return { V, J, cell: 0.0095, skin: 0.022, extra: [ball(3, [0.031, 0.722, 0.424], 0.0088, eye), ball(3, [-0.031, 0.722, 0.424], 0.0088, eye), ball(3, [0, 0.687, 0.527], 0.0125, [0.012, 0.01, 0.01], 4)], len: 0.42, h: 0.5 };
}
function cowSpec(i) {
  const c = [{ a: lin('#c9b299'), b: lin('#efe4d2'), d: lin('#5a4536') }, { a: lin('#7a4a2c'), b: lin('#b98a5e'), d: lin('#2c1c14') }, { a: lin('#e6ded0'), b: lin('#f4eee2'), d: lin('#3a312b') }][i], fur = { m: 3, k: 0.12 };
  const J = [[0, 1.05, -0.5], [0, 1.02, 0.35], [0, 1.1, 0.62], [0, 1.22, 0.93], [0, 1.1, 1.05], [0, 1.18, -0.78], [0, 0.75, -0.86], [0, 1.3, 0.9]];
  const F = [[0.17, 0.92, 0.42], [0.175, 0.5, 0.44], [0.175, 0.08, 0.42]], H = [[0.17, 0.98, -0.55], [0.185, 0.6, -0.44], [0.185, 0.08, -0.62]]; J.push(...F, ...F.map(mirror), ...H, ...H.map(mirror));
  const V = [], A = (b, p, q, r0, r1, col = c.a, o) => V.push(vol(b, p, q, r0, r1, col, { ...fur, ...o }));
  A(0, [0, 1.0, -0.5], [0, 0.97, -0.05], 0.27, 0.3, c.a, { wide: 0.84 }); A(1, [0, 0.97, 0], [0, 1.0, 0.38], 0.3, 0.255, c.a, { wide: 0.82, deep: 1.05 }); A(1, [0, 1.25, 0.28], [0, 1.31, 0.33], 0.12, 0.085, c.a, { k: 0.14, wide: 0.75 }); A(0, [0, 1.2, -0.6], [0, 1.22, 0.1], 0.07, 0.06, c.a, { k: 0.16, wide: 0.8 }); A(0, [0, 0.72, -0.1], [0, 0.74, -0.4], 0.16, 0.13, c.b, { k: 0.12 }); A(0, [0, 0.66, -0.52], [0, 0.62, -0.46], 0.09, 0.06, lin('#d9a58c'), { k: 0.06, m: 0 });
  A(2, [0, 1.06, 0.5], [0, 1.2, 0.85], 0.19, 0.12, c.a, { wide: 0.7 }); A(2, [0, 0.82, 0.55], [0, 1.02, 0.82], 0.07, 0.05, c.b, { k: 0.1, wide: 0.4 });
  A(3, [0, 1.25, 0.9], [0, 1.2, 1.02], 0.115, 0.095, c.a, { k: 0.06, wide: 0.92 }); A(3, [0, 1.17, 1.05], [0, 1.08, 1.2], 0.082, 0.066, c.b, { k: 0.06 }); A(3, [0, 1.075, 1.215], [0, 1.07, 1.225], 0.066, 0.062, c.d, { k: 0.03, wide: 1.12 }); A(4, [0, 1.1, 1.04], [0, 1.03, 1.17], 0.05, 0.04, c.b, { k: 0.04 });
  const horn = lin('#8d8270'); for (const s of [1, -1]) { A(7, [s * 0.1, 1.29, 0.88], [s * 0.25, 1.25, 0.84], 0.045, 0.02, c.a, { k: 0.03, wide: 1, deep: 0.5, side: [0, 1, 0] }); A(3, [s * 0.065, 1.34, 0.88], [s * 0.125, 1.45, 0.9], 0.028, 0.02, horn, { m: 4, k: 0.02 }); A(3, [s * 0.125, 1.45, 0.9], [s * 0.1, 1.55, 0.95], 0.02, 0.007, horn, { m: 4, k: 0.015 }); }
  A(5, [0, 1.2, -0.76], [0, 0.85, -0.85], 0.04, 0.022, c.a, { k: 0.05 }); A(6, [0, 0.85, -0.85], [0, 0.6, -0.86], 0.02, 0.017, c.a, { k: 0.02 }); A(6, [0, 0.58, -0.86], [0, 0.44, -0.86], 0.036, 0.02, c.d, { k: 0.02, m: 2 });
  for (const s of [0, 1]) { const M = p => (s ? mirror(p) : p), f = 8 + s * 3, h = 14 + s * 3;
    A(f, M([0.15, 0.93, 0.4]), M(F[1]), 0.13, 0.066, c.a, { k: 0.1 }); A(f + 1, M(F[1]), M([0.175, 0.13, 0.42]), 0.062, 0.042, c.a, { k: 0.03 }); A(h, M([0.15, 0.98, -0.52]), M(H[1]), 0.18, 0.085, c.a, { k: 0.1 }); A(h + 1, M(H[1]), M([0.185, 0.4, -0.66]), 0.078, 0.044); A(h + 1, M([0.185, 0.4, -0.66]), M([0.185, 0.13, -0.62]), 0.045, 0.04, c.a, { k: 0.03 });
    for (const [b, p] of [[f, F[2]], [h, H[2]]]) A(b + 2, M([p[0], 0.1, p[2]]), M([p[0], 0.03, p[2] + 0.025]), 0.048, 0.056, c.d, { m: 4, k: 0.015 }); }
  const eye = p => (p[2] > 0.3 ? [0.012, 0.008, 0.006] : [0.05, 0.03, 0.02]); return { V, J, cell: 0.026, skin: 0.06, extra: [ball(3, [0.088, 1.255, 0.985], 0.021, eye), ball(3, [-0.088, 1.255, 0.985], 0.021, eye)], len: 0.95, h: 1.05 };
}
const cache = {}, q = () => new THREE.Quaternion(), v = () => new THREE.Vector3(), E = new THREE.Euler(), T = q(), P = v(), pole = v();
export function makeAnimal(kind, variant = 0, coarse = false) {
  const key = kind + variant, c = cache[key] || (cache[key] = (() => { const s = kind === 'dog' ? dogSpec(variant) : cowSpec(variant); return { s, g: join([meshVolumes(s.V, s.cell * (coarse ? 1.7 : 1), { skin: s.skin }), ...s.extra]) }; })());
  const R = makeRig(c.g, c.s.J), s = c.s, dog = kind === 'dog', b = R.bones, st = { gallop: 0, bark: 0, sit: 0, head: 0, look: 0, move: 0 }; let phase = Math.random(), t = Math.random() * 20;
  const e = (x, y, z) => T.setFromEuler(E.set(x, y, z));
  return Object.assign(R, {
    kind, st,
    /** speed in m/s; want: { bark, sit, head, look } blend smoothly. */
    animate(dt, speed, want = {}) {
      t += dt; const S = Math.sin; st.gallop = damp(st.gallop, dog ? smooth(3.2, 5.2, speed) : 0, 6, dt); st.move = damp(st.move, smooth(0.05, 0.5, Math.abs(speed)), 7, dt); for (const k of ['bark', 'sit', 'head', 'look']) st[k] = damp(st[k], want[k] || 0, k === 'bark' ? 12 : 4, dt);
      const g = st.gallop, stride = dog ? lerp(0.72, 1.9, g) + speed * 0.05 : 1.35; phase = (phase + speed / stride * dt) % 1; const duty = lerp(0.6, 0.3, g), amp = stride * duty / 2 * st.move, sit = st.sit;
      const gp = phase * TAU, bob = lerp(S(gp * 2) * 0.012, S(gp - 0.6) * 0.055, g) * s.h * 1.4 * st.move, flex = S(gp) * 0.3 * g * st.move, breath = S(t * (dog ? 5 : 1.6)) * 0.004 * s.h * 2;
      b[0].position.copy(R.rest[0]).add(P.set(0, bob - flex * 0.05 - sit * 0.2 * s.h * 1.2 + breath * 0.5, sit * 0.05)); b[0].quaternion.copy(e(-flex * 0.7 - sit * 0.62, 0, S(gp) * 0.03 * (1 - g) * st.move));
      R.follow(1, 0, e(flex * 0.55 - sit * 0.55, 0, 0)); b[1].position.y += breath; R.follow(2, 1, e(-st.head * 0.55 - flex * 0.3 + S(gp * 2) * 0.03 * st.move - sit * 0.1, st.look * 0.45, 0)); if (sit > 0.01) b[2].quaternion.slerp(e(0.05, st.look * 0.45, 0), sit * 0.6);
      const barkNow = st.bark * Math.max(0, S(t * 15)) ** 2; R.follow(3, 2, e(-st.head * 0.2 - barkNow * 0.35 + S(t * 0.8) * 0.03, st.look + S(t * 0.5) * 0.12 * (1 - g), 0)); R.follow(4, 3); b[4].quaternion.multiply(e(barkNow * 0.55 + (dog ? 0.12 + 0.05 * S(t * 11) : S(t * 3.2) * 0.05), 0, 0)); R.follow(7, 3); b[7].quaternion.multiply(e(-0.5 * g - 0.12 * Math.max(0, S(t * 1.3 + 1)) ** 9, 0, 0));
      const wag = dog ? S(t * (9 + g * 4)) * (0.35 + 0.35 * (want.wag || 0)) : S(t * 1.5) * 0.28 + S(t * 4.1) * 0.05; R.follow(5, 0, e(dog ? -0.2 - g * 0.5 : 0, 0, 0)); b[5].quaternion.multiply(e(0, wag, dog ? 0 : wag)); R.follow(6, 5); b[6].quaternion.multiply(e(0, wag * 0.6, dog ? 0 : wag * 0.5));
      const walk = [0.25, 0.75, 0, 0.5], run = [0.0, 0.1, 0.5, 0.6];
      for (let i = 0; i < 4; i++) { const a = 8 + i * 3, front = i < 2; R.follow(a, front ? 1 : 0); const rest = R.rest[a + 2], p = (phase + lerp(walk[i], run[i], g)) % 1; let z, y = 0;
        if (p < duty) z = lerp(amp, -amp, p / duty); else { const k = (p - duty) / (1 - duty); z = lerp(-amp, amp, k * k * (3 - 2 * k)); y = S(k * Math.PI) * lerp(0.16, 0.34, g) * s.h * st.move; }
        P.set(rest.x, rest.y + y, rest.z + z); if (!front && sit > 0.01) P.lerp(E3.set(rest.x * 1.2, rest.y, rest.z + 0.17 * s.h * 2), sit); pole.set(0, 0, front ? -1 : 1); R.reach(a, a + 1, a + 2, P, pole); b[a + 2].quaternion.copy(e(p >= duty ? S((p - duty) / (1 - duty) * Math.PI) * 0.7 * st.move : 0, 0, 0)); }
    },
  });
}
const E3 = v();
