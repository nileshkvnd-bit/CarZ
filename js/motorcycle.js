// The car model, built entirely in code: original lofted bodywork inspired by GTA-style
// traffic and sports cars (no ripped assets). Model space: x to the driver's left, y up,
// z forward, origin on the ground under the centre of mass.
// Export names and the returned interface match the old motorcycle model, so rider.js,
// mirrors.js, friends.js and main.js keep working unchanged.
import { THREE, Mesh3, mat, lin, U } from './gfx.js';
import { TAU, clamp, lerp } from './math.js';

const V3 = (...a) => new THREE.Vector3(...a), RZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
const BLACK = lin('#141416'), STEEL = lin('#c9ccd0'), ALLOY = lin('#d4d7da'), DARKMETAL = lin('#33363b'), RUBBER = lin('#1d1d1e'), CARBON = lin('#1a1c1f'), CHROME = lin('#e8ebee');
export const BODY = { rust: ['#c23a16', '#ece9e0'], teal: ['#0f6a63', '#efe6cf'], blue: ['#1f4f9c', '#ece9e0'], sun: ['#e0a21a', '#1d1d1d'], night: ['#23262b', '#c23a16'], lime: ['#58a618', '#1c1d1e'], orange: ['#e5590e', '#1c1d1e'], red: ['#c4141c', '#ece9e0'], snow: ['#e6e3da', '#c4141c'] };
/**
 * Body styles. w = half width, roof/bonnet/boot heights, cabin z range, nose/tail overhang
 * past the axles, sill height, and the detail kit each style wears.
 */
