// What friends' bikes send each other, and how the other screen fills the gaps. Both ends run the same prediction: a bike only
// sends when its friends' picture of it would be wrong, and small corrections are eased in, so motion stays smooth on few messages.
import { ground } from './world.js?v=car5';
import { clamp, damp, wrapPi, smooth } from './math.js?v=car5';
import { CRASH_TIME, rpm } from './physics.js?v=car5';
import { soft } from './needs.js?v=car5';
import { pace } from './gait.js?v=car5';
import { benchAt } from './bench.js?v=car5';

const SURF = ['tar', 'earth', 'grass', 'mud', 'bush', 'sand'], F = ['x', 'z', 'y', 'h', 'm', 'v', 'lean', 'steer', 'pitch', 'vy', 'kappa', 'acc', 'trick', 'cF', 'cR', 'rpm', 'load', 'thr', 'spinR', 'crash', 'crashV', 'crashF', 'crashL', 'crashSpin', 'stopped', 's', 'revIn'], DP = [2, 2, 3, 3, 3, 2, 3, 3, 3, 2, 4, 1, 3, 3, 3, 0, 1, 2, 1, 2, 1, 2, 2, 2, 2, 1, 2];
export const EVENTS = ['pop', 'horn', 'crash', 'land', 'shift', 'crank', 'recover'];
const g0 = {}, g1 = {};
/** Height and pitch of a bike resting on the ground here: y and pitch travel as the difference from this, so hills cost nothing. */
export function rest(S, x, z, h, s, o) { const sh = Math.sin(h), ch = Math.cos(h); ground(x + sh * S.lf, z + ch * S.lf, g0, s); ground(x - sh * S.lr, z - ch * S.lr, g1, s); o.pitch = Math.atan2(g0.y - g1.y, S.lf + S.lr); o.y = g1.y + Math.sin(o.pitch) * S.lr; o.s = g1.s; o.lat = g1.lat; o.d = g1.d; return o; }
const R = {};
/** Read a bike into a flat snapshot, stamped with this device's own clock in ms. */
export function take(b, t, away = false) {
  rest(b.spec, b.x, b.z, b.h, b.s, R); const o = { t, air: b.air, key: b.key, running: b.running || b.crank > 0, brakeOn: b.brakeOn, light: b.light, ind: b.ind, crashSide: b.crashSide, surf: b.surf, gear: b.gear, soft: soft(b), parcel: Boolean(b.parcel), away };
  for (const k of F) o[k] = k === 'rpm' ? rpm(b) : b[k]; if (!b.air) { o.y = b.y - R.y; o.vy = 0; } o.pitch = b.pitch - R.pitch; if (away) o.v = o.acc = o.kappa = o.thr = 0; return o;
}
export const pack = o => [Math.round(o.t), (o.air ? 1 : 0) | (o.key ? 2 : 0) | (o.running ? 4 : 0) | (o.brakeOn ? 8 : 0) | o.light << 4 | (o.ind + 1) << 6 | (o.crashSide > 0 ? 256 : 0) | (o.away ? 512 : 0) | Math.max(0, SURF.indexOf(o.surf)) << 10 | o.gear << 13 | o.soft << 16 | (o.parcel ? 262144 : 0), ...F.map((k, i) => +o[k].toFixed(DP[i]))];
/** Back from the wire; null if it is not a sound snapshot. */
export function unpack(a) {
  if (!Array.isArray(a) || a.length !== F.length + 2 || !a.every(Number.isFinite) || Math.abs(a[2]) > 1e4 || Math.abs(a[3]) > 1e4 || Math.abs(a[7]) > 120) return null; const f = a[1], o = { t: a[0], air: !!(f & 1), key: !!(f & 2), running: !!(f & 4), brakeOn: !!(f & 8), light: f >> 4 & 3, ind: clamp((f >> 6 & 3) - 1, -1, 1), crashSide: f & 256 ? 1 : -1, away: !!(f & 512), surf: SURF[f >> 10 & 7] || 'tar', gear: f >> 13 & 7, soft: f >> 16 & 3, parcel: !!(f & 262144) };
  F.forEach((k, i) => { o[k] = a[i + 2]; }); return o;
}
/** Where that bike is dt seconds later, if nothing changes. Everything fades to a stop when no news comes for a second. */
export function predict(a, dt, o = {}) {
  Object.assign(o, a); dt = Math.max(0, dt); const T = Math.min(dt, 1.6), n = Math.max(1, Math.ceil(T / 0.05)), d = T / n; let v = a.v, m = a.m, h = a.h;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) * d, fade = 1 - smooth(0.8, 1.6, t);
    if (a.crash) { v = Math.max(0, v - 5.3 * d); o.crashSpin = damp(o.crashSpin, 0, 1.6, d); h += o.crashSpin * d * smooth(0, 4, v); o.lean = damp(o.lean, a.crashSide * 1.22, 7, d); }
    else { v += a.acc * d * (1 - smooth(0.25, 0.7, t)); if (a.v * v < 0) v = 0; /* brakes stop a bike, they do not reverse it */ const turn = a.kappa * v * d * (1 - smooth(0.35, 0.9, t)); m -= turn; h -= turn; }
    o.x += Math.sin(m) * v * d * fade; o.z += Math.cos(m) * v * d * fade; if (a.air) { o.y += o.vy * d - 4.905 * d * d; o.vy -= 9.81 * d; } }
  o.v = v * (1 - smooth(0.8, 1.6, T)); o.m = m; o.h = h; if (a.crash) o.crash = Math.min(CRASH_TIME - 0.02, a.crash + dt); if (T > 0.8 && !a.crash) o.lean = a.lean * (1 - smooth(0.8, 1.6, T)); return o;
}

