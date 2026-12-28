// Post-processing chain: ambient occlusion, bloom, sun shafts, depth of field, tone curve and colour grade.
import { THREE, U } from './gfx.js';

export function makePost(renderer, q) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(tri), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  const V = 'varying vec2 u; void main(){ u = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', un = v => ({ value: v }), v2 = () => new THREE.Vector2();
  const M = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const T = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const main = T({ depthBuffer: true, samples: q.msaa }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const half = [T(), T()], qtr = [T(), T()], tiny = [T(), T()], ray = [T(), T()], occ = [T(), T()];
  const LIN = 'uniform vec2 nf; float zl(float z){ return nf.x*nf.y/(nf.y - z*(nf.y - nf.x)); }', nf = un(v2());
  const down = M('uniform sampler2D a; uniform vec2 px; uniform float cut; varying vec2 u; void main(){ vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1. : 1., i < 2 ? -1. : 1.); vec3 s = min(texture2D(a, u + o*px).rgb, vec3(20.)); float k = 1./(1. + max(s.r, max(s.g, s.b))*.35); c += s*k; w += k; } c /= w; if (cut > 0.) { float l = max(c.r, max(c.g, c.b)), s = clamp(l - cut + .4, 0., .8); c *= max(s*s/1.6, l - cut)/max(l, 1e-4); } gl_FragColor = vec4(c, 1.); }', { a: un(null), px: un(v2()), cut: un(0) });
  const blur = M('uniform sampler2D a; uniform vec2 d; varying vec2 u; void main(){ vec4 c = texture2D(a, u)*.2270; c += (texture2D(a, u + d*1.3846) + texture2D(a, u - d*1.3846))*.3162; c += (texture2D(a, u + d*3.2308) + texture2D(a, u - d*3.2308))*.0703; gl_FragColor = c; }', { a: un(null), d: un(v2()) });
  const shafts = M(`uniform sampler2D a, dz; uniform vec2 sun; uniform float pw; varying vec2 u; float r1(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); } void main(){ vec2 st = (sun - u)/24., p = u + st*r1(gl_FragCoord.xy); vec3 c = vec3(0.); float w = 1.; for (int i = 0; i < 24; i++) { float open = step(.99995, texture2D(dz, p).r); c += min(texture2D(a, p).rgb, vec3(5.))*open*w; w *= .955; p += st; } gl_FragColor = vec4(c*pw/24., 1.); }`, { a: un(half[0].texture), dz: un(main.depthTexture), sun: un(v2()), pw: un(0) });
  const ao = M(/* glsl */`uniform sampler2D dz; uniform mat4 ip; uniform vec2 px; uniform float sc; varying vec2 u; vec3 P(vec2 q){ vec4 v = ip*vec4(q*2. - 1., texture2D(dz, q).r*2. - 1., 1.); return v.xyz/v.w; } float r1(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
    void main(){ float z = texture2D(dz, u).r; if (z > .99995) { gl_FragColor = vec4(1.); return; } vec3 p = P(u), dx1 = P(u + vec2(px.x,0.)) - p, dx2 = p - P(u - vec2(px.x,0.)), dy1 = P(u + vec2(0.,px.y)) - p, dy2 = p - P(u - vec2(0.,px.y)); vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
      float R = .75, rad = clamp(sc*R/-p.z, 3.*px.y, .16), an = r1(gl_FragCoord.xy)*6.2832, o = 0.; for (int i = 0; i < 12; i++) { float f = (float(i) + .5)/12., th = an + float(i)*2.39996; vec3 d = P(u + vec2(cos(th)*px.x/px.y, sin(th))*rad*sqrt(f)) - p; float l = dot(d, d); o += max(dot(d, n) - .025 + p.z*.0012, 0.)/(l + .02)*smoothstep(R*R*1.6, 0., l); } gl_FragColor = vec4(vec3(clamp(1. - o*.12*R*2.2, 0., 1.)), 1.); }`, { dz: un(main.depthTexture), ip: un(new THREE.Matrix4()), px: un(v2()), sc: un(1) });
  const C = { a: un(main.texture), h: un(half[0].texture), b1: un(qtr[0].texture), b2: un(tiny[0].texture), ry: un(ray[0].texture), oc: un(occ[0].texture), dz: un(main.depthTexture), nf, asp: un(1), exposure: un(1), focus: un(5), dof: un(0), useAo: un(0), warm: un(0), cool: un(0), fade: un(0), hurt: un(0), speed: un(0), time: U.uTime };
  const comp = M(/* glsl */`uniform sampler2D a, h, b1, b2, ry, oc, dz; uniform float asp, exposure, focus, dof, useAo, warm, cool, fade, hurt, speed, time; varying vec2 u; ${LIN}
    vec3 curve(vec3 x){ x *= .98; vec3 A = x*(x*2.43 + .02) , B = x*(x*2.35 + .60) + .14; return clamp(A/B*1.02, 0., 1.); }
    void main(){ float L = zl(texture2D(dz, u).r); vec2 cc = u - .5; float rr = dot(cc, cc);
      vec2 ca = cc*rr*(.006 + speed*.012); vec3 col = vec3(texture2D(a, u - ca).r, texture2D(a, u).g, texture2D(a, u + ca).b);
      float coc = clamp((L - focus)/(focus*9.) - .28, 0., .72)*dof + clamp((focus*.42 - L)/(focus*.42), 0., 1.)*dof; coc += speed*smoothstep(.10, .34, rr)*.55; coc = clamp(coc, 0., 1.); col = mix(col, texture2D(h, u).rgb, coc);
      if (useAo > .5) col *= mix(1., max(.38, sqrt(texture2D(oc, u).r)), smoothstep(110., 40., L)*(1. - coc*.7));
      col += texture2D(b1, u).rgb*.34 + texture2D(b2, u).rgb*.40 + texture2D(ry, u).rgb; col *= exposure; col = curve(col);
      float l = dot(col, vec3(.2126,.7152,.0722)); vec3 sh = vec3(.92,1.0,1.07), hi = vec3(1.06,1.005,.92); col *= mix(sh, hi, smoothstep(.04,.62,l)); col = mix(vec3(l), col, 1.10 + warm*.05 - cool*.20); col *= mix(vec3(1.), vec3(.93,1.,1.05), cool);
      float v = smoothstep(.95, .22, length(cc*vec2(min(asp,1.6),1.))); col *= mix(.60, 1., v); col = mix(col, vec3(.30,.05,.02)*(l + .15), hurt*(1. - v*.7)); col = pow(max(col, 0.), vec3(1./2.2));
      col += (fract(sin(dot(gl_FragCoord.xy + fract(time)*61., vec2(12.9898,78.233)))*43758.5453) - .5)*.022*(1. - l*.6); gl_FragColor = vec4(col*(1. - fade), 1.); }`, C);
  let W = 4, H = 4; const p4 = new THREE.Vector4(), pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); };
  const dn = (src, w, h, to, cut) => { down.uniforms.a.value = src; down.uniforms.px.value.set(0.5 / w, 0.5 / h); down.uniforms.cut.value = cut; pass(down, to); };
  const bl = (t, k = 1) => { const w = t[0].width, h = t[0].height; blur.uniforms.a.value = t[0].texture; blur.uniforms.d.value.set(k / w, 0); pass(blur, t[1]); blur.uniforms.a.value = t[1].texture; blur.uniforms.d.value.set(0, k / h); pass(blur, t[0]); };
  return {
    C, target: main,
    resize(w, h) { W = Math.max(8, w | 0); H = Math.max(8, h | 0); main.setSize(W, H); half.forEach(t => t.setSize(W >> 1, H >> 1)); occ.forEach(t => t.setSize(W >> 1, H >> 1)); [...qtr, ...ray].forEach(t => t.setSize(W >> 2, H >> 2)); tiny.forEach(t => t.setSize(W >> 4 || 1, H >> 4 || 1)); C.asp.value = W / H; },
    setQuality(Q) { q = Q; if (main.samples !== Q.msaa) { main.samples = Q.msaa; main.dispose(); } },
    render(scene, view) {
      renderer.setRenderTarget(main); renderer.render(scene, view); nf.value.set(view.near, view.far); const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      dn(main.texture, W, H, half[0], 0); bl(half, 1.25); dn(half[0].texture, W >> 1, H >> 1, qtr[0], 1.0); bl(qtr, 1.1); dn(qtr[0].texture, W >> 2, H >> 2, tiny[0], 0); bl(tiny, 1); bl(tiny, 1.8);
      p4.set(...U.uSun.value.toArray(), 0).applyMatrix4(view.matrixWorldInverse).applyMatrix4(view.projectionMatrix); const x = p4.x / p4.w, y = p4.y / p4.w, vis = p4.w > 0 ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(x), Math.abs(y)) - 0.75) / 0.9) : 0;
      shafts.uniforms.sun.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5); shafts.uniforms.pw.value = vis * 0.30 * (1 - Math.min(1, Math.max(0, U.uCloud.value - 0.55) * 2.4)); if (shafts.uniforms.pw.value > 0.003) { pass(shafts, ray[0]); bl(ray, 1); } else { renderer.setRenderTarget(ray[0]); renderer.clear(); }
      C.useAo.value = q.ao ? 1 : 0; if (q.ao) { ao.uniforms.ip.value.copy(view.projectionMatrixInverse); ao.uniforms.px.value.set(1 / W, 1 / H); ao.uniforms.sc.value = view.projectionMatrix.elements[5] * 0.5; pass(ao, occ[0]); bl(occ, 1); bl(occ, 1.6); }
      pass(comp, null); renderer.shadowMap.autoUpdate = sh;
    },
  };
}