const SHAPE = {
  supercar: { w: 0.99, roof: 1.24, cabF: 0.42, cabB: -0.72, bonnet: 0.72, boot: 0.88, overF: 1.02, overR: 1.0, sill: 0.13, wing: 'gt', vents: true, exhaust: 2, grille: 'intake', lamps: 'slim', stripe: true, diffuser: true },
  sport:    { w: 0.94, roof: 1.45, cabF: 0.62, cabB: -1.0, bonnet: 0.84, boot: 0.96, overF: 0.95, overR: 0.95, sill: 0.15, wing: 'lip', vents: true, exhaust: 4, grille: 'kidney', lamps: 'angular', diffuser: true },
  evmuscle: { w: 0.97, roof: 1.48, cabF: 0.58, cabB: -1.02, bonnet: 0.88, boot: 0.98, overF: 0.98, overR: 0.98, sill: 0.16, wing: 'duck', scoop: true, exhaust: 0, grille: 'lightbar', lamps: 'bar', stripe: true, diffuser: true },
  sedan:    { w: 0.90, roof: 1.50, cabF: 0.72, cabB: -1.05, bonnet: 0.88, boot: 0.95, overF: 0.92, overR: 0.92, sill: 0.17, exhaust: 2, grille: 'bars', lamps: 'angular' },
  hatch:    { w: 0.88, roof: 1.53, cabF: 0.70, cabB: -1.3, bonnet: 0.86, boot: 1.04, overF: 0.88, overR: 0.82, sill: 0.17, hatch: true, wing: 'lip', exhaust: 1, grille: 'mesh', lamps: 'angular' },
  compact:  { w: 0.83, roof: 1.55, cabF: 0.62, cabB: -1.08, bonnet: 0.84, boot: 1.0, overF: 0.82, overR: 0.78, sill: 0.18, hatch: true, exhaust: 1, grille: 'mesh', lamps: 'round' },
  coupe:    { w: 0.91, roof: 1.42, cabF: 0.55, cabB: -0.97, bonnet: 0.86, boot: 0.93, overF: 0.94, overR: 0.92, sill: 0.15, wing: 'lip', exhaust: 2, grille: 'mesh', lamps: 'slim', diffuser: true },
  muscle:   { w: 0.94, roof: 1.44, cabF: 0.50, cabB: -0.92, bonnet: 0.90, boot: 0.95, overF: 0.96, overR: 0.94, sill: 0.16, scoop: true, exhaust: 2, grille: 'bars', lamps: 'round', stripe: true },
};
function decal(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
let shared = null;
function materials() {
  if (shared) return shared;
  const dirt = 'float dirt = smoothstep(.42,.75, texture2D(uNoise, vW.xy*1.7 + vW.z).g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20,.15,.10), dirt*DD); diffuseColor.rgb *= mix(1., .82, uWet);', wet = 'roughnessFactor = mix(roughnessFactor, roughnessFactor*.45, uWet);';
  return shared = {
    // metallic clearcoat look: low roughness, some metalness, strong env reflection
    paint: mat({ vertexColors: true, roughness: 0.34, metalness: 0.08, envMapIntensity: 1.35 }, { key: 'mcpaint', fColor: dirt.replace('DD', '.05'), fRough: wet }),
    metal: mat({ vertexColors: true, roughness: 0.22, metalness: 0.92, envMapIntensity: 2.0 }, { key: 'mcmetal', fRough: wet }),
    cast: mat({ vertexColors: true, roughness: 0.5, metalness: 0.55, envMapIntensity: 1.3 }, { key: 'mccast', fColor: dirt.replace('DD', '.22'), fRough: wet }),
    soft: mat({ vertexColors: true, roughness: 0.82 }, { key: 'mcsoft', fColor: dirt.replace('DD', '.10'), fRough: wet }),
    rubber: mat({ vertexColors: true, roughness: 0.94, envMapIntensity: 0.5 }, { key: 'mcrubber', fColor: dirt.replace('DD', '.26'), fRough: wet }),
    glass: mat({ color: 0x141e26, roughness: 0.08, metalness: 0.25, envMapIntensity: 1.8 }, { key: 'mcglass' }),
    mirror: mat({ color: 0xbfc8cc, roughness: 0.04, metalness: 1, envMapIntensity: 2.6 }, { key: 'mcmirror' }),
  };
}
const smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** Sample a [z, value] key profile with smooth interpolation. */
function profile(keys, z) { keys = [...keys].sort((a, b) => b[0] - a[0]);
  if (z <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (z <= keys[i][0]) { const [z0, v0] = keys[i - 1], [z1, v1] = keys[i]; return lerp(v0, v1, smooth01((z - z0) / (z1 - z0 || 1))); }
  return keys[keys.length - 1][1];
}
/**
 * Lofted shell: stations along z, superellipse cross-sections, so the body tapers,
 * shoulders roll over and the nose drops like a real car instead of a slab.
 * keys: { w, top, bot } profiles. arch: [{z, r, y}] wheel-arch cutouts raised into the flanks.
 * colAt(y, z, side) picks the vertex colour. Returns BufferGeometry.
 */
function loft(z0, z1, keys, { stations = 34, around = 26, arch = [], colAt, flat = 0.62 } = {}) {
  const P = [], C = [], I = [], ring = around + 1;
  for (let s = 0; s <= stations; s++) {
    const z = lerp(z0, z1, s / stations), hw = profile(keys.w, z), top = profile(keys.top, z), bot = profile(keys.bot, z);
    const cy = (top + bot) / 2, ry = (top - bot) / 2;
    for (let i = 0; i <= around; i++) {
      const a = i / around * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), flat) * hw;
      let y = cy + Math.sign(sa) * Math.pow(Math.abs(sa), 0.78) * ry;
      if (y < bot + 0.02) y = bot + 0.02 + (y - bot) * 0.25; // flat floor
      for (const ar of arch) { // wheel arch: lift the flank over the tyre
        const dz = z - ar.z;
        if (Math.abs(dz) < ar.r && Math.abs(x) > hw * 0.42) {
          const ay = ar.y + Math.sqrt(ar.r * ar.r - dz * dz);
          if (y < ay) y = ay;
        }
      }
      P.push(x, y, z); C.push(...colAt(x, y, z));
    }
  }
  for (let s = 0; s < stations; s++) for (let i = 0; i < around; i++) {
    const a = s * ring + i, b = a + ring;
    I.push(a, b, a + 1, b, b + 1, a + 1);
  }
  // end caps: fan to a centre point pulled slightly inward
  for (const [s, dir] of [[0, -1], [stations, 1]]) {
    const z = lerp(z0, z1, s / stations), top = profile(keys.top, z), bot = profile(keys.bot, z);
    const ci = P.length / 3; P.push(0, (top + bot) / 2, z + dir * 0.03); C.push(...colAt(0, (top + bot) / 2, z));
    for (let i = 0; i < around; i++) { const a = s * ring + i; dir > 0 ? I.push(ci, a, a + 1) : I.push(ci, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3), 1));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

export function makeMotorcycle(S, { colour = 'rust', hq = true, lamp: real = true } = {}) {
  const Y = SHAPE[S.shape] || SHAPE.sedan, MT = materials(), [c1, c2] = BODY.rust.map(lin), dye = [];
  const out = new THREE.Group(), root = new THREE.Group(); out.add(root);
  const add = (g, m, M, cast = true) => { const o = new THREE.Mesh(m.build ? m.build() : m, M); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
  const t = (m, a, b, r0, r1 = r0, s = 10) => m.tube([[...a, r0], [...b, r1]], s, { cap: true });
  const curve = (m, pts, r, s = 8) => m.tube(pts.map(p => [...p, r]), s, { cap: true });
  const W = Y.w, nose = S.lf + Y.overF, tail = -(S.lr + Y.overR), len = nose - tail, midZ = (nose + tail) / 2;
  const P = new Mesh3(), M = new Mesh3(), K = new Mesh3(), D = new Mesh3(); // paint, bright metal, cast, soft black
  const box = (m, col, x, y, z, sx, sy, sz, rot) => { m.paint(col); m.box(x, y, z, sx, sy, sz, rot); };
  const shoulder = Y.bonnet + 0.06;

  // ---- main body loft: tapered nose, rolled shoulders, haunches over the rear wheels
  const bodyKeys = {
    w: [[tail, W * 0.86], [tail + 0.25, W * 0.97], [-S.lr, W * 1.0], [-0.2, W * 0.965], [S.lf - 0.4, W * 0.97], [S.lf, W * 0.99], [nose - 0.35, W * 0.92], [nose - 0.08, W * 0.80], [nose, W * 0.68]],
    top: [[tail, Y.boot - 0.10], [tail + 0.3, Y.boot], [Y.cabB - 0.15, shoulder + 0.03], [0, shoulder], [Y.cabF + 0.1, Y.bonnet + 0.02], [S.lf + 0.25, Y.bonnet - 0.05], [nose - 0.3, Y.bonnet - 0.13], [nose, Y.bonnet - 0.24]],
    bot: [[tail, 0.30], [tail + 0.4, Y.sill + 0.04], [0, Y.sill], [nose - 0.5, Y.sill + 0.02], [nose, 0.30]],
  };
  const arches = [{ z: S.lf, r: S.rF + 0.085, y: S.rF }, { z: -S.lr, r: S.rR + 0.085, y: S.rR }];
  add(root, loft(tail, nose, bodyKeys, { stations: hq ? 44 : 30, around: hq ? 30 : 22, arch: arches, colAt: () => c1, flat: 0.82 }), MT.paint);
  // dark underbody / arch tubs so you never see through the car
  box(D, lin('#0b0b0c'), 0, 0.24, midZ, W * 1.55, 0.30, len - 0.35);
  for (const x of [1, -1]) for (const z of [S.lf, -S.lr]) {
    D.paint(lin('#0a0a0b'));
    D.lathe([[0.001, 0.03], [S.rF + 0.07, 0.03], [S.rF + 0.07, -0.03], [0.001, -0.03]], 30, new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x * (W - 0.20), S.rF, z));
    // fender flare lip following the arch
    const pts = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI; pts.push([x * (W + 0.005), S.rF + Math.sin(a) * (S.rF + 0.09), z + Math.cos(a) * (S.rF + 0.09)]); }
    D.paint(CARBON); curve(D, pts, 0.028, 8);
  }
  // side skirts, character crease, door shut lines + handles, fuel cap
  for (const x of [1, -1]) {
    box(D, CARBON, x * (W - 0.03), Y.sill + 0.01, midZ + 0.05, 0.06, 0.08, S.lf + S.lr - 0.55);
    P.paint(c2); curve(P, [[x * (W * 0.985), shoulder - 0.16, S.lf - 0.15], [x * (W * 0.975), shoulder - 0.20, 0], [x * (W * 0.99), shoulder - 0.14, -S.lr + 0.1]], 0.014, 6); // side stripe / crease
    D.paint(lin('#101012'));
    for (const dz of [0.52, -0.42]) curve(D, [[x * (W * 0.972), shoulder - 0.04, dz], [x * (W * 0.985), 0.62, dz], [x * (W * 0.96), Y.sill + 0.16, dz]], 0.008, 5); // door shut lines
    curve(D, [[x * (W * 0.965), Y.sill + 0.15, 0.52], [x * (W * 0.965), Y.sill + 0.15, -0.42]], 0.008, 5);
    M.paint(CHROME); M.box(x * (W * 0.985), shoulder - 0.11, 0.38, 0.02, 0.028, 0.19); M.box(x * (W * 0.99), shoulder - 0.11, -0.52, 0.02, 0.028, 0.19); // handles
    if (x > 0) { M.paint(DARKMETAL); M.lathe([[0.001, 0.012], [0.055, 0.012], [0.055, -0.012], [0.001, -0.012]], 20, new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x * (W * 0.985), shoulder - 0.18, -S.lr - 0.42)); } // fuel cap
    if (Y.vents) { // side intake behind the door (supercar / sport)
      box(D, CARBON, x * (W * 0.97), 0.64, -S.lr + 0.52, 0.05, 0.24, 0.48, [0, 0, x * 0.06]);
      for (let i = 0; i < 3; i++) box(D, BLACK, x * (W * 0.995), 0.52 + i * 0.1, -S.lr + 0.52, 0.03, 0.035, 0.5);
    }
  }
  // bonnet: power bulge / scoop / vents + centre stripe following the slope
  if (Y.scoop) { box(P, c1, 0, Y.bonnet + 0.035, nose - 0.72, 0.46, 0.09, 0.62, [0.05, 0, 0]); box(D, BLACK, 0, Y.bonnet + 0.06, nose - 0.48, 0.36, 0.07, 0.16, [0.05, 0, 0]); }
  if (Y.vents) for (const x of [1, -1]) for (let i = 0; i < 3; i++) box(D, CARBON, x * 0.42, Y.bonnet - 0.015 - i * 0.012, nose - 0.62 - i * 0.16, 0.3, 0.025, 0.09, [0.08, 0, 0]);
  if (Y.stripe) for (let i = 0; i < 14; i++) { const z = lerp(tail + 0.35, nose - 0.3, i / 13), y = profile(bodyKeys.top, z); if (z > Y.cabB && z < Y.cabF) continue; box(P, c2, 0, y + 0.006, z, 0.34, 0.014, (nose - tail) / 13 + 0.02); }
  // front end: splitter, intakes, grille by style
  box(P, c1, 0, 0.40, nose - 0.10, W * 1.66, 0.30, 0.26, [0.05, 0, 0]); // body-colour front bumper
  box(D, CARBON, 0, 0.17, nose - 0.08, W * 1.6, 0.07, 0.30, [0.06, 0, 0]); // splitter
  for (const x of [1, -1]) box(D, BLACK, x * (W - 0.36), 0.36, nose - 0.02, 0.42, 0.18, 0.12, [0, x * -0.18, 0]); // corner intakes
  if (Y.grille === 'kidney') for (const x of [1, -1]) { box(D, BLACK, x * 0.24, 0.58, nose - 0.03, 0.4, 0.3, 0.1, [0.1, 0, 0]); M.paint(CHROME); for (let i = -2; i <= 2; i++) M.box(x * 0.24 + i * 0.07, 0.58, nose + 0.025, 0.028, 0.26, 0.02, [0.1, 0, 0]); }
  else if (Y.grille === 'lightbar') { box(D, CARBON, 0, 0.56, nose - 0.04, W * 1.5, 0.22, 0.1, [0.08, 0, 0]); }
  else if (Y.grille === 'intake') { box(D, BLACK, 0, 0.42, nose - 0.05, W * 1.25, 0.3, 0.14, [0.12, 0, 0]); M.paint(DARKMETAL); for (let i = 0; i < 3; i++) M.box(0, 0.33 + i * 0.1, nose + 0.01, W * 1.2, 0.025, 0.03); }
  else { box(D, BLACK, 0, 0.58, nose - 0.04, W * 1.15, 0.24, 0.1, [0.08, 0, 0]); M.paint(CHROME); const n = Y.grille === 'bars' ? 5 : 9; for (let i = 0; i < n; i++) M.box((i - (n - 1) / 2) * W * 0.17, 0.58, nose + 0.015, 0.03, 0.2, 0.02); }
  // rear: diffuser with fins, valance
  box(D, CARBON, 0, 0.30, tail + 0.08, W * 1.7, 0.34, 0.24, [-0.08, 0, 0]);
  if (Y.diffuser) for (let i = -3; i <= 3; i++) box(D, BLACK, i * 0.19, 0.22, tail + 0.02, 0.025, 0.24, 0.3, [-0.25, 0, 0]);
  // spoiler / wing / ducktail
  if (Y.wing === 'gt') {
    for (const x of [1, -1]) { box(D, CARBON, x * 0.42, Y.boot + 0.16, tail + 0.30, 0.05, 0.34, 0.22, [-0.2, 0, 0]); box(P, c1, x * (W - 0.06), Y.boot + 0.34, tail + 0.26, 0.03, 0.2, 0.42, [-0.18, 0, 0]); }
    box(D, CARBON, 0, Y.boot + 0.36, tail + 0.26, W * 2 - 0.08, 0.04, 0.4, [-0.18, 0, 0]);
    box(P, c2, 0, Y.boot + 0.385, tail + 0.26, W * 2 - 0.08, 0.015, 0.12, [-0.18, 0, 0]);
  } else if (Y.wing === 'duck') {
    const pts = []; for (let i = 0; i <= 10; i++) { const x = lerp(-W * 0.88, W * 0.88, i / 10); pts.push([x, Y.boot + 0.05 + 0.05 * (1 - Math.pow(Math.abs(x) / W, 2)), tail + 0.16]); }
    P.paint(c1); P.tube(pts.map(p => [...p, 0.055]), 8, {});
  } else if (Y.wing === 'lip') {
    box(P, c1, 0, Y.boot + 0.045, tail + (Y.hatch ? 0.34 : 0.18), W * 1.72, 0.05, 0.3, [-0.14, 0, 0]);
  }

  // ---- cabin: CLOSED glasshouse. Opaque dark-tinted glass (front faces only, so the
  // cockpit camera inside sees out), solid body-colour roof slab, thick pillars.
  // The driver sits inside, head below the roof, like a GTA car.
  const cabLen = Y.cabF - Y.cabB, cabMid = (Y.cabF + Y.cabB) / 2, belt = shoulder - 0.04;
  const cabKeys = {
    w: [[Y.cabB, W * 0.76], [Y.cabB + 0.35, W * 0.86], [cabMid, W * 0.88], [Y.cabF - 0.3, W * 0.86], [Y.cabF, W * 0.78]],
    top: [[Y.cabB, belt + 0.12], [Y.cabB + 0.42, Y.roof - 0.02], [cabMid, Y.roof], [Y.cabF - 0.42, Y.roof - 0.01], [Y.cabF, belt + 0.10]],
    bot: [[Y.cabB, belt - 0.14], [cabMid, belt - 0.16], [Y.cabF, belt - 0.14]],
  };
  { const glassMesh = new THREE.Mesh(loft(Y.cabB, Y.cabF, cabKeys, { stations: 30, around: 28, colAt: () => [0.05, 0.08, 0.11], flat: 0.72 }), MT.glass);
    glassMesh.castShadow = true; root.add(glassMesh); }
  // solid roof slab: a shallow loft following the cabin crown, body colour
  { const rz0 = Y.cabB + 0.28, rz1 = Y.cabF - 0.28;
    const roofKeys = {
      w: [[rz0, W * 0.66], [(rz0 + rz1) / 2, W * 0.72], [rz1, W * 0.68]],
      top: [[rz0, Y.roof + 0.015], [(rz0 + rz1) / 2, Y.roof + 0.035], [rz1, Y.roof + 0.02]],
      bot: [[rz0, Y.roof - 0.07], [(rz0 + rz1) / 2, Y.roof - 0.05], [rz1, Y.roof - 0.06]],
    };
    add(root, loft(rz0, rz1, roofKeys, { stations: 18, around: 24, colAt: () => c1, flat: 0.7 }), MT.paint);
    if (Y.stripe) for (let i = 0; i < 8; i++) { const z = lerp(rz0 + 0.05, rz1 - 0.05, i / 7); box(P, c2, 0, Y.roof + 0.038, z, 0.34, 0.014, (rz1 - rz0) / 7 + 0.02); }
    // roof rails / drip edges body colour, tying roof to pillars
    for (const x of [1, -1]) curve(P, [[x * W * 0.74, Y.roof - 0.06, rz0], [x * W * 0.78, Y.roof - 0.03, cabMid], [x * W * 0.74, Y.roof - 0.05, rz1]], 0.035, 7);
  }
  for (const x of [1, -1]) {
    // thick body-colour A and C pillars, dark B pillar: boxes, not sticks
    box(P, c1, x * W * 0.82, (belt + Y.roof) / 2, Y.cabF - 0.26, 0.10, Y.roof - belt + 0.10, 0.14, [0.62, 0, x * -0.05]); // A
    box(D, BLACK, x * W * 0.87, (belt + Y.roof) / 2, cabMid - 0.10, 0.07, Y.roof - belt, 0.09); // B
    box(P, c1, x * W * 0.82, (belt + Y.roof) / 2, Y.cabB + 0.28, 0.11, Y.roof - belt + 0.10, 0.20, [-0.55, 0, x * -0.05]); // C
    D.paint(BLACK); curve(D, [[x * W * 0.89, belt + 0.01, Y.cabF - 0.12], [x * W * 0.90, belt + 0.01, cabMid], [x * W * 0.89, belt + 0.01, Y.cabB + 0.14]], 0.018, 6); // window trim
  }
  // shark-fin antenna + wipers
  box(P, c1, 0, Y.roof + 0.045, Y.cabB + 0.52, 0.035, 0.09, 0.2, [-0.35, 0, 0]);
  D.paint(BLACK); for (const x of [0.3, -0.3]) curve(D, [[x, belt + 0.06, Y.cabF - 0.10], [x * 0.7, belt + 0.22, Y.cabF - 0.26]], 0.011, 5);
  // interior: floor, dash with vents/screen, console, bolstered seats, rear bench
  box(D, lin('#202024'), 0, 0.40, cabMid, W * 1.55, 0.12, cabLen);
  box(D, lin('#2b2b31'), 0, belt - 0.02, Y.cabF - 0.24, W * 1.5, 0.22, 0.36, [0.1, 0, 0]);
  box(D, lin('#1d1d21'), 0, 0.56, cabMid + 0.05, 0.30, 0.24, 0.9);
  M.paint(DARKMETAL); for (const x of [0.55, 0.18, -0.55]) M.box(x, belt + 0.03, Y.cabF - 0.40, 0.2, 0.045, 0.03);
  const seatCol = lin('#343945'), seatCol2 = lin('#454c5c');
  for (const x of [0.38, -0.38]) {
    box(D, seatCol, x, 0.55, -0.26, 0.54, 0.15, 0.56);
    for (const s of [1, -1]) box(D, seatCol2, x + s * 0.26, 0.62, -0.26, 0.1, 0.2, 0.5, [0, 0, s * -0.25]); // bolsters
    box(D, seatCol, x, 0.90, -0.55, 0.54, 0.74, 0.15, [-0.17, 0, 0]);
    for (const s of [1, -1]) box(D, seatCol2, x + s * 0.26, 0.90, -0.53, 0.1, 0.66, 0.13, [-0.17, 0, s * -0.2]);
    box(D, seatCol, x, Math.min(Y.roof - 0.14, 1.28), -0.63, 0.3, 0.17, 0.11, [-0.17, 0, 0]); // headrest
    box(D, c2, x, 0.92, -0.46, 0.1, 0.6, 0.03, [-0.17, 0, 0]); // seat stripe
  }
  if (S.shape !== 'supercar') { box(D, seatCol, 0, 0.57, Y.cabB + 0.44, W * 1.35, 0.17, 0.5); box(D, seatCol, 0, 0.92, Y.cabB + 0.22, W * 1.35, 0.68, 0.15, [-0.15, 0, 0]); }

  // ---- steering wheel (right-hand drive) + column; grip points ride its rim
  const wheelC = V3(-0.38, Math.min(0.96, Y.roof - 0.2), 0.30), wheelR = 0.19;
  const swheel = new THREE.Group(); swheel.position.copy(wheelC); swheel.rotation.x = -0.42; root.add(swheel);
  { const m = new Mesh3().paint(lin('#1c1c1f')), pts = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU; pts.push([Math.cos(a) * wheelR, Math.sin(a) * wheelR, 0, 0.022]); } m.tube(pts, 9);
    for (const a of [Math.PI, 0, -Math.PI / 2]) t(m, [0, 0, 0], [Math.cos(a) * wheelR * 0.94, Math.sin(a) * wheelR * 0.94, 0], 0.017, 0.014, 7);
    m.lathe([[0.001, 0.04], [0.06, 0.035], [0.065, -0.01], [0.001, -0.02]], 18, new THREE.Matrix4().makeRotationX(Math.PI / 2)); add(swheel, m, MT.soft); }
  { const m = new Mesh3().paint(BLACK); t(m, [-0.38, wheelC.y - 0.02, 0.32], [-0.38, belt - 0.06, 0.56], 0.03, 0.036, 10); add(root, m, MT.soft); }
  // dashboard screen with the real numbers, facing the driver
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 160;
  const lcd = new THREE.CanvasTexture(cv); lcd.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.15), new THREE.MeshBasicMaterial({ map: lcd, color: 0x9aa8a2 }));
  screen.position.set(-0.38, wheelC.y + 0.03, 0.47); screen.rotation.set(-0.25, Math.PI, 0); root.add(screen);
  box(D, BLACK, -0.38, wheelC.y + 0.03, 0.50, 0.34, 0.19, 0.04, [-0.25, 0, 0]);
  box(D, BLACK, 0.05, belt + 0.10, Y.cabF - 0.38, 0.42, 0.24, 0.04, [-0.18, 0, 0]); // centre infotainment slab

  // ---- lamps: shaped headlights with DRL strip, full-width tail bar, indicators
  const lamp = (col, k = 'mclamp') => { const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.25 }); return Object.assign(mat({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.2 }, { key: k }), { userData: { off: m.color.clone() } }); };
  const tailM = lamp(0xa01208), indL = lamp(0xd07a10), indR = lamp(0xd07a10), headM = lamp(0xe8efef), drlM = lamp(0xcfe8ff);
  const lampBox = (M2, x, y, z, sx, sy, sz, rot) => { const m = new Mesh3(); m.box(x, y, z, sx, sy, sz, rot); add(root, m, M2, false); };
  const lampY = Y.bonnet - 0.16;
  for (const x of [1, -1]) {
    box(D, BLACK, x * (W - 0.32), lampY, nose - 0.10, 0.52, 0.19, 0.22, [0.06, x * -0.22, x * (Y.lamps === 'angular' ? 0.06 : 0)]); // housing
    lampBox(headM, x * (W - 0.34), lampY, nose - 0.015, 0.42, Y.lamps === 'slim' ? 0.07 : 0.12, 0.05, [0, x * -0.22, 0]);
    lampBox(drlM, x * (W - 0.34), lampY + 0.075, nose - 0.01, 0.44, 0.028, 0.04, [0, x * -0.22, x * -0.1]); // DRL slash
    for (const dx of [-0.11, 0.02, 0.15]) { M.paint(CHROME); M.lathe([[0.001, 0.03], [0.042, 0.02], [0.046, -0.01], [0.001, -0.015]], 16, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x * (W - 0.34) + dx * x, lampY - 0.01, nose + 0.005)); } // projector lenses
    lampBox(x > 0 ? indL : indR, x * (W - 0.07), lampY, nose - 0.06, 0.09, 0.13, 0.14, [0, x * -0.3, 0]);
    lampBox(x > 0 ? indL : indR, x * (W + 0.002), shoulder - 0.22, S.lf - 0.58, 0.02, 0.05, 0.16); // side repeaters
    box(D, BLACK, x * (W - 0.32), Y.boot - 0.14, tail + 0.08, 0.52, 0.18, 0.16, [-0.04, x * 0.15, 0]); // tail housing
  }
  lampBox(tailM, 0, Y.boot - 0.13, tail - 0.005, W * 1.78, Y.lamps === 'bar' ? 0.09 : 0.11, 0.05); // full-width tail bar
  lampBox(tailM, 0, 0.34, tail - 0.02, 0.3, 0.05, 0.04); // rear fog / reflector
  if (Y.grille === 'lightbar') lampBox(drlM, 0, 0.62, nose + 0.005, W * 1.62, 0.045, 0.04); // EV front light bar
  // number plates + model badges (door + rear), repainted with the car
  const plateT = decal(256, 128, (g, w, h) => { g.fillStyle = '#e8c52c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#16150f'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#16150f'; g.textAlign = 'center'; g.font = '700 58px "Arial Narrow",Arial,sans-serif'; g.fillText('CP CAR', w / 2, 58); g.font = '700 56px "Arial Narrow",Arial,sans-serif'; g.fillText('0400', w / 2, 112); });
  for (const [z, flip, y] of [[nose + 0.03, 0, 0.40], [tail - 0.03, Math.PI, 0.52]]) {
    const pl = new Mesh3(); pl.sheet([0.22, -0.07, 0], [-0.22, -0.07, 0], [-0.22, 0.07, 0], [0.22, 0.07, 0]);
    pl.move(new THREE.Matrix4().makeRotationY(flip).setPosition(0, y, z)); add(root, pl, mat({ map: plateT, roughness: 0.6 }, { key: 'mcplate' }), false);
  }
  const badge = (g, w, h, c = c2) => { g.clearRect(0, 0, w, h); g.fillStyle = '#' + new THREE.Color(...c).getHexString(); g.font = 'italic 800 68px "Arial Black",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(S.mark.join(' '), w / 2, h / 2, 490); };
  const badgeT = decal(512, 128, badge); dye.push([badgeT, badge, 1]);
  const badgeMat = mat({ map: badgeT, transparent: true, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, { key: 'mcdecal' });
  for (const x of [1, -1]) { const m = new Mesh3(), X = x * (W * 0.99 + 0.004), a = x > 0 ? [0.40, -0.40] : [-0.40, 0.40]; m.sheet([X, 0.50, a[0]], [X, 0.50, a[1]], [X, 0.64, a[1]], [X, 0.64, a[0]]); add(root, m, badgeMat, false); }
  { const m = new Mesh3(); m.sheet([0.34, Y.boot - 0.30, tail - 0.015], [-0.34, Y.boot - 0.30, tail - 0.015], [-0.34, Y.boot - 0.19, tail - 0.015], [0.34, Y.boot - 0.19, tail - 0.015]); add(root, m, badgeMat, false); }
  // exhausts: single / dual / quad / none (EV)
  const tip = V3(0.58, 0.27, tail - 0.06), tipDir = V3(0, 0, -1);
  const exhaustAt = x => {
    M.paint(STEEL); M.tube([[x, 0.27, tail + 0.3, 0.034], [x, 0.27, tail - 0.01, 0.043], [x, 0.27, tail - 0.07, 0.047]], 16, { cap: true });
    D.paint(lin('#050505')); D.tube([[x, 0.27, tail - 0.065, 0.037], [x, 0.27, tail - 0.02, 0.001]], 12, {});
  };
  if (Y.exhaust === 4) for (const x of [0.52, 0.68, -0.52, -0.68]) exhaustAt(x);
  else if (Y.exhaust === 2) for (const x of [0.58, -0.58]) exhaustAt(x);
  else if (Y.exhaust === 1) exhaustAt(0.58);

  // ---- mirrors on stalks at the A pillars, painted caps
  const mirrors = [1, -1].map(x => {
    const g = new THREE.Group(), rest = V3(x * (W + 0.14), belt + 0.16, Y.cabF - 0.14); g.position.copy(rest); root.add(g);
    const h = new THREE.SphereGeometry(1, 24, 14); h.scale(0.115, 0.068, 0.045);
    h.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(h.attributes.position.count * 3).fill(0.02), 3));
    const shell = new THREE.Mesh(h, MT.soft); shell.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, Math.PI / 2), MT.paint);
    cap.scale.set(0.118, 0.07, 0.048); cap.rotation.x = Math.PI / 2;
    cap.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: cap.geometry.attributes.position.count }, () => c1).flat(), 3));
    const f = new THREE.CircleGeometry(1, 32); f.scale(0.104, 0.058, 1); f.rotateY(Math.PI); f.translate(0, 0, -0.046);
    const face = new THREE.Mesh(f, MT.mirror), tl = new THREE.Group(); tl.add(shell, cap, face); g.add(tl);
    const stalk = new Mesh3().paint(BLACK); curve(stalk, [[x * (W * 0.84), belt + 0.04, Y.cabF - 0.14], [x * (W + 0.02), belt + 0.12, Y.cabF - 0.14], [x * (W + 0.08), belt + 0.16, Y.cabF - 0.14]], 0.02, 7); add(root, stalk, MT.soft);
    return { tl, face, rest };
  });

  // ---- wheels: treaded tyre, multi-spoke alloy, brake disc + caliper. Front pair steers.
  const wheelMesh = (R, wide, spokes) => {
    const g = new THREE.Group(), T = new Mesh3().paint(RUBBER), H = new Mesh3(), wHalf = wide / 2, rim = R * 0.60;
    T.lathe([[rim, -wHalf * 0.8], [R - 0.045, -wHalf], [R - 0.008, -wHalf * 0.72], [R, -wHalf * 0.3], [R, wHalf * 0.3], [R - 0.008, wHalf * 0.72], [R - 0.045, wHalf], [rim, wHalf * 0.8], [rim - 0.015, 0], [rim, -wHalf * 0.8]], 44, RZ);
    T.paint(lin('#262627')); // tread blocks
    const blocks = hq ? 36 : 24;
    for (let i = 0; i < blocks; i++) { const a = i / blocks * TAU; for (const s of [1, -1]) T.box(s * wHalf * 0.48, Math.cos(a) * (R - 0.004), Math.sin(a) * (R - 0.004), wHalf * 0.82, 0.018, 0.055, [a, 0, s * 0.35]); }
    H.paint(DARKMETAL); H.lathe([[rim - 0.03, -wHalf * 0.78], [rim, -wHalf * 0.8], [rim, wHalf * 0.8], [rim - 0.03, wHalf * 0.78], [rim - 0.045, 0], [rim - 0.03, -wHalf * 0.78]], 40, RZ); // rim barrel
    H.paint(lin('#3c4046')); // graphite spokes, recessed, not silver stars
    for (let i = 0; i < spokes; i++) { const a = i / spokes * TAU; H.box(0, Math.cos(a) * rim * 0.50, Math.sin(a) * rim * 0.50, wide * 0.55, rim * 0.92, 0.075, [a, 0, 0]); }
    H.paint(ALLOY); for (const s of [1, -1]) H.lathe([[rim - 0.012, s * wHalf * 0.80], [rim + 0.004, s * wHalf * 0.84], [rim + 0.004, s * wHalf * 0.70]], 40, RZ); // polished rim lip
    H.lathe([[0.001, wHalf * 0.42], [0.075, wHalf * 0.42], [0.085, wHalf * 0.2], [0.085, -wHalf * 0.2], [0.001, -wHalf * 0.2]], 24, RZ); // hub
    H.paint(STEEL); H.lathe([[0.055, 0.014], [rim * 0.74, 0.014], [rim * 0.74, -0.014], [0.055, -0.014]], 36, RZ); // brake disc
    H.paint(lin('#8a8d90')); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; H.box(0, Math.cos(a) * rim * 0.58, Math.sin(a) * rim * 0.58, 0.032, 0.02, 0.02, [a, 0, 0]); } // drilled holes hint
    const cal = new Mesh3().paint(lin('#c4141c')); cal.box(0, rim * 0.42, -rim * 0.52, 0.07, 0.16, 0.1, [0.6, 0, 0]); add(g, cal, MT.cast);
    add(g, T, MT.rubber); add(g, H, MT.metal); return g;
  };
  const spokes = S.shape === 'supercar' ? 5 : S.shape === 'sport' ? 10 : S.shape === 'evmuscle' ? 5 : 7;
  const corners = [];
  for (const [front, z, R] of [[true, S.lf, S.rF], [false, -S.lr, S.rR]]) for (const x of [1, -1]) {
    const wide = (S.shape === 'supercar' && !front ? 0.32 : S.shape === 'supercar' || S.shape === 'evmuscle' || S.shape === 'muscle' ? 0.27 : 0.235);
    const steerG = new THREE.Group(); steerG.position.set(x * (W - wide / 2 - 0.01), R, z); root.add(steerG);
    const spin = wheelMesh(R, wide, spokes); steerG.add(spin); corners.push({ front, x, steerG, spin, R, z });
  }
  add(root, P, MT.paint); add(root, M, MT.metal); add(root, K, MT.cast); add(root, D, MT.soft);

  // headlight beam
  const beam = new THREE.SpotLight(0xfff1d6, 0, 85, 0.55, 1, 1.4);
  beam.position.set(0, lampY, nose + 0.15); beam.target.position.set(0, 0.1, 16);
  if (real) { root.add(beam); root.add(beam.target); }
  const jack = new THREE.Group(); jack.visible = false; out.add(jack);
  { const m = new Mesh3().paint(lin('#8c2a1c')); for (const z of [S.lf - 0.3, -S.lr + 0.3]) for (const x of [1, -1]) { t(m, [x * (W - 0.1), 0.02, z + 0.18], [x * (W - 0.28), 0.34, z], 0.02, 0.02, 8); t(m, [x * (W - 0.1), 0.02, z - 0.18], [x * (W - 0.28), 0.34, z], 0.02, 0.02, 8); } add(jack, m, MT.cast); }
  const deck = new THREE.Group(); deck.position.set(0, Y.hatch ? 0.12 : 0.34, tail + 0.85); root.add(deck);

  const grip = [V3(), V3()], peg = [V3(0.02, 0.24, 0.42), V3(-0.38, 0.24, 0.42)];
  const glow = (m, v, k) => { m.emissiveIntensity = v ? k : 0; };
  let shown = '';
  const dash = st => { const k = st.on ? `${st.speed}|${st.gear}|${Math.round(st.rev * 40)}|${st.red}|${st.left}|${st.right}|${st.light}` : 'off'; if (k === shown) return; shown = k; const g = cv.getContext('2d'); g.fillStyle = st.on ? '#14181d' : '#3a4046'; g.fillRect(0, 0, 320, 160); if (st.on) { for (let i = 0; i < 40; i++) { g.globalAlpha = i < st.rev * 40 ? 1 : 0.15; g.fillStyle = i > 34 ? '#e03018' : '#7fd4a8'; g.fillRect(10 + i * 7.5, 14, 5.5, 22); } g.globalAlpha = 1; g.fillStyle = '#e8f0e8'; g.textAlign = 'right'; g.font = '700 96px "Arial Narrow",Arial,sans-serif'; g.fillText(st.speed, 220, 138); g.font = '600 22px Arial,sans-serif'; g.textAlign = 'left'; g.fillText('km/h', 228, 138); g.font = '700 58px Arial,sans-serif'; g.fillText(st.gear || 'N', 240, 100); const tri = (x, d, v) => { g.globalAlpha = v ? 1 : 0.15; g.fillStyle = '#39d353'; g.beginPath(); g.moveTo(x - d * 14, 66); g.lineTo(x + d * 8, 52); g.lineTo(x + d * 8, 80); g.fill(); g.globalAlpha = 1; }; tri(26, 1, st.left); tri(302, -1, st.right); if (st.light) { g.fillStyle = st.light === 2 ? '#5b8cff' : '#39d353'; g.beginPath(); g.arc(26, 112, 10, 0, 7); g.fill(); } } lcd.needsUpdate = true; };
  const spots = []; { const near = (a, i, c, k = 1) => Math.abs(a[i] - c[0] * k) + Math.abs(a[i + 1] - c[1] * k) + Math.abs(a[i + 2] - c[2] * k) < 2e-4;
    out.traverse(o => { const C = o.geometry?.attributes.color; if (!C || o.isInstancedMesh) return; const a = C.array, one = [], two = [], rim = []; for (let i = 0; i < a.length; i += 3) near(a, i, c1) ? one.push(i) : near(a, i, c2) ? two.push(i) : near(a, i, c1, 0.9) && rim.push(i); if (one.length + two.length + rim.length) spots.push([C, one, two, rim]); }); }
  let painted = 'rust'; const paint = k => { if (k === painted || !BODY[k]) return; painted = k; const [a, b] = BODY[k].map(lin), w = a.map(v => v * 0.9); for (const [C, one, two, rim] of spots) { for (const i of one) C.array.set(a, i); for (const i of two) C.array.set(b, i); for (const i of rim) C.array.set(w, i); C.needsUpdate = true; } for (const [T, fn, second] of dye) { const c = T.image; fn(c.getContext('2d'), c.width, c.height, second ? b : a); T.needsUpdate = true; } }; paint(colour);
  if (!hq) out.traverse(o => { if (o.isMesh && o.castShadow) { o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < 0.16) o.castShadow = false; } });

  return {
    dash, paint, release() { for (const [T] of dye) T.dispose(); lcd.dispose(); plateT.dispose(); },
    tipAt(o, d) { o.copy(tip).applyMatrix4(root.matrixWorld); d.copy(tipDir).transformDirection(root.matrixWorld); },
    root: out, deck, crouch: 0, mirrorOut: 0.5, eye: [-0.38, Math.min(1.14, Y.roof - 0.20), -0.12], grip, peg, tip, jack,
    wheels: { F: corners[0].steerG, R: corners[2].steerG },
    pegs2: [V3(0.38, 0.30, -0.95), V3(-0.38, 0.30, -0.95)],
    tipDir, mirrors, beam, steerQ: new THREE.Quaternion(), seat: V3(-0.38, 0.54, -0.30), HEAD: V3(-0.38, wheelC.y, 0.30),
    /** p: { steer (+ right), wheelF, wheelR, cF, cR, light, ind, blink, brakeOn, key, parked } */
    pose(p) {
      const cF = clamp(p.cF, -S.droop, S.travel + 0.02), cR = clamp(p.cR, -S.droop, S.travel + 0.02);
      for (const c of corners) {
        c.steerG.rotation.y = c.front ? -p.steer : 0;
        c.steerG.position.y = c.R - (c.front ? cF : cR);
        c.spin.rotation.x = (c.front ? p.wheelF : p.wheelR) % TAU;
      }
      const wa = -p.steer * 2.6;
      swheel.rotation.z = wa;
      this.steerQ.setFromAxisAngle(V3(0, 0, 1), wa * 0.35);
      for (const [i, a0] of [[0, 0], [1, Math.PI]]) {
        const a = a0 + wa;
        grip[i].set(wheelC.x + Math.cos(a) * wheelR, wheelC.y + Math.sin(a) * wheelR * Math.cos(0.42), wheelC.z + Math.sin(a) * wheelR * Math.sin(0.42));
      }
      const on = p.key;
      glow(tailM, on, p.brakeOn ? 5.5 : p.light ? 1.2 : 0.15);
      glow(headM, on && p.light, p.light === 2 ? 7 : 4);
      glow(drlM, on, p.light ? 3.2 : 1.4);
      glow(indL, on && p.ind === -1 && p.blink, 5);
      glow(indR, on && p.ind === 1 && p.blink, 5);
      beam.intensity = on && p.light ? (p.light === 2 ? 230 : 135) * (1 + U.uNight.value * 0.5) : 0;
      beam.decay = 1.4 - U.uNight.value * 0.45;
      beam.angle = p.light === 2 ? 0.42 : 0.52;
      beam.target.position.set(0, p.light === 2 ? 0.5 : -0.2, 16);
    },
  };
}
