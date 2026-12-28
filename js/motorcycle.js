// The car model, built entirely in code (original shapes, GTA-style traffic cars).
// Model space: x to the driver's left, y up, z forward, origin on the ground under the centre of mass.
// Export names and the returned interface match the old motorcycle model, so rider.js,
// mirrors.js, friends.js and main.js keep working unchanged.
import { THREE, Mesh3, mat, lin, U } from './gfx.js';
import { TAU, clamp, lerp } from './math.js';

const V3 = (...a) => new THREE.Vector3(...a), RZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
const BLACK = lin('#161616'), STEEL = lin('#c4c7ca'), ALLOY = lin('#b4b7ba'), CAST = lin('#74787a'), RUBBER = lin('#2a2a29');
export const BODY = { rust: ['#c23a16', '#ece9e0'], teal: ['#0f6a63', '#efe6cf'], blue: ['#1f4f9c', '#ece9e0'], sun: ['#e0a21a', '#1d1d1d'], night: ['#23262b', '#c23a16'], lime: ['#58a618', '#1c1d1e'], orange: ['#e5590e', '#1c1d1e'], red: ['#c4141c', '#ece9e0'], snow: ['#e6e3da', '#c4141c'] };
/** Body styles: half width, roof height, cabin front/back (z), bonnet height, extras. */
const SHAPE = {
  sedan:   { w: 0.90, roof: 1.42, cabF: 0.72, cabB: -1.05, bonnet: 0.86, boot: 0.92 },
  hatch:   { w: 0.87, roof: 1.46, cabF: 0.70, cabB: -1.28, bonnet: 0.84, boot: 1.02, hatch: true },
  compact: { w: 0.82, roof: 1.48, cabF: 0.62, cabB: -1.05, bonnet: 0.82, boot: 0.98, hatch: true },
  coupe:   { w: 0.89, roof: 1.34, cabF: 0.55, cabB: -0.95, bonnet: 0.84, boot: 0.90, spoiler: true },
  muscle:  { w: 0.93, roof: 1.36, cabF: 0.50, cabB: -0.90, bonnet: 0.88, boot: 0.92, scoop: true },
};
function decal(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
let shared = null;
function materials() {
  if (shared) return shared; const dirt = 'float dirt = smoothstep(.42,.75, texture2D(uNoise, vW.xy*1.7 + vW.z).g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20,.15,.10), dirt*DD); diffuseColor.rgb *= mix(1., .82, uWet);', wet = 'roughnessFactor = mix(roughnessFactor, roughnessFactor*.5, uWet);';
  return shared = {
    paint: mat({ vertexColors: true, roughness: 0.28, metalness: 0.08, envMapIntensity: 1.6 }, { key: 'mcpaint', fColor: dirt.replace('DD', '.08'), fRough: wet }),
    metal: mat({ vertexColors: true, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.8 }, { key: 'mcmetal', fRough: wet }),
    cast: mat({ vertexColors: true, roughness: 0.58, metalness: 0.45, envMapIntensity: 1.2 }, { key: 'mccast', fColor: dirt.replace('DD', '.28'), fRough: wet }),
    soft: mat({ vertexColors: true, roughness: 0.85 }, { key: 'mcsoft', fColor: dirt.replace('DD', '.12'), fRough: wet }),
    rubber: mat({ vertexColors: true, roughness: 0.93, envMapIntensity: 0.55 }, { key: 'mcrubber', fColor: dirt.replace('DD', '.30'), fRough: wet }),
    glass: mat({ color: 0x8fa8b4, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.7 }, { key: 'mcglass' }),
    mirror: mat({ color: 0xbfc8cc, roughness: 0.04, metalness: 1, envMapIntensity: 2.6 }, { key: 'mcmirror' }),
  };
}

export function makeMotorcycle(S, { colour = 'rust', hq = true, lamp: real = true } = {}) {
  const Y = SHAPE[S.shape] || SHAPE.sedan, MT = materials(), [c1, c2] = BODY.rust.map(lin), dye = [];
  const out = new THREE.Group(), root = new THREE.Group(); out.add(root);
  const add = (g, m, M, cast = true) => { const o = new THREE.Mesh(m.build ? m.build() : m, M); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
  const t = (m, a, b, r0, r1 = r0, s = 10) => m.tube([[...a, r0], [...b, r1]], s, { cap: true });
  const W = Y.w, nose = S.lf + 0.92, tail = -(S.lr + 0.92), len = nose - tail, midZ = (nose + tail) / 2;
  const P = new Mesh3(), M = new Mesh3(), K = new Mesh3(), D = new Mesh3(); // paint, bright metal, cast, soft black
  const box = (m, col, x, y, z, sx, sy, sz, rot) => { m.paint(col); m.box(x, y, z, sx, sy, sz, rot); };

  // ---- lower body: sill, doors, wings, bonnet, boot, bumpers
  box(P, c1, 0, 0.52, midZ, W * 2, 0.52, len);                                   // main shell
  box(P, c1, 0, 0.80, midZ, W * 2 - 0.04, 0.10, len - 0.1);                      // shoulder line
  box(P, c1, 0, Y.bonnet - 0.04, (nose + Y.cabF) / 2, W * 2 - 0.16, 0.09, nose - Y.cabF, [0.045, 0, 0]); // bonnet
  if (!Y.hatch) box(P, c1, 0, Y.boot - 0.04, (tail + Y.cabB) / 2, W * 2 - 0.14, 0.09, Y.cabB - tail, [-0.03, 0, 0]); // boot lid
  box(D, BLACK, 0, 0.30, nose - 0.02, W * 2 - 0.06, 0.30, 0.16);                 // front bumper
  box(D, BLACK, 0, 0.32, tail + 0.02, W * 2 - 0.06, 0.32, 0.16);                 // rear bumper
  box(D, BLACK, 0, 0.60, nose + 0.015, W * 1.05, 0.20, 0.05);                    // grille
  M.paint(STEEL); for (let i = -2; i <= 2; i++) M.box(i * W * 0.2, 0.60, nose + 0.045, 0.035, 0.17, 0.02);
  for (const x of [1, -1]) {
    box(D, BLACK, x * (W - 0.015), 0.30, midZ, 0.05, 0.16, len - 0.5);           // side skirts
    box(P, c2, x * (W + 0.002), 0.68, midZ, 0.012, 0.07, len - 0.7);             // side stripe
    M.paint(STEEL); M.box(x * (W + 0.004), 0.80, 0.28, 0.014, 0.025, 0.20); M.box(x * (W + 0.004), 0.80, -0.55, 0.014, 0.025, 0.20); // door handles
    // wheel-arch shadow discs behind the wheels
    for (const z of [S.lf, -S.lr]) { D.paint(lin('#0c0c0c')); D.lathe([[0.001, 0.02], [S.rF + 0.075, 0.02], [S.rF + 0.075, -0.02], [0.001, -0.02]], 28, new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x * (W - 0.045), S.rF, z)); }
  }
  if (Y.scoop) box(D, BLACK, 0, Y.bonnet + 0.045, nose - 0.62, 0.42, 0.07, 0.55); // bonnet scoop
  box(P, c2, 0, Y.bonnet + 0.012, (nose + Y.cabF) / 2, 0.34, 0.02, nose - Y.cabF - 0.1, [0.045, 0, 0]); // bonnet stripe
  if (Y.spoiler) { for (const x of [1, -1]) box(D, BLACK, x * (W - 0.22), Y.boot + 0.09, tail + 0.22, 0.06, 0.18, 0.10); box(P, c1, 0, Y.boot + 0.20, tail + 0.20, W * 2 - 0.2, 0.045, 0.30, [-0.16, 0, 0]); }

  // ---- cabin: glasshouse, roof, pillars, interior
  const cabLen = Y.cabF - Y.cabB, cabMid = (Y.cabF + Y.cabB) / 2, glassY = (0.85 + Y.roof) / 2;
  const glass = new Mesh3(); // windscreen, side glass, rear glass as one tinted volume shell
  const gAdd = (x, y, z, sx, sy, sz, rot) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), MT.glass); o.position.set(x, y, z); if (rot) o.rotation.set(...rot); o.renderOrder = 2; root.add(o); return o; };
  gAdd(0, glassY, cabMid, W * 2 - 0.22, Y.roof - 0.85, cabLen - 0.25);
  gAdd(0, glassY + 0.02, Y.cabF - 0.02, W * 2 - 0.26, Y.roof - 0.80, 0.05, [0.42, 0, 0]);       // windscreen
  gAdd(0, glassY + 0.02, Y.cabB + 0.02, W * 2 - 0.26, Y.roof - 0.80, 0.05, [Y.hatch ? -0.55 : -0.42, 0, 0]); // rear glass
  box(P, c1, 0, Y.roof + 0.015, cabMid, W * 2 - 0.30, 0.055, cabLen - 0.42);                  // roof
  box(P, c2, 0, Y.roof + 0.048, cabMid, 0.34, 0.018, cabLen - 0.5);                           // roof stripe
  for (const x of [1, -1]) {
    box(P, c1, x * (W - 0.14), glassY, Y.cabF - 0.10, 0.07, Y.roof - 0.82, 0.09, [0.42, 0, 0]); // A pillars
    box(P, c1, x * (W - 0.14), glassY, cabMid - 0.05, 0.06, Y.roof - 0.85, 0.08);              // B pillars
    box(P, c1, x * (W - 0.14), glassY, Y.cabB + 0.10, 0.08, Y.roof - 0.82, 0.10, [Y.hatch ? -0.55 : -0.42, 0, 0]); // C pillars
  }
  // interior: floor, dash, seats (driver on the right, x < 0: Sri Lanka drives on the left)
  box(D, lin('#26262a'), 0, 0.42, cabMid, W * 2 - 0.3, 0.10, cabLen);
  box(D, lin('#2e2e33'), 0, 0.88, Y.cabF - 0.18, W * 2 - 0.34, 0.20, 0.34);                  // dashboard
  box(D, lin('#232327'), 0, 0.58, cabMid + 0.1, 0.30, 0.22, 0.85);                            // centre console
  const seatCol = lin('#3a3f4a');
  for (const x of [0.38, -0.38]) {
    box(D, seatCol, x, 0.56, -0.28, 0.56, 0.14, 0.55);                                        // front seat base
    box(D, seatCol, x, 0.92, -0.56, 0.56, 0.72, 0.14, [-0.16, 0, 0]);                         // backrest
    box(D, seatCol, x, 1.30, -0.62, 0.30, 0.16, 0.10);                                        // headrest
  }
  box(D, seatCol, 0, 0.58, Y.cabB + 0.42, W * 2 - 0.45, 0.16, 0.5);                          // rear bench
  box(D, seatCol, 0, 0.94, Y.cabB + 0.20, W * 2 - 0.45, 0.66, 0.14, [-0.14, 0, 0]);

  // ---- steering wheel (right-hand drive) + column; grip points ride its rim
  const wheelC = V3(-0.38, 0.96, 0.30), wheelR = 0.19;
  const swheel = new THREE.Group(); swheel.position.copy(wheelC); swheel.rotation.x = -0.42; root.add(swheel);
  { const m = new Mesh3().paint(lin('#1c1c1f')), pts = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU; pts.push([Math.cos(a) * wheelR, Math.sin(a) * wheelR, 0, 0.021]); } m.tube(pts, 9);
    for (const a of [Math.PI, 0, -Math.PI / 2]) t(m, [0, 0, 0], [Math.cos(a) * wheelR * 0.94, Math.sin(a) * wheelR * 0.94, 0], 0.016, 0.013, 7);
    m.lathe([[0.001, 0.035], [0.055, 0.03], [0.06, -0.01], [0.001, -0.02]], 18, new THREE.Matrix4().makeRotationX(Math.PI / 2)); add(swheel, m, MT.soft); }
  { const m = new Mesh3().paint(BLACK); t(m, [-0.38, 0.94, 0.32], [-0.38, 0.86, 0.55], 0.028, 0.034, 10); add(root, m, MT.soft); }

  // ---- dashboard screen with the real numbers, facing the driver
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 160;
  const lcd = new THREE.CanvasTexture(cv); lcd.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.15), new THREE.MeshBasicMaterial({ map: lcd, color: 0x9aa8a2 }));
  screen.position.set(-0.38, 0.99, 0.47); screen.rotation.set(-0.25, Math.PI, 0); root.add(screen);
  box(D, BLACK, -0.38, 0.99, 0.50, 0.34, 0.19, 0.04, [-0.25, 0, 0]);

  // ---- lamps: headlights, taillights, indicators
  const lamp = (col, k = 'mclamp') => { const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.25 }); return Object.assign(mat({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.22 }, { key: k }), { userData: { off: m.color.clone() } }); };
  const tailM = lamp(0xa01208), indL = lamp(0xd07a10), indR = lamp(0xd07a10), headM = lamp(0xe8efef);
  const lampBox = (M2, x, y, z, sx, sy, sz) => { const m = new Mesh3(); m.box(x, y, z, sx, sy, sz); add(root, m, M2, false); };
  for (const x of [1, -1]) {
    lampBox(headM, x * (W - 0.30), 0.68, nose + 0.02, 0.44, 0.15, 0.06);
    lampBox(x > 0 ? indL : indR, x * (W - 0.06), 0.68, nose + 0.02, 0.10, 0.15, 0.06);
    lampBox(tailM, x * (W - 0.30), 0.74, tail - 0.02, 0.46, 0.14, 0.06);
    lampBox(x > 0 ? indL : indR, x * (W - 0.06), 0.74, tail - 0.02, 0.10, 0.14, 0.06);
    lampBox(x > 0 ? indL : indR, x * (W + 0.005), 0.72, S.lf - 0.55, 0.02, 0.06, 0.14); // side repeaters
  }
  // number plates, front and rear
  const plateT = decal(256, 128, (g, w, h) => { g.fillStyle = '#e8c52c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#16150f'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#16150f'; g.textAlign = 'center'; g.font = '700 58px "Arial Narrow",Arial,sans-serif'; g.fillText('CP CAR', w / 2, 58); g.font = '700 56px "Arial Narrow",Arial,sans-serif'; g.fillText('0400', w / 2, 112); });
  for (const [z, flip] of [[nose + 0.065, 0], [tail - 0.065, Math.PI]]) {
    const pl = new Mesh3(); pl.sheet([0.22, -0.07, 0], [-0.22, -0.07, 0], [-0.22, 0.07, 0], [0.22, 0.07, 0]);
    pl.move(new THREE.Matrix4().makeRotationY(flip).setPosition(0, 0.42, z)); add(root, pl, mat({ map: plateT, roughness: 0.6 }, { key: 'mcplate' }), false);
  }
  // model badge on both front doors, repainted with the car
  const badge = (g, w, h, c = c2) => { g.clearRect(0, 0, w, h); g.fillStyle = '#' + new THREE.Color(...c).getHexString(); g.font = 'italic 800 72px "Arial Black",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(S.mark[0], w / 2, h / 2, 480); };
  const badgeT = decal(512, 128, badge); dye.push([badgeT, badge, 1]);
  for (const x of [1, -1]) { const m = new Mesh3(), X = x * (W + 0.012), a = x > 0 ? [0.42, -0.42] : [-0.42, 0.42]; m.sheet([X, 0.56, a[0]], [X, 0.56, a[1]], [X, 0.72, a[1]], [X, 0.72, a[0]]); add(root, m, mat({ map: badgeT, transparent: true, roughness: 0.32, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, { key: 'mcdecal' }), false); }
  // exhaust tip, rear left
  const tip = V3(0.58, 0.27, tail - 0.06), tipDir = V3(0, 0, -1);
  M.paint(STEEL); M.tube([[0.58, 0.27, tail + 0.25, 0.035], [0.58, 0.27, tail - 0.02, 0.042], [0.58, 0.27, tail - 0.07, 0.045]], 14, { cap: true });
  D.paint(lin('#050505')); D.tube([[0.58, 0.27, tail - 0.065, 0.036], [0.58, 0.27, tail - 0.02, 0.001]], 12, {});

  // ---- mirrors on stalks at the A pillars
  const mirrors = [1, -1].map(x => {
    const g = new THREE.Group(), rest = V3(x * (W + 0.13), 1.06, Y.cabF - 0.08); g.position.copy(rest); root.add(g);
    const h = new THREE.SphereGeometry(1, 24, 14); h.scale(0.11, 0.065, 0.035);
    h.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(h.attributes.position.count * 3).fill(0.02), 3));
    const shell = new THREE.Mesh(h, MT.soft); shell.castShadow = true;
    const f = new THREE.CircleGeometry(1, 32); f.scale(0.10, 0.056, 1); f.rotateY(Math.PI); f.translate(0, 0, -0.036);
    const face = new THREE.Mesh(f, MT.mirror), tl = new THREE.Group(); tl.add(shell, face); g.add(tl);
    const stalk = new Mesh3().paint(BLACK); t(stalk, [x * (W - 0.08), 1.0, Y.cabF - 0.08], [x * (W + 0.06), 1.05, Y.cabF - 0.08], 0.018, 0.015, 7); add(root, stalk, MT.soft);
    return { tl, face, rest };
  });

  // ---- wheels: tyre, alloy rim with five spokes, brake disc. Front pair steers.
  const wheelMesh = (R) => {
    const g = new THREE.Group(), T = new Mesh3().paint(RUBBER), H = new Mesh3(), wHalf = 0.115, rim = R * 0.62;
    T.lathe([[rim, -wHalf * 0.82], [R - 0.035, -wHalf], [R, -wHalf * 0.55], [R, wHalf * 0.55], [R - 0.035, wHalf], [rim, wHalf * 0.82], [rim - 0.01, 0], [rim, -wHalf * 0.82]], 40, RZ);
    H.paint(ALLOY); H.lathe([[0.03, wHalf * 0.7], [rim, wHalf * 0.72], [rim, wHalf * 0.45], [rim - 0.02, wHalf * 0.4], [0.05, wHalf * 0.35], [0.03, -wHalf * 0.4], [rim - 0.02, -wHalf * 0.45], [rim, -wHalf * 0.72], [0.03, -wHalf * 0.7]], 36, RZ);
    H.paint(lin('#26282b')); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; H.box(0, Math.cos(a) * rim * 0.52, Math.sin(a) * rim * 0.52, wHalf * 1.5, rim * 0.95, 0.055, [a, 0, 0]); }
    H.paint(STEEL); H.lathe([[0.05, 0.012], [rim * 0.72, 0.012], [rim * 0.72, -0.012], [0.05, -0.012]], 32, RZ); // brake disc
    add(g, T, MT.rubber); add(g, H, MT.metal); return g;
  };
  const corners = [];
  for (const [front, z, R] of [[true, S.lf, S.rF], [false, -S.lr, S.rR]]) for (const x of [1, -1]) {
    const steerG = new THREE.Group(); steerG.position.set(x * (W - 0.13), R, z); root.add(steerG);
    const spin = wheelMesh(R); steerG.add(spin); corners.push({ front, x, steerG, spin, R, z });
  }
  add(root, P, MT.paint); add(root, M, MT.metal); add(root, K, MT.cast); add(root, D, MT.soft);

  // headlight beam
  const beam = new THREE.SpotLight(0xfff1d6, 0, 80, 0.55, 1, 1.4);
  beam.position.set(0, 0.7, nose + 0.15); beam.target.position.set(0, 0.1, 16);
  if (real) { root.add(beam); root.add(beam.target); }
  // jack stands for wheel-off work
  const jack = new THREE.Group(); jack.visible = false; out.add(jack);
  { const m = new Mesh3().paint(lin('#8c2a1c')); for (const z of [S.lf - 0.3, -S.lr + 0.3]) for (const x of [1, -1]) { t(m, [x * (W - 0.1), 0.02, z + 0.18], [x * (W - 0.28), 0.34, z], 0.02, 0.02, 8); t(m, [x * (W - 0.1), 0.02, z - 0.18], [x * (W - 0.28), 0.34, z], 0.02, 0.02, 8); } add(jack, m, MT.cast); }
  // parcel goes on the boot / hatch
  const deck = new THREE.Group(); deck.position.set(0, Y.hatch ? 0.1 : 0.32, tail + 0.85); root.add(deck);

  const grip = [V3(), V3()], peg = [V3(0.02, 0.24, 0.42), V3(-0.38, 0.24, 0.42)]; // footwell: left foot rest, right on pedals
  const glow = (m, v, k) => { m.emissiveIntensity = v ? k : 0; };
  let shown = '';
  const dash = st => { const k = st.on ? `${st.speed}|${st.gear}|${Math.round(st.rev * 40)}|${st.red}|${st.left}|${st.right}|${st.light}` : 'off'; if (k === shown) return; shown = k; const g = cv.getContext('2d'); g.fillStyle = st.on ? '#14181d' : '#3a4046'; g.fillRect(0, 0, 320, 160); if (st.on) { for (let i = 0; i < 40; i++) { g.globalAlpha = i < st.rev * 40 ? 1 : 0.15; g.fillStyle = i > 34 ? '#e03018' : '#7fd4a8'; g.fillRect(10 + i * 7.5, 14, 5.5, 22); } g.globalAlpha = 1; g.fillStyle = '#e8f0e8'; g.textAlign = 'right'; g.font = '700 96px "Arial Narrow",Arial,sans-serif'; g.fillText(st.speed, 220, 138); g.font = '600 22px Arial,sans-serif'; g.textAlign = 'left'; g.fillText('km/h', 228, 138); g.font = '700 58px Arial,sans-serif'; g.fillText(st.gear || 'N', 240, 100); const tri = (x, d, v) => { g.globalAlpha = v ? 1 : 0.15; g.fillStyle = '#39d353'; g.beginPath(); g.moveTo(x - d * 14, 66); g.lineTo(x + d * 8, 52); g.lineTo(x + d * 8, 80); g.fill(); g.globalAlpha = 1; }; tri(26, 1, st.left); tri(302, -1, st.right); if (st.light) { g.fillStyle = st.light === 2 ? '#5b8cff' : '#39d353'; g.beginPath(); g.arc(26, 112, 10, 0, 7); g.fill(); } } lcd.needsUpdate = true; };
  // repaint: find vertex-colour spots carrying the two body colours
  const spots = []; { const near = (a, i, c, k = 1) => Math.abs(a[i] - c[0] * k) + Math.abs(a[i + 1] - c[1] * k) + Math.abs(a[i + 2] - c[2] * k) < 2e-4;
    out.traverse(o => { const C = o.geometry?.attributes.color; if (!C || o.isInstancedMesh) return; const a = C.array, one = [], two = [], rim = []; for (let i = 0; i < a.length; i += 3) near(a, i, c1) ? one.push(i) : near(a, i, c2) ? two.push(i) : near(a, i, c1, 0.9) && rim.push(i); if (one.length + two.length + rim.length) spots.push([C, one, two, rim]); }); }
  let painted = 'rust'; const paint = k => { if (k === painted || !BODY[k]) return; painted = k; const [a, b] = BODY[k].map(lin), w = a.map(v => v * 0.9); for (const [C, one, two, rim] of spots) { for (const i of one) C.array.set(a, i); for (const i of two) C.array.set(b, i); for (const i of rim) C.array.set(w, i); C.needsUpdate = true; } for (const [T, fn, second] of dye) { const c = T.image; fn(c.getContext('2d'), c.width, c.height, second ? b : a); T.needsUpdate = true; } }; paint(colour);
  if (!hq) out.traverse(o => { if (o.isMesh && o.castShadow) { o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < 0.16) o.castShadow = false; } });

  return {
    dash, paint, release() { for (const [T] of dye) T.dispose(); lcd.dispose(); plateT.dispose(); },
    tipAt(o, d) { o.copy(tip).applyMatrix4(root.matrixWorld); d.copy(tipDir).transformDirection(root.matrixWorld); },
    root: out, deck, crouch: 0, mirrorOut: 0.5, eye: [-0.38, 1.18, -0.12], grip, peg, tip, jack,
    wheels: { F: corners[0].steerG, R: corners[2].steerG },
    pegs2: [V3(0.38, 0.30, -0.95), V3(-0.38, 0.30, -0.95)], // rear-seat passenger feet
    tipDir, mirrors, beam, steerQ: new THREE.Quaternion(), seat: V3(-0.38, 0.66, -0.30), HEAD: V3(-0.38, 0.96, 0.30),
    /** p: { steer (+ right), wheelF, wheelR, cF, cR, light, ind, blink, brakeOn, key, parked } */
    pose(p) {
      const cF = clamp(p.cF, -S.droop, S.travel + 0.02), cR = clamp(p.cR, -S.droop, S.travel + 0.02);
      for (const c of corners) {
        c.steerG.rotation.y = c.front ? -p.steer : 0;
        c.steerG.position.y = c.R - (c.front ? cF : cR);
        c.spin.rotation.x = (c.front ? p.wheelF : p.wheelR) % TAU;
      }
      const wa = -p.steer * 2.6; // steering wheel turns further than the road wheels
      swheel.rotation.z = wa;
      this.steerQ.setFromAxisAngle(V3(0, 0, 1), wa * 0.35);
      // hands on the rim at nine-and-three, carried round as the wheel turns
      for (const [i, a0] of [[0, 0], [1, Math.PI]]) {
        const a = a0 + wa;
        grip[i].set(wheelC.x + Math.cos(a) * wheelR, wheelC.y + Math.sin(a) * wheelR * Math.cos(0.42), wheelC.z + Math.sin(a) * wheelR * Math.sin(0.42));
      }
      const on = p.key;
      glow(tailM, on, p.brakeOn ? 5.5 : p.light ? 1.2 : 0.15);
      glow(headM, on && p.light, p.light === 2 ? 7 : 4);
      glow(indL, on && p.ind === -1 && p.blink, 5);
      glow(indR, on && p.ind === 1 && p.blink, 5);
      beam.intensity = on && p.light ? (p.light === 2 ? 230 : 135) * (1 + U.uNight.value * 0.5) : 0;
      beam.decay = 1.4 - U.uNight.value * 0.45;
      beam.angle = p.light === 2 ? 0.42 : 0.52;
      beam.target.position.set(0, p.light === 2 ? 0.5 : -0.2, 16);
    },
  };
}
