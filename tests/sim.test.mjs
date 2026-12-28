import test from 'node:test'; import assert from 'node:assert/strict';
import * as TR from '../js/terrain.js'; import { buildSolids, ground, hit } from '../js/world.js'; TR.build(); buildSolids();
import { makeRide, idle } from '../js/sim.js'; import { makeBot } from '../js/bot.js'; import { DT, G, rpm, stand, standAt, crash, CRASH_TIME } from '../js/physics.js';
import { at, place, LENGTH } from '../js/route.js'; import { MOUNDS, LOGS } from '../js/course.js'; import { torqueAt, CARS } from '../js/car-specs.js';

const EMPTY = 700; // straight, level village street
/** A ride with no traffic and, unless told otherwise, the engine already running. */
function rig(o = {}) { const r = makeRide(o); r.traffic.cows.length = r.traffic.tuks.length = 0; const b = r.bike; if (o.cold !== true) { b.key = b.running = true; b.we = 150; } r.log = []; r.go = (sec, inp) => { for (let i = 0; i < Math.round(sec * 60); i++) r.tick({ ...idle(), ...(typeof inp === 'function' ? inp(i / 60, b) : inp) }, r.log); return r; }; r.has = k => r.log.some(e => e.type === k); return r; }
const roll = (r, v) => { const b = r.bike; b.v = v; b.gear = v > 20 ? 4 : v > 12 ? 3 : v > 7 ? 2 : 1; b.locked = true; b.we = v / b.spec.rR * b.spec.gears[b.gear - 1]; b.sinceShift = 1; return r; };

