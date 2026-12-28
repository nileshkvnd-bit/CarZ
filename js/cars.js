// Car models, built from scratch for Drivers' Diary. Closed cabin, solid roof,
// dark tinted glass, four wheels in arches. Model space: x left, y up, z forward,
// origin on the ground under the centre of mass. Driver sits at x=-0.38 (right-hand drive).
import { THREE, mat } from './gfx.js?v=car2';
import { clamp } from './math.js?v=car2';
import { CARS, DEFAULT_CAR } from './car-specs.js?v=car2';

export const CAR_BODY = {
  rust: ['#c23a16', '#ece9e0'], teal: ['#0f6a63', '#efe6cf'], blue: ['#1f4f9c', '#ece9e0'],
  sun: ['#e0a21a', '#1d1d1d'], night: ['#23262b', '#c23a16'], lime: ['#58a618', '#1c1d1e'],
  orange: ['#e5590e', '#1c1d1e'], red: ['#c4141c', '#ece9e0'], snow: ['#e6e3da', '#c4141c'],
};

// Per body style: width, beltline height, roof height, cabin z span, nose/tail overhang.
const STYLE = {
  supercar: { w: 1.98, belt: 0.78, roof: 1.18, cabF: 0.55, cabR: -0.95, nose: 1.05, tail: 0.95, wing: 'gt', grille: 'intake' },
  sport:    { w: 1.90, belt: 0.88, roof: 1.42, cabF: 0.72, cabR: -1.15, nose: 0.95, tail: 0.95, wing: 'lip', grille: 'kidney' },
  evmuscle: { w: 1.94, belt: 0.92, roof: 1.44, cabF: 0.70, cabR: -1.10, nose: 0.98, tail: 0.92, wing: 'duck', grille: 'lightbar' },
  sedan:    { w: 1.86, belt: 0.90, roof: 1.46, cabF: 0.75, cabR: -1.18, nose: 0.92, tail: 0.98, wing: 'none', grille: 'slats' },
  coupe:    { w: 1.86, belt: 0.86, roof: 1.36, cabF: 0.65, cabR: -1.05, nose: 1.00, tail: 0.90, wing: 'lip', grille: 'mesh' },
  hatch:    { w: 1.80, belt: 0.92, roof: 1.50, cabF: 0.72, cabR: -1.30, nose: 0.82, tail: 0.70, wing: 'none', grille: 'slats' },
  compact:  { w: 1.72, belt: 0.90, roof: 1.48, cabF: 0.68, cabR: -1.18, nose: 0.78, tail: 0.68, wing: 'none', grille: 'slats' },
  muscle:   { w: 1.92, belt: 0.90, roof: 1.40, cabF: 0.62, cabR: -1.02, nose: 1.05, tail: 0.92, wing: 'duck', grille: 'mesh' },
};

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeCar(S, { colour = 'rust', hq = true, lamp: real = true } = {}) {
  if (!S || typeof S !== 'object' || !S.shape || !Number.isFinite(S.lf) || !Number.isFinite(S.lr)) S = CARS[DEFAULT_CAR];
  const Y = STYLE[S.shape] || STYLE.sedan;
  const W = Y.w / 2;                       // half width
  const nose = S.lf + Y.nose, tail = -(S.lr + Y.tail);
  const belt = Y.belt, roofY = Y.roof;
  const root = new THREE.Group();

  // ---- materials (paint colour is set by paint())
  const paintM = mat({ color: '#c23a16', roughness: 0.32, metalness: 0.25 }, { key: 'body' });
  const stripeM = mat({ color: '#ece9e0', roughness: 0.4, metalness: 0.1 }, { key: 'body' });
  const glassM = mat({ color: '#10161c', roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.92 }, { key: 'body' });
  const blackM = mat({ color: '#17191c', roughness: 0.85 }, { key: 'body' });
  const darkM = mat({ color: '#26292e', roughness: 0.7 }, { key: 'body' });
  const chromeM = mat({ color: '#c8ccd2', roughness: 0.25, metalness: 0.9 }, { key: 'body' });
  const tyreM = mat({ color: '#141517', roughness: 0.95 }, { key: 'body' });
  const rimM = mat({ color: '#3a3e44', roughness: 0.35, metalness: 0.8 }, { key: 'body' });
  const seatM = mat({ color: '#2c2f36', roughness: 0.9 }, { key: 'body' });
  const headM = mat({ color: '#dfe8ee', roughness: 0.2, emissive: '#fff3d0', emissiveIntensity: 0 }, { key: 'body' });
  const tailM = mat({ color: '#7a1016', roughness: 0.3, emissive: '#e02030', emissiveIntensity: 0 }, { key: 'body' });
  const indLM = mat({ color: '#8a5a10', roughness: 0.3, emissive: '#ff9a18', emissiveIntensity: 0 }, { key: 'body' });
  const indRM = indLM.clone();

  const box = (parent, m, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  };
  const cyl = (parent, m, x, y, z, r, len, rx = 0, ry = 0, rz = 0, seg = 20) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  };

  // ---- lower body: main hull, sills, hood, deck. Solid boxes, body colour.
  const hullTop = belt, hullBot = 0.16;
  box(root, paintM, 0, (hullTop + hullBot) / 2, (nose + tail) / 2, Y.w, hullTop - hullBot, nose - tail);
  box(root, blackM, 0, 0.13, (nose + tail) / 2, Y.w - 0.06, 0.14, nose - tail - 0.1); // undertray/sills shadow line
  // hood: sloped panel from cabin front down to nose
  const hoodLen = nose - Y.cabF;
  box(root, paintM, 0, belt - 0.05, Y.cabF + hoodLen / 2, Y.w - 0.14, 0.09, hoodLen + 0.05, Math.atan2(0.16, hoodLen));
  // front clip / bumper (body colour) + splitter
  box(root, paintM, 0, 0.42, nose - 0.06, Y.w - 0.02, 0.52, 0.16);
  box(root, blackM, 0, 0.15, nose - 0.02, Y.w - 0.2, 0.1, 0.22);
  // rear deck + bumper
  const deckLen = Y.cabR - tail;
  box(root, paintM, 0, belt - 0.02, tail + deckLen / 2, Y.w - 0.1, 0.1, deckLen + 0.05, -Math.atan2(0.08, deckLen));
  box(root, paintM, 0, 0.44, tail + 0.06, Y.w - 0.02, 0.54, 0.16);
  box(root, blackM, 0, 0.2, tail + 0.05, Y.w - 0.34, 0.22, 0.1); // diffuser
  // fender shoulders over wheels
  for (const sx of [1, -1]) for (const z of [S.lf, -S.lr])
    box(root, paintM, sx * (W - 0.07), belt - 0.08, z, 0.2, 0.24, 1.05);
  // side skirts + door shut lines + handles + crease stripe
  for (const sx of [1, -1]) {
    box(root, blackM, sx * (W - 0.01), 0.22, (Y.cabF + Y.cabR) / 2, 0.06, 0.16, Y.cabF - Y.cabR + 0.7);
    box(root, darkM, sx * (W + 0.002), belt - 0.22, (Y.cabF + Y.cabR) / 2, 0.012, 0.03, Y.cabF - Y.cabR);
    for (const z of [0.28, -0.55]) {
      box(root, darkM, sx * (W + 0.002), (belt + 0.25) / 2, z, 0.012, belt - 0.3, 0.025); // shut line
      box(root, chromeM, sx * (W + 0.012), belt - 0.14, z - 0.16, 0.03, 0.035, 0.17);    // handle
    }
  }
  if (S.shape === 'supercar' || S.shape === 'muscle' || S.shape === 'coupe')
    box(root, stripeM, 0, belt + 0.005, Y.cabF + hoodLen / 2, 0.34, 0.02, hoodLen, Math.atan2(0.16, hoodLen));

  // ---- cabin: SOLID greenhouse. Glass block + roof panel + thick pillars.
  // Glass spans belt..roof, narrower than body. Driver head sits inside it.
  const cabLen = Y.cabF - Y.cabR, cabMid = (Y.cabF + Y.cabR) / 2, glassW = Y.w - 0.3;
  const glassH = roofY - belt;
  box(root, glassM, 0, belt + glassH / 2, cabMid, glassW, glassH, cabLen);
  // sloped windshield + rear glass overlays (paint-colour header rails hide seams)
  const wsLen = Math.hypot(glassH, 0.42);
  box(root, glassM, 0, belt + glassH / 2, Y.cabF + 0.08, glassW - 0.04, wsLen, 0.045, Math.atan2(0.42, glassH));
  box(root, glassM, 0, belt + glassH / 2, Y.cabR - 0.08, glassW - 0.04, wsLen, 0.045, -Math.atan2(0.42, glassH));
  // roof panel: solid, body colour, clearly visible from above/behind
  box(root, paintM, 0, roofY + 0.035, cabMid - 0.05, glassW + 0.1, 0.07, cabLen - 0.25);
  box(root, paintM, 0, roofY + 0.01, Y.cabF - 0.02, glassW + 0.08, 0.09, 0.16); // header rail
  // A and C pillars: thick, body colour, at glass corners
  for (const sx of [1, -1]) {
    box(root, paintM, sx * (glassW / 2 - 0.02), belt + glassH / 2, Y.cabF - 0.06, 0.11, glassH + 0.04, 0.13, 0.32);
    box(root, paintM, sx * (glassW / 2 - 0.02), belt + glassH / 2, Y.cabR + 0.08, 0.12, glassH + 0.04, 0.2, -0.28);
    box(root, paintM, sx * (glassW / 2 - 0.01), belt + glassH / 2, -0.18, 0.07, glassH, 0.08); // B pillar
    box(root, paintM, sx * (W - 0.09), belt + 0.015, cabMid, 0.2, 0.05, cabLen + 0.15);          // shoulder rail
  }
  // shark fin
  box(root, paintM, 0, roofY + 0.11, Y.cabR + 0.32, 0.035, 0.09, 0.2, -0.35);

  // ---- interior (seen faintly through tint, and in first person)
  const seatY = S.shape === 'supercar' ? 0.40 : 0.50, seatZ = -0.28;
  for (const sx of [-0.38, 0.38]) {
    box(root, seatM, sx, seatY, seatZ, 0.52, 0.12, 0.52);
    box(root, seatM, sx, seatY + 0.34, seatZ - 0.3, 0.52, 0.66, 0.13, -0.16);
    box(root, seatM, sx, seatY + 0.72, seatZ - 0.38, 0.3, 0.16, 0.1, -0.16);
  }
  box(root, seatM, 0, seatY + 0.05, -1.0, 1.3, 0.16, 0.45); // rear bench
  box(root, darkM, 0, belt - 0.06, Y.cabF - 0.08, glassW - 0.05, 0.16, 0.34); // dash top
  box(root, darkM, 0, 0.42, 0.02, 0.3, 0.34, 0.85); // console
  // steering wheel (RHD, x=-0.38)
  const wheelC = V3(-0.38, belt - 0.02, 0.32), wheelR = 0.185;
  const swheel = new THREE.Group(); swheel.position.copy(wheelC); swheel.rotation.x = -0.42; root.add(swheel);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.024, 10, 28), darkM);
  rim.castShadow = true; swheel.add(rim);
  box(swheel, darkM, 0, 0, 0, wheelR * 2 - 0.03, 0.045, 0.04);
  box(swheel, darkM, 0, -wheelR / 2, 0, 0.045, wheelR, 0.04);
  cyl(root, darkM, -0.38, belt - 0.1, 0.44, 0.03, 0.3, Math.PI / 2 - 0.42);

  // dash LCD (canvas in browser; plain panel in node)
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

  // ---- face: grille, headlights, indicators, plate
  const lampY = belt - 0.22;
  if (Y.grille === 'kidney') for (const sx of [1, -1]) box(root, blackM, sx * 0.24, lampY, nose + 0.015, 0.36, 0.3, 0.05);
  else if (Y.grille === 'lightbar') box(root, headM, 0, lampY + 0.06, nose + 0.015, Y.w - 0.5, 0.07, 0.05);
  else box(root, blackM, 0, lampY - 0.02, nose + 0.01, Y.w - 0.72, 0.26, 0.05);
  for (const sx of [1, -1]) {
    box(root, headM, sx * (W - 0.34), lampY + 0.05, nose + 0.02, 0.52, 0.13, 0.06);
    box(root, sx > 0 ? indRM : indLM, sx * (W - 0.1), lampY + 0.05, nose + 0.02, 0.12, 0.13, 0.06);
    box(root, blackM, sx * (W - 0.32), 0.3, nose + 0.01, 0.5, 0.18, 0.05); // corner intake
  }
  box(root, chromeM, 0, 0.34, nose + 0.03, 0.46, 0.12, 0.02); // front plate
  // ---- rear: taillight bar, plate, exhausts
  box(root, tailM, 0, belt - 0.16, tail - 0.015, Y.w - 0.24, 0.13, 0.05);
  box(root, chromeM, 0, 0.48, tail - 0.03, 0.46, 0.13, 0.02);
  const tip = V3(0.55, 0.24, tail - 0.08), tipDir = V3(0, 0.12, -1).normalize();
  if (S.shape !== 'evmuscle') for (const sx of [1, -1])
    cyl(root, chromeM, sx * 0.55, 0.24, tail - 0.04, 0.045, 0.16, Math.PI / 2);
  // spoiler
  if (Y.wing === 'gt') {
    for (const sx of [1, -1]) box(root, blackM, sx * 0.55, belt + 0.18, tail + 0.28, 0.06, 0.36, 0.24, 0.2);
    box(root, blackM, 0, belt + 0.4, tail + 0.22, Y.w - 0.12, 0.045, 0.34, 0.14);
    for (const sx of [1, -1]) box(root, paintM, sx * (W - 0.08), belt + 0.4, tail + 0.22, 0.03, 0.2, 0.36, 0.14);
  } else if (Y.wing === 'duck') box(root, paintM, 0, belt + 0.07, tail + 0.18, Y.w - 0.3, 0.06, 0.3, -0.3);
  else if (Y.wing === 'lip') box(root, blackM, 0, belt + 0.045, tail + 0.14, Y.w - 0.36, 0.04, 0.2, -0.2);
  if (S.shape === 'supercar') for (const sx of [1, -1])
    box(root, blackM, sx * (W + 0.002), belt - 0.28, -0.72, 0.015, 0.3, 0.62); // side intake

  // ---- mirrors on stalks
  const mirrors = [];
  for (const sx of [1, -1]) {
    const tl = new THREE.Group(); tl.position.set(sx * (W + 0.13), belt + 0.16, Y.cabF - 0.12); root.add(tl);
    box(root, paintM, sx * (W + 0.04), belt + 0.1, Y.cabF - 0.12, 0.14, 0.04, 0.05);
    box(tl, paintM, 0, 0, 0.015, 0.2, 0.12, 0.05);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.095),
      mat({ color: '#aebac2', roughness: 0.1, metalness: 0.9 }, { key: 'body' }));
    face.position.z = -0.012; face.rotation.y = Math.PI; tl.add(face);
    mirrors.push({ tl, face, rest: V3(sx * (W + 0.13), belt + 0.16, Y.cabF - 0.12) });
  }

  // ---- wheels: tyre + rim + spokes, in arches (dark arch tubs behind)
  const corners = [];
  const wheelW = S.shape === 'supercar' ? 0.3 : 0.25;
  for (const [front, z, R] of [[true, S.lf, S.rF], [false, -S.lr, S.rR]]) {
    for (const sx of [1, -1]) {
      cyl(root, blackM, sx * (W - 0.16), R, z, R + 0.09, 0.1, 0, 0, Math.PI / 2, 24); // arch tub
      const steerG = new THREE.Group();
      steerG.position.set(sx * (W - wheelW / 2 - 0.015), R, z); root.add(steerG);
      const spin = new THREE.Group(); steerG.add(spin);
      cyl(spin, tyreM, 0, 0, 0, R, wheelW, 0, 0, Math.PI / 2, 28);
      cyl(spin, rimM, sx * (wheelW / 2 - 0.02), 0, 0, R * 0.62, 0.05, 0, 0, Math.PI / 2, 24);
      cyl(spin, chromeM, sx * (wheelW / 2 + 0.005), 0, 0, R * 0.16, 0.03, 0, 0, Math.PI / 2, 16);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        box(spin, rimM, sx * (wheelW / 2 - 0.01), Math.sin(a) * R * 0.34, Math.cos(a) * R * 0.34,
          0.045, R * 0.72, 0.09, a, 0, 0);
      }
      corners.push({ front, sx, steerG, spin, R, z });
    }
  }

  // headlight beam
  const beam = new THREE.SpotLight(0xfff1d6, 0, 85, 0.55, 1, 1.4);
  beam.position.set(0, lampY, nose + 0.15); beam.target.position.set(0, 0.1, 16);
  if (real) { root.add(beam); root.add(beam.target); }
  const jack = new THREE.Group(); jack.visible = false; root.add(jack);
  box(jack, mat({ color: '#8c2a1c', roughness: 0.7 }, { key: 'body' }), W - 0.1, 0.17, 0, 0.08, 0.34, 0.3);
  const deck = new THREE.Group(); deck.position.set(0, belt + 0.02, tail + 0.55); root.add(deck);

  const grip = [V3(), V3()];
  let painted = '';
  const paint = k => {
    if (k === painted || !CAR_BODY[k]) return; painted = k;
    paintM.color.set(CAR_BODY[k][0]); stripeM.color.set(CAR_BODY[k][1]);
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
    tip, jack, tipDir, mirrors, beam, steerQ,
    wheels: { F: corners[0].steerG, R: corners[2].steerG },
    seat: V3(-0.38, seatY, seatZ),
    HEAD: V3(-0.38, belt - 0.02, 0.32),
    cabin: { roof: roofY + 0.07, glass: { x: glassW / 2, y0: belt, y1: roofY, z0: Y.cabR, z1: Y.cabF } },
    /** p: { steer (+ right), wheelF, wheelR, cF, cR, light, ind, blink, brakeOn, key } */
    pose(p) {
      const cF = clamp(p.cF || 0, -S.droop, S.travel + 0.02), cR = clamp(p.cR || 0, -S.droop, S.travel + 0.02);
      for (const c of corners) {
        c.steerG.rotation.y = c.front ? -(p.steer || 0) : 0;
        c.steerG.position.y = c.R - (c.front ? cF : cR);
        c.spin.rotation.x = ((c.front ? p.wheelF : p.wheelR) || 0) % (Math.PI * 2);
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
      beam.intensity = on && p.light ? (p.light === 2 ? 230 : 135) : 0;
      beam.angle = p.light === 2 ? 0.42 : 0.52;
      beam.target.position.set(0, p.light === 2 ? 0.5 : -0.2, 16);
    },
  };
}
