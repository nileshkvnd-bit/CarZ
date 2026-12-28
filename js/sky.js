// Sky dome, sun, weather and light along the ride, rain, drifting mist and the sea of cloud below the summit.
import { THREE, U, FOG, shader } from './gfx.js?v=car2';
import { clamp, lerp, smooth, damp, rng } from './math.js?v=car2';
import { height, roadY } from './terrain.js?v=car2';
import { at, mood } from './route.js?v=car2';
import { rainAt, mistAt } from './course.js?v=car2';
import * as clock from './clock.js?v=car2';

const C = h => new THREE.Color(h);
// Light along the road: s, zenith, horizon, sun colour, sun power, sky light, fog, glow, cloud cover, exposure
const KEYS = [
  [0,    0x3f6ea8, 0xf0c79a, 0xffc88a, 4.0, 0.95, 0xb9b3a4, 0xd98a44, 0.38, 1.0],
  [420,  0x3a74b8, 0xe2d6bd, 0xffdcae, 4.4, 1.05, 0xb3bcb9, 0xa87a42, 0.42, 1.0],
  [800,  0x3b78ba, 0xd3dad6, 0xffe9cc, 4.3, 1.1,  0xa9bac0, 0x6d5a3c, 0.5,  1.0],
  [1000, 0x4a7296, 0xbcc8c8, 0xfbeed8, 3.4, 1.3,  0x9fb0b2, 0x3c3a30, 0.68, 1.2],
  [1110, 0x6b7f8a, 0xa9b6b2, 0xe6ece6, 1.2, 1.5, 0x95a5a2, 0x181a14, 0.95, 1.3],
  [1340, 0x6b7f8c, 0xaebab2, 0xf0ecdc, 1.5, 1.5, 0x99a7a0, 0x2a2416, 0.92, 1.28],
  [1440, 0x46699a, 0xdcb894, 0xffcf98, 3.2, 1.0,  0xa9a89f, 0xb8713a, 0.6,  1.0],
  [1600, 0x3b5f9c, 0xf6b277, 0xffb066, 4.1, 0.9,  0xb79d8c, 0xf08a40, 0.42, 1.0],
  [1760, 0x37599a, 0xffab68, 0xffa050, 4.3, 0.86, 0xb8948a, 0xff8436, 0.38, 1.0],
].map(k => [k[0], C(k[1]), C(k[2]), C(k[3]), k[4], k[5], C(k[6]), C(k[7]), k[8], k[9]]);
// Sun height falls through the ride; it stays ahead and to the left so shafts and rims show.
const SUN = [[0, 20, 46], [500, 33, 58], [900, 42, 62], [1300, 34, 40], [1600, 13, 24], [1760, 8.5, 20]];

