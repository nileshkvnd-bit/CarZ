// Rendering foundations: shared uniforms, layered height fog, the material factory, and a mesh builder.
import * as THREE from 'three';
import { TAU } from './math.js?v=car4';
export { THREE };

const u = value => ({ value });
/** Uniforms shared by every material. Changing one here changes the whole scene. */
export const U = {
  uTime: u(0), uWind: u(0.35), uWet: u(0), uRain: u(0), uMist: u(0.2), uNoise: u(null), uRider: u(new THREE.Vector3()), uFwd: u(new THREE.Vector3(0, 0, 1)),
  uSun: u(new THREE.Vector3(0.4, 0.5, 0.6).normalize()), uSunCol: u(new THREE.Color(1, 0.9, 0.7)),
  uZenith: u(new THREE.Color(0.2, 0.4, 0.7)), uHorizon: u(new THREE.Color(0.8, 0.8, 0.8)), uCloud: u(0.4),
  uFog: u(new THREE.Color(0.7, 0.75, 0.75)), uGlow: u(new THREE.Color(0.8, 0.5, 0.2)), uFogK: u(new THREE.Vector3(0.002, 100, 0.03)), // density, base height, falloff
  uPop: u(new THREE.Vector4()), uPopCol: u(new THREE.Color(1, 0.6, 0.3)), // the flash of a backfire: position and strength
  uNight: u(0), uLamp: u(Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 0))), // how dark it is, and the six nearest lamps: position and power
  uTun: u(new THREE.Vector4()), uTunL: u(new THREE.Vector3(0, 1, 1)), // nearest tunnel: middle and heading; half length, half width, height
};

/** How far the bike moves while a picture is taken, in shadow map space. */
export const SMEAR = u(new THREE.Vector3()), STILL = u(new THREE.Vector3());
const SMEARED = 'uniform vec3 uSmear;\n#ifdef USE_SHADOWMAP\n#if NUM_DIR_LIGHT_SHADOWS > 0\n#ifdef SHADOWMAP_TYPE_PCF\n#define SHADE sampler2DShadow\n#else\n#define SHADE sampler2D\n#endif\nfloat smeared(SHADE m, vec2 z, float a, float b, float r, vec4 c){ float s = getShadow(m, z, a, b, r, c); if (dot(uSmear, uSmear) < 1e-9) return s; for (int j = 1; j < 4; j++) { vec4 o = vec4(uSmear*(float(j)/3.), 0.); s += getShadow(m, z, a, b, r, c + o) + getShadow(m, z, a, b, r, c - o); } return s/7.; }\n#endif\n#endif\n';

/** Exponential fog that is thicker in the valleys and glows towards the sun. */
export const FOG = /* glsl */`
uniform vec3 uFog, uGlow, uSun, uFogK;
vec3 airlight(vec3 dir){ float m = max(dot(dir, uSun), 0.); return uFog + uGlow * (.30*m*m + .70*pow(m, 9.)); }
float fogAmount(vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d), k = uFogK.z, dy = d.y;
  float start = exp(-clamp(k*(cameraPosition.y - uFogK.y), -2.5, 9.));
  float t = clamp(k*dy, -7., 9.), avg = abs(t) < .01 ? 1. : (1. - exp(-t))/t;
  return 1. - exp(-uFogK.x * L * (.28 + start*avg));
}
vec3 withFog(vec3 c, vec3 wp){ return mix(c, airlight(normalize(wp - cameraPosition)), clamp(fogAmount(wp), 0., 1.)); }`;

