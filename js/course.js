// Everything placed along the road: potholes, branches, mud, earth ramps, cattle, tuk-tuks, weather. Pure data plus a little motion.
import { clamp, smooth, damp, hash, lerp } from './math.js?v=car4';
import { at, within, LENGTH, mood, gentleAhead } from './route.js?v=car4';

const hole = (s, lat, r = 0.42) => ({ s, lat, r });
export const POTHOLES = [
  hole(118, -0.9), hole(196, 0.6, 0.5), hole(243, -1.5), hole(300, 0.2, 0.46), hole(352, 1.3), hole(520, -0.4), hole(583, 1.2, 0.5), hole(688, -1.4), hole(812, 0.7, 0.5), hole(868, -0.6), hole(930, 1.1),
  hole(1068, 0.4, 0.5), hole(1130, -1.2), hole(1176, 0.9, 0.55), hole(1262, -0.3, 0.5), hole(1330, 1.2), hole(1368, -0.8, 0.5), hole(1452, 0.5), hole(1524, -1.0, 0.5), hole(1602, 0.8),
  hole(3120, 0.8), hole(3286, -1.2, 0.46), hole(3472, -1.0, 0.5), hole(3590, 1.1), hole(3705, -0.9, 0.5), hole(3866, 0.4), hole(3990, 1.3, 0.5), hole(4236, -1.4), hole(4402, 0.9, 0.46), hole(4600, -0.6, 0.5), hole(4730, 0.7, 0.5), hole(4842, -1.1, 0.5), hole(5010, 0.2, 0.55), hole(5168, 1.2, 0.5), hole(5268, -0.7, 0.55), hole(5440, 0.6, 0.5), hole(7096, 0.7, 0.5),
];
/** Fallen branches across part of the road: ride over slowly and upright, or go round. */
export const LOGS = [{ s: 270, lat: 0.9, half: 1.2 }, { s: 1105, lat: -0.7, half: 1.5 }, { s: 1238, lat: 0.6, half: 1.5 }, { s: 1488, lat: -0.4, half: 1.4 }, { s: 4872, lat: 0.8, half: 1.5 }, { s: 5092, lat: -0.8, half: 1.5 }];
export const MUD = [{ s: 1088, lat: 1.0, len: 4.2, wid: 1.2 }, { s: 1150, lat: -0.8, len: 5.5, wid: 1.4 }, { s: 1214, lat: 0.5, len: 5, wid: 1.5 }, { s: 1290, lat: -0.3, len: 6.5, wid: 1.6 }, { s: 1346, lat: 0.9, len: 4.5, wid: 1.3 }, { s: 4772, lat: -0.6, len: 5, wid: 1.4 }, { s: 4934, lat: 0.6, len: 6, wid: 1.6 }, { s: 5138, lat: -0.5, len: 5.5, wid: 1.5 }, { s: 5236, lat: 0.4, len: 6, wid: 1.5 }];
/** Heaps of earth left by the road crew: they work as jumps from either side. up/down = ramp lengths. */
export const MOUNDS = [{ s: 446, lat: -1.45, wid: 1.0, h: 0.6, up: 4.6, down: 5.4 }, { s: 1540, lat: -1.4, wid: 1.0, h: 0.7, up: 5, down: 5.6 }, { s: 5205, lat: -1.4, wid: 1.0, h: 0.6, up: 4.6, down: 5.4 }];
export const DOG_GATES = [{ id: 'factory', s: 408, side: 1 }, { id: 'village', s: 632, side: -1 }];

