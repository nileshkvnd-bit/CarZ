// Exhaust backfire: a flame with a blue-white core and an orange tail, sparks, and a flash that lights whatever is near.
import { THREE, U } from './gfx.js?v=car4';
import { clamp } from './math.js?v=car4';

const NOISE = 'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1.,0.)), f.x), mix(h(i + vec2(0.,1.)), h(i + 1.), f.x), f.y); }', END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
export function makeFlame(scene) {
  const un = v => ({ value: v }), V = () => new THREE.Vector3(), quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0, 0, -1, 1, 1, -1, 1, 1, 1, 1, 0, 1, 1], 3)); quad.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  // two sheets per flame: one stretched along the pipe, one round ball that always faces the camera, so it reads from any side
  const flames = [0, 1].map(() => { const u = { uTip: un(V()), uDir: un(V()), uLen: un(0.4), uWid: un(0.1), uAge: un(1), uSeed: un(0), uGain: un(0) }, m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...add, uniforms: u,
    vertexShader: 'uniform vec3 uTip, uDir; uniform float uLen, uWid; varying vec2 p; varying float ball; void main(){ ball = position.z; vec3 mid = uTip + uDir*uLen*.42, view = normalize(cameraPosition - mid), w; if (ball < .5) { p = position.xy; vec3 s = normalize(cross(uDir, view) + vec3(1e-4)); w = uTip + uDir*(p.x*uLen - .012) + s*p.y*uWid; } else { p = vec2(position.x*2. - 1., position.y); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); w = uTip + uDir*uLen*.22 + (r*p.x + up*p.y)*uWid*1.15; } gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }',
    fragmentShader: `uniform float uAge, uSeed, uGain; varying vec2 p; varying float ball; ${NOISE}
      void main(){ float b, core, tail; vec2 q = p;
        if (ball < .5) { float x = p.x, tx = n2(vec2(x*5. - uAge*9. + uSeed, p.y*2.6 + uSeed*3.)), ty = n2(vec2(x*12. - uAge*16. - uSeed, p.y*6.)); float w = mix(.30, .92, smoothstep(0., .34, x))*pow(max(0., 1. - x), .62)*(1. - uAge*.35); float y = abs(p.y + (tx - .5)*.95*x + (ty - .5)*.4*x); b = smoothstep(w, w*.25, y)*smoothstep(0., .02, x)*smoothstep(.22, .66, tx*.62 + ty*.5 + (1. - x)*.36 - x*.12 - uAge*.35); core = smoothstep(w*.52, .0, y)*smoothstep(.62, .06, x + uAge*.35); tail = smoothstep(.12, .85, x + uAge*.3); }
        else { float r = length(p), a = atan(p.y, p.x), nn = n2(vec2(cos(a), sin(a))*2.2 + uSeed*5. + r - uAge*3.); b = smoothstep(.55 + nn*.45, .10, r)*.8; core = smoothstep(.42, .0, r)*(1. - uAge); tail = smoothstep(.15, .8, r + uAge*.4); }
        vec3 c = mix(vec3(1., .62, .20), vec3(1., .22, .03), tail)*3.2; c = mix(c, vec3(.42, .66, 1.)*4.6, core*core); c += vec3(.03, .12, 1.)*core*(1. - core)*9.; if (ball < .5) c = mix(c, vec3(.16, .40, 1.)*3.4, smoothstep(.32, .03, p.x)*.85); gl_FragColor = vec4(c*b*uGain*(1. - uAge)*(1. - uAge*.5), 1.);${END}` })); m.frustumCulled = false; m.renderOrder = 10; m.visible = false; scene.add(m); return { u, m, t: 9, life: 0.1, a: 0 }; });
  const N = 60, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aV = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('aP', aP); g.setAttribute('aV', aV);
  const sparks = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, vertexShader: 'attribute vec4 aP, aV; varying float k, y; void main(){ k = aP.w; y = position.y; vec3 v = aV.xyz, a = aP.xyz, d = normalize(v + 1e-4), s = normalize(cross(d, cameraPosition - a) + 1e-5); float D = length(cameraPosition - a); vec3 w = a - d*position.x*(.012 + length(v)*.016) + s*position.y*max(.0022, D*.0008); gl_Position = projectionMatrix*viewMatrix*vec4(w, k > 0. ? 1. : -1.); }', fragmentShader: `varying float k, y; void main(){ if (k <= 0.) discard; gl_FragColor = vec4(mix(vec3(1., .22, .03), vec3(1., .82, .5), k)*(1. - y*y)*k*7., 1.);${END}` })); sparks.frustumCulled = false; sparks.renderOrder = 10; sparks.visible = false; scene.add(sparks);
  const S = Array.from({ length: N }, () => ({ t: 1, life: 1, p: V(), v: V() })); let si = 0, next = 0, live = 0, flash = 0; const col = U.uPopCol.value;
  return {
    flames, parts: [...flames.map(f => f.m), sparks], get flash() { return flash; },
    /** level: 2 full, 1 reduced (dim flame, no flash or sparks), 0 off. dark 0..1 makes it bigger and hotter to the eye. */
    pop(a, n, size, level, dark, vel) {
      if (!level) return; const f = flames[next++ % 2], k = level === 2 ? 1 : 0.22; f.t = 0; f.a = a; f.life = (0.065 + a * 0.075) * (1 + dark * 0.35); f.u.uSeed.value = n * 17; f.u.uLen.value = (0.13 + a * 0.40) * size * (1 + dark * 0.45) * (0.8 + n * 0.4) * (level === 2 ? 1 : 0.6); f.u.uWid.value = (0.035 + a * 0.055) * size * (1 + dark * 0.3); f.u.uGain.value = k * (0.9 + a * 0.9);
      if (level === 2) { flash = Math.max(flash, a * (1 + dark * 0.6)); const c = Math.floor(a * a * 13 * (0.5 + n)); for (let i = 0; i < c; i++) { const o = S[si++ % N], r = () => Math.random() - 0.5; o.t = 0; o.life = 0.16 + Math.random() * 0.4; o.p.copy(f.u.uTip.value); o.v.copy(f.u.uDir.value).multiplyScalar(2.5 + Math.random() * 6 * a).add(V().set(r() * 2.4, r() * 2 + 0.5, r() * 2.4)).add(vel); } live = 1; }
    },
    /** The flame stays with the silencer: tip and dir are where it is this very frame. */
    update(dt, tip, dir) {
      for (const f of flames) { f.t += dt; const k = f.t / f.life; f.m.visible = k < 1; f.u.uTip.value.copy(tip); f.u.uDir.value.copy(dir); f.u.uAge.value = clamp(k); }
      flash = flash < 0.01 ? 0 : flash * Math.exp(-dt * 24); if (flash * 3.8 > U.uPop.value.w) { // one light for all: the brightest flash of this frame has it (main.js clears it first)
        U.uPop.value.set(tip.x + dir.x * 0.2, tip.y + dir.y * 0.2, tip.z + dir.z * 0.2, flash * 3.8); col.setRGB(1, 0.62 + flash * 0.1, 0.32 + flash * 0.25); }
      if (live) { live = 0; S.forEach((o, i) => { o.t += dt; const k = 1 - o.t / o.life; if (k > 0) { live = 1; o.v.y -= 7 * dt; o.v.multiplyScalar(1 - 2.4 * dt); o.p.addScaledVector(o.v, dt); } aP.array.set([o.p.x, o.p.y, o.p.z, Math.max(0, k)], i * 4); aV.array.set([o.v.x, o.v.y, o.v.z, 0], i * 4); }); aP.needsUpdate = aV.needsUpdate = true; } sparks.visible = !!live;
    },
  };
}
