// The stream under the bridge and the waterfall that feeds it.
import { THREE, U, FOG, mat, shader } from './gfx.js?v=car4';
import { stream, fall, height, BRIDGE_S, SEA, coastX, Z0, NZ, STEP } from './terrain.js?v=car4';
import { at } from './route.js?v=car4';
import { clamp, lerp, smooth, rng, noise } from './math.js?v=car4';

export function makeWater(T, q, scene) {
  const grp = new THREE.Group(), b = at(BRIDGE_S, {});
  const m = mat({ color: 0x20302a, roughness: 0.08, transparent: true, depthWrite: false, side: THREE.DoubleSide }, {
    key: 'stream', vHead: 'attribute vec2 aFlow; varying vec2 vFlow; varying vec2 vS;', vPos: 'vFlow = aFlow; vS = uv;', fHead: 'varying vec2 vFlow; varying vec2 vS; vec3 wN; float fo; vec3 skyR;',
    fColor: /* glsl */`{ float sp = .55 + vFlow.y*2.4; vec2 a = vec2(vS.x*.5, vS.y*.16 - uTime*sp*.16), c = vec2(vS.x*1.1 + .4, vS.y*.36 - uTime*sp*.40);
      vec4 n1 = texture2D(uNoise, a), n2 = texture2D(uNoise, c), n3 = texture2D(uNoise, vec2(vS.x*2.3, vS.y*.8 - uTime*sp*.9)); vec2 g = (n1.rg - .5)*.8 + (n2.gb - .5)*.6 + (n3.ga - .5)*.3; g *= .35 + vFlow.y;
      g += uRain*(texture2D(uNoise, vW.xz*1.3 + uTime*vec2(.9,1.4)).ab - .5)*.6; wN = normalize(vec3(g.x, 1., g.y));
      fo = smoothstep(.62 - vFlow.y*.42, .86 - vFlow.y*.36, n3.g*.55 + n1.b*.5) + smoothstep(.20, .0, vFlow.x)*smoothstep(.45,.6,n2.r)*.6; fo = clamp(fo, 0., 1.);
      vec3 V = normalize(cameraPosition - vW); float fr = .025 + .975*pow(1. - max(dot(wN, V), 0.), 5.); vec3 R = reflect(-V, wN); skyR = mix(uHorizon*.55, uZenith, pow(clamp(R.y,0.,1.), .5))*fr;
      vec3 deep = mix(vec3(.14,.115,.06), vec3(.022,.046,.036), smoothstep(0., .9, vFlow.x)); diffuseColor.rgb = mix(deep, vec3(.72,.76,.75), fo*.8); diffuseColor.a = clamp(smoothstep(0., .12, vFlow.x)*(.55 + vFlow.x*.5) + fo*.5, 0., .97)*step(0., vFlow.x); }`,
    fRough: 'roughnessFactor = mix(.07, .75, fo);', fNormal: 'normal = normalize((viewMatrix*vec4(wN, 0.)).xyz);', fGlow: 'totalEmissiveRadiance += skyR*(1. - fo);',
  });
  const strip = (x0, x1, dx) => { const P = [], N = [], T2 = [], F = [], I = [], C = 10; let row = 0; for (let x = x0; x >= x1; x -= dx, row++) for (let c = 0; c <= C; c++) { const o = (c / C - 0.5) * 12, z = stream.z(x) + o, y = stream.y(x), near = smooth(9, 0, Math.abs(x - fall.x)) * smooth(7, 2, Math.abs(o)); P.push(x, y, z); N.push(0, 1, 0); T2.push(o, (x0 - x)); F.push(y - height(x, z) + 0.05, clamp(0.16 + near + noise(x * 0.2, 0, 0, 4) * 0.35)); }
    for (let r = 0; r < row - 1; r++) for (let c = 0; c < C; c++) { const a = r * (C + 1) + c; I.push(a, a + 1, a + C + 1, a + 1, a + C + 2, a + C + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T2, 2)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(I); const w = new THREE.Mesh(g, m); w.renderOrder = 2; w.receiveShadow = true; grp.add(w); };
  strip(fall.x + 45, fall.x, 1.5); strip(fall.x - 0.2, b.x - 110, 1.5);

  // falling sheets: three curved curtains moving at different speeds
  const fm = shader('attribute float aD; varying vec2 vU2; varying float vD2; varying vec3 vP; void main(){ vU2 = uv; vD2 = aD; vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    /* glsl */`${''}uniform float uTime, uNight; uniform sampler2D uNoise; uniform vec3 uFog, uGlow, uSun, uFogK, uSunCol, uHorizon; varying vec2 vU2; varying float vD2; varying vec3 vP;
    FOGFN
    void main(){ float t = vU2.y; float fallS = uTime*(.42 + .10*vD2); vec2 q = vec2(vU2.x*1.6 + vD2*.37, sqrt(t + .03)*1.9 - fallS);
      float s1 = texture2D(uNoise, q*vec2(1.0,.33)).r, s2 = texture2D(uNoise, q*vec2(3.1,.55)).g, s3 = texture2D(uNoise, q*vec2(7.,.8)).b; float s = s1*.45 + s2*.35 + s3*.3;
      float e = 1. - pow(abs(vU2.x*2. - 1.), 2.5), a = smoothstep(.40 + .10*vD2, .66, s + e*.14 + (1. - t)*.10)*smoothstep(0., .22, e + (s2 - .5)*.5); a = mix(a, max(a, .75*e), smoothstep(.12, .0, t));
      vec3 c = mix(uHorizon*.62, vec3(.95), .35 + .5*s2)*(.52 + .55*smoothstep(.35,.75,s)) + uSunCol*.10*s3; c *= mix(.62, .5, t)*(1. - uNight*.93);
      gl_FragColor = vec4(withFog(c, vP), clamp(a*.92, 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`.replace('FOGFN', /* glsl */`vec3 withFog(vec3 c, vec3 wp){ vec3 d = wp - cameraPosition; float L = length(d); vec3 dir = d/L; float m = max(dot(dir,uSun),0.); vec3 al = uFog + uGlow*(.3*m*m + .7*pow(m,9.)); return mix(c, al, 1. - exp(-uFogK.x*L)); }`), {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const P = [], T2 = [], D = [], I = []; const HH = fall.top - fall.bottom;
  for (let l = 0; l < 3; l++) { const base = P.length / 3, w = [7.4, 5.6, 3.2][l]; for (let j = 0; j <= 14; j++) for (let i = 0; i <= 10; i++) { const t = j / 14, a = i / 10 - 0.5, out = (l * 0.55 + 0.35) + 2.3 * Math.sqrt(t) + noise(i * 0.7, l * 5 + t * 3, 0, 7) * 0.7; P.push(fall.x + 1.2 - out, fall.top + 0.1 - t * HH, fall.z + a * w * (0.72 + 0.4 * t)); T2.push(i / 10, t); D.push(l); }
    for (let j = 0; j < 14; j++) for (let i = 0; i < 10; i++) { const a = base + j * 11 + i; I.push(a, a + 11, a + 1, a + 1, a + 11, a + 12); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T2, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); const fallMesh = new THREE.Mesh(g, fm); fallMesh.renderOrder = 3; grp.add(fallMesh);

  // spray at the foot
  const n = q.hq ? 26 : 12, r = rng(6), A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([fall.x - 2 - r() * 5, fall.bottom + r() * 2.5, fall.z + (r() - 0.5) * 9, r()], i * 4);
  const sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); sg.instanceCount = n;
  const sm = shader(/* glsl */`attribute vec4 aA; uniform float uTime; varying vec2 p2; varying float al; void main(){ p2 = position.xy; float l = fract(uTime*.22 + aA.w); al = sin(l*3.1416)*.32; vec3 c = aA.xyz + vec3(-l*4., l*3.5, 0.); vec4 mv = viewMatrix*vec4(c, 1.); mv.xy += position.xy*(1.6 + l*4.2); gl_Position = projectionMatrix*mv; }`,
    'uniform sampler2D uNoise; uniform vec3 uHorizon; uniform float uTime, uNight; varying vec2 p2; varying float al; void main(){ float d = 1. - length(p2); if (d < 0.) discard; float n = texture2D(uNoise, p2*.22 + uTime*.03).r; gl_FragColor = vec4(mix(uHorizon, vec3(1.), .4)*.85*(1. - uNight*.93), d*d*al*(.4 + n));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', {}, { transparent: true, depthWrite: false });
  const spray = new THREE.Mesh(sg, sm); spray.frustumCulled = false; spray.renderOrder = 4; grp.add(spray); scene.add(grp);
  const ocean = makeSea(scene);
  return { group: grp, sea: ocean, update(x, z) { grp.visible = Math.hypot(x - b.x, z - b.z) < 420; spray.visible = Math.hypot(x - b.x, z - b.z) < 190; } };
}

/** The ocean: a strip along the shore that knows how deep it is, for surf and clear shallows, and one large sheet beyond it. */
function makeSea(scene) {
  const P = [], D = [], I = [], z0 = Z0 - 900, z1 = Z0 + NZ * STEP + 1400, steps = [-26, -14, -7, -2, 3, 9, 17, 28, 44, 70, 120, 210, 4200], C = steps.length; let rows = 0;
  for (let z = z0; z <= z1; z += z > -240 && z < 60 ? 5 : 12, rows++) { const c = coastX(z), c0 = coastX(-400); for (const o of steps) { const x = o > 60 ? Math.max(c + 0.1, c0 + o + (o < 200 ? 190 : 0)) + (o < 200 ? 0 : 0) : c + o; P.push(x, SEA, z); D.push(o > 60 ? 9 : Math.max(-3, SEA - height(x, z))); } }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < C - 1; c++) { const a = r * C + c; I.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I);
  const m = new THREE.Mesh(g, shader('attribute float aDeep; varying float vD; varying vec3 vP; void main(){ vD = aDeep; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }', /* glsl */`
    uniform float uTime, uWind, uNight; uniform sampler2D uNoise; uniform vec3 uZenith, uHorizon, uSunCol; varying float vD; varying vec3 vP;
    FOGLIB
    void main(){ vec2 p = vP.xz; vec3 V = cameraPosition - vP; float L = length(V); V /= L; float far = smoothstep(60., 700., L);
      vec4 a = texture2D(uNoise, p*.011 + uTime*vec2(-.006,.003)), b = texture2D(uNoise, p*.047 + uTime*vec2(-.017,-.006)), c = texture2D(uNoise, p*.19 + uTime*vec2(-.05,.02));
      vec2 s = (a.rg - .5)*.34 + (b.gb - .5)*.26 + (c.ga - .5)*.20*(1. - far); vec3 N = normalize(vec3(s.x*mix(1.,.45,far), 1., s.y*mix(1.,.45,far)));
      float swash = sin(uTime*.62 + p.y*.021 + a.b*5.)*.5 + .5, deep = vD - .16 + swash*.42 + (b.r - .5)*.35; if (deep < 0.) discard; // each wave runs up the sand and slides back
      float fr = .02 + .98*pow(1. - max(dot(N, V), 0.), 5.); vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 sky = mix(uHorizon*.92, uZenith, pow(R.y, .55));
      vec3 light = uSunCol*.55*(1. - uNight*.93) + uZenith*.6, body = mix(vec3(.13,.34,.30), vec3(.010,.085,.12), smoothstep(.2, 5.5, deep + a.r*1.2))*light; body = mix(body, body*vec3(.8,.95,1.05)*(.75 + a.g*.6), .6);
      vec3 col = mix(body, sky, clamp(fr, 0., .85)); float gl = pow(max(dot(R, uSun), 0.), 190.)*(1. - far*.4) + pow(max(dot(R, uSun), 0.), 24.)*.06; col += uSunCol*gl*2.2;
      // rollers: lines of foam that move in as the water gets shallow, and lace left on the wet sand
      float ph = deep*1.55 + uTime*.42 + a.r*2.6 + p.y*.012, line = smoothstep(.70, .97, sin(ph*3.1416)*.5 + .5)*smoothstep(3.6, .7, deep), lace = smoothstep(.55, .72, c.r*.55 + b.g*.5), edge = smoothstep(.30, .03, deep);
      float cap = smoothstep(.70, .82, a.g*.5 + b.r*.5 + c.g*.12)*smoothstep(2.5, 6., vD)*.5*(1. - far); float foam = clamp(line*(.35 + lace*.9) + edge*(.4 + lace*.7) + cap, 0., 1.);
      col = mix(col, vec3(.93,.95,.94)*(uSunCol*.55*(1. - uNight*.9) + .42*(1. - uNight*.93)), foam*.88); float al = clamp(smoothstep(0., 1.5, deep)*.62 + .30 + fr*.5 + foam, 0., 1.);
      gl_FragColor = vec4(withFog(col, vP), al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`.replace('FOGLIB', FOG), {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 1; m.frustumCulled = false; scene.add(m); m.updateMatrixWorld(true); return m;
}