test('starting: key, then starter; the kill switch and key both stop it', () => {
  const r = rig({ cold: true, gearbox: 'manual' }), b = r.bike; r.go(0.1, { start: true }); assert.ok(r.log.some(e => e.type === 'refuse' && e.why === 'key')); r.go(0.1, {}); r.go(0.1, { key: true }).go(0.1, {}); assert.ok(b.key && !b.running);
  r.go(0.1, { kill: true }).go(0.1, {}).go(0.1, { start: true }).go(0.1, {}); assert.ok(r.log.some(e => e.why === 'kill')); r.go(0.1, { kill: true }).go(0.1, {}).go(0.1, { start: true }).go(1.5, {}); assert.ok(b.running); assert.ok(Math.abs(rpm(b) - b.spec.idle) < 200, 'idle ' + rpm(b));
  r.go(0.1, { kill: true }); assert.ok(!b.running); r.go(0.1, {}).go(0.1, { kill: true }).go(0.1, {}).go(0.1, { start: true }).go(1.5, {}); assert.ok(b.running); r.go(0.1, { key: true }); assert.ok(!b.running && !b.key);
});
test('car does not move with engine off: no push, no reverse, no creep; moves after key+start', () => {
  const r = rig({ cold: true }), b = r.bike; stand(b, EMPTY, -1); const x = b.x, z = b.z;
  r.go(3, { throttle: 1 }); assert.equal(b.v, 0); assert.ok(Math.hypot(b.x - x, b.z - z) < 0.01, 'moved engine off');
  r.go(2, { rear: 1 }); assert.equal(b.v, 0); assert.ok(Math.hypot(b.x - x, b.z - z) < 0.01, 'reversed engine off');
  r.go(0.1, { key: true }).go(0.1, {}); r.go(2, { throttle: 1 }); assert.equal(b.v, 0, 'key on, engine not started');
  r.go(0.1, { start: true }).go(1.5, {}); assert.ok(b.running); r.go(2, { throttle: 1 }); assert.ok(b.v > 2, 'moves after start ' + b.v);
});
test('acceleration, top speed and engine braking are in the range of a sports sedan', () => {
  const r = rig({ help: 1 }), b = r.bike; stand(b, 385, 0); let t50, t80; for (let i = 0; i < 60 * 12 && !t80; i++) { r.go(DT, { throttle: 1 }); if (!t50 && b.v > 13.9) t50 = i / 60; if (b.v > 22.2) t80 = i / 60; }
  let top = 0; const S = CARS.sultan; for (let v = 5; v < 60; v += 0.2) { const f = Math.max(...S.gears.map(g => { const n = v / S.rR * g * 9.549; return n > S.limit ? 0 : torqueAt(S, n) * g * S.eff / S.rR; })); if (f > 0.56 * S.cda * v * v + 0.014 * (S.mass + 76) * G) top = v; }
  const c = roll(rig(), 20); stand(c.bike, EMPTY, -1); roll(c, 20); c.go(2, {}); console.log('  0-50', t50?.toFixed(2), 's  0-80', t80?.toFixed(2), 's  top', (top * 3.6).toFixed(0), 'km/h  72 km/h then throttle shut 2 s:', (c.bike.v * 3.6).toFixed(0)); assert.ok(t50 > 2 && t50 < 4.5); assert.ok(t80 > 4 && t80 < 9.5); assert.ok(top * 3.6 > 180 && top * 3.6 < 260); assert.ok(c.bike.v < 19.6 && c.bike.v > 14);
});
test('braking: distance grows with speed, both brakes beat one, wet and grass are longer, front dips', () => {
  const stop = (v, inp, o = {}) => { const r = rig({ help: 0.6 }), b = r.bike; stand(b, EMPTY - 30, o.lat ?? -0.6); roll(r, v); let dip = 0, n = 0; const x = b.x, z = b.z; while (b.v > 0.05 && n++ < 900) { r.env.wet = o.wet || 0; r.go(DT, inp); dip = Math.max(dip, b.cF); } assert.equal(b.crash, 0); return { d: Math.hypot(b.x - x, b.z - z), dip }; };
  const all = { front: 0.9, rear: 0.6 }, a = stop(10, all), b = stop(20, all), rear = stop(20, { rear: 1 }), front = stop(20, { front: 0.9 }), wet = stop(20, all, { wet: 1 }), gr = stop(14, all, { lat: 3.4 }), tar = stop(14, all);
  console.log('  36 km/h', a.d.toFixed(1), ' 72', b.d.toFixed(1), ' rear only', rear.d.toFixed(1), ' front only', front.d.toFixed(1), ' wet', wet.d.toFixed(1), ' grass from 50', gr.d.toFixed(1), 'tar', tar.d.toFixed(1), 'm; fork dip', b.dip.toFixed(3)); assert.ok(b.d > a.d * 3 && b.d < a.d * 5); assert.ok(b.d > 19 && b.d < 36); assert.ok(rear.d > b.d * 1.3); assert.ok(wet.d > b.d * 1.2); assert.ok(gr.d > tar.d * 1.12); assert.ok(b.dip > 0.02);
});
test('leaning: matches v²k/g, and the circle grows with speed', () => {
  const turn = v => { const r = rig({ help: 0 }), b = r.bike; stand(b, 470, 0); roll(r, v); let h, k; for (let i = 0; i < 34; i++) { b.v = v; h = b.m; r.go(DT, { steer: 1, throttle: 0.2 }); k = (h - b.m) / DT / v; } return { lean: b.lean, k, crash: b.crash }; }, a = turn(4), c = turn(9);
  console.log('  radius at 14 km/h', (1 / a.k).toFixed(1), ' at 32', (1 / c.k).toFixed(1), 'm, lean', (c.lean * 57.3).toFixed(0) + '°'); assert.ok(1 / c.k > 1.8 / a.k); assert.ok(Math.abs(Math.atan(81 * c.k / G) - c.lean) < 0.12); assert.ok(c.lean > 0.5 && c.lean < 0.95);
});
test('steering is the rider\'s: no self-steering, and full throttle in a bend neither slides nor runs wide', () => {
  for (const s of [60, 130, 1110]) { const r = rig(), b = r.bike; stand(b, s, -1.3); roll(r, 9); const m = b.m; r.go(2, { throttle: 0.3 }); assert.ok(Math.abs(b.m - m) < 0.01, 'turned by itself at ' + s); }
  const bend = (v, th) => { const r = rig(), b = r.bike; stand(b, 690, -1); roll(r, v); const m = b.m; let slide = 0; r.go(1.2, t => { slide = Math.max(slide, Math.abs(b.slip)); return { steer: Math.min(1, t / 0.22), throttle: th }; }); return { turn: m - b.m, slide }; };
  for (const v of [6, 10, 15]) { const a = bend(v, 0.3), c = bend(v, 1); assert.ok(c.turn > a.turn * (v < 8 ? 0.85 : 0.6), `runs wide at ${v}`); /* at speed help turns a held key into a steady move across, less the faster it goes */ assert.ok(c.slide < 0.18, `slides ${c.slide} at ${v}`); }
});
test('wheelie and stoppie inputs do nothing in a car', () => {
  for (const key of ['wheelie', 'stoppie']) { const r = rig(), b = r.bike; stand(b, 640, -1); roll(r, 12); r.go(2.5, { [key]: true, throttle: 0.6 }); assert.ok(Math.abs(b.trick) < 0.01, key); assert.ok(!r.has('crash') && !r.log.some(e => e.type === 'trick')); }
});
test('left standing in neutral, the rider revs the engine and it backfires; touching anything stops it', () => {
  for (const dice of [1, 2, 3, 4]) { const r = rig({ dice }), b = r.bike; stand(b, EMPTY, -1); b.key = b.running = true; const x = b.x, z = b.z; r.go(2.4, {}); assert.ok(rpm(b) < 2000, 'too early'); const n = []; r.go(30, () => { n.push(rpm(b)); return {}; }); const top = Math.max(...n), ups = n.filter((v, i) => i && n[i - 1] < 3000 && v >= 3000).length, pops = r.log.filter(e => e.type === 'pop').length; console.log(`  dice ${dice}: ${ups} revs in 30 s, top ${top.toFixed(0)}, pops ${pops}`);
    assert.ok(ups >= 3 && ups < 30); assert.ok(top > 5000 && top < b.spec.limit); assert.ok(pops >= 1); assert.ok(Math.hypot(b.x - x, b.z - z) < 0.02 && b.gear === 0); r.go(0.1, { throttle: 0.4 }); assert.ok(!r.revs.playing); r.go(1.4, { throttle: 0.4 }); assert.ok(b.gear >= 1 && b.v > 1, 'pulls away ' + b.v); }
  const q = rig(), c = q.bike; stand(c, EMPTY, -1); q.env.revs = false; let m = 0; q.go(20, () => { m = Math.max(m, rpm(c)); return {}; }); assert.ok(m < 2100);
});
test('letting go of a full turn: the bike goes straight at once, without sliding, with the throttle open or shut', () => {
  for (const v of [2, 4, 8, 13, 20]) for (const throttle of [0, 1]) { const r = rig(), b = r.bike; stand(b, EMPTY - 10, 0); roll(r, v); let st = 0; r.go(1.6, () => { st = Math.min(1, st + 0.05); return { steer: st, throttle }; }); const m = b.m; let slide = 0; r.go(0.5, () => { st = Math.max(0, st - 0.2); slide = Math.max(slide, Math.abs(b.slip)); return { steer: st, throttle }; }); const over = Math.abs(m - b.m) * 57.3, m2 = b.m, road = () => Math.abs(Math.atan2(Math.sin(b.m - at(b.s).h), Math.cos(b.m - at(b.s).h))), off = road(); r.go(0.6, { throttle }); if (b.crash || r.has('bump')) continue; // a house can stand in the way
    assert.ok(over < 9, `${v} m/s: ${over.toFixed(1)} degrees more`); assert.ok(Math.abs(b.m - m2) < 0.02 || (road() < off + 0.02 && Math.abs(b.m - m2) < 0.06), 'neither straight on nor in line with the road'); assert.ok(slide < 0.18, `slides ${slide} at ${v}`); }
});
test('off the road: the bike turns, climbs from a standstill and comes down steep banks on its wheels', () => {
  const put = (r, s, l, turn, v = 0) => { const p = place(s, l, {}), b = r.bike; standAt(b, p.x, p.z, p.h + turn); if (v) roll(r, v); return b; };
  const turned = (s, l, v) => { const r = rig(), b = put(r, s, l, 0, v), m = b.m; r.go(1.5, () => ({ steer: 0.5, throttle: b.v < v ? 0.5 : 0.1 })); return m - b.m; };
  for (const v of [4, 8, 12]) { const tar = turned(EMPTY, -1.5, v), grass = turned(480, -24, v); console.log(`  ${v} m/s: tar ${(tar * 57.3).toFixed(0)}° grass ${(grass * 57.3).toFixed(0)}°`); assert.ok(grass > tar * 0.62); }
  for (const [s, l, t] of [[1300, -10, 1.2], [60, 16, -0.6], [1200, 10, -1.2], [1100, 9, 0]]) { const r = rig(), b = put(r, s, l, t), x = b.x, z = b.z; let far = 0; if (s === 1300) r.go(5, { throttle: 1 }); r.go(14, i => { far = Math.max(far, Math.hypot(b.x - x, b.z - z)); return { steer: s === 1300 && i < 2.5 ? 1 : 0, throttle: b.v < 3 ? 1 : b.v < 6 ? 0.6 : 0, front: b.v > 8 ? 0.3 : 0, rear: b.v > 8 ? 0.3 : 0 }; }); console.log(`  from ${s},${l}: ${far.toFixed(0)} m, ${r.log.filter(e => e.type === 'crash').map(e => e.kind).join() || 'no fall'}`); assert.ok(far > 18); assert.ok(!r.has('crash')); }
});
test('manual gears: shifts, no over-rev downshift, clutch stall and grind', () => {
  const m = rig({ gearbox: 'manual' }), b = m.bike; stand(b, EMPTY, -1); m.go(0.05, { up: true }).go(0.4, {}); assert.equal(b.gear, 1); m.go(2.6, { throttle: 1 }).go(0.05, { up: true, throttle: 1 }).go(0.9, { throttle: 1 }); assert.equal(b.gear, 2); assert.ok(b.v > 9);
  roll(m, 27); m.go(0.05, { down: true }).go(0.3, {}).go(0.05, { down: true }).go(0.3, {}).go(0.05, { down: true }).go(0.3, {}); assert.ok(rpm(b) < b.spec.limit * 1.1, 'rpm ' + rpm(b)); assert.ok(m.log.some(e => e.why === 'fast'));
  const c = rig({ gearbox: 'clutch' }), d = c.bike; stand(d, EMPTY, -1); c.go(0.1, { up: true }); assert.ok(c.has('grind') && d.gear === 0); c.go(0.2, { clutch: 1 }).go(0.1, { clutch: 1, up: true }).go(0.3, { clutch: 1 }); assert.equal(d.gear, 1); assert.ok(d.running && d.v < 0.2); c.go(0.6, {}); assert.ok(!d.running, 'dropping the clutch at idle stalls it');
  c.go(0.1, { start: true }).go(0.1, {}); assert.ok(c.log.some(e => e.why === 'clutch')); c.go(0.1, { clutch: 1, start: true }).go(1.3, { clutch: 1 }); assert.ok(d.running); c.go(3.5, t => ({ clutch: Math.max(0, 1 - t / 1.8), throttle: 0.6 })); assert.ok(d.running && d.v > 2, 'a smooth release pulls away, v ' + d.v);
});
test('jump: the earth ramp throws the bike up and it lands on its springs', () => {
  const m = MOUNDS[0], res = [9, 14, 19].map(v => { const r = rig(), b = r.bike; stand(b, m.s - 14, m.lat); roll(r, v); let dip = 0; r.go(2.6, () => { if (!b.air && b.s < m.s) b.v = v; dip = Math.max(dip, b.cF, b.cR); return { throttle: 0.25 }; }); const l = r.log.filter(e => e.type === 'land').sort((x, y) => y.airT - x.airT)[0]; return { v, air: l?.airT || 0, apex: l?.apex || 0, fall: l?.fall, dip, crash: b.crashKind }; });
  console.log(res.map(q => `  ${(q.v * 3.6).toFixed(0)} km/h: ${q.air.toFixed(2)} s, ${q.apex.toFixed(2)} m up, spring ${q.dip.toFixed(3)} ${q.crash}`).join('\n')); assert.ok(res[1].air > 0.3 && res[2].air > res[1].air); assert.ok(res[2].apex < 3); assert.ok(res.every(q => !q.crash)); assert.ok(res[1].dip > 0.06);
});
test('traction: full throttle without help spins or lifts, with help it holds', () => {
  const run = (help, surf) => { const r = rig({ help }), b = r.bike; stand(b, surf === 'grass' ? 520 : EMPTY, surf === 'grass' ? 3.6 : 0); let spin = 0, p = 0; r.go(2, () => { spin = Math.max(spin, b.spinR); p = Math.max(p, b.pitch); return { throttle: 1 }; }); return { spin, p, v: b.v }; }, a = run(0, 'tar'), c = run(0.6, 'tar'), g0 = run(0, 'grass'), g1 = run(0.6, 'grass'); console.log('  tar', JSON.stringify([a, c], (k, v) => (v.toFixed ? +v.toFixed(2) : v)), 'grass', JSON.stringify([g0, g1], (k, v) => (v.toFixed ? +v.toFixed(2) : v))); assert.ok(g0.spin > g1.spin * 1.5); assert.ok(g1.v > 3.5); assert.ok(c.p < 0.45);
});
test('crashes: walls and trees hurt at speed, a brush does not; car stays upright, running, in place', () => {
  const go = (ang, v) => { const r = rig({ help: 0 }), b = r.bike; stand(b, 1012, 1.6); b.h = b.m = b.h - ang; roll(r, v); r.go(0.9, {}); return r; }; assert.ok(go(0.9, 12).has('crash')); const soft = go(0.12, 9); assert.ok(!soft.has('crash')); assert.ok(Math.abs(soft.bike.lat) < 3.3);
  const r = rig(), b = r.bike; stand(b, 600, -1); roll(r, 12); r.go(3, { throttle: 0.2 }); const s = b.s; crash(b, 'test'); r.go(1.2, {}); assert.equal(b.crash, 0, 'crash over fast, no fall timer'); assert.ok(Math.abs(b.lean) < 0.2 && b.s < s + 20 && b.running && b.grace > 0); r.go(3, { throttle: 0.7 }); assert.ok(b.v > 3, 'drives away after crash');
});
test('never stuck: rescue brings the bike back to the road from anywhere, and it can walk backwards', () => {
  for (const [s, l] of [[120, 60], [700, -80], [1012, 14], [1300, 70], [1650, -60]]) { const r = rig(), b = r.bike, p = place(s, l, {}); standAt(b, p.x, p.z, 2); r.go(0.05, { rescue: true }); assert.ok(Math.abs(b.lat) < 2, `${s} ${b.lat}`); assert.ok(!hit(b.x, b.z, 0.9)); }
  const r = rig(), b = r.bike; stand(b, EMPTY, -1); const s = b.s; r.go(3, { rear: 1 }); assert.ok(b.s < s - 1.2, 'backed to ' + (b.s - s));
});
test('the ride is identical at 20, 60, 144 fps and with uneven frames', () => {
  const run = f => { const r = makeRide(), bot = makeBot(), inp = idle(), t = []; let n = 0; while (t.length < 2400) r.advance(f(n++), inp, null, () => { t.push(r.bike.x + r.bike.z * 3 + r.bike.lean + r.bike.we); Object.assign(inp, bot(r)); }); return t.slice(0, 2400); }, a = run(() => 1 / 60); assert.deepEqual(a, run(() => 1 / 144)); assert.deepEqual(a, run(() => 1 / 20)); assert.deepEqual(a, run(n => [0.004, 0.031, 0.016, 0.07][n % 4]));
});
test('the whole road can be ridden up and back down', () => {
  let falls = 0; for (const [name, o, way] of [['up', {}, 1], ['down', {}, -1]]) for (const wait of [0, 11, 23, 37]) { /* a different wait meets different traffic */ const r = makeRide(); for (let i = 0; i < wait * 60; i++) r.tick(idle()); const bot = makeBot(o), log = [], b = r.bike; if (way < 0) stand(b, LENGTH - 20, 1.3, -1); let t = 0; while (t < 420 && !(way > 0 ? b.s > LENGTH - 20 : b.s < 16)) { r.tick(bot(r), log); t += DT; } const c = log.filter(e => e.type === 'crash').map(e => e.kind); console.log(`  ${name}: ${t.toFixed(0)} s, falls ${c.length} ${c.join()}`, 's', b.s.toFixed(0)); assert.ok(t < 420); falls += c.length; assert.ok(c.length <= 2); assert.ok(c.every(k => k === 'tuktuk'), 'only traffic brings the test rider down: ' + c); assert.ok([b.x, b.y, b.z, b.v, b.we].every(Number.isFinite)); } assert.ok(falls <= 4, `${falls} falls in 8 trips`);
});
test('random input never breaks the simulation', () => {
  let q = 7; const R = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let n = 0; n < 6; n++) { const r = makeRide({ help: n % 2 ? 0.6 : 0, gearbox: ['auto', 'manual', 'clutch'][n % 3], s: 100 + n * 280 }), b = r.bike; b.key = b.running = true; let inp = idle(); for (let i = 0; i < 60 * 70; i++) { if (i % 25 === 0) { inp = idle(); inp.throttle = R() > 0.3 ? R() : 0; inp.steer = R() > 0.5 ? R() * 2 - 1 : 0; inp.front = R() > 0.8 ? R() : 0; inp.rear = R() > 0.8 ? R() : 0; for (const k of ['up', 'down', 'start', 'horn', 'left', 'light']) inp[k] = R() > 0.8; inp.clutch = R() > 0.8 ? 1 : 0; } r.tick(inp); for (const k of ['x', 'y', 'z', 'v', 'h', 'lean', 'pitch', 'we', 'spinR']) assert.ok(Number.isFinite(b[k]), k + ' run ' + n); assert.ok(Math.abs(b.v) < 60); ground(b.x, b.z, {}); assert.ok(b.y > TR.height(b.x, b.z) - 3, 'fell through at ' + b.s + ',' + b.lat); } }
});
test('backfire: comes from a snapped throttle, a downshift, the limiter and the kill switch, never from gentle riding', () => {
  const many = (n, f) => { let c = 0, k = 0; const as = []; for (let i = 0; i < n; i++) { const r = rig({ gearbox: 'manual', dice: 100 + i * 7919 }), b = r.bike; stand(b, EMPTY - 60, -1); r.log.length = 0; f(r, b); const p = r.log.filter(e => e.type === 'pop'); c += p.length; if (p.length) k++; as.push(...p.map(e => e.a)); } return { share: k / n, mean: c / n, as }; };
  const snap = many(40, r => { roll(r, 20); r.bike.gear = 2; r.bike.we = 20 / r.bike.spec.rR * r.bike.spec.gears[1]; r.go(0.5, { throttle: 1 }); r.go(0.9, {}); }), slow = many(20, r => { roll(r, 14); r.bike.gear = 4; r.bike.we = 14 / r.bike.spec.rR * r.bike.spec.gears[3]; r.go(0.6, { throttle: 0.4 }).go(1, t => ({ throttle: 0.4 - t * 0.4 })).go(0.5, {}); });
  const down = many(40, r => { roll(r, 15); r.bike.gear = 3; r.go(0.3, {}).go(0.05, { down: true }).go(0.6, {}); }), kill = many(20, r => { roll(r, 18); r.go(0.3, { throttle: 0.8 }).go(0.1, { kill: true }).go(0.7, {}); });
  const lim = many(10, r => { roll(r, 12); r.bike.gear = 1; r.bike.we = r.bike.spec.limit / 9.549 * 0.92; r.go(1.6, { throttle: 1 }); });
  console.log('  share of tries with a pop, and pops per try:', Object.entries({ snap, slow, down, kill, lim }).map(([k, v]) => `${k} ${v.share.toFixed(2)}/${v.mean.toFixed(1)}`).join('  '));
  assert.ok(snap.share > 0.5 && snap.share < 1, 'random, but usual'); assert.equal(slow.share, 0); assert.ok(down.share >= 0.15 && down.share < 0.95); assert.equal(kill.share, 1); assert.ok(lim.mean > 1 && lim.mean < 12); assert.ok(new Set(snap.as.map(a => a.toFixed(2))).size > 10, 'strengths vary'); assert.ok(snap.as.every(a => a > 0 && a <= 1));
});
test('tunnel: the walls are solid, the road through it is clear', async () => {
  const { TUNNELS, enclosed } = await import('../js/course.js'), T = TUNNELS[0], p = {}; for (let s = T.s - 20; s <= T.s + 20; s += 1) for (const l of [-2.6, -1.3, 0, 1.3, 2.6]) { place(s, l, p); assert.ok(!hit(p.x, p.z, 0.34), `${s} ${l}`); } for (const l of [-3.6, 3.6]) { place(T.s, l, p); assert.ok(hit(p.x, p.z, 0.34)); }
  assert.equal(enclosed(T.s, 0), 1); assert.equal(enclosed(T.s + 40, 0), 0); assert.equal(enclosed(T.s, 9), 0);
});
test('keyboard: held keys steer, open the throttle and pull the clutch, and let go again', async () => {
  const on = {}, el = () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => true }, querySelector: el, addEventListener() {}, dataset: {} });
  const old = { a: globalThis.addEventListener, d: globalThis.document }; globalThis.addEventListener = (t, f) => { (on[t] ||= []).push(f); }; globalThis.document = { querySelector: el, querySelectorAll: () => [], body: el() };
  try {
    const { makeInput } = await import('../js/input.js'), inp = makeInput(), send = (t, code) => on[t].forEach(f => f({ code, target: {}, preventDefault() {} })), run = n => { let s; for (let i = 0; i < n; i++) s = inp.step(); return { ...s }; };
    for (const [code, want] of [['KeyA', -1], ['KeyD', 1]]) { send('keydown', code); assert.equal(run(60).steer, want); send('keyup', code); assert.equal(run(6).steer, 0); }
    send('keydown', 'KeyW'); send('keydown', 'ShiftLeft'); let s = run(60); assert.equal(s.throttle, 1); assert.equal(s.clutch, 1); send('keyup', 'KeyW'); send('keyup', 'ShiftLeft'); s = run(60); assert.equal(s.throttle, 0); assert.equal(s.clutch, 0);
  } finally { globalThis.addEventListener = old.a; globalThis.document = old.d; }
});

