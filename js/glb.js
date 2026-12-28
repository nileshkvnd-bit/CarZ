// Minimal GLB (binary glTF 2.0) parser for the embedded CC0/CC-BY car models.
// Meshes, node transforms, PBR base colour/metal/rough/emissive, embedded
// textures, vertex colours. No skins/animations (cars don't need them).
import { THREE } from './gfx.js?v=car5';

const TYPES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

export function decodeGLB(b64) {
  const bin = atob(b64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const dv = new DataView(buf.buffer);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not GLB');
  let off = 12, json = null, binary = null;
  while (off < buf.length) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    const chunk = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === 0x004e4942) binary = chunk;
    off += 8 + len;
  }
  return { json, binary };
}

function accessor(j, bin, i) {
  const a = j.accessors[i], bv = j.bufferViews[a.bufferView];
  const n = TYPES[a.type], Arr = CT[a.componentType];
  const stride = bv.byteStride || Arr.BYTES_PER_ELEMENT * n;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  if (stride === Arr.BYTES_PER_ELEMENT * n)
    return new Arr(bin.buffer, bin.byteOffset + base, a.count * n);
  const out = new Arr(a.count * n), tmp = new DataView(bin.buffer, bin.byteOffset);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
    const o = base + k * stride + c * Arr.BYTES_PER_ELEMENT;
    out[k * n + c] = Arr === Float32Array ? tmp.getFloat32(o, true)
      : Arr === Uint32Array ? tmp.getUint32(o, true)
      : Arr === Uint16Array ? tmp.getUint16(o, true)
      : Arr === Int16Array ? tmp.getInt16(o, true) : tmp.getUint8(o);
  }
  return out;
}

function texture(j, bin, texIdx) {
  const tex = j.textures?.[texIdx]; if (!tex) return null;
  const img = j.images[tex.source ?? tex.extensions?.EXT_texture_webp?.source]; if (!img) return null;
  if (img.bufferView === undefined || typeof document === 'undefined') return null;
  const bv = j.bufferViews[img.bufferView];
  const bytes = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  const url = URL.createObjectURL(new Blob([bytes], { type: img.mimeType || 'image/png' }));
  const t = new THREE.TextureLoader().load(url, () => URL.revokeObjectURL(url));
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Parse base64 GLB -> { group, paintMats, glassMats, wheels:[{node,front,sx,center}] } */
export function parseCarGLB(b64) {
  const { json: j, binary: bin } = decodeGLB(b64);
  const mats = (j.materials || []).map(m => {
    const p = m.pbrMetallicRoughness || {};
    const c = p.baseColorFactor || [1, 1, 1, 1];
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(c[0], c[1], c[2]),
      metalness: p.metallicFactor ?? 0.1, roughness: p.roughnessFactor ?? 0.55,
      transparent: m.alphaMode === 'BLEND' || c[3] < 0.99, opacity: c[3],
      side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (p.baseColorTexture) mat.map = texture(j, bin, p.baseColorTexture.index);
    if (m.emissiveFactor) mat.emissive.setRGB(...m.emissiveFactor);
    mat.name = m.name || '';
    return mat;
  });
  const geos = (j.meshes || []).map(mesh => mesh.primitives.map(p => {
    const g = new THREE.BufferGeometry();
    const pos = accessor(j, bin, p.attributes.POSITION);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    if (p.attributes.NORMAL !== undefined)
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(accessor(j, bin, p.attributes.NORMAL)), 3));
    else g.computeVertexNormals();
    if (p.attributes.TEXCOORD_0 !== undefined)
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(accessor(j, bin, p.attributes.TEXCOORD_0)), 2));
    if (p.attributes.COLOR_0 !== undefined) {
      const col = accessor(j, bin, p.attributes.COLOR_0);
      const n = TYPES[j.accessors[p.attributes.COLOR_0].type];
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), n));
    }
    if (p.indices !== undefined) g.setIndex(new THREE.BufferAttribute(accessor(j, bin, p.indices).slice(), 1));
    return { geo: g, mat: p.material !== undefined ? mats[p.material] : new THREE.MeshStandardMaterial({ color: 0x888888 }) };
  }));
  const nodes = (j.nodes || []).map(n => {
    const o = new THREE.Group(); o.name = n.name || '';
    if (n.matrix) o.applyMatrix4(new THREE.Matrix4().fromArray(n.matrix));
    else {
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
    }
    if (n.mesh !== undefined) for (const { geo, mat } of geos[n.mesh]) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      if (geo.attributes.color) { mesh.material = mat.clone(); mesh.material.vertexColors = true; mesh.material.name = mat.name; }
      o.add(mesh);
    }
    return o;
  });
  (j.nodes || []).forEach((n, i) => (n.children || []).forEach(c => nodes[i].add(nodes[c])));
  const group = new THREE.Group();
  for (const i of j.scenes[j.scene || 0].nodes) group.add(nodes[i]);
  // hide brand logos, cameras/lights/ground planes baked into some models
  group.traverse(o => { if (/logo|camera|light/i.test(o.name)) o.visible = false; });
  return { group, mats };
}
