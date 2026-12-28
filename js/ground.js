// Terrain chunks, the fine road ribbon, decals (potholes, mud), distant ranges. One shader paints land and road together.
import { THREE, U, mat } from './gfx.js?v=car5';
import { clamp, lerp, smooth, fbm, ridge, noise, hash } from './math.js?v=car5';
import * as TR from './terrain.js?v=car5';
import { at, place, LENGTH, PAD, ROAD_HALF, VERGE, tarAt, within, spine, ROADS, JOINTS, JOIN_S } from './route.js?v=car5';
import { POTHOLES, MUD, moundAt } from './course.js?v=car5';
import { setTea } from './world.js?v=car5';

export function makeGround(T, q, scene) {
  const un = {}; for (const k of ['tar', 'soil', 'grass', 'litter', 'rock']) { un['t_' + k] = { value: T[k].map }; un['n_' + k] = { value: T[k].nrm }; }
  un.t_tea = { value: T.tea.map };
  const HQ = q.hq ? '#define HQ\n' : '';
  const ground = mat({ roughness: 1, vertexColors: false }, {
    key: 'ground' + q.hq, uniforms: un,
    vHead: 'attribute vec4 aLand; attribute vec4 aRoad; varying vec4 vLand, vRoad; varying vec3 vNw;', vPos: 'vLand = aLand; vRoad = aRoad; vNw = normal;',
    fHead: HQ + /* glsl */`
      varying vec4 vLand, vRoad; varying vec3 vNw; vec3 gN; float gR;
      uniform sampler2D t_tar, n_tar, t_soil, n_soil, t_grass, n_grass, t_litter, n_litter, t_rock, n_rock, t_tea;
      vec4 far2(sampler2D t, vec2 p, float m){ return mix(texture2D(t, p), texture2D(t, p.yx*.31 + .17), m); }`,
    fColor: /* glsl */`{
      vec2 p = vW.xz; vec3 N = normalize(vNw); float dist = length(vW - cameraPosition);
      vec4 big = texture2D(uNoise, p*.0065), mid = texture2D(uNoise, p*.047), fine = texture2D(uNoise, p*.31);
      float lod = smoothstep(18., 75., dist), brk = mix(.25, .65, lod);
      vec4 gr = far2(t_grass, p*.36, brk), li = far2(t_litter, p*.33, brk), so = far2(t_soil, p*.30, brk);
      #ifdef HQ
        vec3 ngr = texture2D(n_grass, p*.36).xyz, nli = texture2D(n_litter, p*.33).xyz, nso = texture2D(n_soil, p*.30).xyz;
        vec3 w = pow(abs(N), vec3(5.)); w /= w.x + w.y + w.z;
        vec4 rk = texture2D(t_rock, vW.zy*.12)*w.x + texture2D(t_rock, p*.12)*w.y + texture2D(t_rock, vW.xy*.12)*w.z;
        vec3 nrk = texture2D(n_rock, vW.zy*.12).xyz*w.x + texture2D(n_rock, p*.12).xyz*w.y + texture2D(n_rock, vW.xy*.12).xyz*w.z;
      #else
        vec3 ngr = vec3(.5,.5,1.), nli = ngr, nso = texture2D(n_soil, p*.30).xyz, nrk = ngr; vec4 rk = texture2D(t_rock, vec2(p.x + p.y, vW.y*1.6)*.1);
      #endif
      // vLand: x grass, y tea, z bare rock bias, w lateral offset used for the tea rows
      float g = smoothstep(.32, .68, vLand.x + (mid.r - .5)*.7 + (gr.a - li.a)*.35);
      vec3 c = mix(li.rgb, gr.rgb, g), n = mix(nli, ngr, g); float rough = .95;
      c *= mix(vec3(.80,.86,.74), vec3(1.16,1.08,.88), smoothstep(.3, .7, big.g)); c *= .74 + mid.b*.55;
      // tea: dark earth between the bushes nearby, clipped green rows in the distance
      float tea = smoothstep(.35, .6, vLand.y + (mid.g - .5)*.35), rowP = vLand.w/1.5 + (mid.r - .5)*.5, row = abs(fract(rowP) - .5)*2.;
      vec3 bush = texture2D(t_tea, p*.22).rgb*vec3(1.2,1.22,.95)*(.75 + big.b*.55); float gap = smoothstep(.62, .92, row)*mix(1., .35, smoothstep(60., 220., dist));
      vec3 teaFar = mix(bush, vec3(.035,.045,.018), gap*.85);
      float swap = smoothstep(TEA0, TEA1, dist + (fine.r - .5)*14.);
      c = mix(c, mix(so.rgb*vec3(.55,.5,.45), teaFar, swap), tea); n = mix(n, nso, tea*(1. - swap));
      // beach: pale sand, ripples, dark and smooth where the waves reach
      float sa = smoothstep(.34, .62, vRoad.w + (mid.r - .5)*.42), shore = smoothstep(1.15, .25, vW.y - SEAY + (mid.g - .5)*.5);
      vec3 sd = mix(vec3(.60,.47,.30), vec3(.74,.61,.42), big.r*.6 + fine.g*.4)*(.80 + .26*so.g*2.); sd *= mix(1., .46, shore); c = mix(c, sd, sa); n = mix(n, mix(nso, vec3(.5,.5,1.), max(.35, shore)), sa); rough = mix(rough, mix(.95, .34, shore), sa);
      // rock on steep faces
      float r = smoothstep(.70, .52, N.y + (mid.r - .5)*.22 + (rk.a - .5)*.18 - vLand.z*.30);
      vec3 rc = rk.rgb*(.62 + big.r*.7)*mix(vec3(1.), vec3(1.10,.94,.78), mid.g); rc = mix(rc, gr.rgb*.7, smoothstep(.5,.72,mid.b + N.y*.25)*.55);
      c = mix(c, rc, r); n = mix(n, nrk, r); rough = mix(rough, .82, r);
      // road
      float a = abs(vRoad.x), edge = ROADW + (mid.r - .5)*.75 + (fine.g - .5)*.42, on = smoothstep(edge + .16, edge - .10, a), verge = smoothstep(edge + 1.25, edge + .05, a + (fine.r - .5)*.6);
      vec2 rp = vRoad.x > 50. ? p : vRoad.xy; vec4 tr = far2(t_tar, rp*.42, .35*lod); vec3 ntr = texture2D(n_tar, rp*.42).xyz;
      c = mix(c, so.rgb*vec3(.98,.92,.84), verge*(1. - on)*.9); n = mix(n, nso, verge*.8);
      float wheel = exp(-pow((a - 1.15)*1.7, 2.)), broke = smoothstep(vRoad.z - .12, vRoad.z + .12, mid.g*.6 + fine.b*.4);
      vec3 tarC = tr.rgb*(1.02 - .20*wheel + (big.r - .5)*.5); tarC = mix(tarC, tarC*vec3(1.18,1.0,.82), smoothstep(1.3, 2.6, a)*.75);
      float dash = step(fract(vRoad.y/6.), .42)*smoothstep(.075, .05, a)*smoothstep(.42, .60, fine.r*.5 + mid.b*.5 + .12)*step(.8, vRoad.z); tarC = mix(tarC, vec3(.42,.40,.35), dash*.42);
      float rut = exp(-pow((a - .95)*2.0, 2.)); vec3 dirt = so.rgb*(1.05 - rut*.30); dirt = mix(dirt, gr.rgb*.9, smoothstep(.55,.8, mid.r + .28 - a*.7)*.55);
      vec3 rdC = mix(tarC, dirt, broke), rdN = mix(ntr, nso, broke); c = mix(c, rdC, on); n = mix(n, rdN, on); rough = mix(rough, mix(.80, .95, broke), on);
      // rain: everything darkens, hollows fill with water
      float low = (big.b*.35 + mid.g*.45 + fine.b*.2) + on*(rut*.07*broke + .02), pool = uWet*smoothstep(.535, .60, low)*smoothstep(.955, .99, N.y)*max(on, .25*verge);
      c *= mix(1., .58, uWet*(1. - r*.4)); rough = mix(rough, mix(.62, .34, on), uWet); rough = mix(rough, .045, pool); c = mix(c, c*vec3(.35,.33,.30), pool);
      n = mix(n, vec3(.5,.5,1.), max(pool, smoothstep(30., 95., dist)*.8)); vec2 t = (n.xy - .5)*2.;
      t += pool*uRain*(texture2D(uNoise, p*1.7 + uTime*vec2(.9,1.3)).ab - .5)*.22;
      gN = normalize((viewMatrix*vec4(normalize(N + vec3(t.x, 0., t.y)*1.05), 0.)).xyz); gR = rough;
      vec3 canopy = mix(vec3(.030,.052,.016), vec3(.082,.108,.034), mid.r*.55 + big.g*.5);
      c = mix(c, canopy, smoothstep(130., 330., dist)*(1. - tea)*(1. - r)*(1. - sa)*smoothstep(.7,.3,vLand.x));
      diffuseColor.rgb = c; }`.replace('ROADW', ROAD_HALF.toFixed(2)).replace('SEAY', TR.SEA.toFixed(1)).replace('TEA0', (q.teaFar * 0.72).toFixed(1)).replace('TEA1', q.teaFar.toFixed(1)),
    fRough: 'roughnessFactor = gR;', fNormal: 'normal = gN;',
  });

  // ---- terrain chunks
  const grp = new THREE.Group(), CS = 64, sp = {}, v = { x: 0, y: 1, z: 0 };
  const hillAt = (x, z, s, d) => { // splat weights for a point beside the hill road
    spine(z, sp); const u = -(x - sp.x), n = fbm(x * 0.02, z * 0.02, 3, 0, 60);
    const teaZ = 1 - smooth(560, 625, s), clear = within(s, 392, 480, 14) * smooth(46, 34, Math.abs(u));
    const tea = teaZ * smooth(5.2, 7.5, d) * (1 - clear) * smooth(0.27, 0.36, n);
    const forest = within(s, 1035, 1400, 30), gorge = within(s, 860, 1040, 25), vill = within(s, 590, 850, 25);
    let g = 0.85 - forest * 0.85 - gorge * 0.5 + (n - 0.5) * 0.7; g -= vill * smooth(35, 70, Math.abs(u)) * 0.6; g = lerp(g, 0.75, smooth(8, 4, d) * (1 - forest * 0.6)); g += smooth(1400, 1450, s) * 0.3;
    return [clamp(g), tea, smooth(1420, 1500, s) * -0.35 + gorge * 0.3, u];
  };
  const lowAt = (x, z, s, d) => { const n = fbm(x * 0.02, z * 0.02, 3, 0, 60), wild = s > 2500 ? within(s, 4680, 5570, 40) : 0, cape = TR.capeAt(x, z); return [clamp(lerp(0.78, 0.1, wild) + (n - 0.5) * 0.8 - smooth(40, 110, d) * 0.3 * (1 - wild) - 0.62 * within(s, 3048, 3434, 8) * smooth(13, 8, d)), 0, cape * 0.55, -x]; };
  const landAt = (x, z, s, d) => { const w = TR.hillside(x, z); if (w >= 1) return hillAt(x, z, s > 2500 ? 588 : s, d); const l = lowAt(x, z, s, d); if (w <= 0) return l; const h = hillAt(x, z, s > 2500 ? spine(z, sp).s : s, d); return [lerp(l[0], h[0], w), h[1] * smooth(0.6, 0.95, w), lerp(l[2], h[2], w), h[3]]; };
  const dusty = (s, d) => 0.5 * within(s, 3048, 3434, 8) * smooth(13, 8, d); // trodden earth in front of the shops
  const tiles = [], blocks = new Map(), BL = 4;
  for (let cz = 0; cz < TR.NZ - 1; cz += CS) for (let cx = 0; cx < TR.NX - 1; cx += CS) {
    const w = Math.min(CS, TR.NX - 1 - cx), h = Math.min(CS, TR.NZ - 1 - cz); let lo = 1e9; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) lo = Math.min(lo, TR.roadD[(cz + j) * TR.NX + cx + i]);
    // nobody rides out there: a point every 10 m, where the heights in between were straight lines anyway
    const k4 = lo > TR.FAR && !(w & 3) && !(h & 3) ? 4 : 1, W = w / k4, Hh = h / k4, n = (W + 1) * (Hh + 1), P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), L = new Float32Array(n * 4), R = new Float32Array(n * 4), I = new Uint16Array(W * Hh * 6);
    let k = 0; for (let j = 0; j <= Hh; j++) for (let i = 0; i <= W; i++, k++) {
      const gi = cx + i * k4, gj = cz + j * k4, x = TR.X0 + gi * TR.STEP, z = TR.Z0 + gj * TR.STEP, id = gj * TR.NX + gi; P.set([x, TR.hAt(gi, gj), z], k * 3);
      const dx = TR.hAt(gi - k4, gj) - TR.hAt(gi + k4, gj), dz = TR.hAt(gi, gj - k4) - TR.hAt(gi, gj + k4), t = 2 * TR.STEP * k4, l = Math.hypot(dx, t, dz); Nn.set([dx / l, t / l, dz / l], k * 3);
      const la = landAt(x, z, TR.roadS[id], TR.roadD[id]); if (k4 === 1) teaGrid[id] = la[1]; else for (let b = 0; b < 4 && gj + b < TR.NZ; b++) for (let a = 0; a < 4 && gi + a < TR.NX; a++) teaGrid[(gj + b) * TR.NX + gi + a] = la[1]; L.set(la, k * 4); R.set([99, 0, 1, Math.max(TR.sandAt(x, z), dusty(TR.roadS[id], TR.roadD[id]))], k * 4);
    }
    const at4 = (A, n) => new THREE.BufferAttribute(A, n), pos = at4(P, 3), nor = at4(Nn, 3), aL = at4(L, 4), aR = at4(R, 4), vi = (i, j) => j * (W + 1) + i, shape = near0 => {
      k = 0; const tri = (a, b, c) => { I[k++] = a; I[k++] = b; I[k++] = c; };
      if (k4 > 1) for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const p = vi(i, j), q = p + 1, r = p + W + 1, s = r + 1; tri(p, r, q); tri(q, r, s); }
      // Riders stay near the roads, so land away from them can be coarser. Blocks on a tile's rim keep every vertex, so tiles meet without cracks.
      else { const cut = !(w & 1) && !(h & 1), far = (i, j) => { let d = 1e9; for (const [e, f] of [[0, 0], [2, 0], [0, 2], [2, 2]]) d = Math.min(d, TR.roadD[(cz + j + f) * TR.NX + cx + i + e]); return d >= near0; };
        for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) {
          if (!cut || !far(i, j)) { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (i + a < w && j + b < h) { const p = vi(i + a, j + b), q = p + 1, r = p + w + 1, s = r + 1; tri(p, r, q); tri(q, r, s); } continue; }
          // fan round the middle, with a midpoint on every side whose neighbour is a full-detail block
          const full = (a, b) => { const x = i + a, y = j + b; return x < 0 || y < 0 || x >= w || y >= h || !far(x, y); };
          const rim = [[0, 0]]; if (full(-2, 0)) rim.push([0, 1]); rim.push([0, 2]); if (full(0, 2)) rim.push([1, 2]); rim.push([2, 2]); if (full(2, 0)) rim.push([2, 1]); rim.push([2, 0]); if (full(0, -2)) rim.push([1, 0]);
          const V = rim.map(([a, b]) => vi(i + a, j + b)); if (V.length === 4) { tri(V[0], V[1], V[3]); tri(V[3], V[1], V[2]); } else { const m = vi(i + 1, j + 1); V.forEach((p, n) => tri(m, p, V[(n + 1) % V.length])); }
        } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('aLand', aL); g.setAttribute('aRoad', aR); g.setIndex(new THREE.BufferAttribute(I.slice(0, k), 1)); return g; };
    const m = new THREE.Mesh(shape(70), ground); m.receiveShadow = true; m.castShadow = lo < 45; grp.add(m); const tl = { m, near: m.geometry, far: k4 === 1 ? shape(14) : m.geometry, x: TR.X0 + (cx + w / 2) * TR.STEP, z: TR.Z0 + (cz + h / 2) * TR.STEP }, id = (cx / CS / BL | 0) + ',' + (cz / CS / BL | 0); tiles.push(tl); if (!blocks.has(id)) blocks.set(id, []); blocks.get(id).push(tl);
  }
  // Far away, a block of 4 x 4 tiles is one mesh: a hundred fewer draw calls for the phone's processor. Tiles keep every point on their rims, so blocks and tiles meet without cracks.
  const lots = [...blocks.values()].map(list => {
    let nv = 0, ni = 0; const maps = list.map(t => { const ix = t.far.index.array, to = new Int32Array(t.far.attributes.position.count).fill(-1); for (const v of ix) if (to[v] < 0) to[v] = nv++; ni += ix.length; return to; }), g = new THREE.BufferGeometry(), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let k = 0;
    for (const [name, size] of [['position', 3], ['normal', 3], ['aLand', 4], ['aRoad', 4]]) { const A = new Float32Array(nv * size); list.forEach((t, n) => { const src = t.far.attributes[name].array, to = maps[n]; for (let v = 0; v < to.length; v++) if (to[v] >= 0) for (let c = 0; c < size; c++) A[to[v] * size + c] = src[v * size + c]; }); g.setAttribute(name, new THREE.BufferAttribute(A, size)); }
    list.forEach((t, n) => { for (const v of t.far.index.array) I[k++] = maps[n][v]; }); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, ground); m.receiveShadow = true; m.visible = false; grp.add(m); return { m, list };
  });

  // ---- road ribbon, one row per metre, edges tucked under the terrain
  const LAT = [-6.9, -5.2, -4.2, -3.4, -2.9, -2.45, -2, -1.45, -0.9, -0.45, 0, 0.5, 1.2, 2, 2.7, 3.4, 4.2, 5.2, 6.9], W = LAT.length, seg = 60, o = {};
  /** Metres to the junction this side road ends in; its tar widens there and lies just on top of the other road's verge. */
  const meet = s => { let e = 1e9; if (s > 2500) for (const j of JOINTS) e = Math.min(e, Math.abs(s - j.s)); return e; };
  for (const [a, z] of [[JOIN_S, LENGTH + PAD - 10], [ROADS[1].s0, ROADS[1].end - 2.3], [ROADS[2].s0 + 2.3, ROADS[2].end - 3]]) for (let s0 = a; s0 < z - 0.5; s0 += seg) {
    const s1 = Math.min(s0 + seg, z), rows = Math.ceil(s1 - s0), P = [], Nn = [], L = [], R = [], I = []; const n = { x: 0, y: 1, z: 0 };
    const span = s => Math.abs(s - TR.BRIDGE_S) < TR.BRIDGE_LEN / 2 + 1, latAt = (s, i) => (span(s) ? clamp(LAT[i], -3.3, 3.3) : Math.abs(LAT[i]) < 4.3 ? LAT[i] * (1 + 0.95 * smooth(10, 2.5, meet(s))) : LAT[i] + Math.sign(LAT[i]) * 3.2 * smooth(10, 2.5, meet(s)));
    const yAt = (s, i) => yRow(s, i) + 0.022 * smooth(13, 7, meet(s)), yRow = (s, i) => { const l = latAt(s, i); place(s, l, o); if (span(s)) return TR.roadY(s, l); return i === 0 || i === W - 1 ? TR.height(o.x, o.z) - 0.35 : i === 1 || i === W - 2 ? Math.max(TR.height(o.x, o.z) + 0.02, TR.roadY(s, l) - 0.12) : TR.roadY(s, l) + moundAt(s, l) + (Math.abs(l) > 3 ? (noise(s * 0.6, l, 0, 5) - 0.5) * 0.07 : 0); };
    for (let r = 0; r <= rows; r++) for (let i = 0; i < W; i++) {
      const s = Math.min(s0 + r, s1), y = yAt(s, i); place(s, latAt(s, i), o); P.push(o.x, y, o.z); const px = o.x, pz = o.z, ch = Math.cos(o.h), sh = Math.sin(o.h);
      const gs = (yAt(s + 1, i) - yAt(s - 1, i)) / 2, a = Math.max(1, i - 1), b = Math.min(W - 2, i + 1), gl = b > a ? (yAt(s, b) - yAt(s, a)) / (LAT[b] - LAT[a]) : 0;
      const nx = -gs * sh + gl * ch, nz = -gs * ch - gl * sh, l = Math.hypot(nx, 1, nz); Nn.push(nx / l, 1 / l, nz / l);
      L.push(...landAt(px, pz, s, Math.abs(LAT[i]))); R.push(LAT[i], s, tarAt(s) * (1 - smooth(0.01, 0.12, moundAt(s, LAT[i]))), Math.abs(LAT[i]) > 3 ? Math.max(TR.sandAt(px, pz), dusty(s, Math.abs(LAT[i]))) : 0);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aLand', new THREE.Float32BufferAttribute(L, 4)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(R, 4)); g.setIndex(I);
    const m = new THREE.Mesh(g, ground); m.receiveShadow = true; grp.add(m);
  }

  // ---- decals draped over the road: potholes and mud
  const decal = mat({ roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, {
    key: 'decal', uniforms: { t_soil: un.t_soil, n_soil: un.n_soil }, vHead: 'attribute vec3 aDec; varying vec3 vDec; varying vec3 vNw;', vPos: 'vDec = aDec; vNw = normal;',
    fHead: 'varying vec3 vDec; varying vec3 vNw; uniform sampler2D t_soil, n_soil; vec3 gN; float gR;',
    fColor: /* glsl */`{ vec2 p = vW.xz; vec4 n1 = texture2D(uNoise, p*.35), n2 = texture2D(uNoise, p*1.3); float r = length(vDec.xy) + (n1.r - .5)*.55 + (n2.g - .5)*.22;
      vec3 so = texture2D(t_soil, p*.5).rgb, nn = (texture2D(n_soil, p*.5).xyz - .5)*2.; float al; vec2 tilt;
      vec2 od = normalize(vDec.xy + .0001);
      if (vDec.z < .5) { // pothole: broken lip, shaded bowl, damp floor
        al = smoothstep(1.0, .90, r); float bowl = smoothstep(.95, .35, r), lip = smoothstep(.62,.86,r)*smoothstep(1.0,.90,r); tilt = -od*lip*1.5 + nn.xy*.8;
        diffuseColor.rgb = mix(so*.75, so*vec3(.30,.27,.25), bowl); float pool = smoothstep(.62, .40, r)*max(uWet, .55*step(.45, n1.b)); gR = mix(.95, .05, pool); tilt *= 1. - pool; diffuseColor.rgb *= mix(1., .55, pool);
      } else { // churned mud with standing water
        al = smoothstep(1.0, .72, r); float ch = sin(vDec.x*9. + n1.g*7.)*.5 + .5; tilt = nn.xy*1.5 + (n2.rg - .5)*1.3*ch; float pool = smoothstep(.50,.60, n1.r*.6 + n2.b*.4)*smoothstep(.9,.6,r);
        diffuseColor.rgb = so*mix(vec3(.46,.37,.30), vec3(.26,.20,.16), pool); gR = mix(.42, .05, pool); tilt *= 1. - pool*.92; }
      gN = normalize((viewMatrix*vec4(normalize(vNw + vec3(tilt.x, 0., tilt.y)), 0.)).xyz); diffuseColor.a = al; }`,
    fRough: 'roughnessFactor = gR;', fNormal: 'normal = gN;',
  });
  { const P = [], Nn = [], D = [], I = [];
    const drape = (s0, l0, hs, hl, kind) => { const nx = Math.max(4, Math.ceil(hs * 2.2)), ny = 8, base = P.length / 3; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const a = i / nx * 2 - 1, b = j / ny * 2 - 1, s = s0 + a * hs, l = l0 + b * hl; place(s, l, o); P.push(o.x, TR.roadY(s, l) + 0.022, o.z); Nn.push(0, 1, 0); D.push(a * 1.18, b * 1.18, kind); }
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = base + i * (ny + 1) + j, b = a + 1, c = a + ny + 1, d = c + 1; I.push(a, b, c, b, d, c); } };
    POTHOLES.forEach(h => drape(h.s, h.lat, h.r * 1.35, h.r * 1.35, 0)); MUD.forEach(m => drape(m.s, m.lat, m.len * 1.2, m.wid * 1.2, 1));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aDec', new THREE.Float32BufferAttribute(D, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, decal); m.receiveShadow = true; m.renderOrder = 1; grp.add(m); }

  // ---- distant ranges
  const FN = q.hq ? 200 : 120, far = new THREE.PlaneGeometry(7600, 7600, FN, FN); far.rotateX(-Math.PI / 2); const fp = far.attributes.position;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i) - 80, z = fp.getZ(i) + 850; fp.setXYZ(i, x, farHeight(x, z), z); } far.computeVertexNormals();
  const farM = mat({ roughness: 1 }, { key: 'far', vHead: 'varying vec3 vNw;', vPos: 'vNw = normal;', fHead: 'varying vec3 vNw;', fColor: /* glsl */`{ vec4 a = texture2D(uNoise, vW.xz*.0009), b = texture2D(uNoise, vW.xz*.009); vec3 c = mix(vec3(.030,.055,.018), vec3(.105,.140,.045), a.g*.55 + b.r*.45); float fld = smoothstep(.50,.62,a.r)*smoothstep(.80,.93,vNw.y); c = mix(c, vec3(.13,.19,.055)*(.8 + .4*step(.5, fract(vW.y*.16 + b.g))), fld*.7); c = mix(c, vec3(.17,.155,.135), smoothstep(.70,.52, vNw.y + (b.g - .5)*.25)); diffuseColor.rgb = c*(.7 + b.b*.6); }` });
  const farMesh = new THREE.Mesh(far, farM); farMesh.frustumCulled = false; grp.add(farMesh); scene.add(grp); grp.updateMatrixWorld(true); grp.updateMatrixWorld = () => {}; // never moves
  setTea(teaAt); return { group: grp, material: ground, /** Distant tiles use fewer triangles. */ update(x, z, R = 330) { for (const b of lots) { let all = true; for (const t of b.list) { const far = Math.max(Math.abs(t.x - x), Math.abs(t.z - z)) > R; if (!far) all = false; const g = far ? t.far : t.near; if (t.m.geometry !== g) t.m.geometry = g; } if (b.m.visible !== all) { b.m.visible = all; for (const t of b.list) t.m.visible = !all; } } } };
}
/** Tea cover 0..1 at a point, from the grid filled while the ground is built. */
const teaGrid = new Float32Array(TR.NX * TR.NZ);
export const teaAt = (x, z) => { const i = Math.round((x - TR.X0) / TR.STEP), j = Math.round((z - TR.Z0) / TR.STEP); return i < 0 || j < 0 || i >= TR.NX || j >= TR.NZ ? 0 : teaGrid[j * TR.NX + i]; };
export function farHeight(x, z) {
  const xe = TR.X0 + (TR.NX - 1) * TR.STEP, ze = TR.Z0 + (TR.NZ - 1) * TR.STEP, d = Math.max(TR.X0 - x, x - xe, TR.Z0 - z, z - ze);
  if (d < 6) return -70;
  const n = fbm(x * 0.0009 + 7, z * 0.0009, 5, 0, 201), r = ridge(x * 0.0011, z * 0.0011 + 4, 5, 202), edge = TR.height(clamp(x, TR.X0, xe), clamp(z, TR.Z0, ze));
  let m = 8 + n * 120 + r * r * 250 * smooth(300, 1500, d); // rises to big blue ranges
  const pk = Math.hypot(x + 150, z - 3050); m = Math.max(m, 470 * (1 - pk / 1250) ** 1.35 || 0); // one tall cone, like Sri Pada on the skyline
  const c = TR.coastX(z) - x; m = lerp(TR.SEA - 16, m, smooth(-10, 420, c)); if (c < 0) return TR.SEA - 16; // the ocean lies to one side
  return lerp(edge - 2, m, smooth(0, 380, d));
}
