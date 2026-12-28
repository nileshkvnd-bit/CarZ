// Every bike in the garage: sensible numbers, clearly different, and none of them loses the easy handling of the first one.
import test from 'node:test'; import assert from 'node:assert/strict';
import { build } from '../js/terrain.js'; import { buildSolids } from '../js/world.js'; build(); buildSolids();
import { makeRide, idle } from '../js/sim.js'; import { stand, DT, rpm } from '../js/physics.js'; import { CARS, ORDER, torqueAt, carSpec, DEFAULT_CAR } from '../js/car-specs.js'; import { tidy, unpack } from '../js/looks.js'; import { at } from '../js/route.js'; import { keyRate } from '../js/input.js';
const G = 9.81, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), EMPTY = 3010;
const rig = (bike, o = {}) => { const r = makeRide({ bike, ...o }), b = r.bike; r.env.nails = false; r.needs.purse = null; r.traffic.cows.length = r.traffic.tuks.length = r.traffic.dogs.length = 0; b.key = b.running = true; b.we = b.spec.idle / 9.549; r.log = []; r.go = (t, inp) => { for (let i = 0; i < Math.round(t / DT); i++) r.tick({ ...idle(), ...(typeof inp === 'function' ? inp(i * DT) : inp) }, r.log); return r; }; return r; };
const roll = (r, v) => { const b = r.bike, S = b.spec; b.v = v; b.gear = S.gears.length; while (b.gear > 1 && v / S.rR * S.gears[b.gear - 2] * 9.549 < S.redline * 0.8) b.gear--; b.locked = true; b.we = v / S.rR * S.gears[b.gear - 1]; b.sinceShift = 1; return r; };
const top = S => { let t = 0; for (let v = 5; v < 80; v += 0.1) { const f = Math.max(...S.gears.map(g => { const n = v / S.rR * g * 9.549; return n > S.limit ? 0 : torqueAt(S, n) * g * S.eff / S.rR; })); if (f > 0.56 * S.cda * v * v + 0.014 * (S.mass + 76) * G) t = v; } return t * 3.6; };
const sprint = id => { const r = rig(id), b = r.bike; stand(b, 385, 0); b.running = true; let t50 = 99, t80 = 99; for (let i = 0; i < 60 * 14 && t80 > 90; i++) { r.go(DT, { throttle: 1 }); if (t50 > 90 && b.v > 13.9) t50 = i / 60; if (b.v > 22.2) t80 = i / 60; } return [t50, t80]; };
const stop = id => { const r = rig(id), b = r.bike; stand(b, EMPTY - 30, -0.6); b.running = true; roll(r, 20); const x = b.x, z = b.z; let n = 0; while (b.v > 0.05 && n++ < 900) r.go(DT, { front: 0.9, rear: 0.6 }); assert.equal(b.crash, 0, id); return Math.hypot(b.x - x, b.z - z); };
const T = {}; test('acceleration, top speed, braking and range of every car', () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(CARS).sort()); assert.equal(new Set(ORDER.map(i => CARS[i].name)).size, ORDER.length);
  for (const id of ORDER) { const S = CARS[id], [a, b] = sprint(id); T[id] = { a, b, top: top(S), stop: stop(id) }; console.log(`  ${S.name.padEnd(20)} 0-50 ${a.toFixed(1)}  0-80 ${b.toFixed(1)}  top ${T[id].top.toFixed(0)}  stop from 72 ${T[id].stop.toFixed(0)} m  tank ${S.tank} l`); assert.ok(a > 1.2 && a < 7, id + ' 0-50 ' + a); assert.ok(b < 14, id + ' 0-80 ' + b); assert.ok(T[id].top > 110 && T[id].top < 275, id + ' top ' + T[id].top); assert.ok(T[id].stop > 13 && T[id].stop < 40, id + ' stop ' + T[id].stop); assert.ok(S.reserve < S.tank * 0.3); }
  assert.ok(T.buffalo.b < T.sultan.b && T.sultan.b < T.dilettante.b); assert.ok(T.buffalo.top > T.issi.top + 30); assert.ok(T.emperor.b > T.futo.b); });
