// Light after dark: street lamps on the existing electricity poles, a bulb at every place that serves riders, and the lights of traffic and friends.
// The nearest six light the ground and walls (see NEAR in gfx.js); every other one is a glow in the distance.
import { THREE, U, mat } from './gfx.js?v=car3';
import { PLACES, POSTS } from './sites.js?v=car3';
import { place } from './route.js?v=car3';
import * as TR from './terrain.js?v=car3';
import { smooth, clamp } from './math.js?v=car3';
export const NEAREST = 6, MOVING = 16;
export function makeLamps(scene, poles) {
  const fixed = [], heads = [], add = (x, y, z, w, size) => fixed.push({ x, y, z, w, size });
  poles.forEach(([x, y, z, h, s, l], i) => { const street = (s > 600 && s < 850) || (s > 3052 && s < 3440); if (!street && i % 3) return; const f = Math.sign(l), dx = -f * Math.cos(h), dz = f * Math.sin(h), Y = y - 1.7; heads.push([x + dx * 0.55, Y, z + dz * 0.55, h]); add(x + dx * 1.05, Y - 0.1, z + dz * 1.05, 105, 1.5); });
  const o = {}; for (const p of PLACES) { if (p.kind === 'view') continue; const f = Math.sign(p.l), l = p.kind === 'fuel' ? p.stop + f * 1.5 : p.l - f * (p.d / 2 + 0.5); place(p.s, l, o); add(o.x, TR.height(o.x, o.z) + (p.kind === 'fuel' ? 3.9 : 2.5), o.z, p.kind === 'fuel' ? 45 : 24, 0.8); } for (const p of POSTS) { place(p.s, 5.6, o); add(o.x, TR.height(o.x, o.z) + 2.8, o.z, 24, 0.8); }
  // the lamp heads: an arm and a shade
  const arm = new THREE.BoxGeometry(1.15, 0.05, 0.05), shade = new THREE.CylinderGeometry(0.05, 0.17, 0.12, 10), M = new THREE.Matrix4(), metal = mat({ color: 0x5b6164, roughness: 0.6, metalness: 0.4 }, { key: 'lamp-arm' }), A = new THREE.InstancedMesh(arm, metal, heads.length), B = new THREE.InstancedMesh(shade, metal, heads.length), lampAt = fixed.slice(0, heads.length);
  heads.forEach(([x, y, z, h], i) => { M.makeRotationY(h).setPosition(x, y + 0.06, z); A.setMatrixAt(i, M); const q = lampAt[i]; M.makeTranslation(q.x, y + 0.02, q.z); B.setMatrixAt(i, M); }); for (const m of [A, B]) { m.computeBoundingSphere(); scene.add(m); }
  const N = fixed.length + MOVING * 4, P = new Float32Array(N * 3), C = new Float32Array(N * 4), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); fixed.forEach((q, i) => { P.set([q.x, q.y, q.z], i * 3); C.set([1, 0.72, 0.4, q.size], i * 4); });
  const u = { uH: { value: 700 } }, glow = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight, uFogK: U.uFogK, ...u }, vertexShader: 'attribute vec4 aC; uniform float uH, uNight; uniform vec3 uFogK; varying vec3 c; void main(){ vec4 m = viewMatrix*vec4(position, 1.); float d = max(-m.z, .1); c = aC.rgb*uNight*exp(-d*uFogK.x*.35); gl_Position = projectionMatrix*m; { vec4 n = projectionMatrix*vec4(m.xy, m.z + .12, 1.); gl_Position.z = n.z/n.w*gl_Position.w; } gl_PointSize = aC.a > 0. ? clamp(aC.a*uH/d, 2.5, 90.) : 0.; if (aC.a <= 0.) gl_Position = vec4(2., 2., 2., 1.); }', fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - .5)*2.; if (r > 1.) discard; float a = pow(1. - r, 3.)*.55 + smoothstep(.26, .1, r)*1.3; gl_FragColor = vec4(c*a, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); glow.frustumCulled = false; glow.renderOrder = 7; glow.visible = false; scene.add(glow);
  const best = [];
  return {
    count: fixed.length, glow,
    /** moving: { x, y, z, h, lamp, tail, w }. at: what the camera follows. */
    update(at, h, moving, tall) {
      const n = U.uNight.value, L = U.uLamp.value; glow.visible = n > 0.01; if (!glow.visible) { for (const v of L) v.w = 0; return; } u.uH.value = tall; let k = fixed.length; best.length = 0; const ax = at.x + Math.sin(h) * 9, az = at.z + Math.cos(h) * 9;
      for (const q of fixed) { const d = Math.hypot(q.x - ax, q.z - az); if (d < 70) best.push({ x: q.x, y: q.y, z: q.z, w: q.w, d }); }
      for (const m of moving.slice(0, MOVING)) { const s = Math.sin(m.h), c = Math.cos(m.h); for (const e of m.wide ? [1, -1] : [1]) { const a = e * (m.wide?.[0] || 0), t = e * (m.wide?.[1] || 0); P.set([m.x + s * m.front + c * a, m.y + m.high, m.z + c * m.front - s * a], k * 3); C.set([1, 0.93, 0.78, m.lamp ? 0.7 : 0], k * 4); k++; P.set([m.x - s * m.back + c * t, m.y + (m.low || m.high), m.z - c * m.back - s * t], k * 3); C.set([1, 0.06, 0.03, m.tail ? 0.36 : 0], k * 4); k++; } if (m.lamp) { const x = m.x + s * (m.front + 5), z = m.z + c * (m.front + 5); best.push({ x, y: m.y + 1.5, z, w: 26, d: Math.hypot(x - ax, z - az) * 0.8 }); } }
      for (; k < N; k++) C[k * 4 + 3] = 0; g.attributes.position.needsUpdate = g.attributes.aC.needsUpdate = true; best.sort((a, b) => a.d - b.d); const edge = Math.min(best[NEAREST]?.d ?? 70, 70); // the last one fades out before another takes its place
      for (let i = 0; i < NEAREST; i++) { const q = best[i]; if (q) L[i].set(q.x, q.y, q.z, q.w * n * clamp(smooth(edge, edge * 0.72, q.d))); else L[i].w = 0; }
    } };
}