// every solid surface: the light of a backfire close by, and daylight fading inside a tunnel
const NEAR = /* glsl */`
if (uPop.w > .002) { vec3 pl = uPop.xyz - vW; float d2 = dot(pl, pl); if (d2 < 300.) reflectedLight.directDiffuse += diffuseColor.rgb*uPopCol*uPop.w*(max(dot(normal, (viewMatrix*vec4(pl, 0.)).xyz)/sqrt(d2 + .01), 0.)*.8 + .2)/(3. + d2*.8); }
if (uNight > .01) for (int i = 0; i < 6; i++) { if (uLamp[i].w <= 0.) continue; vec3 pl = uLamp[i].xyz - vW; float d2 = dot(pl, pl); if (d2 > 576.) continue; float k = 1. - d2/576.; reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1., .69, .38)*uLamp[i].w*k*k*(max(dot(normal, (viewMatrix*vec4(pl, 0.)).xyz)/sqrt(d2 + .01), 0.)*.85 + .15)/(6. + d2)*.32; }
if (uTunL.x > 0.) { vec3 q = vW - uTun.xyz; float cs = cos(uTun.w), sn = sin(uTun.w), along = abs(q.x*sn + q.z*cs), across = abs(q.x*cs - q.z*sn); if (along < uTunL.x && across < uTunL.y && q.y < uTunL.z) { float e = uTunL.x - along, k = mix(1., .055, smoothstep(-1., 8., e)); reflectedLight.indirectDiffuse *= k; reflectedLight.indirectSpecular *= k; } }`;
let nextId = 0;
/** Headlights are set for the road, which they meet at a shallow angle. Whatever stands up and faces them would burn white, so there the light is eased off; the ground keeps all of it. */
const SPOT = 'getSpotLightInfo( spotLight, geometryPosition, directLight );', TAME = stands => ' { float e = max(directLight.color.r, max(directLight.color.g, directLight.color.b)), o = e - 1.2; if (o > 0.) directLight.color *= mix((1.2 + o/(1. + o/2.))/e, 1., ' + (stands ? '0.' : 'smoothstep(.55, .9, dot(geometryNormal, viewMatrix[1].xyz))') + '); }';
/** Standard material with small GLSL hooks. key must be unique per hook set, so programs are shared correctly. */
export function mat(params = {}, h = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...params }), id = 'hc-' + (h.key || nextId++);
  m.fog = false; m.customProgramCacheKey = () => id;
  m.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k];
    for (const k in h.uniforms || {}) s.uniforms[k] = h.uniforms[k];
    const shared = 'uniform float uTime, uWind, uWet, uRain, uMist; uniform vec3 uRider, uFwd, uSunCol, uZenith, uHorizon; uniform sampler2D uNoise; varying vec3 vW;\n';
    const put = (src, chunk, code, before) => (code ? src.replace(`#include <${chunk}>`, before ? `${code}\n#include <${chunk}>` : `#include <${chunk}>\n${code}`) : src);
    let v = s.vertexShader, f = s.fragmentShader;
    v = put(v, 'common', shared + (h.vHead || '')); v = put(v, 'beginnormal_vertex', h.vNormal); v = put(v, 'begin_vertex', h.vPos);
    v = put(v, 'project_vertex', 'vW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;' + (h.vEnd || ''));
    f = put(f, 'common', shared + 'uniform float uNight; uniform vec4 uLamp[6]; uniform vec4 uPop, uTun; uniform vec3 uPopCol, uTunL;\n' + FOG + '\n' + (h.fHead || '')); f = put(f, 'map_fragment', h.fColor); f = put(f, 'roughnessmap_fragment', h.fRough);
    f = put(f, 'normal_fragment_maps', h.fNormal); f = put(f, 'emissivemap_fragment', h.fGlow); f = put(f, 'lights_fragment_end', NEAR + (h.fLight || ''));
    f = put(f, 'tonemapping_fragment', 'gl_FragColor.rgb = withFog(gl_FragColor.rgb, vW);', true); // fog mixes in linear light
    if (h.key && (h.key === 'body' || h.key.startsWith('mc'))) { // shadows of trees race over a moving bike: smear them along the way it goes, as a camera would, or they flicker
      s.uniforms.uSmear ||= SMEAR; f = f.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + SMEARED).replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/getShadow\( directionalShadowMap\[ i \], directionalLightShadow\.shadowMapSize, directionalLightShadow\.shadowIntensity, directionalLightShadow\.shadowBias, directionalLightShadow\.shadowRadius, vDirectionalShadowCoord\[ i \] \)/, 'smeared( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )'));
    }
    f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin).replace(SPOT, SPOT + TAME(h.key && (h.key === 'body' || h.key.startsWith('mc'))));
    s.vertexShader = v; s.fragmentShader = f;
  };
  return m;
}
/** Plain shader that can read the shared uniforms. */
export function shader(vertexShader, fragmentShader, uniforms = {}, opts = {}) {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...uniforms }, fog: false, ...opts });
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
/** Collects vertices for tubes, lathes, boxes and sheets, then becomes one BufferGeometry. */
export class Mesh3 {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.w = []; this.i = []; this.color = [1, 1, 1]; }
  get size() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, s = 0, t = 0, w = 0, c = this.color) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.t.push(s, t); this.c.push(c[0], c[1], c[2]); this.w.push(w); return this.size - 1; }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  paint(r, g, b) { this.color = Array.isArray(r) ? r : [r, g, b]; return this; }
  /** Tube through [x, y, z, radius] points. */
  tube(pts, sides = 8, { sway = null, uv = [1, 1], cap = false, flat = 1 } = {}) {
    const base = this.size; let len = 0, N = null;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], p = pts[k];
      A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!N) N = new THREE.Vector3(Math.abs(A.y) > 0.9 ? 1 : 0, Math.abs(A.y) > 0.9 ? 0 : 1, 0); N.addScaledVector(A, -N.dot(A)).normalize(); B.crossVectors(A, N);
      if (k) len += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]);
      for (let s = 0; s <= sides; s++) { const an = s / sides * TAU, c = Math.cos(an), q = Math.sin(an) * flat; C.set(N.x * c + B.x * q, N.y * c + B.y * q, N.z * c + B.z * q); this.v(p[0] + C.x * p[3], p[1] + C.y * p[3], p[2] + C.z * p[3], C.x, C.y, C.z, s / sides * uv[0], len * uv[1], sway ? sway(k / (pts.length - 1)) : 0); }
    }
    for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < sides; s++) { const a = base + k * (sides + 1) + s; this.q(a, a + 1, a + sides + 2, a + sides + 1); }
    if (cap) for (const [k, dir] of [[0, -1], [pts.length - 1, 1]]) { const p = pts[k], o = pts[k ? k - 1 : 1]; D.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]).normalize(); const c = this.v(p[0], p[1], p[2], D.x, D.y, D.z), r = base + k * (sides + 1), first = this.size; for (let s = 0; s <= sides; s++) this.v(...this.p.slice((r + s) * 3, (r + s) * 3 + 3), D.x, D.y, D.z); for (let s = 0; s < sides; s++) dir > 0 ? this.i.push(c, first + s, first + s + 1) : this.i.push(c, first + s + 1, first + s); }
    return this;
  }
  /** Surface of revolution about y; profile is [radius, y] from top to bottom. */
  lathe(profile, sides = 16, m = null) {
    const base = this.size, start = this.p.length;
    profile.forEach((p, k) => {
      const a = profile[Math.max(0, k - 1)], b = profile[Math.min(profile.length - 1, k + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
      for (let s = 0; s <= sides; s++) { const an = s / sides * TAU, c = Math.cos(an), q = Math.sin(an); this.v(p[0] * c, p[1], p[0] * q, -dy / l * c, dr / l, -dy / l * q, s / sides, k / (profile.length - 1)); }
    });
    for (let k = 0; k < profile.length - 1; k++) for (let s = 0; s < sides; s++) { const a = base + k * (sides + 1) + s; this.q(a, a + 1, a + sides + 2, a + sides + 1); }
    if (m) this.move(m, start); return this;
  }
  /** Box with size (sx, sy, sz) centred on (x, y, z), optional rotation [rx, ry, rz]. Texture runs in metres * uv. */
  box(x, y, z, sx, sy, sz, rot = null, uv = 1) {
    const start = this.p.length;
    for (const [n, a, b] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) {
      const ids = [], S = [sx, sy, sz], la = Math.abs(a[0]) * sx + Math.abs(a[1]) * sy + Math.abs(a[2]) * sz, lb = Math.abs(b[0]) * sx + Math.abs(b[1]) * sy + Math.abs(b[2]) * sz;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ids.push(this.v(...[0, 1, 2].map(k => (n[k] + a[k] * i + b[k] * j) * S[k] / 2), ...n, (i + 1) / 2 * la * uv, (j + 1) / 2 * lb * uv));
      this.q(...ids);
    }
    const m = new THREE.Matrix4(); if (rot) m.makeRotationFromEuler(new THREE.Euler(...rot)); m.setPosition(x, y, z); this.move(m, start); return this;
  }
  /** Four-corner sheet, corners anticlockwise from the lit side. */
  sheet(a, b, c, d, uv = [0, 0, 1, 1], w = [0, 0, 0, 0]) {
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); C.crossVectors(A, B).normalize(); const n = C.toArray();
    this.q(this.v(...a, ...n, uv[0], uv[1], w[0]), this.v(...b, ...n, uv[2], uv[1], w[1]), this.v(...c, ...n, uv[2], uv[3], w[2]), this.v(...d, ...n, uv[0], uv[3], w[3])); return this;
  }
  move(m, start = 0) { const nm = new THREE.Matrix3().getNormalMatrix(m); for (let k = start; k < this.p.length; k += 3) { A.set(this.p[k], this.p[k + 1], this.p[k + 2]).applyMatrix4(m); B.set(this.n[k], this.n[k + 1], this.n[k + 2]).applyMatrix3(nm).normalize(); this.p[k] = A.x; this.p[k + 1] = A.y; this.p[k + 2] = A.z; this.n[k] = B.x; this.n[k + 1] = B.y; this.n[k + 2] = B.z; } return this; }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.t, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aSway', f(this.w, 1)); g.setIndex(this.i); return g;
  }
}
/** sRGB hex to a linear [r, g, b] triple for vertex colours. */
export const lin = hex => new THREE.Color(hex).toArray();
