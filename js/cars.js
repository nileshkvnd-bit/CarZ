// Car models for Drivers' Diary: smooth lofted bodies (superellipse cross-sections
// swept along the car, smooth normals), closed cabin, twin headlights, four wheels
// in arches. Model space: x left, y up, z forward, origin on the ground under the
// centre of mass. Driver sits at x=-0.38 (right-hand drive).
import { THREE, mat } from './gfx.js?v=car5';
import { clamp } from './math.js?v=car5';
import { CARS, DEFAULT_CAR } from './car-specs.js?v=car5';
import { CAR_MODELS } from './car-models.js?v=car5';
import { parseCarGLB } from './glb.js?v=car5';

// Detailed licensed GLB body per style (see CREDITS.md). Loft body below is
// the fallback + interior/dash/beams/wheel-interface donor.
const MODEL_FOR = { supercar: 'supercar', sport: 'sport', evmuscle: 'muscle', muscle: 'muscle', coupe: 'coupe', sedan: 'sedan', hatch: 'hatch', compact: 'compact' };
const templateCache = {};
function modelTemplate(key) {
  if (!templateCache[key]) {
    try { templateCache[key] = parseCarGLB(CAR_MODELS[key]); }
    catch { templateCache[key] = null; }
  }
  return templateCache[key];
}

export const CAR_BODY = {
  rust: ['#c23a16', '#ece9e0'], teal: ['#0f6a63', '#efe6cf'], blue: ['#1f4f9c', '#ece9e0'],
  sun: ['#e0a21a', '#1d1d1d'], night: ['#23262b', '#c23a16'], lime: ['#58a618', '#1c1d1e'],
  orange: ['#e5590e', '#1c1d1e'], red: ['#c4141c', '#ece9e0'], snow: ['#e6e3da', '#c4141c'],
};

// Per body style: width, beltline, roof, cabin z span, overhangs, nose/tail heights.
const STYLE = {
  supercar: { w: 2.0, belt: 0.80, roof: 1.20, cabF: 0.50, cabR: -0.90, nose: 1.02, tail: 0.92, noseH: 0.62, tailH: 0.84, wing: 'gt', grille: 'intake', fast: 1 },
  sport:    { w: 1.92, belt: 0.90, roof: 1.44, cabF: 0.72, cabR: -1.12, nose: 0.92, tail: 0.92, noseH: 0.74, tailH: 0.96, wing: 'lip', grille: 'kidney', fast: 0.6 },
  evmuscle: { w: 1.96, belt: 0.94, roof: 1.46, cabF: 0.70, cabR: -1.08, nose: 0.95, tail: 0.90, noseH: 0.78, tailH: 1.0, wing: 'duck', grille: 'lightbar', fast: 0.7 },
  sedan:    { w: 1.88, belt: 0.92, roof: 1.48, cabF: 0.75, cabR: -1.15, nose: 0.90, tail: 0.96, noseH: 0.78, tailH: 0.98, wing: 'none', grille: 'slats', fast: 0.25 },
  coupe:    { w: 1.88, belt: 0.88, roof: 1.38, cabF: 0.62, cabR: -1.02, nose: 0.98, tail: 0.88, noseH: 0.72, tailH: 0.94, wing: 'lip', grille: 'mesh', fast: 0.85 },
  hatch:    { w: 1.82, belt: 0.94, roof: 1.52, cabF: 0.72, cabR: -1.24, nose: 0.80, tail: 0.68, noseH: 0.80, tailH: 1.02, wing: 'none', grille: 'slats', fast: 0.35 },
  compact:  { w: 1.74, belt: 0.92, roof: 1.50, cabF: 0.68, cabR: -1.12, nose: 0.76, tail: 0.66, noseH: 0.80, tailH: 1.0, wing: 'none', grille: 'slats', fast: 0.3 },
  muscle:   { w: 1.94, belt: 0.92, roof: 1.42, cabF: 0.60, cabR: -1.0, nose: 1.02, tail: 0.90, noseH: 0.80, tailH: 0.98, wing: 'duck', grille: 'mesh', fast: 0.55 },
};

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sgnPow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

/** Loft superellipse rings along z. stations: [z, halfWidth, yBot, yTop, roundness]
 *  roundness ~2 = ellipse, ~3.4 = rounded rectangle. Smooth shading, capped ends. */
