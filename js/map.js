// The map: a small one that turns with the rider, and a page with the whole island. Both draw the same roads, land, places and friends on a 2D canvas.
import { ROADS, G_ROADS as G, LENGTH, JOIN_S, project, at, T_VILLAGE, T_LIGHT, roadOf, place } from './route.js?v=car5';
import { PLACES, SHOPS, HOUSES, POSTS } from './sites.js?v=car5';
import { roadDistance } from './roads.js?v=car5';
import * as TR from './terrain.js?v=car5';
import { clamp, smooth } from './math.js?v=car5';

export const KINDS = { fuel: ['Petrol', '#b3301f'], tyre: ['Tyres', '#2a2d2e'], food: ['Food', '#a86412'], guest: ['Rooms', '#2f5f86'], view: ['Viewpoint', '#2f6b47'], cover: ['Insurance', '#24408a'] };
const MARK = { ...KINDS, police: ['Police', '#1f2f5c'], parcel: ['Parcel', '#e3a83a'], bike: ['Your bike', '#7a2d1c'] };
let land = null, roads = null;
/** The land seen from above, one pixel per 2.5 m, painted once. */
function paint() {
  // how wild the land is, on a coarse grid and blurred, so that no edge shows where one road's land meets another's
  const Q = 8, gw = Math.ceil(TR.NX / Q) + 1, gh = Math.ceil(TR.NZ / Q) + 1; let wild = new Float32Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = Math.min(TR.NZ - 1, j * Q) * TR.NX + Math.min(TR.NX - 1, i * Q), s = TR.roadS[k]; wild[j * gw + i] = clamp((s > 2500 ? (s > 4680 && s < 5570 ? 1 : 0.35) : s < 590 ? 0 : s < 850 ? 0.2 : s < 1420 ? 0.9 : 0.45) + smooth(60, 160, TR.roadD[k]) * 0.4); }
  for (let n = 0; n < 5; n++) { const b = new Float32Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { let t = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) t += wild[clamp(j + v, 0, gh - 1) * gw + clamp(i + u, 0, gw - 1)]; b[j * gw + i] = t / 9; } wild = b; }
  const wildAt = (i, j) => { const x = i / Q, y = j / Q, a = x | 0, b = y | 0, u = x - a, v = y - b, k = b * gw + a; return (wild[k] * (1 - u) + wild[k + 1] * u) * (1 - v) + (wild[k + gw] * (1 - u) + wild[k + gw + 1] * u) * v; };
  const c = document.createElement('canvas'), W = c.width = TR.NX, H = c.height = TR.NZ, x = c.getContext('2d'), I = x.createImageData(W, H), D = I.data;
  for (let j = 0; j < H; j++) { const z = TR.Z0 + j * TR.STEP; for (let i = 0; i < W; i++) { const px = TR.X0 + i * TR.STEP, y = TR.hAt(i, j), k = (j * W + i) * 4; let c3;
    if (y < TR.SEA && TR.coastX(z) - px < 40) { const e = clamp((TR.SEA - y) / 6); c3 = [122 - e * 40, 168 - e * 34, 178 - e * 22]; } else if (TR.sandAt(px, z) > 0.5) c3 = [232, 214, 168];
    else { const light = clamp(0.5 + (TR.hAt(i + 1, j) - TR.hAt(i - 1, j)) * 0.09 - (TR.hAt(i, j + 1) - TR.hAt(i, j - 1)) * 0.07, 0, 1), w = wildAt(i, j), a = [176, 190, 128], b = [112, 146, 96]; c3 = a.map((v, n) => (v + (b[n] - v) * w) * (0.8 + light * 0.34)); }
    D[k] = c3[0]; D[k + 1] = c3[1]; D[k + 2] = c3[2]; D[k + 3] = 255; } }
  x.putImageData(I, 0, 0); return c;
}
function lines() { return ROADS.map(r => { const p = new Path2D(), a = r.off + r.lo, z = r.off + Math.min(r.n - 1, r.i ? r.n : r.to - r.s0 + 12); for (let k = a; k <= z; k += 3) p.lineTo(G.X[k], G.Z[k]); p.lineTo(G.X[z], G.Z[z]); return { r, p }; }); }
const glyph = { // drawn in a box from -1 to 1
  bike(c) { c.beginPath(); for (const x of [-0.42, 0.42]) { c.moveTo(x + 0.22, 0.2); c.arc(x, 0.2, 0.22, 0, 7); } c.moveTo(-0.42, 0.2); c.lineTo(-0.1, -0.2); c.lineTo(0.22, -0.2); c.lineTo(0.42, 0.2); c.moveTo(0.22, -0.2); c.lineTo(0.12, -0.46); c.lineTo(0.3, -0.46); c.stroke(); },
  cover(c) { c.beginPath(); c.moveTo(0, -0.62); c.lineTo(0.5, -0.42); c.quadraticCurveTo(0.52, 0.3, 0, 0.64); c.quadraticCurveTo(-0.52, 0.3, -0.5, -0.42); c.closePath(); c.fill(); }, police(c) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 0.28 : 0.66; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); }, parcel(c) { c.fillStyle = '#2b1b04'; c.fillRect(-0.5, -0.42, 1, 0.86); c.fillStyle = '#e3a83a'; c.fillRect(-0.08, -0.42, 0.16, 0.86); c.fillRect(-0.5, -0.16, 1, 0.1); },
  fuel(c) { c.fillRect(-0.55, -0.6, 0.7, 1.2); c.beginPath(); c.moveTo(0.15, -0.1); c.lineTo(0.42, -0.1); c.lineTo(0.42, 0.42); c.lineTo(0.62, 0.42); c.lineTo(0.62, -0.3); c.lineTo(0.36, -0.56); c.stroke(); },
  tyre(c) { c.beginPath(); c.arc(0, 0, 0.5, 0, 7); c.lineWidth *= 1.9; c.stroke(); }, food(c) { c.beginPath(); c.arc(0, 0, 0.58, 0, Math.PI); c.fill(); c.beginPath(); for (const x of [-0.22, 0.22]) { c.moveTo(x, -0.2); c.lineTo(x, -0.58); } c.stroke(); },
  guest(c) { c.fillRect(-0.62, 0, 1.24, 0.3); c.fillRect(-0.62, -0.42, 0.16, 0.92); c.fillRect(0.46, 0.1, 0.16, 0.4); c.beginPath(); c.arc(-0.22, -0.16, 0.17, 0, 7); c.fill(); }, view(c) { c.beginPath(); c.moveTo(-0.65, 0.45); c.lineTo(-0.15, -0.45); c.lineTo(0.12, 0.02); c.lineTo(0.28, -0.2); c.lineTo(0.65, 0.45); c.closePath(); c.fill(); } };