test('high speed on the keyboard: a short press leans gently, and letting go leaves the bike upright and in line with the road', async () => {
  const { keyRate } = await import('../js/input.js'); const { at } = await import('../js/route.js'); const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  for (const v of [22, 28, 34]) for (const plan of [[[0.25, 1]], [[0.25, -1]], [[0.35, 1], [0.35, -1]], [[0.35, -1], [0.35, 1]]]) {
    const r = makeRide({ s: 30 }), b = r.bike; r.traffic.cows.length = r.traffic.tuks.length = r.traffic.dogs.length = 0; r.env.nails = false; b.key = b.running = true; b.v = v; b.gear = 5; b.locked = true; b.we = v / b.spec.rR * b.spec.gears[4]; stand2(b); let st = 0, peak = 0, back = 0; const T = plan.reduce((a, p) => a + p[0], 0), last = plan.at(-1)[1];
    for (let i = 0; i < (T + 1.3) * 60; i++) { let k = 0, a = 0; for (const p of plan) { if (i / 60 >= a && i / 60 < a + p[0]) k = p[1]; a += p[0]; } const d = keyRate(k, st, v); st += Math.max(-d, Math.min(d, k - st)); r.tick({ ...idle(), steer: st, throttle: 0.6 }); b.v = v; peak = Math.max(peak, Math.abs(b.lean)); if (i / 60 > T) back = Math.max(back, -last * b.lean); }
    const off = Math.abs(wrap(at(b.s).h - b.m)) * 57.3; assert.ok(!b.crash); assert.ok(peak < 0.56, `leans ${(peak * 57.3).toFixed(0)} deg`); assert.ok(back < 0.2, `rocks back ${(back * 57.3).toFixed(0)} deg`); assert.ok(off < 3.5 && Math.abs(b.lean) < 0.12, `at ${v} m/s it ends ${off.toFixed(1)} deg off the road, lean ${(b.lean * 57.3).toFixed(1)}`);
  }
  function stand2(b) { const p = at(3010 + 6); b.x = p.x; b.z = p.z; b.y = p.y; b.h = b.m = p.h; b.s = 3016; b.lat = 0; }
});