const share = (m, lat) => 1 - smooth(m.wid, m.wid + 0.55, Math.abs(lat - m.lat));
/** Height of the earth ramps above the road. */
export function moundAt(s, lat) {
  let h = 0; for (const m of MOUNDS) { const d = s - m.s; if (d < -m.up || d > m.down) continue; h = Math.max(h, m.h * share(m, lat) * (d < 0 ? (1 + d / m.up) ** 1.35 : (1 - d / m.down) ** 1.25)); } return h;
}
/** Holes and branches: things the wheels feel that are not part of the road mesh. */
export function reliefAt(s, lat) {
  let h = 0;
  for (const p of POTHOLES) { const d = Math.hypot(s - p.s, lat - p.lat) / p.r; if (d < 1) h -= 0.075 * p.r / 0.42 * (1 - d ** 4); }
  for (const l of LOGS) { const d = Math.abs(s - l.s); if (d < 0.42 && Math.abs(lat - l.lat) < l.half) h = Math.max(h, 0.17 * Math.cos(d / 0.42 * Math.PI / 2)); }
  return h;
}
export const onMud = (s, lat) => MUD.some(m => ((s - m.s) / m.len) ** 2 + ((lat - m.lat) / m.wid) ** 2 < 1);
/** Rain 0..1 and mist 0..1 along the road. */
export const rainAt = s => within(mood(s), 1085, 1375, 35);
export const mistAt = q => { const s = mood(q); return 0.18 + 0.72 * within(s, 1040, 1400, 45) + 0.2 * within(s, 930, 1040, 30); };

/** Road tunnels: half = half the length, wide = half the width inside, high = crown of the arch. */
export const TUNNELS = [{ s: 200, half: 15, wide: 3.55, high: 4.9 }];
/** 0 in the open, 1 deep inside. Sound echoes and daylight fades by this. */
export const enclosed = (s, lat) => { let k = 0; for (const t of TUNNELS) if (Math.abs(lat) < t.wide + 0.4) k = Math.max(k, smooth(t.half + 2, t.half - 5, Math.abs(s - t.s))); return k; };