test('cars grip best on tar, worst in mud', () => { for (const id of ORDER) { const g = CARS[id].grip; assert.ok(g.tar > g.earth && g.earth > g.mud && g.tar > 0.85 && g.mud < 0.55, id); } });
test('every car: starts, pulls away, changes up by itself and settles back to neutral and idle', () => { for (const id of ORDER) { const r = rig(id), b = r.bike; stand(b, 3014, 0); b.key = b.running = false; b.we = 0; r.go(0.1, { key: true }).go(0.1, {}).go(0.1, { start: true }).go(2, {}); assert.ok(b.running, id); assert.ok(Math.abs(rpm(b) - b.spec.idle) < 260, id + ' idle ' + rpm(b)); r.go(9, { throttle: 0.6 }); assert.ok(b.gear >= 3 && b.v > 12, `${id} gear ${b.gear} v ${b.v}`); r.go(12, { front: 0.6, rear: 0.4 }); r.go(3, {}); assert.ok(b.running && b.v < 0.1 && b.gear === 0, `${id} ends in gear ${b.gear} at ${b.v}`); assert.equal(b.crash, 0); } });
test('every car: at speed on the keyboard a press leans gently and letting go straightens it', () => { for (const id of ORDER) for (const v of [22, 28]) for (const plan of [[[0.25, 1]], [[0.35, 1], [0.35, -1]]]) {
  const r = rig(id), b = r.bike, q = at(3016); b.x = q.x; b.z = q.z; b.y = q.y; b.h = b.m = q.h; b.s = 3016; b.lat = 0; roll(r, v); let st = 0, peak = 0; const D = plan.reduce((a, p) => a + p[0], 0); for (let i = 0; i < (D + 1.3) * 60; i++) { let k = 0, a = 0; for (const p of plan) { if (i / 60 >= a && i / 60 < a + p[0]) k = p[1]; a += p[0]; } const d = keyRate(k, st, v); st += Math.max(-d, Math.min(d, k - st)); r.go(DT, { steer: st, throttle: 0.6 }); b.v = v; peak = Math.max(peak, Math.abs(b.lean)); }
  const off = Math.abs(wrap(at(b.s).h - b.m)) * 57.3; assert.ok(!b.crash, id); assert.ok(peak < 0.6, `${id} leans ${peak}`); assert.ok(off < 4.5 && Math.abs(b.lean) < 0.14, `${id} at ${v} ends ${off.toFixed(1)} deg off, lean ${b.lean.toFixed(2)}`); } });
test('every car: braking hard in a turn with help does not drop it, on tar, wet tar and dirt', () => { for (const id of ORDER) for (const [s, wet] of [[3014, 0], [3014, 1], [4900, 0]]) for (const v of [14, 22]) for (const way of [1, -1]) { const r = rig(id), b = r.bike; stand(b, s, 0); b.running = true; roll(r, v); let st = 0; for (let i = 0; i < 70 && Math.abs(b.lat) < 6; i++) { st = Math.min(1, st + 0.05); r.env.wet = wet; r.go(DT, { front: 0.7, rear: 0.55, steer: st * way }); assert.ok(!b.crash, `${id} falls at ${s}, wet ${wet}, ${v}`); assert.ok(Math.abs(b.slip) < 0.15, id + ' slides'); } } });

test('stale saved look never gives an undefined car spec (regression: reading shape)', () => {
  for (const saved of [{ bike: 'drz' }, { car: 'drz' }, {}, null, undefined, 'drz', 42, { car: null }, { bike: null }]) {
    const look = tidy(saved), spec = carSpec(look.car);
    assert.equal(look.car, DEFAULT_CAR, JSON.stringify(saved)); assert.ok(spec && spec.shape, JSON.stringify(saved));
  }
  assert.equal(tidy({ bike: 'sultan' }).car, 'sultan', 'valid old bike-era id migrates');
  assert.equal(tidy({ car: 'fmj', bike: 'sultan' }).car, 'fmj', 'valid car wins over old bike');
  assert.equal(tidy({ car: 'drz', bike: 'sultan' }).car, 'sultan', 'invalid car falls back to valid old id');
  assert.equal(carSpec(undefined), CARS[DEFAULT_CAR]); assert.equal(carSpec('nope'), CARS[DEFAULT_CAR]);
  assert.equal(unpack('m.trail.slate.cream.c.drz.rust').car, DEFAULT_CAR, 'network look with old id');
  assert.equal(makeRide({ bike: 'drz' }).bike.spec.id, DEFAULT_CAR, 'sim with stale id');
  assert.equal(makeRide({}).bike.spec.id, 'sultan', 'sim default unchanged');
});