/** Sender. step(bike, now ms, rtt) gives the next message or null. ev = things friends should see or hear at once. */
export function makeSender() {
  let last = null, at = -1e9, ev = [], foot = null; const P = {};
  const wrong = (b, t) => { const c = take(b, t), p = predict(last, (t - last.t) / 1000, P); if (c.air !== last.air || c.key !== last.key || c.running !== last.running || c.brakeOn !== last.brakeOn || c.light !== last.light || c.ind !== last.ind || c.gear !== last.gear || c.soft !== last.soft || c.parcel !== last.parcel || c.away !== last.away || !c.crash !== !last.crash) return true;
    return Math.hypot(c.x - p.x, c.z - p.z) > 0.1 + Math.abs(c.v) * 0.004 || Math.abs(wrapPi(c.h - p.h)) > 0.035 || Math.abs(c.lean - p.lean) > 0.07 || Math.abs(c.steer - p.steer) > 0.12 || Math.abs(c.v - p.v) > 0.6 || Math.abs(c.trick - p.trick) > 0.05 || Math.abs(c.pitch - p.pitch) > 0.09 || (c.air && Math.abs(c.y - p.y) > 0.12) || Math.abs(c.stopped - p.stopped) > 0.3 || Math.abs(c.rpm - p.rpm) > 1300 || Math.abs(c.thr - p.thr) > 0.45; };
  return {
    sent: 0, event(e, t) { const i = EVENTS.indexOf(e.type); if (i >= 0 && ev.length < 12) ev.push([i, Math.round(t), +(e.a ?? e.fall ?? 1).toFixed(2), +(e.n ?? 0).toFixed(2)]); }, reset() { last = null; at = -1e9; ev = []; },
    step(b, t, away = false, force = false, F = null) {
      const gap = t - at; if (!force && gap < 95) return null; const f = packFoot(F, b), moved = footWrong(foot, f, (t - at) / 1000), urgent = ev.some(e => EVENTS[e[0]] !== 'pop' || t - e[1] > 60); if (!force && last && !urgent && gap < (Math.abs(b.v) > 0.3 ? 700 : 1500) && !moved && !wrong(b, t)) return null;
      last = take(b, t, away); const m = { s: pack(last) }; foot = f; if (f) { m.f = f; if (F.on) m.o = F.on; } last = unpack(m.s); if (ev.length) { m.e = ev; ev = []; } at = t; this.sent++; return m; // predict from the rounded numbers, exactly as friends will
    } };
}

const EASE = ['x', 'z', 'y', 'v', 'lean', 'steer', 'pitch', 'kappa', 'trick', 'cF', 'cR', 'rpm', 'load', 'thr', 'acc', 'stopped', 'revIn', 'spinR'];
/** Receiver: one friend's bike as smooth motion. lead = ms the news spent travelling. */
export function makeGhost(spec) {
  let snap = null, base = null, got = 0; const err = {}, T = {}, out = { crash: 0, wheelF: 0, wheelR: 0, v: 0, s: 0, lat: 0, d: 0 }, r = {}; for (const k of EASE) err[k] = 0; err.h = 0;
  const target = (now, lead) => { predict(snap, clamp((now - base - snap.t + lead) / 1000, 0, 30), T); rest(spec, T.x, T.z, T.h, T.s, r); T.pitch += r.pitch; T.y = T.air ? Math.max(T.y, r.y) : r.y + T.y; T.s = r.s; T.lat = r.lat; T.d = r.d; return T; };
  return {
    out, get known() { return !!snap; }, get away() { return Boolean(snap?.away); }, quiet: now => (snap ? now - got : 1e9), get snap() { return snap; }, /** Sender's clock to ours. */ local: t => t + (base ?? 0),
    take(a, now, lead = 60) {
      const s = unpack(a); if (!s) return false; if (snap && s.t <= snap.t && s.t > snap.t - 5000) return false; // late or doubled
      let had = null; if (snap) { target(now, lead); had = { crash: T.crash }; for (const k of EASE) had[k] = T[k] + err[k]; had.h = T.h + err.h; } // where the old news puts the bike at this very moment
      const o = now - s.t; if (base === null || Math.abs(o - base) > 4000) { base = o; had = null; } else base = Math.min(o, base + (now - got) * 0.004); got = now;
      snap = s; target(now, lead); const far = had ? Math.hypot(had.x - T.x, had.z - T.z) : 99;
      if (far > 5 + Math.abs(T.v) * 0.3 || (had.crash > 0 && !s.crash)) { for (const k in err) err[k] = 0; } else { for (const k of EASE) err[k] = had[k] - T[k]; err.h = wrapPi(had.h - T.h); } return true;
    },
    step(now, dt, lead = 60) {
      if (!snap) return out; target(now, lead); const slow = Math.exp(-dt * 5), quick = Math.exp(-dt * 13); for (const k of EASE) { err[k] *= k === 'x' || k === 'z' || k === 'y' ? slow : quick; } err.h *= slow; const wF = out.wheelF + (T.v / spec.rF) * dt, wR = out.wheelR + ((T.v + T.spinR) / spec.rR) * dt;
      Object.assign(out, T); for (const k of EASE) out[k] = T[k] + err[k]; out.h = wrapPi(T.h + err.h); out.wheelF = wF; out.wheelR = wR; return out;
    } };
}