test('walking the bike, forwards and backwards: a planted boot stays put on the ground, the other swings the way the bike goes', async () => {
  const { boot, walking, PER_METRE } = await import('../js/gait.js');
  for (const way of [1, -1]) { let planted = 0, swung = 0; for (let x = 0; x < 3; x += 0.004) { const a = boot(way * x * PER_METRE), b = boot(way * (x + 0.004) * PER_METRE), o = boot(way * x * PER_METRE + Math.PI); assert.ok(Math.min(a.y, o.y) < 1e-9, 'one boot is always down'); if (a.y === 0 && b.y === 0) { planted++; assert.ok(Math.abs(b.z - a.z + way * 0.004) < 1e-9, 'slides'); } else if (a.y > 0.01 && b.y > 0.01) { swung++; assert.ok((b.z - a.z) * way > 0, 'swings the wrong way'); } } assert.ok(planted > 200 && swung > 200); }
  const r = rig(), b = r.bike; stand(b, EMPTY, -1); b.key = b.running = true; r.go(2.5, { rear: 1 }); assert.ok(b.v < -1 && b.push > 0.9 && b.stopped > 0.9, `reversing: v ${b.v.toFixed(2)}, walking ${b.push.toFixed(2)}, feet down ${b.stopped.toFixed(2)}`); r.go(1.5, {}); assert.ok(Math.abs(b.v) < 0.05 && b.push < 0.05, 'stops walking when it stops');
  assert.equal(walking({ v: -1.1, running: true }), 1); assert.equal(walking({ v: 1, running: true }), 0); assert.equal(walking({ v: 1, running: false }), 1); assert.equal(walking({ v: 12 }), 0);
});