test('crash: car stays on wheels, engine running, driver drives away (no fall/teleport)', async () => {
  const { crash } = await import('../js/physics.js');
  for (const id of ['fmj', 'sultan', 'issi']) {
    const r = rig(id), b = r.bike; stand(b, 3014, 0); b.running = true; roll(r, 16);
    const x0 = b.x, z0 = b.z; assert.ok(crash(b, 'tree', 1), id + ' crash registers');
    let peakLean = 0; for (let i = 0; i < 90; i++) { r.go(DT, {}); peakLean = Math.max(peakLean, Math.abs(b.lean)); }
    assert.equal(b.crash, 0, id + ' crash ends quickly, not CRASH_TIME fall');
    assert.ok(peakLean < 0.2, id + ' stays upright, lean ' + peakLean);
    assert.ok(b.running, id + ' engine still running');
    assert.ok(Math.hypot(b.x - x0, b.z - z0) < 25, id + ' no teleport recover');
    const s0 = b.s; r.go(4, { throttle: 0.8 });
    assert.ok(b.v > 4 && Math.abs(b.s - s0) > 5, id + ' drives away v=' + b.v.toFixed(1));
  }
});

test('twin headlights + smooth loft body on every car', async () => {
  const { makeCar } = await import('../js/cars.js');
  for (const id of ORDER) {
    const c = makeCar(CARS[id], {});
    assert.equal(c.beams.length, 2, id + ' two beams');
    assert.ok(c.beams[0].position.x > 0.3 && c.beams[1].position.x < -0.3, id + ' beams at left/right lenses');
    c.pose({ key: true, light: 1, steer: 0, wheelF: 0, wheelR: 0, cF: 0, cR: 0, ind: 0, blink: false, brakeOn: false });
    assert.ok(c.beams.every(b => b.intensity > 0), id + ' both beams on');
    assert.ok(Math.abs(c.beams[0].target.position.x) > 0.4 && Math.sign(c.beams[0].target.position.x) !== Math.sign(c.beams[1].target.position.x), id + ' separate road pools');
    let tris = 0, smooth = 0; c.root.traverse(o => { if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; if (g.attributes.normal && !o.material.flatShading) smooth++; } });
    assert.ok(tris > 3000 && smooth > 20, id + ' lofted smooth body tris=' + Math.round(tris));
    assert.ok(c.cabin.roof > c.seat.y + 0.55, id + ' roof above driver');
    c.release();
  }
});

test('detailed licensed GLB body on every car', async () => {
  const { makeCar } = await import('../js/cars.js');
  const { THREE } = await import('../js/gfx.js');
  for (const id of ORDER) {
    const c = makeCar(CARS[id], { colour: 'red' });
    assert.ok(c.model, id + ' has GLB model');
    assert.ok(id === 'sentinel' ? c.model === 'sentinel' : c.paintMats >= 1, id + ' paint material / TRELLIS body');
    const box = new THREE.Box3(); c.root.traverse(o=>{if(o.isMesh&&o.visible)box.expandByObject(o)}); const size = box.getSize(new THREE.Vector3());
    assert.ok(size.z > 3.4 && size.z < 5.6, id + ' length ' + size.z.toFixed(2));
    assert.ok(size.x > 1.5 && size.x < 2.4, id + ' width ' + size.x.toFixed(2));
    assert.ok(box.min.y > -0.15 && box.min.y < 0.25, id + ' ground ' + box.min.y.toFixed(2));
    c.pose({ key: true, light: 1, steer: 0.4, wheelF: 2, wheelR: 2, cF: 0, cR: 0, ind: 0, blink: false, brakeOn: false });
    c.paint('blue'); c.release();
    console.log(`  ${id} model=${c.model} wheels=${c.glbWheels} size=${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)}`);
  }
});