function icon(c, kind, x, y, r) { c.save(); c.translate(x, y); c.fillStyle = MARK[kind][1]; c.strokeStyle = '#fff6e4'; c.lineWidth = r * 0.18; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke(); c.scale(r * 0.92, r * 0.92); c.fillStyle = '#fff6e4'; c.lineWidth = 0.19; c.lineCap = c.lineJoin = 'round'; glyph[kind](c); c.restore(); }
function arrow(c, x, y, r, turn, col) { c.save(); c.translate(x, y); c.rotate(turn); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.72, r * 0.8); c.lineTo(0, r * 0.42); c.lineTo(-r * 0.72, r * 0.8); c.closePath(); c.fillStyle = col; c.strokeStyle = '#14241c'; c.lineWidth = r * 0.24; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore(); }
/** Land and roads with the canvas already turned so that world x, z can be used as they are. k = pixels per metre. */
function ground(c, k, wide) {
  land ||= paint(); roads ||= lines(); c.imageSmoothingEnabled = true; c.drawImage(land, TR.X0 - TR.STEP / 2, TR.Z0 - TR.STEP / 2, TR.NX * TR.STEP, TR.NZ * TR.STEP); const w = Math.max(5, wide / k); c.lineJoin = c.lineCap = 'round';
  if (k > 0.3) { c.fillStyle = 'rgba(122,74,52,.85)'; for (const h of [...SHOPS.map(h => [h.s, h.l, h.w, h.d]), ...HOUSES.map(h => [h[0], h[1], h[4], h[5]]), ...PLACES.filter(p => !p.built && p.kind !== 'view').map(p => [p.s, p.l, p.w, p.d * 0.6])]) { const q = place(h[0], h[1], {}); c.save(); c.translate(q.x, q.z); c.rotate(-q.h); c.fillRect(-h[3] / 2, -h[2] / 2, h[3], h[2]); c.restore(); } }
  for (const [grow, main, dirt] of [[1.55, '#4a3a28', '#6b4a2a'], [1, '#fbf1da', '#e0b87c']]) for (const { r, p } of roads) { c.lineWidth = w * grow; c.strokeStyle = main; c.stroke(p); if (r.id === 'loop' || r.id === 'hill') { const q = new Path2D(), [a, b] = r.id === 'loop' ? [4690, r.end - 30] : [1075, 1395]; for (let s = a; s <= b; s += 4) { const i = r.off + s - r.s0; q.lineTo(G.X[i | 0], G.Z[i | 0]); } c.strokeStyle = dirt; if (grow === 1) c.stroke(q); } }
}