test('with help, braking in a turn never slides or drops the car (rear-only is handbrake drift), on tar, wet tar, dirt and grass', () => {
  for (const [s, lat, wet] of [[3014, 0, 0], [3014, 0, 1], [4900, 0, 0], [3014, 3.4, 0]]) for (const v of [14, 20, 28]) for (const way of [1, -1]) for (const brake of [{ front: 0.7, rear: 0.55 }, { rear: 1 }, { front: 0.95 }]) { const r = rig(), b = r.bike; r.traffic.dogs.length = 0; r.env.nails = false; stand(b, s, lat); roll(r, v); let st = 0, slide = 0; for (let i = 0; i < 70 && Math.abs(b.lat) < 6; i++) { st = Math.min(1, st + 0.05); r.env.wet = wet; r.go(DT, { ...brake, steer: st * way }); assert.ok(!b.crash, `falls: ${s} ${lat} wet ${wet} ${v} m/s ${JSON.stringify(brake)}`); slide = Math.max(slide, Math.abs(b.slip)); } assert.ok(slide < (brake.rear === 1 && !brake.front ? 0.9 : 0.13), `slides ${(slide * 57.3).toFixed(0)} deg: ${s} ${lat} wet ${wet} ${v} m/s ${JSON.stringify(brake)}`); }
  const r = rig({ help: 0 }), b = r.bike; stand(b, 3014, 0); roll(r, 14); let slide = 0; r.go(0.5, { steer: 0.7, rear: 1 }); slide = Math.abs(b.slip); assert.ok(slide > 0.1 || b.crash, 'with help off the back wheel still locks');
});
test('with help, a key held at speed moves the bike across the road, not off at an angle; without help it still turns all the way', () => {
  const held = (help, v) => { const r = rig({ help }), b = r.bike; r.traffic.dogs.length = 0; stand(b, EMPTY - 30, -1.6); roll(r, v); let st = 0, far = 0; for (let i = 0; i < 60; i++) { st = Math.min(1, st + 0.03); r.go(DT, { steer: st, throttle: 0.3 }); b.v = v; far = Math.max(far, Math.abs(Math.atan2(Math.sin(b.m - at(b.s).h), Math.cos(b.m - at(b.s).h)))); } return { far: far * 57.3, lat: b.lat }; };
  for (const v of [22, 28]) { const a = held(0.6, v), c = held(0, v); console.log(`  ${(v * 3.6).toFixed(0)} km/h held 1 s: ${a.far.toFixed(0)} deg from the road, moved ${(a.lat + 1.6).toFixed(1)} m; help off ${c.far.toFixed(0)} deg`); assert.ok(a.far < 13, a.far + ' deg'); assert.ok(a.lat > -0.85, 'it does change lane'); assert.ok(c.far > a.far * 1.15); }
});
test('with help, holding the key through a bend carries the bike round it, both ways', () => {
  let n = 0, wide = 0; for (const [s0, e0] of [[600, 1000], [3020, 4600]]) for (let s = s0, st = 0; s < e0; s++) { const k = at(s).k; if (Math.abs(k) > 0.004) { st ||= s; continue; } if (!st || s - st < 15) { st = 0; continue; } const a = st, z = s, g = Math.sign(at((a + z) / 2).k); st = 0; let tight = 0; for (let q = a; q < z; q++) tight = Math.max(tight, Math.abs(at(q).k)); if (tight > 0.012) continue;
    for (const way of [1, -1]) { const r = rig(), b = r.bike; r.traffic.dogs.length = 0; r.env.nails = false; stand(b, way > 0 ? a - 12 : z + 12, -1.3 * way, way); roll(r, 20); let steer = 0, far = 0; for (let i = 0; i < 60 * 14 && (way > 0 ? b.s < z + 15 : b.s > a - 15); i++) { const on = b.s > a - 3 && b.s < z + 3, t = on ? -g * way : 0; steer += Math.max(-0.1, Math.min(on ? 0.03 : 0.1, t - steer)); r.go(DT, { steer, throttle: b.v < 20 ? 0.7 : 0.2 }); far = Math.max(far, Math.abs(b.lat)); } n++; if (far > 2.7 || b.crash) wide++; } }
  console.log(`  ${n} bends at 72 km/h, ${wide} ran wide`); assert.ok(n > 8); assert.ok(wide <= n * 0.1, `${wide} of ${n} ran off the road`);
});
test('with help, holding the key turns the bike right round at any speed, both ways, and never drops it', () => {
  for (const v of [4, 8, 14, 20]) for (const way of [1, -1]) { const r = rig(), b = r.bike; r.traffic.dogs.length = r.traffic.cows.length = r.traffic.tuks.length = 0; r.env.nails = false; stand(b, 3014, 0); roll(r, v); const h = b.m; let st = 0, t = 0; while (Math.abs(b.m - h) < Math.PI && t < 9) { st = Math.min(1, st + 0.03); r.go(DT, { steer: st * way, throttle: b.v < 5 ? 0.6 : 0.2 }); t += DT; } assert.ok(!r.has('crash')); assert.ok(t < 7, `${v} m/s: half a turn takes ${t.toFixed(1)} s`); }
});
test('with help, only a hard crash or water brings the rider down: careless riding on roads, banks, jungle and jumps', () => {
  const kinds = {}; let n = 0; for (const [s, l, way] of [[4950, 0, 1], [300, 12, 1], [3500, 0, 1], [4900, 0, -1], [MOUNDS[0].s - 26, MOUNDS[0].lat, 1]]) for (let q = 0; q < 3; q++) { const r = makeRide({ dice: q * 77 + 3, help: 0.6 }), b = r.bike, log = []; r.env.nails = false; r.needs.purse = null; stand(b, s, l, way); b.key = b.running = true; b.we = 200; let seed = q * 991 + 7, st = 0, want = 0, thr = 1, next = 0; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 1800; i++) { if (i / 60 > next) { next = i / 60 + 0.3 + R() * 1.6; want = R() < 0.35 ? 0 : R() < 0.5 ? -1 : 1; thr = R() < 0.85 ? 1 : 0; } st += Math.max(-0.09, Math.min(0.05, want - st)); log.length = 0; r.tick({ ...idle(), steer: st, throttle: thr }, log); assert.ok(Number.isFinite(b.x + b.y + b.v + b.pitch)); for (const e of log) if (e.type === 'crash') { n++; kinds[e.kind] = (kinds[e.kind] || 0) + 1; assert.ok(e.v > 12 || e.kind === 'water', `${e.kind} at ${(e.v * 3.6).toFixed(0)} km/h`); } } }
  console.log('  falls in 7.5 minutes:', n, JSON.stringify(kinds)); assert.ok(n <= 5, n + ' falls'); assert.ok(!kinds.loop && !kinds.stoppie && !kinds.lowside && !kinds.edge);
});
test('the feel of the steering stays as it was approved: change these numbers only when the player asks for it', () => {
  const res = []; for (const v of [6, 12, 20, 28]) for (const hold of [0.3, 0.7]) { const r = rig(), b = r.bike; r.traffic.dogs.length = r.traffic.cows.length = r.traffic.tuks.length = 0; r.env.nails = false; stand(b, 3014, 0); roll(r, v); const h = b.m, x = b.lat; let st = 0, lean = 0, t = 0; while (t < hold + 1.2) { st = Math.max(0, Math.min(1, st + (t < hold ? 0.03 : -0.1))); r.go(DT, { steer: st, throttle: 0.3 }); lean = Math.max(lean, Math.abs(b.lean)); t += DT; } res.push([v, hold, +(lean * 57.3).toFixed(0), +(Math.abs(b.m - h) * 57.3).toFixed(0), +(b.lat - x).toFixed(1)]); }
  console.log('FEEL ' + JSON.stringify(res)); res.forEach((a, i) => { const w = FEEL[i]; assert.ok(Math.abs(a[2] - w[2]) <= 3 && Math.abs(a[3] - w[3]) <= 4 && Math.abs(a[4] - w[4]) <= 0.5, `now ${a} was ${w}`); });
});
const FEEL = [[6,0.3,17,6,0.8],[6,0.7,37,33,4.2],[12,0.3,11,0,0.2],[12,0.7,25,3,2.1],[20,0.3,7,0,0.1],[20,0.7,19,1,1.2],[28,0.3,5,1,-0.2],[28,0.7,16,2,0.6]]; // GTA-style speed-sensitive steering, approved by Dusha 2026-12-28 // speed, seconds held, lean, degrees turned, metres across