// ---- a rider off their bike. Sent beside the bike's snapshot only while there is something to tell: d.f = [1 on foot | 2 on a back seat, x, z, h, v, missing wheel 0 F1 R2 | 4 mended, what the hands do], d.o = whose back seat
export const packFoot = (F, b) => (F?.away ? [F.mode === 'pillion' ? 2 : 1, +F.x.toFixed(2), +F.z.toFixed(2), +F.h.toFixed(2), F.mode === 'pillion' ? 0 : +F.v.toFixed(2), (b.off === 'F' ? 1 : b.off ? 2 : 0) | (F.ok ? 4 : 0), F.act] : null);
const footWrong = (a, b, dt) => { if (!a !== !b) return true; if (!a) return false; if (a[0] !== b[0] || a[5] !== b[5] || a[6] !== b[6]) return true; if (a[0] === 2) return false; const t = Math.min(dt, 1); return Math.hypot(a[1] + Math.sin(a[3]) * a[4] * t - b[1], a[2] + Math.cos(a[3]) * a[4] * t - b[2]) > 0.25 || Math.abs(wrapPi(a[3] - b[3])) > 0.2 || Math.abs(a[4] - b[4]) > 0.6 || (!b[4] && Boolean(a[4])); };
/** Receiver: a friend on foot or on somebody's back seat, eased between messages. */
export function makeWalker() {
  const T = { x: 0, z: 0, h: 0, v: 0 }, W = { mode: 'ride', x: 0, y: 0, z: 0, h: 0, v: 0, a: 0, off: '', ok: false, act: 0, on: null, look: 0,
    take(f, on, now) {
      if (!Array.isArray(f) || f.length !== 7 || !f.every(Number.isFinite) || Math.abs(f[1]) > 1e4 || Math.abs(f[2]) > 1e4 || Math.abs(f[4]) > 8 || (f[0] === 2 && typeof on !== 'string')) { W.mode = 'ride'; W.off = ''; W.ok = false; W.on = null; return; } const was = W.mode; W.mode = f[0] === 2 ? 'pillion' : 'walk'; W.on = f[0] === 2 ? on : null; W.off = ['', 'F', 'R'][f[5] & 3] || ''; W.ok = Boolean(f[5] & 4); W.act = clamp(f[6] | 0, 0, 9);
      T.x = f[1]; T.z = f[2]; T.h = f[3]; T.v = f[4]; T.t = now; if (was !== 'walk' || Math.hypot(T.x - W.x, T.z - W.z) > 6) { W.x = T.x; W.z = T.z; W.h = T.h; W.v = T.v; }
    },
    step(now, dt) { if (W.mode !== 'walk') return; const t = clamp((now - T.t) / 1000 + 0.06, 0, 1), x = T.x + Math.sin(T.h) * T.v * t, z = T.z + Math.cos(T.h) * T.v * t; W.x = damp(W.x, x, 9, dt); W.z = damp(W.z, z, 9, dt); W.h = wrapPi(W.h + wrapPi(T.h - W.h) * (1 - Math.exp(-9 * dt))); W.v = damp(W.v, now - T.t > 2500 ? 0 : T.v, 8, dt); W.a += W.v * dt * pace(W.v).per; ground(W.x, W.z, g0); W.y = g0.y; if (W.act === 6 || W.act === 9) { const q = benchAt(W.x, W.z, 1); if (q) W.y = q.y; } W.s = g0.s; W.lat = g0.lat; },
  }; return W;
}