export { roadDistance };
export const nearest = (s, kind) => { let best = null; for (const p of PLACES) if (p.kind === kind) { const d = roadDistance(s, p.s); if (!best || d < best.d) best = { p, d }; } return best; };
export const far = d => (d < 950 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km');

export function makeMap(canvas) {
  const c = canvas.getContext('2d'); let t = 0, size = 0;
  return {
    /** me: { x, z, h }, friends: [{ x, z, h, off, flat }], want: kinds, or places a parcel goes to, to show at the rim when they are out of view */
    small(me, friends, want, dt) {
      t -= dt; if (t > 0) return; t = 0.066; const css = canvas.clientWidth; if (!css) return; const dpr = Math.min(2, devicePixelRatio || 1), S = Math.round(css * dpr); if (S !== size) { size = canvas.width = canvas.height = S; } const R = S / 2, k = R / 170, cy = S * 0.6, ch = Math.cos(me.h), sh = Math.sin(me.h);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(R, R, R - dpr, 0, 7); c.clip(); c.fillStyle = '#9fb384'; c.fillRect(0, 0, S, S); c.translate(R, cy); c.rotate(me.h); c.scale(-k, -k); c.translate(-me.x, -me.z); ground(c, k, 5.5 * dpr); c.restore();
      const spot = (x, z) => { const dx = x - me.x, dz = z - me.z; return [R - (dx * ch - dz * sh) * k, cy - (dx * sh + dz * ch) * k]; }, rim = (p, m) => { const dx = p[0] - R, dy = p[1] - R, d = Math.hypot(dx, dy), e = R - m; return d <= e ? [p[0], p[1], false] : [R + dx / d * e, R + dy / d * e, true]; };
      const ic = 8.5 * dpr; for (const p of PLACES) { const q = rim(spot(p.x, p.z), ic * 0.6); if (!q[2]) icon(c, p.kind, q[0], q[1], ic); } for (const p of POSTS) { const q = rim(spot(p.x, p.z), ic * 0.6); if (!q[2]) icon(c, 'police', q[0], q[1], ic); } for (const w of want) { if (typeof w !== 'string') { const q = rim(spot(w.x, w.z), ic * 1.05); icon(c, w.icon || 'parcel', q[0], q[1], ic * 1.25); continue; } const n = nearest(project(me.x, me.z).s, w); if (n) { const q = rim(spot(n.p.x, n.p.z), ic * 1.05); icon(c, w, q[0], q[1], ic * 1.15); } }
      for (const f of friends) { const q = rim(spot(f.x, f.z), 7 * dpr); c.globalAlpha = f.off ? 0.5 : 1; arrow(c, q[0], q[1], 6.5 * dpr, me.h - f.h, f.flat ? '#ff8a5c' : '#ffd257'); if (f.flat) icon(c, 'tyre', q[0] + 8 * dpr, q[1] - 8 * dpr, 6.5 * dpr); c.globalAlpha = 1; } arrow(c, R, cy, 8 * dpr, 0, '#fff6e4');
      c.beginPath(); c.arc(R, R, R - dpr, 0, 7); c.lineWidth = 2 * dpr; c.strokeStyle = 'rgba(243,234,214,.75)'; c.stroke();
    },
  };
}
/** The whole map on a canvas of the given size in CSS pixels. On a wide screen it lies on its side: the way up the hill points right. */
export function drawWhole(canvas, W, H, me, friends, target = null, bike = null) {
  const dpr = Math.min(2, devicePixelRatio || 1), c = canvas.getContext('2d'), wide = W > H * 1.05, x0 = -170, x1 = 965, z0 = -510, z1 = at(LENGTH).z + 60; { const a = (z1 - z0) / (x1 - x0); if (wide) W = Math.min(W, H * a); else { H = Math.min(H, W * a); W = Math.min(W, H / a); } } canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const k = wide ? Math.min(W / (z1 - z0), H / (x1 - x0)) : Math.min(W / (x1 - x0), H / (z1 - z0)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, spot = (x, z) => (wide ? [W / 2 + (z - cz) * k, H / 2 - (x - cx) * k] : [W / 2 - (x - cx) * k, H / 2 - (z - cz) * k]);
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#8aa574'; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2); if (wide) c.rotate(Math.PI / 2); c.scale(-k, -k); c.translate(-cx, -cz); ground(c, k, 4.5); c.restore();
  const small = Math.min(W, H) < 420, r = small ? 7 : 10; c.font = `600 ${small ? 11 : 13}px system-ui,sans-serif`; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const used = [], placed = PLACES.map(p => { const q = spot(p.x, p.z); return { p, x: q[0], y: q[1] }; }); for (let n = 0; n < 6; n++) for (const a of placed) for (const b of placed) { if (a === b) continue; const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1, e = r * 2 - d; if (e > 0) { a.x += dx / d * e / 2; a.y += dy / d * e / 2; b.x -= dx / d * e / 2; b.y -= dy / d * e / 2; } }
  for (const p of POSTS) { const q = spot(p.x, p.z); icon(c, 'police', q[0], q[1], r); } for (const q of placed) icon(c, q.p === target ? 'parcel' : q.p.kind, q.x, q.y, q.p === target ? r * 1.5 : r);
  const label = (t, x, y, a = 'left') => { c.textAlign = a; const w = c.measureText(t).width, l = a === 'left' ? x : a === 'right' ? x - w : x - w / 2; if (l < 2 || l + w > W - 2) { x = clamp(l, 4, W - w - 4); c.textAlign = 'left'; } c.lineWidth = 3.5; c.strokeStyle = 'rgba(255,248,230,.92)'; c.strokeText(t, x, y); c.fillStyle = '#23251d'; c.fillText(t, x, y); };
  for (const [t, s, l] of [['Tea estates', 200, 90], ['Village', 715, 75], ['Misty forest', 1220, 80], ['Summit', 1660, 85], ['Kandewatta', 3240, -80], ['Beach', 4430, 95], ['Jungle track', 5060, -85], ['Lighthouse', 7150, -60]]) { const q = place(s, l, {}), v = spot(q.x, q.z); label(t, v[0], v[1], 'center'); }
  if (bike && Math.hypot(bike.x - me.x, bike.z - me.z) > 90) { const v = spot(bike.x, bike.z); icon(c, 'bike', v[0], v[1], r * 1.2); label('Your bike', v[0] + r * 1.2 + 4, v[1] + 8); } const turn = h => (wide ? Math.PI / 2 - h : -h); for (const f of friends) { const v = spot(f.x, f.z); c.globalAlpha = f.off ? 0.5 : 1; arrow(c, v[0], v[1], 8, turn(f.h), f.flat ? '#ff8a5c' : '#ffd257'); label(f.flat ? f.name + ', flat tyre' : f.name, v[0] + 11, v[1]); c.globalAlpha = 1; } const v = spot(me.x, me.z); arrow(c, v[0], v[1], 10, turn(me.h), '#ffffff'); label('You', v[0] + 12, v[1] - 8);
}
