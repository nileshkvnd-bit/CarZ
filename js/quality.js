// Quality presets, automatic choice, and stepping down when the device cannot keep up.
export const TIERS = {
  low:    { name: 'low', detail: 200,    pr: 1,    maxPx: 0.95e6, tex: 256, atlas: 1024, shadow: 1024, shadowR: 24, post: false, ao: false, msaa: 0, near: 30, far: 330, tea: 46,  teaFar: 105, under: 13, underD: 0.45, rain: 600,  mist: 6,  env: true, hq: false, farTrees: 2600, people: 60, mirror: [176, 110], mirrorEvery: 2, mirrorFar: 170 },
  medium: { name: 'medium', detail: 420, pr: 1,    maxPx: 1.45e6, tex: 384, atlas: 2048, shadow: 2048, shadowR: 34, post: true,  ao: false, msaa: 2, near: 46, far: 480, tea: 70,  teaFar: 160, under: 20, underD: 0.8,  rain: 1500, mist: 14, env: true, hq: true,  farTrees: 6000, people: 90, mirror: [256, 160], mirrorEvery: 1, mirrorFar: 200 },
  high:   { name: 'high', detail: 700,   pr: 1.5,  maxPx: 3.2e6,  tex: 512, atlas: 2048, shadow: 3072, shadowR: 44, post: true,  ao: true,  msaa: 4, near: 64, far: 640, tea: 95,  teaFar: 220, under: 28, underD: 1,    rain: 3000, mist: 22, env: true, hq: true,  farTrees: 12000, people: 130, mirror: [448, 280], mirrorEvery: 1, mirrorFar: 360 },
};
export const ORDER = ['low', 'medium', 'high'];

/** First guess from the hardware. Frame timing corrects it during the ride. */
export function guess(gl) {
  const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1, phone = /Android|iPhone|iPad|Mobile/i.test(ua) || (touch && matchMedia('(pointer:coarse)').matches);
  const ext = gl && gl.getExtension('WEBGL_debug_renderer_info'), gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(gpu)) return 'low';
  if (phone) return (/Apple/i.test(gpu) || /Adreno \(TM\) (6[5-9]|7|8)|Mali-G(7[1-9]|[67]1\d)|Immortalis|Xclipse/i.test(gpu)) && mem >= 4 ? 'medium' : 'low';
  if (/RTX|GTX|Radeon (RX|Pro)|Apple M|Arc\(?/i.test(gpu)) return 'high';
  return cores >= 4 ? 'medium' : 'low';
}

/** Watches frame times: trims the resolution first, then drops a tier. */
export function governor(apply) {
  let avg = 16, slow = 0, fast = 0, scale = 1, warm = 0;
  return {
    get scale() { return scale; }, get ms() { return avg; }, reset() { warm = 0; slow = fast = 0; }, set(s) { scale = s; },
    frame(ms, auto) {
      if (ms > 250) return; if (warm < 90) { warm++; avg = ms; return; } avg += (ms - avg) * 0.05; if (!auto) return;
      if (avg > 31) { slow++; fast = 0; } else if (avg < 20) { fast++; slow = Math.max(0, slow - 1); } else slow = Math.max(0, slow - 1);
      if (slow > 70) { slow = 0; warm = 40; if (scale > 0.72) { scale = Math.max(0.7, scale - 0.12); apply('scale'); } else if (apply('down')) scale = 1; }
      if (fast > 900 && scale < 1) { fast = 0; scale = Math.min(1, scale + 0.1); apply('scale'); }
    },
  };
}