// The same sky at sunset and at night: zenith, horizon, sun or moon, fog, glow
const GOLD = [0x3a4f86, 0xff9c5c, 0xff9648, 0xb98a7c, 0xf07a34].map(C), NIGHT = [C(0x0b1430), C(0x1b2a48), C(0x9fb9ff), C(0x111b30), C(0x1c2b4c)], PALE = C(0x9db4ea);
export function makeSky(T, q, scene, renderer) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 40, 24), shader('varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position, 1.); gl_Position = p.xyww; }', /* glsl */`
    uniform vec3 uZenith, uHorizon, uSunCol; uniform float uTime, uCloud, uNight; uniform sampler2D uNoise; varying vec3 vD; ${FOG}
    void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
      vec3 c = mix(uHorizon, uZenith, 1. - pow(1. - y, 3.4)); c += uGlow*(pow(s, 5.)*.45 + pow(s, 42.)*.9);
      float clear = 1. - smoothstep(.6, .95, uCloud); c += uSunCol*(smoothstep(.99955, .99985, s)*14. + pow(s, 900.)*2.2)*clear;
      if (uNight > .02 && d.y > .02) { vec3 q = d*92., g = floor(q); vec3 h = fract(sin(vec3(dot(g, vec3(127.1,311.7,74.7)), dot(g, vec3(269.5,183.3,246.1)), dot(g, vec3(113.5,271.9,124.6))))*43758.5453); vec3 w = q - g - .25 - h*.5; float st = smoothstep(.13, .02, length(w))*step(.86, h.x)*(.35 + 1.6*h.y*h.y)*(.8 + .2*sin(uTime*(1.5 + h.z*3.) + h.x*40.)); c += vec3(.8,.88,1.)*st*uNight*uNight*clear*smoothstep(.02, .25, d.y); }
      if (d.y > .005) { vec2 p = d.xz/(d.y + .13); vec2 w = uTime*vec2(.0022, .0010);
        float hi = texture2D(uNoise, p*vec2(.045,.12) + w*.6).g; c = mix(c, mix(uHorizon, mix(vec3(1.), uHorizon*1.6, uNight), .5), smoothstep(.50,.80,hi)*.28*smoothstep(.0,.35,d.y)*clear);
        vec2 b = p*.075 + w; float n = texture2D(uNoise, b).r*.60 + texture2D(uNoise, b*3.1 + w).g*.27 + texture2D(uNoise, b*8. + w*2.).b*.13;
        vec2 l = normalize(uSun.xz + 1e-4)*.020; float n2 = texture2D(uNoise, b + l).r*.60 + texture2D(uNoise, b*3.1 + w + l*3.).g*.27 + .065;
        float cv = mix(.63, .28, uCloud), a = smoothstep(cv, cv + .17, n)*smoothstep(.0, .13, d.y), lit = clamp(.55 + (n - n2)*4.2, 0., 1.);
        vec3 shade = mix(uHorizon*.50, uZenith*.75 + .12, .45), top = mix(uHorizon, uSunCol, .45)*1.12; vec3 cl = mix(shade, top, lit)*(1. - smoothstep(cv, cv + .5, n)*.30) + uGlow*pow(s, 7.)*(1. - a*.5)*.9; c = mix(c, cl, a*.93); }
      c = mix(c, airlight(d), smoothstep(.17, -.02, d.y)*.9);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, {}, { side: THREE.BackSide, depthWrite: false })); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  const sun = new THREE.DirectionalLight(0xffffff, 4), hemi = new THREE.HemisphereLight(0xffffff, 0x4a3c26, 1); sun.castShadow = true; scene.add(sun, sun.target, hemi);
  const setShadow = Q => { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } const R = Q.shadowR, c = sun.shadow.camera; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 320; c.updateProjectionMatrix(); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 1.2; }; setShadow(q);

  // reflections for wet roads and paint: the sky baked to a small cube every few seconds
  let pm = null, rt = null, age = 99; const es = new THREE.Scene(), d2 = new THREE.Mesh(dome.geometry, dome.material); d2.frustumCulled = false; es.add(d2);
  function bakeEnv() { if (!pm) pm = new THREE.PMREMGenerator(renderer); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; const o = pm.fromScene(es, 0, 0.1, 100, { size: 64 }); renderer.toneMapping = tm; if (rt) rt.dispose(); rt = o; scene.environment = o.texture; }

  // rain: streaks in a box that follows the camera
  const nR = 3000, P = new Float32Array(nR * 6), E = new Float32Array(nR * 2), r = rng(12); for (let i = 0; i < nR; i++) { const a = [r(), r(), r()]; P.set([...a, ...a], i * 6); E[i * 2 + 1] = 1; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(P, 3)); rg.setAttribute('aE', new THREE.BufferAttribute(E, 1));
  const rain = new THREE.LineSegments(rg, shader('attribute float aE; uniform float uTime, uWind; varying float vA; void main(){ vec3 B = vec3(18.,13.,18.), v = vec3(-1.2 - uWind*2., -17. - position.x*5., -.8); vec3 p = mod(position*B + v*uTime - cameraPosition, B) - B*.5; vA = smoothstep(9., 3., length(p.xz))*smoothstep(.7, 1.8, length(p)); p += cameraPosition - normalize(v)*aE*.42; vA *= mix(1., .15, aE); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }', 'uniform float uRain; uniform vec3 uHorizon; varying float vA; void main(){ gl_FragColor = vec4(uHorizon*1.15 + .06, vA*.24*uRain);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', {}, { transparent: true, depthWrite: false })); rain.frustumCulled = false; rain.renderOrder = 8; scene.add(rain);
  // splashes on the road
  const NS = 110, spl = new THREE.InstancedMesh(new THREE.RingGeometry(0.5, 0.72, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xaebcc0, transparent: true, opacity: 0.26, depthWrite: false }), NS), sp = Array.from({ length: NS }, (_, i) => ({ t: i / NS, x: 0, y: -99, z: 0 })), M = new THREE.Matrix4(); spl.frustumCulled = false; spl.renderOrder = 5; scene.add(spl);

  // drifting mist banks
  const mN = 24, mA = new THREE.InstancedBufferAttribute(new Float32Array(mN * 4), 4), mg = new THREE.InstancedBufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); mg.setIndex([0, 1, 2, 0, 2, 3]); mg.setAttribute('aA', mA);
  const mist = new THREE.Mesh(mg, shader(/* glsl */`attribute vec4 aA; uniform float uTime; varying vec2 p2; varying float al, sd; varying vec3 vP; void main(){ p2 = position.xy; sd = aA.w; vec3 c = aA.xyz + vec3(sin(uTime*.05 + sd*40.)*7., 0., cos(uTime*.043 + sd*30.)*7.); vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vP = c + R*position.x*(11. + sd*9.) + vec3(0.,1.,0.)*position.y*(2.6 + sd*2.6); float d = length(c - cameraPosition); al = smoothstep(7., 20., d)*smoothstep(75., 45., d); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`,
    `uniform float uTime, uMist; uniform sampler2D uNoise; varying vec2 p2; varying float al, sd; varying vec3 vP; ${FOG} void main(){ float e = max(0., 1. - dot(p2, p2)); float n = texture2D(uNoise, p2*vec2(.22,.10) + vec2(uTime*.006 + sd*7., sd*3.)).r*.65 + texture2D(uNoise, p2*vec2(.6,.3) - uTime*.008 + sd).g*.35; float a = e*e*smoothstep(.34,.72,n)*al*uMist*.62; if (a < .004) discard; gl_FragColor = vec4(airlight(normalize(vP - cameraPosition))*1.05, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`, {}, { transparent: true, depthWrite: false })); mist.frustumCulled = false; mist.renderOrder = 7; scene.add(mist);

  // cloud sea in the valleys, seen from the ridge
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(7600, 7600).rotateX(-Math.PI / 2), shader('varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }', /* glsl */`uniform sampler2D uNoise; uniform float uTime, uSea; uniform vec3 uHorizon, uSunCol, uZenith; varying vec3 vP; ${FOG}
    void main(){ vec2 p = vP.xz; vec2 w = uTime*vec2(.0011,.0007); float n = texture2D(uNoise, p*.0011 + w).r*.55 + texture2D(uNoise, p*.0042 + w*2.).g*.3 + texture2D(uNoise, p*.013 + w*3.).b*.15; vec2 l = normalize(uSun.xz)*.03; float n2 = texture2D(uNoise, p*.0011 + w + l).r*.55 + texture2D(uNoise, p*.0042 + w*2. + l*1.6).g*.3 + .075;
      float lit = clamp(.5 + (n - n2)*3.4, 0., 1.), D = length(vP - cameraPosition); vec3 c = mix(mix(uHorizon, uZenith, .55)*.62, mix(uHorizon, uSunCol, .5)*1.05, lit*.85 + .1); float a = smoothstep(.30,.52,n)*uSea*smoothstep(60., 260., D); gl_FragColor = vec4(withFog(c, vP + vec3(0., 40., 0.)), a*.96);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { uSea: { value: 0 } }, { transparent: true, depthWrite: false })); sea.position.set(-80, 74, 850); sea.renderOrder = 6; scene.add(sea);

  for (const m of [rain, spl, mist]) m.layers.set(1); const S = { dark: 0, tun: 0, rain: 0, mist: 0.2, exposure: 1, sea: 0, flash: 0, lightning: 0, onThunder: null, next: 6 }; let mx = 1e9, mz = 1e9; const tmp = new THREE.Color(), pos = {};
  /** s is the bike's place on the road it is on. */
  function update(dt, here, focus, cam, jump, min = clock.NOON) {
    const s = mood(here);
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] < s) i++; const a = KEYS[i], b = KEYS[i + 1], t = clamp((s - a[0]) / (b[0] - a[0])), k = jump ? 1e3 : 1.2;
    U.uTime.value += dt; U.uZenith.value.lerpColors(a[1], b[1], t); U.uHorizon.value.lerpColors(a[2], b[2], t); U.uSunCol.value.lerpColors(a[3], b[3], t); U.uFog.value.lerpColors(a[6], b[6], t); U.uGlow.value.lerpColors(a[7], b[7], t).multiplyScalar(0.62);
    S.rain = damp(S.rain, rainAt(s), k, dt); S.mist = damp(S.mist, mistAt(s), k, dt); S.sea = smooth(1330, 1480, s); S.exposure = lerp(a[9], b[9], t);
    U.uRain.value = smooth(0.05, 0.6, S.rain); U.uWet.value = damp(U.uWet.value, clamp(S.rain * 1.3), jump ? 1e3 : S.rain > U.uWet.value ? 0.6 : 0.12, dt); U.uCloud.value = lerp(a[8], b[8], t); U.uMist.value = S.mist; U.uWind.value = 0.32 + S.rain * 0.4 + smooth(1450, 1650, s) * 0.35;
    let j = 0; while (j < SUN.length - 2 && SUN[j + 1][0] < s) j++; const p = SUN[j], n = SUN[j + 1], f = clamp((s - p[0]) / (n[0] - p[0])), deg = Math.PI / 180; let el = lerp(p[1], n[1], f) * deg, az = lerp(p[2], n[2], f) * Math.PI / 180;
    { // the clock bends the light of the place: low and golden twice a day, then the moon takes over where the sun has faded out
      const D = S.dark = clock.dark(min), G = clock.gold(min) * (1 - S.rain * 0.7) * 0.85, H = clock.height(min), h = clock.hour(min), moon = D > 0.5; S.fade = Math.abs(1 - 2 * D); S.gold = G; U.uNight.value = D; S.high = H;
      for (const [k, c] of [U.uZenith, U.uHorizon, U.uSunCol, U.uFog, U.uGlow].entries()) { c.value.lerp(tmp.copy(GOLD[k]).multiplyScalar(k === 4 ? 0.62 : 1), G * (k === 0 ? 0.5 : k === 3 ? 0.65 : 0.9)); c.value.lerp(tmp.copy(NIGHT[k]).multiplyScalar(k === 4 ? 0.5 : 1), D); } S.exposure = lerp(S.exposure, 1.5, D);
      if (moon) { az = (38 + ((h + 12) % 24 - 12) * 5) * Math.PI / 180; el = 0.72 - Math.abs((h + 12) % 24 - 12) * 0.03; } else { az += (h - 10) * 0.1; el = lerp(0.03, el, H); } }
    U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    if (S.rain > 0.7 && dt) { S.next -= dt; if (S.next < 0) { S.next = 9 + Math.random() * 12; S.flash = 1; S.onThunder && S.onThunder(); } } S.flash = Math.max(0, S.flash - dt * 2.6); const fl = S.flash * (0.55 + 0.45 * Math.sin(U.uTime.value * 60));
    sun.color.copy(U.uSunCol.value); sun.intensity = (S.dark > 0.5 ? 0.5 * (1 - S.rain * 0.6) : lerp(a[4], b[4], t) * lerp(0.5, 1, S.high)) * S.fade + fl * 1.5; U.uSunCol.value.multiplyScalar(0.15 + 0.85 * S.fade); hemi.color.lerpColors(U.uZenith.value, U.uHorizon.value, 0.5).lerp(tmp.set(1, 1, 1), 0.25); hemi.groundColor.setRGB(0.26, 0.21, 0.12); hemi.intensity = lerp(a[5], b[5], t) * 1.35 * lerp(0.72, 1, S.high) + fl * 2; hemi.color.lerp(PALE, S.dark); hemi.groundColor.lerp(tmp.setRGB(0.05, 0.07, 0.12), S.dark); hemi.intensity = lerp(hemi.intensity, 0.34 + fl * 2, S.dark); spl.material.color.setHex(0xaebcc0).multiplyScalar(1 - S.dark * 0.88);
    const tx = sun.shadow.camera.right * 2 / sun.shadow.mapSize.x * 6; sun.target.position.set(Math.round(focus.x / tx) * tx, Math.round(focus.y / tx) * tx, Math.round(focus.z / tx) * tx); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 160);
    U.uFogK.value.set(0.0006 + S.mist * 0.0062 + S.rain * 0.003, focus.y - 6, lerp(0.022, 0.012, smooth(0.3, 0.9, S.mist)));
    age += dt; if (age > (q.hq ? 5 : 20) || jump) { age = 0; bakeEnv(); } scene.environmentIntensity = lerp(0.42, 0.5, S.dark);
    rain.visible = S.rain > 0.03; rg.setDrawRange(0, Math.min(q.rain, nR) * 2); spl.visible = S.rain > 0.15;
    if (spl.visible) { const s = here; at(s, pos); for (let m = 0; m < NS; m++) { const o = sp[m]; o.t += dt * 4.2; if (o.t > 1) { o.t = Math.random() * 0.2; const ds = (Math.random() - 0.2) * 16, lat = (Math.random() - 0.5) * 7; at(s + ds, pos); o.x = pos.x - Math.cos(pos.h) * lat; o.z = pos.z + Math.sin(pos.h) * lat; o.y = roadY(s + ds, lat) + 0.03; } M.makeScale(0.02 + o.t * 0.09, 1, 0.02 + o.t * 0.09).setPosition(o.x, o.y, o.z); spl.setMatrixAt(m, M); } spl.instanceMatrix.needsUpdate = true; }
    mg.instanceCount = Math.min(mN, q.mist); if (Math.hypot(focus.x - mx, focus.z - mz) > 18) { mx = focus.x; mz = focus.z; for (let m = 0; m < mN; m++) { const an = r() * 6.283, d = 16 + r() * 45, x = focus.x + Math.sin(an) * d, z = focus.z + 14 + Math.cos(an) * d; mA.array.set([x, height(x, z) + 0.6 + r() * 2.4, z, r()], m * 4); } mA.needsUpdate = true; }
    sea.visible = S.sea > 0.01; sea.material.uniforms.uSea.value = S.sea;
  }
  return { S, update, sun, setShadow, setQuality(Q) { q = Q; setShadow(Q); }, restore() { pm = null; rt = null; age = 99; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } };
}
