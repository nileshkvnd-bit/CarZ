import test from 'node:test'; import assert from 'node:assert/strict';
import * as TR from '../js/terrain.js'; import { buildSolids, ground, hit } from '../js/world.js'; TR.build(); buildSolids();
import { makeRide, idle } from '../js/sim.js'; import { makeBot } from '../js/bot.js'; import { DT, stand, standAt } from '../js/physics.js';
import { ROADS, JOINTS, at, place, project, roadOf, mood, T_VILLAGE, JOIN_S } from '../js/route.js'; import { reliefAt } from '../js/course.js'; import { PLACES } from '../js/sites.js'; import { HELP, flat } from '../js/needs.js';

const quiet = r => { r.traffic.cows.length = r.traffic.tuks.length = r.traffic.dogs.length = 0; return r; };
function rig(o = {}) { const r = quiet(makeRide(o)), b = r.bike; b.key = b.running = true; b.we = 150; r.log = []; r.go = (sec, inp = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) r.tick({ ...idle(), ...(typeof inp === 'function' ? inp(i / 60, b) : inp) }, r.log); return r; }; r.has = (t, k) => r.log.some(e => e.type === t && (!k || e.kind === k || e.why === k)); return r; }
const roll = (r, v) => { const b = r.bike; b.v = v; b.gear = v > 12 ? 3 : v > 7 ? 2 : 1; b.locked = true; b.we = v / b.spec.rR * b.spec.gears[b.gear - 1]; return r; };

