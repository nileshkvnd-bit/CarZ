// Off the bike: walking, taking a flat wheel out, carrying it, and riding on the back seat of a friend's bike to a tyre shop and home again.
// Pure simulation, so the tests run it too. Nobody is ever stuck: the wheel is always in the rider's hands, a tuk-tuk gives a lift both ways, and R goes back to the bike.
import { ground, hit, touch, EDGE } from './world.js?v=car1';
import { clamp, damp, wrapPi } from './math.js?v=car1';
import { DT, rpm } from './physics.js?v=car1';
import { soft } from './needs.js?v=car1';
import { PRICE } from './purse.js?v=car1';
import { PLACES } from './sites.js?v=car1';
import { roadDistance } from './roads.js?v=car1';
import { pace } from './gait.js?v=car1';
import { benchAt } from './bench.js?v=car1';

export const WALK = 3.6, LADEN = 2.8, SEAT = 2, NEAR = 1.9, FAR = 60; // m/s on foot and with a wheel; metres to a friend's seat, to the own bike, and from where a tuk-tuk is worth it
const TIME = { take: 5, fit: 5, mend: 4, lift: 8, eat: 3, room: 1.4 }, g = {}, g2 = {}, n = { x: 0, z: 0 }, box = { w: 0.3, l: 0.95 };
/** The wheel that has to come out: 'F', 'R' or ''. */
export const bad = b => { const f = soft(b); return f === 1 ? 'F' : f ? 'R' : ''; };
const shop = F => PLACES.some(p => p.kind === 'tyre' && Math.hypot(p.x - F.x, p.z - F.z) < 13); // anywhere on the forecourt
const still = v => Math.abs(v) < 0.6;
/** Distance from a point to the middle line of a car. */
const gap = (b, x, z) => { const dx = x - b.x, dz = z - b.z, sh = Math.sin(b.h), ch = Math.cos(b.h), a = clamp(dx * sh + dz * ch, -0.8, 0.8); return Math.hypot(dx - sh * a, dz - ch * a); };
export function makeFoot() {
  const F = {
    mode: 'ride', x: 0, y: 0, z: 0, h: 0, v: 0, a: 0, s: 0, lat: 0, d: 0, surf: 'tar', crash: 0, air: false, running: false, look: 0,
    /** true once the wheel in our hands has been mended */ ok: false, /** the friend whose back seat we are on */ on: null, job: null, blink: 0, /** 0 standing, 1 sitting on the ground, 2 on a bench */ sit: 0, /** resting: 1 in a guest house, 2 where we sit */ bed: 0, /** seconds of waving left */ wave: 0, hi: false, low: false, use: false, leave: false, resc: false,
    /** set by the game: friends' bikes { id, x, z, h, v, s, lat, d, y, crash, riding, gone, free } */ friends: () => [], /** friends who are sitting: { x, z } */ others: () => [], /** set by the ride: meals and beds here, paying for one, and the wallet's rider */ service: () => null, serve: () => ({}), body: () => null,
    get away() { return F.mode !== 'ride'; }, find: id => F.friends().find(f => f.id === id && !f.gone),
    /** What the body is doing, for the screen: 0 nothing, 1 at the bike's wheel, 2 at the wheel on the ground, 3 waving down a driver, 4 waving, 5 sitting on the ground, 6 on a bench, 7 indoors, 8 and 9 asleep on the ground and on a bench. */
    get act() { const k = F.job?.kind; return k === 'take' || k === 'fit' ? 1 : k === 'mend' ? 2 : k === 'lift' ? 3 : F.mode !== 'walk' ? 0 : F.bed === 1 ? 7 : F.bed ? 7 + F.sit : F.sit ? 4 + F.sit : F.wave > 0 ? 4 : 0; },
    may: (b, police) => F.mode === 'ride' && !b.crash && !b.air && still(b.v) && police?.now?.mode !== 'stop',
    /** Where the errand leads: a tyre shop with a flat wheel, otherwise our own bike. */
    goal(b) { if (b.off && !F.ok) { let p = null, d = 1e9; for (const q of PLACES) if (q.kind === 'tyre') { const e = roadDistance(F.s, q.s); if (e < d) { d = e; p = q; } } return { kind: 'tyre', name: p.name, x: p.x, z: p.z, s: p.s, d: Math.max(d, 0) }; } const near = Math.hypot(b.x - F.x, b.z - F.z); return { kind: 'bike', name: '', x: b.x, z: b.z, s: b.s, d: near < 200 ? near : Math.max(near, roadDistance(F.s, b.s)) }; },
    /** What the action button would do here. */
    offer(b) {
      if (F.mode === 'pillion') { const h = F.find(F.on); return h && still(h.v) && !h.crash ? { kind: 'down' } : null; } if (F.mode !== 'walk') return null; if (F.bed) return { kind: 'wake' }; if (F.sit) return { kind: 'stand' }; const mine = gap(b, F.x, F.z) < NEAR, flat = b.off && !F.ok;
      if (flat && shop(F)) return { kind: 'mend' }; const seat = F.friends().filter(f => f.free && f.riding && !f.gone && !f.crash && still(f.v) && gap(f, F.x, F.z) < SEAT).sort((p, q) => gap(p, F.x, F.z) - gap(q, F.x, F.z))[0];
      if (seat && (flat || !mine)) return { kind: 'back', id: seat.id }; if (mine && !flat) return b.off ? { kind: 'fit', w: b.off } : bad(b) ? { kind: 'take', w: bad(b) } : { kind: 'on' };
      if (!b.off && benchAt(F.x, F.z, 1.7, F.others())) return { kind: 'sit' }; const inn = !b.off && F.service(); if (inn) return inn; const q = F.goal(b); return Math.hypot(q.x - F.x, q.z - F.z) > FAR && F.d < 14 ? { kind: 'lift', to: q.kind } : null;
    },
    /** What the second button would do: 'off', 'on', 'down', 'fit' (a flat wheel put back, which the first button never offers, so nobody undoes their work by pressing it twice) or ''. */
    door(b, police) { return F.mode === 'ride' ? (F.may(b, police) ? 'off' : '') : F.job || F.bed ? '' : F.sit ? (F.body() ? 'doze' : '') : F.mode === 'pillion' ? (F.offer(b) ? 'down' : '') : gap(b, F.x, F.z) < NEAR ? (!b.off ? 'on' : F.ok ? '' : 'fit') : ''; },
    put(x, z, h) { F.x = x; F.z = z; F.h = wrapPi(h); F.v = 0; F.sit = F.bed = 0; feel(); },
    /** Sit down on the ground, or on a bench if one is close. */
    rest(b) { const q = !b.off && benchAt(F.x, F.z, 1.7, F.others()); F.v = 0; F.wave = 0; if (q) { F.x = q.x; F.z = q.z; F.h = wrapPi(q.h); feel(); F.y = q.y; F.sit = 2; } else F.sit = 1; F.look = 0; say(b, 'sat'); },
    /** Lie down: 1 in a room, 2 right here. Time only moves on when everybody rests. */
    lie(b, bed) { F.bed = bed; F.v = F.wave = F.look = 0; F.job = null; if (bed === 1) F.sit = 0; else if (!F.sit) F.sit = 1; say(b, 'bed', { bed }); },
    up(b, why = 'up') { if (!F.bed) return; F.bed = 0; say(b, why); },
    rise(b) { const on = F.sit === 2; F.sit = 0; F.h = wrapPi(F.h + F.look); F.look = 0; if (on) { F.x += Math.sin(F.h) * 0.5; F.z += Math.cos(F.h) * 0.5; feel(); } say(b, 'stood'); },
    /** Stand beside a car, on its left if there is room. */
    beside(b, back = 0) { const sh = Math.sin(b.h), ch = Math.cos(b.h); let best = null; for (const [l, a] of [[0.8, back], [-0.8, back], [0.9, back - 0.9], [-0.9, back - 0.9], [0.9, back + 0.9], [0.1, -1.7], [1.6, 0], [-1.6, 0]]) { const x = b.x + ch * l + sh * a, z = b.z - sh * l + ch * a; ground(x, z, g); if (hit(x, z, 0.3) || g.water > 0.5 || Math.abs(g.y - b.y) > 0.9) continue; best = [x, z]; break; } best ||= [b.x + ch * 0.8, b.z - sh * 0.8]; F.put(best[0], best[1], b.h); },
    off(b) { if (b.running) { b.running = false; b.events.push({ type: 'engineOff', why: 'stop', rpm: rpm(b) }); } b.key = false; b.crank = 0; b.we = 0; b.gear = 0; b.ind = 0; b.brakeOn = false; for (const k of ['v', 'lean', 'leanV', 'steer', 'kappa', 'acc', 'spinF', 'spinR', 'push', 'load', 'slip', 'trick', 'trickV', 'revIn', 'thr']) b[k] = 0; b.stopped = 1; F.beside(b); F.mode = 'walk'; F.job = null; F.on = null; say(b, 'off'); },
    ride(b) { F.mode = 'ride'; F.sit = F.wave = F.bed = 0; F.job = null; F.v = 0; b.key = true; b.kill = false; b.stopped = 1; say(b, 'on'); },
    down(b, why = 'down') { const h = F.find(F.on) || (F.last && { ...F.last }); F.mode = 'walk'; F.on = null; if (h) F.beside(h, -0.45); say(b, why); },
    /** Back to our own car from anywhere. */
    home(b) { F.mode = 'walk'; F.on = null; F.job = null; F.beside(b); F.blink = 1; },
    /** Once per step while off the bike. */
    step(b, inp, purse) {
      const press = inp.use && !F.use, door = inp.leave && !F.leave, back = inp.rescue && !F.resc; F.use = Boolean(inp.use); F.leave = Boolean(inp.leave); F.resc = Boolean(inp.rescue); F.blink = Math.max(0, F.blink - DT * 1.6);
      if (F.mode === 'pillion') { const h = F.find(F.on); if (!h) return void F.down(b, 'lost'); for (const k of ['x', 'y', 'z', 'h', 'v', 's', 'lat', 'd', 'crash']) F[k] = h[k] || 0; F.last = h; F.look = damp(F.look, -inp.steer * 1.5, 4, DT); if (!h.riding) return void F.down(b, 'down'); F.sit = F.wave = 0; if ((press || door) && F.offer(b)) F.down(b); return; }
      F.crash = 0; if (back) return void F.home(b); const hi = inp.left && !F.hi, low = inp.right && !F.low; F.hi = Boolean(inp.left); F.low = Boolean(inp.right); F.wave = Math.max(0, F.wave - DT); if (F.bed) { F.v = 0; if (press || door || low) F.up(b); return; } if (F.sit) { F.look = clamp(damp(F.look, F.look - inp.steer * 1.4, 3, DT), -1.3, 1.3); if (door && F.body()) return void F.lie(b, 2); if (press || door || low || inp.throttle > 0.35 || inp.front > 0.3 || inp.rear > 0.3) F.rise(b); return; } F.look = 0; const J = F.job, move = inp.throttle > 0.35 || inp.front > 0.3 || inp.rear > 0.3;
      if (J) { F.v = 0; if (press || move || (J.kind === 'mend' && !shop(F))) { F.job = null; say(b, 'stopped', { kind: J.kind }); } else { J.t += DT; if (J.t >= J.need) { F.job = null; finish(b, J, purse); } } return; }
      if (hi && F.wave < 0.6) { F.wave = 2.6; say(b, 'wave'); } if (low && !F.v) return void F.rest(b); if (door) { const d = F.door(b); if (d === 'on') return void F.ride(b); if (d === 'fit') return void start(b, { kind: 'fit', w: b.off }); } if (press) { const o = F.offer(b); if (o) return void start(b, o); }
      const rear = Math.max(inp.front, inp.rear), want = inp.throttle > 0.05 ? inp.throttle * (b.off ? LADEN : WALK) * (F.body()?.worn ? 0.7 : 1) : rear > 0.1 ? -1.3 * rear : 0; F.h = wrapPi(F.h - inp.steer * 2.6 * DT); let v = damp(F.v, want, want ? 5 : 9, DT);
      if (Math.abs(v) < 0.02) { F.v = 0; push(b); return; } const sh = Math.sin(F.h), ch = Math.cos(F.h), w = Math.sign(v); ground(F.x + sh * w * 0.6, F.z + ch * w * 0.6, g2); const up = (g2.y - F.y) / 0.6; v = clamp(v, -WALK, WALK * clamp(1.05 - Math.max(0, up) * 0.55, 0.25, 1)); if (F.surf === 'bush' || F.surf === 'mud') v = clamp(v, -1, WALK * 0.62);
      if ((up > 1.7 && w > 0) || (g2.water > 0.8 && g2.water > g.water)) { F.v = 0; push(b); return; } F.v = v; const x = F.x, z = F.z; F.x = clamp(F.x + sh * v * DT, EDGE.x0, EDGE.x1); F.z = clamp(F.z + ch * v * DT, EDGE.z0, EDGE.z1); push(b); const went = (F.x - x) * sh + (F.z - z) * ch; F.a += went * pace(v).per;
      if (Math.abs(went) < Math.abs(v) * DT * 0.3) F.v *= 0.8; // walking into something
    },
    /** Keep clear of something solid: a box as in world.js. */
    clearOf(o, r = 0.27) { const e = touch(o, F.x, F.z, r, n); if (e) { F.x += n.x * e; F.z += n.z * e; } return e > 0; },
    save: b => [F.away ? 1 : 0, +F.x.toFixed(2), +F.z.toFixed(2), +F.h.toFixed(2), b.off === 'F' ? 1 : b.off ? 2 : 0, F.ok ? 1 : 0],
    load(b, a) { if (!Array.isArray(a) || a.length !== 6 || !a.every(Number.isFinite) || !a[0]) return; F.off(b); b.events.length = 0; b.off = ['', 'F', 'R'][a[4]] || ''; F.ok = Boolean(b.off && a[5]); ground(a[1], a[2], g); if (a[1] > EDGE.x0 && a[1] < EDGE.x1 && a[2] > EDGE.z0 && a[2] < EDGE.z1 && !hit(a[1], a[2], 0.25) && g.water < 0.6) F.put(a[1], a[2], a[3]); },
  };
  const say = (b, what, d) => b.events.push({ type: 'foot', what, ...d });
  function feel() { ground(F.x, F.z, g); F.y = g.y; F.s = g.s; F.lat = g.lat; F.d = g.d; F.surf = g.surf; }
  function push(b) { for (let i = 0; i < 3; i++) { const h = hit(F.x, F.z, 0.27); if (h) { F.x += h.n.x * h.e; F.z += h.n.z * h.e; } let t = false; for (const q of [b, ...F.friends()]) { if (Math.abs(q.x - F.x) > 2 || Math.abs(q.z - F.z) > 2) continue; box.x = q.x; box.z = q.z; box.h = q.h; t = F.clearOf(box, 0.24) || t; } if (!h && !t) break; } feel(); }
  /** Kneel beside one wheel of our bike, on the side we are already on. */
  function kneel(b, w) { const sh = Math.sin(b.h), ch = Math.cos(b.h), a = w === 'F' ? b.spec.lf : -b.spec.lr, side = (F.x - b.x) * ch - (F.z - b.z) * sh >= 0 ? 1 : -1; for (const l of [side, -side]) { const x = b.x + sh * a + ch * l * 0.66, z = b.z + ch * a - sh * l * 0.66; if (hit(x, z, 0.2)) continue; F.put(x, z, b.h - l * Math.PI / 2); return; } }
  function start(b, o) {
    if (o.kind === 'on') return F.ride(b); if (o.kind === 'sit') return F.rest(b); if (o.kind === 'back') { const h = F.find(o.id); if (!h) return; F.mode = 'pillion'; F.on = o.id; F.last = h; F.v = 0; return say(b, 'back', { id: o.id }); }
    if (o.kind === 'take' || o.kind === 'fit') kneel(b, o.w); F.v = 0; F.job = { ...o, t: 0, need: TIME[o.kind] }; b.events.push({ type: 'job', kind: o.kind });
  }
  function finish(b, J, purse) {
    if (J.kind === 'take' || J.kind === 'fit') F.h = b.h; // up from the knees, facing along the bike and not into it
    if (J.kind === 'take') { b.off = J.w; F.ok = false; b['air' + J.w] = 0; b['leak' + J.w] = 0; say(b, 'taken', { w: J.w }); } else if (J.kind === 'fit') { const w = b.off, ok = F.ok; b.off = ''; b['air' + w] = ok ? 1 : 0; b['leak' + w] = 0; F.ok = false; say(b, 'fitted', { w, ok, more: soft(b) > 0 }); }
    else if (J.kind === 'eat' || J.kind === 'room') { b.events.push({ type: 'jobEnd', kind: J.kind, done: true, ...F.serve(J) }); if (J.kind === 'room') F.lie(b, 1); }
    else if (J.kind === 'mend') { F.ok = true; say(b, 'mended', { cost: purse ? -purse.move(-PRICE.patch, 'Wheel mended') : 0 }); }
    else if (J.kind === 'lift') { const q = F.goal(b), p = PLACES.find(p => p.kind === 'tyre' && p.x === q.x && p.z === q.z), cost = purse ? purse.fine(PRICE.lift, 'Tuk-tuk ride') : 0; if (p) F.put(p.x, p.z, p.h || 0); else F.beside(b); push(b); F.blink = 1; say(b, 'lifted', { to: q.kind, cost }); }
  }
  return F;
}
