// Working mirrors. Each one films what is behind the bike along the true reflection of the rider's line of sight, a little
// wider than flat glass would give, as real bike mirrors are. They take turns, so only one extra small picture is drawn per frame.
import { THREE } from './gfx.js?v=car3';
import { clamp } from './math.js?v=car3';

const V = () => new THREE.Vector3(), M = V(), N = V(), D = V(), UP = V(), X = V(), Z = V(), E = V(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
export const EYE = [0, 1.63, 0.01], LIMIT = 0.42;
export function makeMirrors(renderer, bike, q) {
  const cam = new THREE.PerspectiveCamera(25, 1.6, 0.2, 700), rts = [0, 1].map(() => { const r = new THREE.WebGLRenderTarget(16, 10, { type: THREE.HalfFloatType, samples: 0 }); r.texture.wrapS = THREE.RepeatWrapping; r.texture.repeat.x = -1; r.texture.offset.x = 1; return r; }), aim = [[0, 0], [0, 0]], base = [];
  const glass = rts.map(r => new THREE.MeshBasicMaterial({ map: r.texture, color: 0xdfe6e8 })), chrome = bike.mirrors.map(m => m.face.material); let turn = 0, tick = 0, on = false, fresh = 0;
  // resting aim: straight back, slightly out and down, for a rider sitting upright
  bike.mirrors.forEach((m, i) => { const x = i ? -1 : 1; m.tl.rotation.order = 'YXZ'; D.copy(m.rest).sub(E.fromArray(bike.eye || EYE)).normalize(); N.set(x * (bike.mirrorOut || 0.13), -0.035, -1).normalize().sub(D).normalize(); base.push([Math.atan2(-N.x, -N.z), Math.asin(clamp(N.y, -1, 1))]); });
  const place = i => { const m = bike.mirrors[i]; m.tl.rotation.set(base[i][1] + aim[i][1], base[i][0] + aim[i][0], 0); };
  const size = Q => { q = Q; const [w, h] = Q.mirror; rts.forEach(r => r.setSize(w, h)); cam.far = Q.mirrorFar; cam.aspect = w / h; cam.updateProjectionMatrix(); fresh = 2; }; size(q); place(0); place(1);
  // the same pictures drawn flat on the screen, for upright phones where the real mirrors are out of view
  const hud = new THREE.Scene(), hc = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1), panes = rts.map(r => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: r.texture }, ex: { value: 1 }, asp: { value: 1.6 }, lit: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', fragmentShader: 'uniform sampler2D t; uniform float ex, asp, lit; varying vec2 u; void main(){ vec2 p = (u - .5)*vec2(asp, 1.)*2., b = vec2(asp, 1.) - .62; float d = length(max(abs(p) - b, 0.)) - .62; float w = fwidth(d); if (d > 0.) discard; vec3 x = texture2D(t, vec2(1. - u.x, 1. - u.y)).rgb*ex*.9; x = clamp((x*(2.43*x + .02))/(x*(2.35*x + .6) + .14), 0., 1.); x = pow(x, vec3(1./2.2)); x = mix(mix(vec3(.05), vec3(.89,.66,.23), lit), x, smoothstep(-.09, -.09 - w*1.5, d)); gl_FragColor = vec4(x, smoothstep(0., -w*1.5, d)); }' })); o.frustumCulled = false; hud.add(o); return o; });
  const rect = [{}, {}]; let inset = false;
  const api = {
    cam, rts, aim, get on() { return on; }, get inset() { return inset; }, setQuality: size, last: 0,
    /** glass on: real reflections. Off: a cheap sky reflection, for views from outside. */
    use(v) { if (v === on) return; on = v; bike.mirrors.forEach((m, i) => { m.face.material = v ? glass[i] : chrome[i]; }); fresh = 2; },
    show(v) { inset = v; }, setAim(a) { for (const i of [0, 1]) { aim[i][0] = clamp(a?.[i]?.[0] || 0, -LIMIT, LIMIT); aim[i][1] = clamp(a?.[i]?.[1] || 0, -LIMIT, LIMIT); place(i); } fresh = 2; },
    turnBy(i, dx, dy) { aim[i][0] = clamp(aim[i][0] + dx, -LIMIT, LIMIT); aim[i][1] = clamp(aim[i][1] + dy, -LIMIT, LIMIT); place(i); },
    layout(w, h, top, x0, x1, share) { const pw = Math.min(w * share, 230), ph = pw / 1.6; hc.right = w; hc.top = 0; hc.bottom = h; hc.updateProjectionMatrix(); [0, 1].forEach(i => { const x = i ? x1 - pw : x0; Object.assign(rect[i], { x, y: top, w: pw, h: ph }); panes[i].position.set(x + pw / 2, top + ph / 2, 0); panes[i].scale.set(pw, ph, 1); }); },
    /** Which mirror is under the finger? Small mirrors get a finger-sized target. */
    pick(x, y, view, w, h) {
      if (inset) for (const i of [0, 1]) { const r = rect[i]; if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return i; } if (!on) return -1; let best = -1, bd = 1e9;
      for (const i of [0, 1]) { bike.mirrors[i].face.getWorldPosition(M); const D2 = M.distanceTo(view.position); M.project(view); if (M.z > 1) continue; const px = (M.x * 0.5 + 0.5) * w, py = (0.5 - M.y * 0.5) * h, r = Math.max(34, 0.085 / D2 / Math.tan(view.fov * Math.PI / 360) * h / 2), d = Math.hypot(px - x, py - y); if (d < r && d < bd) { bd = d; best = i; } } return best;
    },
    light(i, v) { panes[i].material.uniforms.lit.value = v ? 1 : 0; },
    /** Draw at most one mirror. Call after the scene's matrices are up to date, before the main picture. */
    render(scene, hide, reveal) {
      if (!on && !inset) return false; if (fresh > 0) fresh--; else if (++tick % q.mirrorEvery) return false; const i = turn = 1 - turn, m = bike.mirrors[i]; m.face.updateWorldMatrix(true, false); const w = m.face.matrixWorld; M.setFromMatrixPosition(w); N.set(0, 0, -1).transformDirection(w); UP.set(0, 1, 0).transformDirection(w);
      E.fromArray(bike.eye || EYE).applyMatrix4(bike.root.matrixWorld); D.copy(M).sub(E).normalize(); D.addScaledVector(N, -2 * D.dot(N)).normalize(); // reflected line of sight
      Z.copy(D).negate(); X.crossVectors(UP, Z).normalize(); UP.crossVectors(Z, X); cam.quaternion.setFromRotationMatrix(m4.makeBasis(X, UP, Z)); cam.position.copy(M).addScaledVector(D, 0.03); cam.updateMatrixWorld(); q0.copy(cam.quaternion);
      const au = scene.matrixWorldAutoUpdate, sh = renderer.shadowMap.autoUpdate; scene.matrixWorldAutoUpdate = false; renderer.shadowMap.autoUpdate = false; hide(); renderer.setRenderTarget(rts[i]); renderer.render(scene, cam); renderer.setRenderTarget(null); reveal(); scene.matrixWorldAutoUpdate = au; renderer.shadowMap.autoUpdate = sh; api.last = i; return true;
    },
    overlay(exposure) { if (!inset) return; for (const p of panes) p.material.uniforms.ex.value = exposure; const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(hud, hc); renderer.autoClear = ac; },
    prime() { fresh = 2; }, free() { for (const r of rts) r.dispose(); for (const g of glass) g.dispose(); for (const p of panes) { p.geometry.dispose(); p.material.dispose(); } },
  };
  return api;
}