test('roads: bends and grades are rideable, and every place on a road is found again', () => {
  const p = {}; for (const r of ROADS) for (let s = r.from; s < r.to; s += 2.7) { at(s, p); assert.ok(Math.abs(p.k) < 1 / 30, `bend at ${s}`); assert.ok(Math.abs(p.grade) < 0.115, `grade at ${s}`); if (JOINTS.some(j => Math.abs(j.s - s) < 10)) continue; const q = place(s, 2, {}), o = project(q.x, q.z); assert.ok(Math.abs(o.s - s) < 1.3 && Math.abs(o.lat - 2) < 0.1, `lost at ${s}`); assert.equal(roadOf(s), r); }
});
test('junctions: the surface runs on without a step, whichever road the wheel is counted on', () => {
  const g = {}; let worst = 0; for (const [x, z] of [[at(JOIN_S).x, at(JOIN_S).z], ...JOINTS.map(j => [at(j.on).x, at(j.on).z])]) for (let a = 0; a < 6.28; a += 0.13) { let y = null; for (let d = 0; d < 13; d += 0.15) { const X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; ground(X, Z, g); g.y -= g.d < 2.6 ? reliefAt(g.s, g.lat) : 0; if (y !== null && g.d < 2.4) worst = Math.max(worst, Math.abs(g.y - y)); y = g.d < 2.4 ? g.y : null; } }
  console.log('  biggest step in 15 cm:', (worst * 100).toFixed(1), 'cm'); assert.ok(worst < 0.09);
  const r = rig({ help: 0.6 }), b = r.bike; stand(b, 20, 1.3, -1); roll(r, 14); let up = 0; r.go(6, () => { up = Math.max(up, Math.abs(b.vy)); return { throttle: 0.3 }; }); assert.ok(b.s > 3000 && b.s < 3100, 'rode on to the loop road, s ' + b.s); assert.ok(up < 1.2, 'bump ' + up); assert.ok(!r.has('crash'));
  let m = mood(JOIN_S); assert.ok(Math.abs(mood(3000) - m) < 1); assert.ok(Math.abs(mood(ROADS[1].end) - T_VILLAGE) < 1);
});
for (const [name, r, way] of [['loop', 1, 1], ['loop back', 1, -1], ['lighthouse', 2, 1], ['lighthouse back', 2, -1]]) test('the ' + name + ' road can be ridden end to end', () => {
  const R = ROADS[r], q = makeRide(), b = q.bike, bot = makeBot(), log = []; q.env.nails = false; stand(b, way > 0 ? R.from + 8 : R.to - 8, -1.3 * way, way); let t = 0; while (t < 520 && !(way > 0 ? b.s > R.to - 14 : b.s < R.from + 14)) { q.tick(bot(q), log); t += DT; } const c = log.filter(e => e.type === 'crash').map(e => e.kind + '@' + b.s.toFixed(0)); console.log(`  ${name}: ${t.toFixed(0)} s, falls ${c.length} ${c.join()}  petrol used ${(b.spec.tank - b.fuel).toFixed(2)} l in ${(b.odo / 1000).toFixed(2)} km`); assert.ok(t < 520, 'stopped at ' + b.s); assert.ok(c.length <= 1);
});
test('places: bikes can stand at every one, none is inside a wall, and each is on dry, fairly level ground', () => {
  for (const p of PLACES) { assert.ok(!hit(p.x, p.z, 0.9), p.name + ' is blocked'); const g = ground(p.x, p.z, {}), a = ground(p.x + 1.5, p.z, {}).y, b = ground(p.x, p.z + 1.5, {}).y; assert.ok(!g.water); assert.ok(Math.abs(a - g.y) < 0.7 && Math.abs(b - g.y) < 0.7, p.name + ' slopes'); const q = place(p.s, p.l, {}); assert.ok(Math.abs(TR.height(q.x, q.z) - at(p.s).y) < 2.6, `${p.name} stands ${(TR.height(q.x, q.z) - at(p.s).y).toFixed(1)} m off the road`); }
  for (const s of [3300, 4400, 3100]) for (let l = -2.4; l <= 2.4; l += 0.4) { const q = place(s, l, {}); assert.ok(!hit(q.x, q.z, 0.3)); }
});
test('petrol: riding burns it, the reserve warns, an empty tank stops the engine, and a car cannot be pushed', () => {
  const r = rig(), b = r.bike; stand(b, 3060, -1.3); b.fuel = b.spec.reserve + 0.01; r.go(6, { throttle: 0.6, steer: 0 }); assert.ok(r.has('reserve')); b.fuel = 0.002; stand(b, 700, -1); b.running = true; r.go(6, { throttle: 0.5 }); assert.ok(r.has('engineOff', 'fuel') && !b.running && b.fuel === 0);
  r.go(4, { front: 0.5 }); r.go(0.1, { start: true }).go(0.1); assert.ok(r.log.some(e => e.why === 'fuel' && e.type === 'refuse')); const x = b.x, z = b.z; r.go(20, { throttle: 1 }); const d = Math.hypot(b.x - x, b.z - z); console.log('  pushed', d.toFixed(1), 'm in 20 s'); assert.ok(d < 0.1, 'car does not move engine off'); assert.ok(!r.has('crash'));
  stand(b, 3650, -1.3, -1); const x2 = b.x, z2 = b.z; r.go(20, { throttle: 1 }); assert.ok(Math.hypot(b.x - x2, b.z - z2) < 0.1, 'no uphill creep either'); r.go(3, { front: 1 });
  assert.equal(r.needs.offer(b).kind, 'help'); r.go(0.1, { use: true }).go(13); assert.ok(Math.abs(b.fuel - HELP) < 0.01); r.go(0.1, { start: true }).go(1.5); assert.ok(b.running, 'starts again');
});
test('petrol station: fills the tank, stops when asked, and only when standing there', () => {
  const r = rig(), b = r.bike, p = PLACES.find(q => q.id === 'f-town'); b.fuel = 2; stand(b, 3300, -1); r.go(1); assert.equal(r.needs.offer(b), null); standAt(b, p.x, p.z, at(p.s).h); assert.equal(r.needs.offer(b).kind, 'fuel'); r.go(0.1, { use: true }).go(2); assert.ok(b.fuel > 8 && b.fuel < 12 && !b.running); r.go(0.1, { use: true }).go(1); const f = b.fuel; r.go(1); assert.equal(b.fuel, f); r.go(0.1, { use: true }).go(14); assert.equal(b.fuel, b.spec.tank); assert.equal(r.needs.offer(b), null);
});
test('punctures: they come from rough ground, slow the bike without throwing it, and are mended at a tyre shop', () => {
  let n = 0; for (let k = 0; k < 40; k++) { const r = rig({ dice: 77 + k * 991 }), b = r.bike; r.needs.safe = 0; b.surf = 'earth'; b.v = 12; for (let i = 0; i < 60 * 83 && !b.leakF && !b.leakR; i++) { b.events.length = 0; r.needs.step(b, idle(), r.env); } if (b.leakF || b.leakR) n++; } console.log(`  1 km of track: ${n} of 40 riders got one`); assert.ok(n >= 2 && n <= 12);
  const ride = air => { const r = rig(), b = r.bike; r.env.nails = false; stand(b, 688, -1); b.airR = air; r.go(4, { throttle: 0.5 }); return { v: b.v, crash: r.has('crash') }; }, a = ride(1), c = ride(0); console.log(`  half throttle: ${(a.v * 3.6).toFixed(0)} km/h, on a flat ${(c.v * 3.6).toFixed(0)} km/h`); assert.ok(c.v < a.v * 0.9 && c.v > 6 && !c.crash);
  const r = rig(), b = r.bike, p = PLACES.find(q => q.id === 't-beach'); r.needs.puncture(b, 'R'); r.go(40); assert.ok(flat(b)); standAt(b, p.x, p.z, at(p.s).h); r.go(0.1, { use: true }).go(5.3); assert.ok(b.airR === 1 && !b.leakR && r.log.some(e => e.type === 'jobEnd' && e.done));
});
test('dogs: they run after a passing bike, never reach the road ahead of it, and go home; the horn sends them off', () => {
  const run = horn => { const r = makeRide(), b = r.bike, log = []; r.traffic.cows.length = r.traffic.tuks.length = 0; b.key = b.running = true; stand(b, 610, -1.3); const d = r.traffic.dogs[1]; b.v = 9; b.gear = 2; b.locked = true; let near = 9, far = 0, t = 0, chased = 0; for (let i = 0; i < 60 * 40; i++) { r.tick({ ...idle(), throttle: b.v < 9 ? 0.4 : 0, horn: horn && d.mode === 2 && d.t > 1 }, log); if (d.mode === 2) { chased += DT; near = Math.min(near, Math.hypot(d.s - b.s, d.lat - b.lat)); far = Math.max(far, Math.abs(d.s - d.home)); } } return { chased, near, far, home: Math.abs(d.s - d.home), said: log.some(e => e.type === 'dog'), v: d.v }; }, a = run(false), c = run(true); console.log(`  chased ${a.chased.toFixed(1)} s, ${a.far.toFixed(0)} m, came within ${a.near.toFixed(1)} m; with the horn ${c.chased.toFixed(1)} s`); assert.ok(a.said && a.chased > 2 && a.near > 0.9 && a.far > 15); assert.ok(a.home < 1, 'home again ' + a.home); assert.ok(c.chased < a.chased - 0.5);
});
test('traffic keeps to its own roads and the bus stays off the jungle track', () => {
  const r = makeRide({ s: 3400 }), b = r.bike; for (let i = 0; i < 60 * 90; i++) { r.tick({ ...idle(), front: 1 }); for (const t of r.traffic.tuks) assert.ok(t.zone ? t.s > 2990 && t.s < 4700 : t.s > 0 && t.s < 1720, `vehicle ${t.id} at ${t.s}`); } assert.equal(b.crash, 0);
});
test('the sea stops a bike, and it is stood up again on land', () => {
  const r = rig(), b = r.bike, p = place(4420, -30, {}); standAt(b, p.x, p.z, Math.PI / 2); r.log.length = 0; for (let i = 0; i < 900 && !r.has('crash', 'water'); i++) r.go(1 / 60, { throttle: 0.6 }); assert.ok(r.has('crash', 'water')); r.go(4); assert.ok(!ground(b.x, b.z, {}).water, 'dry'); assert.equal(b.surf === undefined, false);
});

