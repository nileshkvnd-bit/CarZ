// A simple autopilot, used by the tests and by ?bot=1 for demos and screenshots.
import { at, roadOf, LENGTH } from './route.js?v=car3';
import { clamp, wrapPi } from './math.js?v=car3';
import { POTHOLES, LOGS, MUD, MOUNDS } from './course.js?v=car3';
import { idle } from './sim.js?v=car3';
export function makeBot({ pace = 1, ramps = false } = {}) {
  let want = -1.3; const p = {};
  return ride => {
    const b = ride.bike, i = idle(); if (!b.running) { if (!b.key) i.key = !b.held.key; else if (b.kill) i.kill = !b.held.kill; else i.start = !b.held.start; return i; }
    at(b.s, p); const way = b.wayBot = b.wayBot || (Math.cos(wrapPi(b.h - p.h)) >= 0 ? 1 : -1), sl = way * b.s, lt = b.lat * way, look = 8 + b.v * 1.5, block = []; // lt: + is always the rider's right
    for (const h of POTHOLES) block.push([h.s, h.lat, h.r + 0.3]); for (const m of MUD) block.push([m.s, m.lat, m.wid * 0.9]); for (const l of LOGS) block.push([l.s, l.lat, l.half + 0.35]); if (!ramps) for (const m of MOUNDS) block.push([m.s, m.lat, m.wid + 0.8]);
    for (const c of ride.traffic.cows) block.push([c.s, c.lat, 1.6]); for (const t of ride.traffic.tuks) block.push([t.s + (t.dir === way ? 3 - t.half : -4 - t.half - b.v * 0.4) * way, t.lat, t.bus ? 1.75 : 1.25]);
    const near = block.filter(o => o[0] * way > sl - 2 && o[0] * way < sl + look); let best = 1e9; for (let l = -3; l <= 3; l += 0.2) { let c = Math.abs(l + 1.3) * 0.3 + Math.abs(l - lt) * 0.3; for (const o of near) { const d = Math.abs(l - o[1] * way); if (d < o[2]) c += 12 * (o[2] - d + 0.3); } if (c < best) { best = c; want = l; } }
    const ahead = at(b.s + way * (2 + b.v * 0.32), p).k * way; at(b.s, p); const rel = wrapPi(b.h - (way > 0 ? p.h : p.h + Math.PI)), k = -ahead * (1 - ride.env.assist) + clamp((want - lt) * 0.028, -0.05, 0.05) + rel * 0.17; i.steer = clamp(k * (b.v * b.v + 6) / 7.4, -1, 1);
    let vmax = 19 * pace; for (let d = 0; d < 60; d += 3) { const q = Math.abs(at(b.s + way * d, p).k); if (q > 0.001) vmax = Math.min(vmax, Math.sqrt(((ride.env.wet > 0.3 ? 3 : 4.3) * pace / q) + d * 5)); } if (near.length && best > 3) vmax = Math.min(vmax, 5);
    for (const o of near) if (Math.abs(lt - o[1] * way) < o[2] && o[0] * way > sl) vmax = Math.min(vmax, 3 + (o[0] * way - sl) * 0.6);
    const R = roadOf(b.s), end = way > 0 ? (R.i ? R.to - 6 : LENGTH - 14) - b.s : b.s - (R.i ? R.from + 6 : 10); vmax = Math.min(vmax, end < 0 ? 0 : Math.sqrt(end * 7)); const e = vmax - b.v; i.throttle = clamp(0.24 + e * 0.22) * (e > -0.3 ? 1 : 0); if (e < -0.8) { i.front = clamp(-e * 0.14, 0, 0.8); i.rear = clamp(-e * 0.12, 0, 0.6); } if (end < 1) { i.throttle = 0; i.front = i.rear = 0.25; }
    return i;
  };
}