const CATTLE = [{ s: 156, lat: -1.9, range: 0, dir: 1 }, { s: 498, lat: 2.6, range: 2.2, dir: -1 }, { s: 806, lat: -2.4, range: 2.6, dir: 1 }, { s: 916, lat: 3.1, range: 0, dir: -1 }, { s: 1590, lat: 2.4, range: 2.4, dir: -1 }, { s: 3530, lat: 2.5, range: 2.2, dir: 1 }, { s: 4330, lat: -2.6, range: 2.8, dir: -1 }, { s: 4620, lat: 2.8, range: 0, dir: 1 }];
/** Stretches that traffic keeps to. The jungle track is too rough for it. */
const ZONES = [[8, LENGTH - 30], [3008, 4676]], zoneOf = s => ZONES.findIndex(z => s >= z[0] - 30 && s <= z[1] + 30);
// People drive on the left in Sri Lanka: up the hill that is lat -, coming back down it is lat +.
const TUKTUKS = [{ s: 300, dir: -1, hue: 0 }, { s: 470, dir: 1, hue: 1 }, { s: 830, dir: -1, hue: 2 }, { s: 700, dir: 1, hue: 3 }, { s: 3140, dir: 1, hue: 1 }, { s: 3350, dir: -1, hue: 2 }, { s: 4240, dir: -1, hue: 0 }, { s: 3700, dir: 1, hue: 4, bus: true }];
export const HALF = { tuk: [0.63, 1.3], bus: [1.12, 4.2] }; // half width, half length
/** Where dogs sleep: at the two gates, in the town, by the beach and at the edge of the jungle. */
export const DOGS = [...DOG_GATES.map(g => ({ s: g.s, lat: g.side * 5.9 })), { s: 3292, lat: -6.2 }, { s: 4466, lat: 6.4 }, { s: 5330, lat: 5.6 }];
/** Live copies of the moving things. Stepped with the physics, so replays match. */
export function makeTraffic() {
  const cows = CATTLE.map((c, i) => ({ ...c, home: c.lat, v: 0, t: hash(i, 3) * 6, goal: c.lat, spook: 0, face: c.dir }));
  const tuks = TUKTUKS.map((t, i) => ({ ...t, zone: zoneOf(t.s), half: t.bus ? 4.2 : 1.3, lat: t.dir > 0 ? -1.35 : 1.4, cur: 0, id: i, horn: 0, honk: false, pace: 8.5 + hash(i, 9) * 3, n: 0 })), p = {};
  const dogs = DOGS.map((d, i) => ({ ...d, home: d.s, homeLat: d.lat, v: 0, vl: 0, mode: 0, t: 0, cool: 0, way: 1, side: d.lat > 0 ? 1 : -1, id: i, bark: false })), lane = r => zoneOf(r.s);
  return {
    cows, tuks, dogs, events: [],
    far: false, /** true while another player's game is moving the traffic: ours only fills in between their reports */
    pack: () => [...tuks.flatMap(t => [+t.s.toFixed(1), +t.cur.toFixed(1)]), ...cows.flatMap(c => [+c.lat.toFixed(2), +c.v.toFixed(2), c.spook > 0 ? 1 : 0]), ...dogs.flatMap(d => [+d.s.toFixed(1), +d.lat.toFixed(1), +d.v.toFixed(1), d.mode])],
    /** Take a report. Small differences are eased away in step(). */
    apply(a) { if (!Array.isArray(a) || a.length !== tuks.length * 2 + cows.length * 3 + dogs.length * 4 || !a.every(Number.isFinite)) return; let i = 0; for (const t of tuks) { const s = a[i++]; t.cur = a[i++]; t.err = s - t.s; if (Math.abs(t.err) > 12) { t.s = s; t.err = 0; } } for (const c of cows) { c.err = a[i++] - c.lat; c.v = a[i++]; c.spook = a[i++] ? 1 : 0; if (Math.abs(c.err) > 3) { c.lat += c.err; c.err = 0; } if (Math.abs(c.v) > 0.1) c.face = Math.sign(c.v); }
      for (const d of dogs) { d.err = a[i++] - d.s; d.errL = a[i++] - d.lat; d.v = a[i++]; d.mode = a[i++] | 0; if (Math.abs(d.err) > 10) { d.s += d.err; d.lat += d.errL; d.err = d.errL = 0; } if (Math.abs(d.v) > 0.1) d.way = Math.sign(d.v); } },
    /** scare: the rider's horn sounded this step. others: friends' bikes { s, lat, v, scare }. */
    step(dt, b, scare, others = []) {
      this.events.length = 0;
      if (this.far) { for (const t of tuks) { const e = (t.err || 0) * Math.min(1, dt * 4); t.err = (t.err || 0) - e; t.s += t.cur * dt + e; t.horn -= dt; const gap = (b.s - t.s) * t.dir - t.half + 1.3; if (gap > 0 && gap < 6 && Math.abs(b.lat - t.lat) < 1.4 && t.horn <= 0) { t.horn = 5; t.honk = true; } } for (const c of cows) { const e = (c.err || 0) * Math.min(1, dt * 4); c.err = (c.err || 0) - e; c.lat += c.v * dt + e; } for (const d of dogs) { const e = (d.err || 0) * Math.min(1, dt * 4), l = (d.errL || 0) * Math.min(1, dt * 4); d.err = (d.err || 0) - e; d.errL = (d.errL || 0) - l; d.s += d.v * dt + e; d.lat += l; } return; }
      const all = others.length ? [b, ...others] : [b], near1 = s => { let n = 1e9; for (const r of all) n = Math.min(n, Math.abs(r.s - s)); return n; };
      for (const c of cows) {
        if (near1(c.s) > 110) continue; c.t += dt; if (scare && Math.abs(c.s - b.s) < 34) c.spook = 3.5; for (const o of others) if (o.scare && Math.abs(c.s - o.s) < 34) c.spook = 3.5; c.spook = Math.max(0, c.spook - dt);
        if (c.range) c.goal = c.spook ? Math.sign(c.home) * 3.6 : c.home - Math.sign(c.home) * c.range * (0.5 - 0.5 * Math.cos(c.t * 0.42)); else if (c.spook) c.goal = Math.sign(c.home) * 3.6; else c.goal = c.home;
        const want = clamp((c.goal - c.lat) * 2, -1, 1) * (c.spook ? 1.8 : 0.75); c.v = damp(c.v, Math.abs(c.goal - c.lat) < 0.05 ? 0 : want, 4, dt); c.lat += c.v * dt; if (Math.abs(c.v) > 0.1) c.face = Math.sign(c.v);
      }
      for (const t of tuks) {
        const Z = ZONES[t.zone], who = lane(b) === t.zone ? b : others.find(o => lane(o) === t.zone); if (!who) { t.cur = 0; continue; } const nose = t.half - 1.3;
        const block = all.some(r => { const gap = (r.s - t.s) * t.dir - nose; return gap > 0 && gap < 6 + Math.abs(t.cur) * 1.3 && Math.abs(r.lat - t.lat) < 1.4; });
        let slow = 1 - 0.5 * smooth(1 / 70, 1 / 20, Math.abs(at(t.s + t.dir * 8, p).k)); for (const c of cows) { const g = (c.s - t.s) * t.dir - nose; if (g > 0 && g < 14 && Math.abs(c.lat - t.lat) < 1.7) slow = 0; } for (const o of tuks) if (o !== t && o.dir === t.dir) { const g = (o.s - t.s) * t.dir - nose - (o.half - 1.3); if (g > 0 && g < 9) slow = Math.min(slow, 0.5); if (g > -1 && g < 3) slow = 0; }
        t.cur = damp(t.cur, block ? 0 : t.dir * t.pace * slow, block ? 3.2 : 1.1, dt); t.s += t.cur * dt; t.horn -= dt; if (block && t.horn <= 0) { t.horn = 5; t.honk = true; }
        // far away and out of sight: come round again from the other direction of travel
        if (near1(t.s) > 260 || t.s < Z[0] || t.s > Z[1]) { t.n++; const from = who.s - t.dir * lerp(170, 240, hash(t.id, t.n, 4)); t.s = from > Z[0] + 12 && from < Z[1] - 10 ? from : clamp(who.s + t.dir * 200, Z[0] + 4, Z[1] - 4); t.cur = t.dir * t.pace; if (near1(t.s) < 130 + t.half) t.s = t.dir > 0 ? Z[0] + 1 : Z[1] - 1; }
      }
      for (const d of dogs) this.dog(dt, d, b, scare, others, all);
    },
    /** Dogs doze at home, get up and bark when a bike comes near, and sometimes run after it for a while. They never touch it. mode: 0 rest, 1 bark, 2 chase, 3 trot home. */
    dog(dt, d, b, scare, others, all) {
      let r = null, m = 1e9; for (const o of all) { const e = Math.hypot(o.s - d.s, o.lat - d.lat); if (e < m) { m = e; r = o; } } d.cool = Math.max(0, d.cool - dt); if (m > 150 && d.mode < 2) return; const v = Math.abs(r.v), horn = (scare && Math.abs(b.s - d.s) < 22) || others.some(o => o.scare && Math.abs(o.s - d.s) < 22);
      if (d.mode < 2) { d.mode = m < 16 ? 1 : 0; d.v = 0; if (m < 13 && v > 3 && v < 17 && Math.abs(r.lat) < 4 && !d.cool && !horn) { p.h = at(d.s, p).h; const way = Math.cos(r.h - p.h) >= 0 ? 1 : -1; if (gentleAhead(d.s, 90, way) && (r.s - d.s) * way > -4) { d.mode = 2; d.t = 0; d.way = way; d.side = Math.sign(d.lat - r.lat) || 1; this.events.push({ type: 'dog', mine: r === b, d: m }); } } return; }
      d.t += dt;
      if (d.mode === 2) { const gap = (r.s - 1.5 * d.way - d.s) * d.way, want = clamp(v + gap * 1.6, 0, 9.8 - Math.max(0, d.t - 5) * 0.9); d.v = damp(d.v, want * d.way, 3.4, dt); const l = clamp(r.lat + d.side * (1.15 + (v < 2 ? 0.7 : 0)), -4.4, 4.4); d.lat += clamp((l - d.lat) * 2.2, -3, 3) * dt; if (horn || d.t > 11 || Math.abs(d.s - d.home) > 120 || (v < 1.5 && d.t > 4) || gap > 24 || Math.abs(r.lat) > 6) { d.mode = 3; d.cool = 30; } }
      else { const g = d.home - d.s; d.v = damp(d.v, clamp(g, -1, 1) * (horn ? 4.5 : 2.6), 4, dt); if (Math.abs(g) > 0.1) d.way = Math.sign(g); d.lat += clamp((Math.abs(g) > 5 ? Math.sign(d.homeLat) * 3.7 : d.homeLat) - d.lat, -1, 1) * 1.6 * dt; if (Math.abs(g) < 0.3 && Math.abs(d.lat - d.homeLat) < 0.3) { d.mode = 0; d.v = 0; } }
      d.s += d.v * dt;
    },
  };
}