function loft(stations, seg = 28) {
  const st = [...stations].sort((a, b) => b[0] - a[0]);
  const pos = [], idx = [];
  st.forEach(([z, hw, y0, y1, n = 3]) => {
    const cy = (y0 + y1) / 2, hh = Math.max(0.01, (y1 - y0) / 2), e = 2 / n;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(hw * sgnPow(c, e), cy + hh * sgnPow(s, e), z);
    }
  });
  for (let r = 0; r < st.length - 1; r++) for (let i = 0; i < seg; i++) {
    const a = r * seg + i, b = r * seg + (i + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  // end caps: fan to a centre point pulled slightly outward
  for (const [r, dz] of [[0, 0.03], [st.length - 1, -0.03]]) {
    const [z, , y0, y1] = st[r], ci = pos.length / 3;
    pos.push(0, (y0 + y1) / 2, z + dz);
    for (let i = 0; i < seg; i++) {
      const a = r * seg + i, b = r * seg + (i + 1) % seg;
      if (dz > 0) idx.push(ci, a, b); else idx.push(ci, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function makeCar(S, { colour = 'rust', hq = true, lamp: real = true } = {}) {
  if (!S || typeof S !== 'object' || !S.shape || !Number.isFinite(S.lf) || !Number.isFinite(S.lr)) S = CARS[DEFAULT_CAR];
  const Y = STYLE[S.shape] || STYLE.sedan;
  const W = Y.w / 2;
  const nose = S.lf + Y.nose, tail = -(S.lr + Y.tail);
  const belt = Y.belt, roofY = Y.roof;
  const root = new THREE.Group();

  const paintM = mat({ color: '#c23a16', roughness: 0.34, metalness: 0.18 }, { key: 'body' });
  const stripeM = mat({ color: '#ece9e0', roughness: 0.4, metalness: 0.1 }, { key: 'body' });
  const glassM = mat({ color: '#111a22', roughness: 0.1, metalness: 0.55, transparent: true, opacity: 0.94 }, { key: 'body' });
  const blackM = mat({ color: '#17191c', roughness: 0.85 }, { key: 'body' });
  const darkM = mat({ color: '#26292e', roughness: 0.7 }, { key: 'body' });
  const chromeM = mat({ color: '#d4d9df', roughness: 0.22, metalness: 0.9 }, { key: 'body' });
  const tyreM = mat({ color: '#191a1c', roughness: 0.95 }, { key: 'body' });
  const rimM = mat({ color: '#c9ced6', roughness: 0.3, metalness: 0.85 }, { key: 'body' });
  const seatM = mat({ color: '#2c2f36', roughness: 0.9 }, { key: 'body' });
  const headM = mat({ color: '#dfe8ee', roughness: 0.2, emissive: '#fff3d0', emissiveIntensity: 0 }, { key: 'body' });
  const tailM = mat({ color: '#7a1016', roughness: 0.3, emissive: '#e02030', emissiveIntensity: 0 }, { key: 'body' });
  const indLM = mat({ color: '#8a5a10', roughness: 0.3, emissive: '#ff9a18', emissiveIntensity: 0 }, { key: 'body' });
  const indRM = indLM.clone();

  const add = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  };
  const box = (parent, m, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) =>
    add(parent, new THREE.BoxGeometry(sx, sy, sz), m, x, y, z, rx, ry, rz);
  const cyl = (parent, m, x, y, z, r, len, rx = 0, ry = 0, rz = 0, seg = 20) =>
    add(parent, new THREE.CylinderGeometry(r, r, len, seg), m, x, y, z, rx, ry, rz);
  // flattened capsule: rounded panel / wing / mirror / lamp lens
  const slab = (parent, m, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    const o = add(parent, new THREE.CapsuleGeometry(0.5, 1, 6, 14), m, x, y, z, rx, ry, rz);
    o.scale.set(sx * 2, sy, sz * 2); return o; // sx/sy/sz are half-extents
  };
  // tube between two points (pillars, stalks)
  const tube = (parent, m, a, b, r) => {
    const A = V3(...a), B = V3(...b), d = B.clone().sub(A), len = d.length();
    const o = add(parent, new THREE.CapsuleGeometry(r, Math.max(0.01, len - r), 4, 10), m);
    o.position.copy(A).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); return o;
  };

  // ---- lower body: one smooth loft. Tapered nose, hood rising to the beltline,
  // fender/haunch bulges over the wheels, tapered tail. No sharp box edges.
  const hoodY = z => belt - (belt - Y.noseH) * clamp((z - Y.cabF) / Math.max(0.1, nose - Y.cabF), 0, 1) ** 0.8;
  const hull = add(root, loft([
    [nose + 0.04, W * 0.52, 0.30, Y.noseH - 0.20, 2.4],
    [nose - 0.10, W * 0.86, 0.19, Y.noseH - 0.06, 2.8],
    [nose - 0.38, W * 0.97, 0.14, Y.noseH + 0.02, 3.1],
    [S.lf + 0.42, W * 1.0, 0.13, hoodY(S.lf + 0.42) + 0.02, 3.2],
    [S.lf, W * 1.03, 0.13, hoodY(S.lf) + 0.03, 3.2],           // front fender bulge
    [S.lf - 0.55, W * 0.99, 0.14, belt, 3.3],
    [Y.cabF, W * 0.985, 0.14, belt + 0.01, 3.3],
    [(Y.cabF + Y.cabR) / 2, W * 0.975, 0.14, belt, 3.3],       // doors, slight tumblehome
    [Y.cabR, W * 1.0, 0.14, belt + 0.015, 3.3],
    [-S.lr + 0.5, W * 1.02, 0.13, belt + 0.03, 3.2],           // rear haunch
    [-S.lr, W * 1.03, 0.13, belt + 0.03, 3.2],
    [tail + 0.42, W * 0.99, 0.15, Y.tailH, 3.1],
    [tail + 0.14, W * 0.93, 0.20, Y.tailH - 0.05, 2.9],
    [tail - 0.02, W * 0.72, 0.30, Y.tailH - 0.18, 2.5],
  ]), paintM);
  // dark undertray / sills, tucked under the loft
  add(root, loft([
    [nose - 0.3, W * 0.9, 0.07, 0.2, 2.6], [0, W * 0.94, 0.06, 0.2, 2.8], [tail + 0.3, W * 0.9, 0.07, 0.2, 2.6],
  ], 20), blackM);
  // side skirts + door shut lines + handles (thin, follow the curved flank)
  for (const sx of [1, -1]) {
    slab(root, blackM, sx * (W - 0.03), 0.2, (Y.cabF + Y.cabR) / 2, 0.035, (Y.cabF - Y.cabR + 0.8) / 2, 0.08, Math.PI / 2);
    for (const z of [0.3, -0.52]) {
      box(root, darkM, sx * (W * 0.985), (belt + 0.28) / 2, z, 0.014, belt - 0.34, 0.02);
      slab(root, chromeM, sx * (W * 0.99), belt - 0.15, z - 0.17, 0.015, 0.09, 0.02, Math.PI / 2);
    }
    // character crease along the flank
    tube(root, chromeM, [sx * W * 0.995, belt - 0.24, Y.cabF + 0.25], [sx * W * 1.0, belt - 0.2, Y.cabR - 0.3], 0.012);
  }
  if (S.shape === 'supercar' || S.shape === 'muscle' || S.shape === 'coupe') {
    const hoodLen = nose - Y.cabF;
    slab(root, stripeM, 0, (hoodY(nose - 0.2) + belt) / 2 + 0.015, Y.cabF + hoodLen / 2, 0.17, hoodLen / 2, 0.012, Math.PI / 2 - Math.atan2(belt - Y.noseH, hoodLen));
  }

  // ---- cabin: smooth glass loft (windshield slope, curved roof line, fastback
  // rear slope by style) + solid paint roof cap + thick pillars. Driver inside.
  const cabLen = Y.cabF - Y.cabR, cabMid = (Y.cabF + Y.cabR) / 2, glassW = W - 0.16;
  const rearSlope = 0.3 + Y.fast * 0.55;
  add(root, loft([
    [Y.cabF + 0.46, glassW * 0.8, belt - 0.05, belt + 0.05, 2.6],
    [Y.cabF + 0.18, glassW * 0.93, belt - 0.05, roofY - 0.22, 2.9],
    [Y.cabF - 0.2, glassW, belt - 0.05, roofY - 0.03, 3.1],
    [cabMid + 0.1, glassW, belt - 0.05, roofY, 3.1],
    [Y.cabR + 0.28, glassW * 0.98, belt - 0.05, roofY - 0.04, 3.1],
    [Y.cabR - rearSlope * 0.45, glassW * 0.92, belt - 0.05, roofY - 0.2 - Y.fast * 0.12, 2.9],
    [Y.cabR - rearSlope, glassW * 0.82, belt - 0.05, belt + 0.07, 2.6],
  ]), glassM);
  // roof cap: thin paint loft hugging the glass top
  add(root, loft([
    [Y.cabF - 0.12, glassW * 0.86, roofY - 0.09, roofY + 0.015, 2.8],
    [cabMid + 0.1, glassW * 0.94, roofY - 0.07, roofY + 0.04, 3.0],
    [Y.cabR + 0.34, glassW * 0.9, roofY - 0.09, roofY + 0.01, 2.8],
  ], 22), paintM);
  for (const sx of [1, -1]) {
    tube(root, paintM, [sx * glassW * 0.94, belt + 0.02, Y.cabF + 0.3], [sx * glassW * 0.9, roofY - 0.04, Y.cabF - 0.22], 0.045); // A pillar
    tube(root, paintM, [sx * glassW * 0.96, belt + 0.02, -0.16], [sx * glassW * 0.95, roofY - 0.03, -0.2], 0.032);               // B pillar
    tube(root, paintM, [sx * glassW * 0.93, belt + 0.02, Y.cabR - rearSlope * 0.55], [sx * glassW * 0.88, roofY - 0.06, Y.cabR + 0.3], 0.055); // C pillar
  }
  slab(root, paintM, 0, roofY + 0.075, Y.cabR + 0.42, 0.02, 0.045, 0.11, -0.3); // shark fin

  // ---- interior (faint through tint, clear in first person)
  const seatY = S.shape === 'supercar' ? 0.40 : 0.50, seatZ = -0.28;
  for (const sx of [-0.38, 0.38]) {
    slab(root, seatM, sx, seatY, seatZ, 0.27, 0.07, 0.27);
    slab(root, seatM, sx, seatY + 0.34, seatZ - 0.3, 0.27, 0.36, 0.08, -0.16);
    slab(root, seatM, sx, seatY + 0.72, seatZ - 0.38, 0.16, 0.09, 0.06, -0.16);
  }
  slab(root, seatM, 0, seatY + 0.05, -1.0, 0.66, 0.09, 0.24);
  slab(root, darkM, 0, belt - 0.06, Y.cabF - 0.08, glassW - 0.04, 0.09, 0.18);
  slab(root, darkM, 0, 0.42, 0.02, 0.16, 0.18, 0.44);
  const wheelC = V3(-0.38, belt - 0.02, 0.32), wheelR = 0.185;
  const swheel = new THREE.Group(); swheel.position.copy(wheelC); swheel.rotation.x = -0.42; root.add(swheel);
  add(swheel, new THREE.TorusGeometry(wheelR, 0.024, 10, 28), darkM);
  box(swheel, darkM, 0, 0, 0, wheelR * 2 - 0.03, 0.045, 0.04);
  box(swheel, darkM, 0, -wheelR / 2, 0, 0.045, wheelR, 0.04);
  cyl(root, darkM, -0.38, belt - 0.1, 0.44, 0.03, 0.3, Math.PI / 2 - 0.42);

  let lcd = null, cv = null, shown = '';
  const dashM = mat({ color: '#14181d', roughness: 0.4, emissive: '#223', emissiveIntensity: 0.4 }, { key: 'body' });
  if (typeof document !== 'undefined') {
    cv = document.createElement('canvas'); cv.width = 320; cv.height = 160;
    lcd = new THREE.CanvasTexture(cv); dashM.map = lcd; dashM.emissive.set('#ffffff'); dashM.emissiveMap = lcd; dashM.emissiveIntensity = 0.9; dashM.color.set('#000000');
  }
  box(root, dashM, -0.38, belt - 0.01, 0.5, 0.42, 0.2, 0.03, -0.25);
  const dash = st => {
    if (!cv) return;
    const k = st.on ? `${st.speed}|${st.gear}|${Math.round(st.rev * 40)}|${st.left}|${st.right}|${st.light}` : 'off';
    if (k === shown) return; shown = k;
    const g = cv.getContext('2d');
    g.fillStyle = st.on ? '#14181d' : '#3a4046'; g.fillRect(0, 0, 320, 160);
    if (st.on) {
      for (let i = 0; i < 40; i++) { g.globalAlpha = i < st.rev * 40 ? 1 : 0.15; g.fillStyle = i > 34 ? '#e03018' : '#7fd4a8'; g.fillRect(10 + i * 7.5, 14, 5.5, 22); }
      g.globalAlpha = 1; g.fillStyle = '#e8f0e8'; g.textAlign = 'right';
      g.font = '700 96px Arial,sans-serif'; g.fillText(st.speed, 220, 138);
      g.font = '600 22px Arial,sans-serif'; g.textAlign = 'left'; g.fillText('km/h', 228, 138);
      g.font = '700 58px Arial,sans-serif'; g.fillText(st.gear || 'N', 240, 100);
    }
    lcd.needsUpdate = true;
  };

  // ---- face: grille, twin headlight lenses, indicators, plate
  const lampY = Math.min(belt - 0.2, Y.noseH - 0.1), lampX = W - 0.36;
  if (Y.grille === 'kidney') for (const sx of [1, -1]) slab(root, blackM, sx * 0.24, lampY, nose - 0.06, 0.19, 0.16, 0.05);
  else if (Y.grille === 'lightbar') slab(root, headM, 0, lampY + 0.05, nose - 0.05, W - 0.42, 0.04, 0.04);
  else slab(root, blackM, 0, lampY - 0.03, nose - 0.06, W - 0.55, 0.14, 0.05);
  for (const sx of [1, -1]) {
    slab(root, blackM, sx * lampX, lampY + 0.03, nose - 0.1, 0.3, 0.1, 0.09, 0, sx * -0.18);   // housing
    slab(root, headM, sx * lampX, lampY + 0.03, nose - 0.045, 0.26, 0.065, 0.045, 0, sx * -0.18); // lens
    slab(root, sx > 0 ? indRM : indLM, sx * (W - 0.09), lampY + 0.03, nose - 0.16, 0.055, 0.06, 0.07, 0, sx * -0.35);
    slab(root, blackM, sx * (W - 0.34), 0.3, nose - 0.12, 0.26, 0.1, 0.06, 0, sx * -0.15);    // corner intake
  }
  slab(root, chromeM, 0, 0.36, nose - 0.03, 0.24, 0.065, 0.02);
  // ---- rear: taillight bar, plate, exhausts, diffuser
  slab(root, tailM, 0, Y.tailH - 0.18, tail + 0.02, W - 0.2, 0.07, 0.045);
  slab(root, chromeM, 0, 0.5, tail - 0.01, 0.24, 0.07, 0.02);
  slab(root, blackM, 0, 0.22, tail + 0.1, W - 0.3, 0.11, 0.08);
  const tip = V3(0.55, 0.24, tail - 0.08), tipDir = V3(0, 0.12, -1).normalize();
  if (S.shape !== 'evmuscle') for (const sx of [1, -1])
    cyl(root, chromeM, sx * 0.55, 0.24, tail + 0.02, 0.045, 0.18, Math.PI / 2);
  if (Y.wing === 'gt') {
    for (const sx of [1, -1]) tube(root, blackM, [sx * 0.55, belt - 0.05, tail + 0.42], [sx * 0.55, belt + 0.38, tail + 0.3], 0.035);
    slab(root, blackM, 0, belt + 0.42, tail + 0.26, W - 0.1, 0.028, 0.19, 0.14);
    for (const sx of [1, -1]) slab(root, paintM, sx * (W - 0.06), belt + 0.42, tail + 0.26, 0.018, 0.11, 0.2, 0.14);
  } else if (Y.wing === 'duck') slab(root, paintM, 0, Y.tailH + 0.03, tail + 0.2, W - 0.24, 0.035, 0.17, -0.28);
  else if (Y.wing === 'lip') slab(root, blackM, 0, Y.tailH + 0.015, tail + 0.16, W - 0.3, 0.025, 0.12, -0.2);
  if (S.shape === 'supercar') for (const sx of [1, -1])
    slab(root, blackM, sx * (W * 0.99), belt - 0.3, -0.7, 0.02, 0.16, 0.34); // side intake

  // ---- mirrors on curved stalks
  const mirrors = [];
  for (const sx of [1, -1]) {
    const tl = new THREE.Group(); tl.position.set(sx * (W + 0.14), belt + 0.17, Y.cabF - 0.1); root.add(tl);
    tube(root, paintM, [sx * (W - 0.05), belt + 0.08, Y.cabF - 0.1], [sx * (W + 0.1), belt + 0.16, Y.cabF - 0.1], 0.022);
    slab(tl, paintM, 0, 0, 0.015, 0.11, 0.07, 0.035);
    const face = add(tl, new THREE.PlaneGeometry(0.17, 0.095),
      mat({ color: '#aebac2', roughness: 0.1, metalness: 0.9 }, { key: 'body' }), 0, 0, -0.025, 0, Math.PI);
    mirrors.push({ tl, face, rest: V3(sx * (W + 0.14), belt + 0.17, Y.cabF - 0.1) });
  }

  // ---- wheels: clearly visible — light silver rims, arch trim ring, dark arch
  // recess behind, tyre flush with the flank (not sunk into the body).
  const corners = [];
  const wheelW = S.shape === 'supercar' ? 0.32 : 0.27;
  for (const [front, z, R] of [[true, S.lf, S.rF], [false, -S.lr, S.rR]]) {
    for (const sx of [1, -1]) {
      // arch recess (dark disc) + body-colour arch lip (half torus)
      add(root, new THREE.CircleGeometry(R + 0.075, 26), blackM, sx * (W * 0.99), R, z, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
      add(root, new THREE.TorusGeometry(R + 0.07, 0.038, 10, 26, Math.PI), paintM, sx * (W * 1.005), R, z, 0, Math.PI / 2);
      const steerG = new THREE.Group();
      steerG.position.set(sx * (W - wheelW / 2 + 0.03), R, z); root.add(steerG);
      const spin = new THREE.Group(); steerG.add(spin);
      // tyre: torus sidewalls + tread band, so it reads round from every angle
      cyl(spin, tyreM, 0, 0, 0, R, wheelW * 0.82, 0, 0, Math.PI / 2, 30);
      for (const fx of [1, -1]) add(spin, new THREE.TorusGeometry(R - wheelW * 0.16, wheelW * 0.17, 10, 30), tyreM, fx * wheelW * 0.33, 0, 0, 0, Math.PI / 2);
      // rim: silver face disc, 5 thick spokes, hub, brake disc behind
      cyl(spin, darkM, sx * (wheelW / 2 - 0.055), 0, 0, R * 0.52, 0.03, 0, 0, Math.PI / 2, 24); // brake disc
      add(spin, new THREE.TorusGeometry(R * 0.6, 0.028, 8, 28), rimM, sx * (wheelW / 2 - 0.015), 0, 0, 0, Math.PI / 2); // rim lip
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        slab(spin, rimM, sx * (wheelW / 2 - 0.02), Math.sin(a) * R * 0.32, Math.cos(a) * R * 0.32, 0.026, R * 0.34, 0.055, a);
      }
      cyl(spin, rimM, sx * (wheelW / 2 - 0.01), 0, 0, R * 0.17, 0.05, 0, 0, Math.PI / 2, 18);
      corners.push({ front, sx, steerG, spin, R, z });
    }
  }

  // ---- TWIN headlights: one spotlight per lens, targets offset left/right so
  // two separate pools land on the road at night, like a real car.
  const beams = [1, -1].map(sx => {
    const b = new THREE.SpotLight(0xfff1d6, 0, 85, 0.42, 0.9, 1.4);
    b.position.set(sx * lampX, lampY + 0.03, nose + 0.05);
    b.target.position.set(sx * 0.85, -0.2, 15);
    if (real) { root.add(b); root.add(b.target); }
    return b;
  });
  const beam = beams[0]; // compat alias
  const jack = new THREE.Group(); jack.visible = false; root.add(jack);
  box(jack, mat({ color: '#8c2a1c', roughness: 0.7 }, { key: 'body' }), W - 0.1, 0.17, 0, 0.08, 0.34, 0.3);
  const deck = new THREE.Group(); deck.position.set(0, belt + 0.02, tail + 0.55); root.add(deck);

  // ---- detailed GLB body (licensed models, CREDITS.md) over the loft fallback
  let glbWheels = [], paintMats = [], glbGroup = null;
  const modelKey = S.id === 'sentinel' ? 'sentinel' : (MODEL_FOR[S.shape] || 'sedan');
  const tpl = modelTemplate(modelKey);
  if (tpl) {
    glbGroup = tpl.group.clone(true);
    // clone materials so paint() per car doesn't recolour every car
    const matClone = new Map();
    glbGroup.traverse(o => {
      if (!o.isMesh) return;
      if (!matClone.has(o.material)) { const c = o.material.clone(); c.name = o.material.name; matClone.set(o.material, c); }
      o.material = matClone.get(o.material);
      o.castShadow = o.receiveShadow = true;
    });
    const allMats = [...matClone.values()];
    paintMats = allMats.filter(m => /body|paint|chasis|chassis|^(blue|white|orange|red|lightblue)$/i.test(m.name));
    if (!paintMats.length) paintMats = allMats.filter(m => !/glass|window|tire|tyre|black|grey|gray|chrome|metal|light|rim|plastic|bottom|interior/i.test(m.name)).slice(0, 1);
    if (modelKey === 'sentinel') { paintMats = []; for (const m of allMats) { m.metalness = 0.08; m.roughness = 0.42; m.needsUpdate = true; } }
    else for (const m of paintMats) { m.map = null; m.metalness = 0.25; m.roughness = 0.32; m.needsUpdate = true; }
    for (const m of allMats) if (/glass|window/i.test(m.name)) {
      m.color.set('#10161e'); m.transparent = true; m.opacity = 0.92; m.metalness = 0.4; m.roughness = 0.12; m.map = null; m.needsUpdate = true;
    }
    // scale/align: uniform scale by wheelbase (front/rear wheel node centres)
    // or body length; ground at y=0; wheelbase centred on lf/lr.
    glbGroup.updateMatrixWorld(true);
    const bbox = new THREE.Box3().setFromObject(glbGroup);
    const size = bbox.getSize(V3());
    const wheelNodes = [];
    glbGroup.traverse(o => { if (/wheel/i.test(o.name) && o.children.some(c => c.isMesh)) wheelNodes.push(o); });
    const centres = wheelNodes.map(o => new THREE.Box3().setFromObject(o).getCenter(V3()));
    const frontZ = centres.filter(c => c.z > 0), rearZ = centres.filter(c => c.z <= 0);
    let scale, zOff;
    if (frontZ.length && rearZ.length) {
      const fz = Math.max(...frontZ.map(c => c.z)), rz = Math.min(...rearZ.map(c => c.z));
      scale = (S.lf + S.lr) / Math.max(0.1, fz - rz);
      zOff = S.lf - fz * scale;
    } else { scale = (nose - tail) / Math.max(0.1, size.z); zOff = (nose + tail) / 2 - (bbox.min.z + bbox.max.z) / 2 * scale; }
    const wrap = new THREE.Group();
    wrap.scale.set(scale, scale * (MODEL_FOR[S.shape] === 'hatch' ? 0.8 : 1), scale);
    wrap.position.set(0, -bbox.min.y * scale, zOff);
    wrap.add(glbGroup); root.add(wrap);
    // hide loft body/wheels/mirrors; keep dash + steering wheel for first person
    root.traverse(o => { if (o.isMesh && o.material !== dashM && !swheel.children.includes(o) && !wrap.children.includes(o)) o.visible = false; });
    wrap.traverse(o => { if (o.isMesh) o.visible = !/logo/i.test(o.name); });
    // wheel pivots: spin + front steer around car axes at each wheel centre
    root.updateMatrixWorld(true);
    for (const node of wheelNodes) {
      const c = new THREE.Box3().setFromObject(node).getCenter(V3());
      const local = root.worldToLocal(c.clone());
      const pivot = new THREE.Group(); pivot.position.copy(local); pivot.rotation.order = 'YXZ';
      root.add(pivot); pivot.attach(node);
      glbWheels.push({ pivot, front: local.z > 0, sx: Math.sign(local.x) || 1, y: local.y });
    }
    if (!hq) wrap.traverse(o => { if (o.isMesh) o.castShadow = false; });
  }

  const grip = [V3(), V3()];
  let painted = '';
  const paint = k => {
    if (k === painted || !CAR_BODY[k]) return; painted = k;
    paintM.color.set(CAR_BODY[k][0]); stripeM.color.set(CAR_BODY[k][1]);
    for (const m of paintMats) m.color.set(CAR_BODY[k][0]);
  };
  paint(colour);
  if (!hq) root.traverse(o => { if (o.isMesh) o.castShadow = false; });

  const steerQ = new THREE.Quaternion();
  return {
    dash, paint,
    release() { root.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); lcd?.dispose(); },
    tipAt(o, d) { o.copy(tip).applyMatrix4(root.matrixWorld); d.copy(tipDir).transformDirection(root.matrixWorld); },
    root, deck, crouch: 0, mirrorOut: 0.55,
    eye: [-0.38, Math.min(roofY - 0.22, seatY + 0.62), 0.02],
    grip,
    peg: [V3(-0.2, 0.24, 0.55), V3(-0.56, 0.24, 0.55)],
    pegs2: [V3(0.38, 0.3, -0.95), V3(-0.38, 0.3, -0.95)],
    tip, jack, tipDir, mirrors, beam, beams, steerQ,
    wheels: { F: corners[0].steerG, R: corners[2].steerG },
    seat: V3(-0.38, seatY, seatZ),
    HEAD: V3(-0.38, belt - 0.02, 0.32),
    cabin: { roof: roofY + 0.04, glass: { x: glassW, y0: belt, y1: roofY, z0: Y.cabR, z1: Y.cabF } },
    model: glbGroup ? modelKey : null, glbWheels: glbWheels.length, paintMats: paintMats.length,
    /** p: { steer (+ right), wheelF, wheelR, cF, cR, light, ind, blink, brakeOn, key } */
    pose(p) {
      const cF = clamp(p.cF || 0, -S.droop, S.travel + 0.02), cR = clamp(p.cR || 0, -S.droop, S.travel + 0.02);
      for (const c of corners) {
        c.steerG.rotation.y = c.front ? -(p.steer || 0) : 0;
        c.steerG.position.y = c.R - (c.front ? cF : cR);
        c.spin.rotation.x = ((c.front ? p.wheelF : p.wheelR) || 0) % (Math.PI * 2);
      }
      for (const w of glbWheels) {
        w.pivot.rotation.y = w.front ? -(p.steer || 0) : 0;
        w.pivot.rotation.x = ((w.front ? p.wheelF : p.wheelR) || 0) % (Math.PI * 2);
        w.pivot.position.y = w.y - (w.front ? cF : cR);
      }
      const wa = -(p.steer || 0) * 2.6;
      swheel.rotation.z = wa;
      steerQ.setFromAxisAngle(V3(0, 0, 1), wa * 0.35);
      for (const [i, a0] of [[0, 0], [1, Math.PI]]) {
        const a = a0 + wa;
        grip[i].set(wheelC.x + Math.cos(a) * wheelR, wheelC.y + Math.sin(a) * wheelR * 0.92, wheelC.z - Math.sin(a) * wheelR * 0.39);
      }
      const on = p.key;
      tailM.emissiveIntensity = on ? (p.brakeOn ? 5.5 : p.light ? 1.2 : 0.15) : 0;
      headM.emissiveIntensity = on && p.light ? (p.light === 2 ? 7 : 4) : (on ? 0.8 : 0);
      indLM.emissiveIntensity = on && p.ind === -1 && p.blink ? 5 : 0;
      indRM.emissiveIntensity = on && p.ind === 1 && p.blink ? 5 : 0;
      for (const [i, b] of beams.entries()) {
        const sx = i === 0 ? 1 : -1;
        b.intensity = on && p.light ? (p.light === 2 ? 150 : 88) : 0; // per-lamp; two pools
        b.angle = p.light === 2 ? 0.34 : 0.42;
        b.target.position.set(sx * (p.light === 2 ? 0.7 : 0.9), p.light === 2 ? 0.45 : -0.25, 15);
      }
    },
  };
}