import { makeGifts } from '../js/gifts.js'; import { roadDistance, nearest } from '../js/map.js'; import { CARS } from '../js/car-specs.js'; import { rng } from '../js/math.js';
/** Two riders side by side on a network that loses and doubles messages. */
function pair(lose, twice, seed = 5) {
  let t = 1000; const r = rng(seed), q = [], log = [], S = CARS.sultan, B = { a: { fuel: 0, v: 0, crash: 0, spec: S }, b: { fuel: 5, v: 0, crash: 0, spec: S } }, G = {}, P = { d: 3 };
  for (const id of ['a', 'b']) { const o = id === 'a' ? 'b' : 'a'; G[id] = makeGifts({ me: id, bike: () => B[id], friends: () => [{ id: o, d: P.d, v: B[o].v }], now: () => t, say: (type, d) => log.push(id + ':' + type), send: d => { for (let n = r() < twice ? 2 : 1; n--;) if (r() >= lose) q.push([t + 80, o, JSON.parse(JSON.stringify(d))]); } }); }
  return { B, G, P, log, run(sec) { for (const e = t + sec * 1000; t < e; t += 250) { G.a.tick(); G.b.tick(); for (const m of q.splice(0)) G[m[1]].hear(m[2]); } } };
}
test('petrol from a friend: offered when close and still, poured once, and no litre is lost or doubled on a bad network', () => {
  const p = pair(0, 0); p.run(2); assert.equal(p.G.a.offer(), null, 'the empty bike has nothing to give'); assert.equal(p.G.b.offer().id, 'a'); p.P.d = 20; assert.equal(p.G.b.offer(), null, 'too far'); p.P.d = 3; p.B.b.v = 5; assert.equal(p.G.b.offer(), null, 'still riding'); p.B.b.v = 0; p.G.b.give('a'); p.run(1); assert.equal(p.B.a.fuel, 1); assert.equal(p.B.b.fuel, 4); assert.deepEqual(p.log, ['a:got', 'b:given']);
  let lost = 0; for (let k = 0; k < 60; k++) { const w = pair(0.35, 0.3, k * 77 + 1); w.run(6); if (!w.G.b.offer()) continue; w.G.b.give('a'); w.run(12); assert.ok(w.B.a.fuel === 1 || w.B.a.fuel === 0); assert.ok(w.B.b.fuel >= 4); if (w.B.a.fuel + w.B.b.fuel !== 5) lost++; } console.log('  uneven trades with a third of messages lost:', lost, 'of 60'); assert.ok(lost <= 2);
});
test('map: distances follow the roads, the shorter way round', () => {
  assert.equal(roadDistance(100, 300), 200); assert.ok(Math.abs(roadDistance(10, 3010) - 60) < 1, 'across the start line'); assert.ok(Math.abs(roadDistance(600, 5570) - 30) < 1, 'over the village junction'); assert.ok(Math.abs(roadDistance(7100, 4300) - 125) < 1); assert.ok(roadDistance(7200, 1700) < 2700); assert.equal(nearest(3300, 'fuel').p.id, 'f-town'); assert.equal(nearest(5400, 'tyre').p.id, 't-village');
});
