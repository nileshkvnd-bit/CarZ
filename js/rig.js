// Skeletons with analytic two-bone inverse kinematics. Bones are kept flat in model space, which makes IK simple and exact.
import { THREE, mat, U, SMEAR, STILL } from './gfx.js?v=car2';
import { clamp } from './math.js?v=car2';
const V = () => new THREE.Vector3(), X = V(), Y = V(), Z = V(), D = V(), A = V(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();

let bodyM = null; export const flap = { value: 0 }, trim = { value: new THREE.Color('#c23a16') };
/** One material for every living thing. hide = { value: height } makes a private copy that is cut off above that height, for first person. aM: 0 skin, 1 cloth, 2 hair, 3 fur, 4 gloss, 5 eye. */
export function bodyMaterial(hide, hot = trim) {
  if (bodyM && !hide) return bodyM; const m = mat({ vertexColors: true, roughness: 0.7 }, {
    key: 'body', uniforms: { uSmear: hide ? SMEAR : STILL, uFlap: flap, uTrim: hot, uHide: hide || { value: 99 } }, vHead: 'attribute float aM; uniform float uFlap; varying float vM; varying vec3 vR;', vPos: 'vM = aM; vR = position; { float c = step(.5, aM)*step(aM, 1.5); /* a riding jacket is held still by its armour: only the sleeves ripple, or the cloth would swallow the plates and show them again */ if (aM > 1.01) c *= step(1.1, aM)*smoothstep(.22, .29, abs(position.x)); transformed += normal*c*uFlap*(sin(position.y*31. + uTime*23. + position.x*17.)*.0045 + sin(position.y*13. - uTime*15.)*.004); }',
    fHead: 'uniform vec3 uTrim; uniform float uHide; varying float vM; varying vec3 vR; vec3 bN; float bR; float h3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y)*p.z); }',
    fColor: /* glsl */`if (vR.y > uHide) discard; { float m = floor(vM + .5); vec3 c = diffuseColor.rgb; vec4 a = texture2D(uNoise, vR.xy*1.9 + vR.z*1.3), b = texture2D(uNoise, vR.zy*6.1 + vR.x*4.7); bN = vec3(0.);
      if (m < .5) { c *= .90 + .22*a.r; c *= mix(vec3(1.), vec3(1.10,.93,.90), b.g*.5); bR = mix(.46,.62,b.b); bN = (b.rgb - .5)*.10; }
      else if (m < 1.5) { float weave = sin(vR.y*1100.)*sin((vR.x + vR.z)*1100.); vec4 f = texture2D(uNoise, vec2(vR.x*1.1 + vR.z*1.4, vR.y*.55)*1.7); c *= .80 + .34*f.r + weave*.025; bR = .9; bN = vec3(f.r - .5, (a.g - .5)*.8, f.g - .5)*.75; }
      if (vM > 1.1 && vM < 1.4) { // riding jacket: chest and back bands, zip, seams and ribbed elbows, drawn from the pose it was modelled in
        float t = dot(vR - vec3(0., .97, -.21), vec3(0., .936, .351)), ax = abs(vR.x), w = fwidth(t) + .0008; vec3 pale = vec3(.62,.60,.55), hot = uTrim; float body = smoothstep(.185, .175, ax);
        float b1 = smoothstep(.300 - w, .300 + w, t - ax*.22)*smoothstep(.338 + w, .338 - w, t - ax*.22), b2 = smoothstep(.344 - w, .344 + w, t - ax*.22)*smoothstep(.358 + w, .358 - w, t - ax*.22); c = mix(c, pale*(.8 + .3*b.r), b1*body); c = mix(c, hot, b2*body);
        float seam = smoothstep(.0035, .001, abs(ax - .118 - t*.05))*body + smoothstep(.0035, .001, abs(t - .185))*body + smoothstep(.005, .002, ax)*step(0., dot(vR - vec3(0.,1.27,-.035), vec3(0.,-.351,.936))); c *= 1. - .6*clamp(seam, 0., 1.);
        float el = smoothstep(.075, .05, length(vR.yz - vec2(1.2, .165)))*step(.2, ax); float rb = sin((vR.y - vR.z)*260.); c *= 1. - el*.35*smoothstep(-.2,.6,rb); bN.y += el*rb*.5; bR = .62; bN *= .6; }
      else if (m > 1.5 && m < 2.5) { float s = texture2D(uNoise, vec2((vR.x + vR.z*.7)*9., vR.y*1.6)).a; c *= .6 + .9*s; bR = .38; bN = vec3(s - .5, 0., 0.)*.5; }
      else if (m > 2.5 && m < 3.5) { float s = texture2D(uNoise, vec2(vR.x*7. + vR.y*9., vR.z*2.6 + vR.y*2.)).a; c *= .72 + .5*s; c *= .86 + .3*a.g; bR = .82; bN = vec3(s - .5, (b.g - .5), s - .5)*.42; }
      else if (m > 3.5) bR = m < 4.5 ? .28 : .06;
      c *= mix(1., .70, uWet*step(.5, m)*step(m, 3.5)); bR = mix(bR, bR*.5, uWet*step(m, 3.5)); diffuseColor.rgb = c; }`,
    fRough: 'roughnessFactor = bR;', fNormal: 'normal = normalize(normal + mat3(viewMatrix)*bN);',
    // soft light through skin, and a rim of sky light that lifts figures off the background
    fLight: '{ vec3 L = normalize((viewMatrix*vec4(uSun, 0.)).xyz); float nl = dot(normal, L), rim = pow(1. - max(dot(normal, geometryViewDir), 0.), 3.5); reflectedLight.directDiffuse += diffuseColor.rgb*uSunCol*step(vM, .5)*vec3(.9,.28,.14)*smoothstep(-.35, .25, nl)*(1. - smoothstep(.0,.5,nl))*.35; reflectedLight.indirectDiffuse += (diffuseColor.rgb*.8 + .02)*(uHorizon*.35 + uSunCol*max(0., dot(-geometryViewDir, L))*.7)*rim; }',
  }); return hide ? m : (bodyM = m);
}

/** joints: [[x, y, z], ...] in the pose the mesh was modelled in. */
export function makeRig(geometry, joints) {
  const root = new THREE.Group(), bones = joints.map(j => { const b = new THREE.Bone(); b.position.set(...j); root.add(b); return b; });
  const mesh = new THREE.SkinnedMesh(geometry, bodyMaterial()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh); root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); const up = root.updateMatrixWorld; root.updateMatrixWorld = function (f) { if (root.visible) up.call(root, f); }; // hidden figures cost nothing
  const rest = joints.map(j => new THREE.Vector3(...j));
  const basis = (dir, pole) => { Y.copy(dir).normalize(); X.crossVectors(Y, pole).normalize(); if (X.lengthSq() < 0.5) X.set(1, 0, 0); Z.crossVectors(X, Y); return m4.makeBasis(X, Y, Z); };
  const cache = new Map();
  const R = {
    root, bones, mesh, rest,
    /** Place bone i relative to an already placed parent p. */
    follow(i, p, q) { const b = bones[i], o = bones[p]; b.position.copy(rest[i]).sub(rest[p]).applyQuaternion(o.quaternion).add(o.position); if (q) b.quaternion.copy(q); else b.quaternion.copy(o.quaternion); return b; },
    /** Bend bones a-b so that joint c reaches target; pole is the way the middle joint points. */
    reach(a, b, c, target, pole) {
      const l1 = rest[a].distanceTo(rest[b]), l2 = rest[b].distanceTo(rest[c]), P = bones[a].position; D.copy(target).sub(P); let d = D.length(); const full = (l1 + l2) * 0.998; let stretch = 1; if (d > full) stretch = Math.min(d / full, 1.06); d = clamp(d, Math.abs(l1 - l2) + 0.01, full * stretch); D.normalize();
      const L1 = l1 * stretch, L2 = l2 * stretch, cs = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), sn = Math.sqrt(1 - cs * cs); A.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
      let r = cache.get(a); if (!r) { const u = rest[b].clone().sub(rest[a]), w = rest[c].clone().sub(rest[b]), ax = rest[c].clone().sub(rest[a]).normalize(), pl = u.clone().addScaledVector(ax, -u.dot(ax)); if (pl.length() < 0.02) pl.copy(pole); r = { u: new THREE.Quaternion().setFromRotationMatrix(basis(u, pl)).invert(), w: new THREE.Quaternion().setFromRotationMatrix(basis(w, pl)).invert() }; cache.set(a, r); }
      bones[b].position.copy(P).addScaledVector(D, cs * L1).addScaledVector(A, sn * L1); bones[c].position.copy(P).addScaledVector(D, d);
      const u = V().copy(bones[b].position).sub(P), w = V().copy(bones[c].position).sub(bones[b].position);
      bones[a].quaternion.setFromRotationMatrix(basis(u, A)).multiply(r.u); bones[b].quaternion.setFromRotationMatrix(basis(w, A)).multiply(r.w);
    },
  };
  return R;
}
export { q0 };
