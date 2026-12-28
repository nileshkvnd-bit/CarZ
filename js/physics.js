// The car. Fixed 60 Hz ticks, each split into four smaller steps for the springs and the drivetrain.
// Knows nothing about rendering. Two sprung wheels, engine, clutch, gearbox, and a grip budget shared by driving, braking and turning.
import { clamp, lerp, damp, smooth, wrapPi } from './math.js?v=car3';
import { at, place, project, roadOf } from './route.js?v=car3';
import { ground, hit, touch, clear, EDGE } from './world.js?v=car3';
import { torqueAt, DRIVER_MASS, revs, ROLL } from './car-specs.js?v=car3';

export const DT = 1 / 60, G = 9.81, CRASH_TIME = 3.1;
const SUB = 4, dt = DT / SUB, RHO = 1.12, KIN = 0.84, RPM = 60 / (2 * Math.PI);

export function makeBike(spec, s = 6, lat = -1.3) {
  const b = {
    spec, x: 0, z: 0, y: 0, h: 0, vy: 0, v: 0, m: 0, slip: 0, side: 0,        // y = chassis height above its resting place on flat ground; m = direction of travel
    pitch: 0, pitchV: 0, lean: 0, leanV: 0, steer: 0, kappa: 0, low: 0,
    cF: 0, cR: 0, nF: 0, nR: 0, air: false, airT: 0, apex: 0, heldT: 0, heldS: 0, round: 0, hold: 0, spinF: 0, spinR: 0, wheelF: 0, wheelR: 0, fx: 0, acc: 0,
    key: false, kill: false, running: false, crank: 0, we: 0, gear: 0, clutch: 0, locked: false, cut: 0, shift: 0, shiftTo: 0, sinceShift: 9, thr: 0, load: 0, stall: false,
    light: 1, ind: 0, indT: 0, indH: 0, brakeOn: false, wash: 0, back: 0, stopped: 1,
    surf: 'tar', wet: 0, s, lat, d: 0, crash: 0, crashV: 0, crashSide: 1, crashF: 0, crashL: 0, crashKind: '', crashSpin: 0, grace: 0, time: 0, odo: 0, spots: [], spotT: 0, events: [], bumpT: 0,
    rearT: 0.5, loadT: 1, gripT: 1, hand: 0, drift: 0, trick: 0, trickV: 0, trickKind: 0, trickM: 0, trickS: 0, revIn: 0, hold: 0, turning: 0, held: {},
    fuel: spec.tank, airF: 1, airR: 1, leakF: 0, leakR: 0, off: '', push: 0, // litres; tyre pressure 0..1 and how fast it is falling; push = being walked along
  };
  stand(b, s, lat, 1); return b;
}
const gF = {}, gR = {}, p = {}, dir = { x: 0, z: 0 };
/** Stand the bike still at a world position. */
export function standAt(b, x, z, h) {
  const S = b.spec, sh = Math.sin(h), ch = Math.cos(h); b.x = x; b.z = z; b.h = b.m = h; ground(x + sh * S.lf, z + ch * S.lf, gF); ground(x - sh * S.lr, z - ch * S.lr, gR);
  b.pitch = Math.atan2(gF.y - gR.y, S.lf + S.lr); b.y = gR.y + Math.sin(b.pitch) * S.lr; b.s = gR.s; b.lat = gR.lat; b.d = gR.d; b.surf = gR.surf;
  for (const k of ['vy', 'v', 'slip', 'pitchV', 'lean', 'leanV', 'steer', 'kappa', 'low', 'cF', 'cR', 'spinF', 'spinR', 'airT', 'crash', 'wash', 'back', 'thr', 'cut', 'shift', 'fx', 'acc', 'bumpT']) b[k] = 0; b.rearT = 0.5; b.loadT = 1; b.heldT = b.round = 0; b.trick = b.trickV = b.trickKind = b.trickM = b.trickS = 0; b.air = false; b.locked = false; b.clutch = 0; b.stopped = 1;
}
/** Stand it on the road, facing up the route (1) or back down (-1). */
export function stand(b, s, lat = -1.3, way = 1) { const r = roadOf(s); place(clamp(s, r.i ? r.from : 2, r.i ? r.to : r.to + 4), lat, p); standAt(b, p.x, p.z, wrapPi(p.h + (way < 0 ? Math.PI : 0))); }
const S0 = b => b.spec.idle + 650, say = (b, type, data) => b.events.push({ type, ...data });
export const rpm = b => b.we * RPM;
export const ratio = b => (b.gear ? b.spec.gears[b.gear - 1] : 0);

export function crash(b, kind, side) {
  if (b.crash > 0 || b.grace > 0) return false; b.crash = 1e-6; b.crashF = b.crashL = 0; b.crashV = Math.abs(b.v); b.crashKind = kind; b.crashSide = side || (Math.abs(b.lean) > 0.06 ? Math.sign(b.lean) : b.lat > 0 ? -1 : 1); b.crashSpin = b.crashSide * clamp(b.crashV * 0.09, 0, 1.5) * (kind === 'highside' ? -1.4 : 1);
  b.locked = false; if (!b.spec.car) b.gear = 0; b.shift = 0; say(b, 'crash' /* CAR: stays in gear, engine keeps running, drive away */, { kind, v: b.crashV }); return true;
}

/** Switches: key, starter, kill switch, gears, lights, indicators, horn. They act on the moment of pressing. */
function controls(b, inp, env) {
  const press = k => { const on = !!inp[k], was = b.held[k]; b.held[k] = on; return on && !was; };
  if (press('key')) { b.key = !b.key; say(b, 'key', { on: b.key }); if (!b.key && b.running) stop(b, 'key'); }
  if (press('kill')) { b.kill = !b.kill; say(b, 'kill', { on: b.kill }); if (b.kill && b.running) stop(b, 'kill'); }
  const auto = env.gearbox === 'auto', manualClutch = env.gearbox === 'clutch';
  if (press('start') && !b.running && b.crank <= 0) {
    if (!b.key) say(b, 'refuse', { why: 'key' }); else if (b.kill) say(b, 'refuse', { why: 'kill' }); else if (b.fuel <= 0) say(b, 'refuse', { why: 'fuel' }); else if (manualClutch && b.gear && !(inp.clutch > 0.6)) say(b, 'refuse', { why: 'clutch' }); else { b.crank = 0.001; if (!manualClutch) b.gear = 0; say(b, 'crank'); }
  }
  if (b.crank > 0) { b.crank += DT; b.we = damp(b.we, (260 + 60 * Math.sin(b.time * 34)) / RPM, 9, DT); if (b.crank > 0.75) { b.crank = 0; b.running = true; b.we = S0(b) / RPM; b.stall = false; say(b, 'fire'); } }
  if (press('light')) { b.light = (b.light + 1) % 3; say(b, 'switch'); }
  if (press('left')) { b.ind = b.ind === -1 ? 0 : -1; b.indT = 0; b.indH = b.h; say(b, 'switch'); } if (press('right')) { b.ind = b.ind === 1 ? 0 : 1; b.indT = 0; b.indH = b.h; say(b, 'switch'); }
  if (b.ind) { b.indT += DT; const turned = wrapPi(b.indH - b.h) * b.ind; if ((turned > 0.9 && Math.abs(b.lean) < 0.12) || b.indT > 40) b.ind = 0; }
  if (press('horn') && b.key) say(b, 'horn');
  // gears: 1 - N - 2 - 3 - 4 - 5, one click at a time
  const up = press('up'), down = press('down'); if (auto || b.shift > 0 || !(up || down)) return;
  const to = up ? (b.gear === 0 ? (b.v < 4 ? 1 : 2) : b.gear + 1) : b.gear <= 1 ? 0 : b.gear - 1; if (to > b.spec.gears.length || to === b.gear) return;
  if (manualClutch && to && b.running && inp.clutch < 0.5 && !(up && b.gear && b.thr < 0.25)) return say(b, 'grind');
  change(b, to);
}
function change(b, to) { if (to && to < b.gear && Math.abs(b.v) / b.spec.rR * b.spec.gears[to - 1] * RPM > b.spec.limit * 1.04) return say(b, 'refuse', { why: 'fast' }); b.shiftTo = to; b.shift = 0.001; }
function stop(b, why) { b.running = false; b.stall = why === 'stall'; say(b, 'engineOff', { why, rpm: rpm(b) }); }

export const HARD = 13; // help: metres a second straight into something solid before the rider comes off, about 47 km/h
const p2 = {}; const SIDE = 4; // metres a second across the road, at most, with help
/** One tick. inp = { throttle 0..1, front, rear, clutch 0..1, steer -1..1 (+ = right), and switches }. env = { wet, help 0..1, assist 0..1, gearbox }. help never steers; only assist does, and it is off unless chosen. */
export function step(b, inp, env) {
  const S = b.spec; b.time += DT; b.grace = Math.max(0, b.grace - DT); b.bumpT = Math.max(0, b.bumpT - DT); b.wet = env.wet || 0;
  if (b.crash > 0) return crashStep(b, env);
  controls(b, inp, env);
  const help = env.help ?? 0.6, assist = env.assist || 0, sure = Math.min(1, help / 0.6), v = Math.abs(b.v), M = S.mass + DRIVER_MASS, tyres = lerp(0.6, 1, smooth(0, 0.7, Math.min(b.airF, b.airR))), mu = lerp(S.grip[b.surf], S.grip[b.surf + 'Wet'], clamp(b.wet)) * tyres;

  // ---- hands: throttle rolls on and off, the clutch lever, and the automatic box when it is chosen
  let front = inp.front || 0, rear = inp.rear || 0; const nose = !!inp.stoppie && !b.air && (v > 5 || b.trick < -0.04) && v > 0.8, wheelie = !!inp.wheelie && !nose && b.running && front < 0.1;
  b.thr = damp(b.thr, nose ? 0 : wheelie ? Math.max(inp.throttle || 0, v < 14 ? 0.5 : 0.3) : Math.max(inp.throttle || 0, b.gear ? 0 : b.revIn || 0), S.car ? 22 : 14, DT);
  tricks(b, wheelie, nose, rear, v, help); if (nose) { front = Math.max(front * 0.5, 0.3 * smooth(0, 0.12, -b.trick) + 0.12); rear = 0; } b.brakeOn = front > 0.03 || rear > 0.03;
  // CAR: Space is the handbrake. At speed it locks the rear axle for a GTA-style drift;
  // at a standstill (held) it still selects reverse, as before.
  b.steerIn = inp.steer || 0; b.hand = S.car && rear > 0.3 && front < 0.1 && v > 3.5 && !b.air ? damp(b.hand, 1, 14, DT) : damp(b.hand, 0, 7, DT);
  if (S.car) b.drift = damp(b.drift, b.hand * clamp(Math.abs(inp.steer), 0, 1), 6, DT);
  gearbox(b, wheelie ? { ...inp, throttle: Math.max(inp.throttle || 0, 0.5) } : inp, env);

  // ---- steering: the rider asks for a curve; speed, grip and lean limit decide what is possible
  at(b.s, p); const way = Math.cos(wrapPi(b.h - p.h)) >= 0 ? 1 : -1, rel = wrapPi(b.m - (way > 0 ? p.h : p.h + Math.PI)), onRoad = smooth(4.4, 2.7, Math.abs(b.lat)) * smooth(0.6, 0.25, Math.abs(rel));
  const most = help > 0 ? Math.min(10, mu * G * lerp(1, 1.08, sure)) : Math.min(10, mu * G * 1.12), kMech = 1 / 2.4, kAsk = Math.min(kMech, sure ? 1.05 / Math.max(v, 1.2) : 9, most / (v * v + 6 * Math.min(1, most / 10)));
  const follow = assist && !b.air ? (-p.k * way * assist + clamp(rel * 0.12, -0.02, 0.02) * assist * (1 - Math.abs(inp.steer))) * onRoad * smooth(1.5, 5, v) + dodge(b, inp, v, most) * assist : 0;
  // help: when the rider lets go of the steering on the road, the bike straightens up along it. It only finishes a turn; it does not follow bends or steer while a key is held.
  if (Math.abs(inp.steer) > 0.12) b.settle = 1.8; else b.settle = Math.max(0, (b.settle || 0) - DT); const free = 1 - smooth(0.04, 0.3, Math.abs(inp.steer)), calm = b.settle && !b.air && !assist ? clamp(rel * 1.9 / Math.max(v, 5), -1.8 / (v * v + 1), 1.8 / (v * v + 1)) * free * smooth(0, 0.35, b.settle) * smooth(0.3, 0.17, Math.abs(rel)) * onRoad * smooth(6, 12, v) * sure : 0;
  // help, above about 50 km/h: a held key takes the bend it is steered into and moves the bike steadily across the road, more slowly in bends and near the edge, instead of turning it off the side. Without a key it does nothing.
  const sd = Math.sign(inp.steer), much = Math.abs(inp.steer), fastH = smooth(8, 13, v) * onRoad * sure; let ask = inp.steer * kAsk;
  if (much && fastH) {
    const bend = Math.max(0, -at(b.s + way * v * 0.25, p2).k * way * sd), here = Math.max(0, -p.k * way * sd), side = SIDE * lerp(1, 0.45, smooth(0.002, 0.01, bend)) * lerp(1, 0.05, smooth(-0.2, 1.7, b.lat * way * sd)), most0 = Math.asin(Math.min(0.9, side / v)), out = -rel * sd, full = smooth(most0 * 0.3, most0, out);
    const free0 = Math.min(kAsk, much * Math.min(kAsk, 4 / (v * v)) + bend * Math.min(1, much * 2)), kept = clamp(here - Math.max(0, out - most0) * 1.6 / v, -1.5 / (v * v), much * kAsk); // keep holding on a straight and it becomes a full turn; in a bend the key goes on following the bend
    b.heldT = b.heldS === sd && much > 0.6 ? clamp(b.heldT + (bend + here > 0.003 ? -3 : 1) * DT, 0, 2) : 0; b.heldS = sd; ask = lerp(ask, sd * lerp(free0, kept, full), fastH * smooth(1.2, 0.6, b.heldT));
  } else if (!much) b.heldT = 0; else if (b.heldS !== sd) { b.heldT = 0; b.heldS = sd; }
  const round = help && !b.air ? smooth(0.55, 1, b.heldT) * smooth(6.5, 9, v) : 0; // the rider slows down for it
  if (S.car) ask *= lerp(1.15, 0.55, smooth(6, 34, v)) * (1 + b.hand * 1.5); // CAR: speed-sensitive steering, handbrake adds yaw
  const k = clamp(ask + follow + calm, -kMech * (S.car ? 1 + b.hand : 1), kMech * (S.car ? 1 + b.hand : 1)) * (b.v < 0 ? -1 : 1), kLim = Math.min(Math.tan(S.maxLean) * G, most * 1.02) / (v * v + 0.01) * (1 - Math.min(0.5, Math.abs(b.trick))), kw = clamp(k, -kLim, kLim);
  const target = Math.atan(v * v * kw / G) * smooth(1, 4, v), up = target * b.lean <= 0 || Math.abs(target) < Math.abs(b.lean) * 0.6, // standing it up is quicker than laying it down
     fast = smooth(8, 26, v), rate = S.flick * (1 + 0.35 * sure) * lerp(1, 0.62, fast) * (up ? lerp(1.25, 1.1, fast) : 1), quick = 3.4 + sure * (up ? lerp(3, 0.6, fast) : lerp(1, 0, fast)), want = b.air && b.airT > 0.22 ? 0 : clamp((target - b.lean) * rate, -quick, quick);
  // damped firmly enough that the bike stops upright instead of rocking over to the other side
  b.leanV = damp(b.leanV, want, b.air && b.airT > 0.22 ? 1.2 : Math.max(16, rate * 3.6), DT); b.lean = clamp(b.lean + b.leanV * DT, -1.35, 1.35);
  b.low = damp(b.low, kw, up ? 15 : lerp(9, 5, smooth(2, 8, v)), DT); b.kappa = lerp(b.low, G * Math.tan(clamp(b.lean, -1.2, 1.2)) / Math.max(v * v, 1), smooth(3, 7, v));
  b.steer = damp(b.steer, clamp(Math.atan(b.kappa * (S.lf + S.lr)) - b.slip * 0.95 - b.leanV * 0.035 * smooth(4, 12, v), -0.62, 0.62) * (S.car ? lerp(1, 0.45, smooth(8, 36, v)) + b.hand * 0.35 : 1), 20, DT);

  // ---- help: ease the brakes and throttle at the edge of grip, as a careful rider would
  b.gripT = mu * (1 + 0.15 * sure); b.hold = sure; b.turning = damp(b.turning, Math.abs(inp.steer) * sure * smooth(3, 7, v), Math.abs(inp.steer) > b.turning ? 14 : 3.5, DT); // drive comes back gradually out of the bend
  const share = clamp(v * v * Math.abs(b.kappa) / (b.gripT * G)); if (help && !b.air && !nose) { const room = Math.sqrt(Math.max(0.05, 1 - share * share)); front *= lerp(1, room, help); if (b.spinF < -0.6) front *= Math.max(0.1, 1 - 1.4 * help); const dive = slope(b) - b.pitch - 0.05; if (dive > 0) front *= clamp(1 - dive * 11 * help); if (slope(b) < -0.12) front *= lerp(1, smooth(0.02, 0.22, b.rearT), help); if (b.spinR < -0.8) rear *= 1 - 1.4 * help; }
  // walking it backwards: hold the brake at a standstill
  if (v < 0.35 && rear > 0.3 && b.thr < 0.05 && !b.air && (!S.car || b.running)) b.back += DT; /* CAR: no reverse without engine */ else if (rear < 0.1) b.back = 0; const backing = b.back > 0.55;
  if (backing) { b.v = damp(b.v, S.car ? -5.2 : -1.15, S.car ? 1.6 : 3, DT); front = rear = 0; b.brakeOn = false; } else if (b.v < 0) b.v = damp(b.v, 0, 6, DT) > -0.02 ? 0 : damp(b.v, 0, 6, DT);

  // off the road at a standstill, paddle the front round with the feet; on a bank too steep to climb the bike swings across it
  if (Math.abs(inp.steer) > 0.2) b.lastSide = Math.sign(inp.steer);
  if (help && (!S.car || b.running) && !b.air && v < 1.6 && Math.abs(b.lat) > 4.5 && (b.thr > 0.1 || backing)) { const turn = Math.abs(inp.steer) > 0.2 ? inp.steer : slope(b) > 0.4 && v < 0.6 ? (b.lastSide || 1) * 0.8 : 0; b.m -= turn * 1.1 * (backing ? -1 : 1) * smooth(1.6, 0.8, v) * DT; b.h = b.m - b.slip; }

  // a flat tyre squirms, more the faster it goes
  if (tyres < 1 && !b.air) { const w = (1 - tyres) * 2.5 * smooth(5, 16, v) * Math.sin(b.time * 8.3) * 0.0042; b.m += w; b.h = b.m - b.slip; }
  b.round = round; const v0 = b.v; for (let i = 0; i < SUB && !b.crash; i++) sub(b, S, M, mu, front, rear, help, backing); if (b.crash) return;
  // engine off and the throttle hand forward: walk the bike along with both feet
  const walk = !S.car && !b.running && !b.crank && !b.air && !backing && (inp.throttle || 0) > 0.1 && b.v < 1.7 && b.v >= 0; /* CAR: never pushed/walked; engine off = parked */ b.push = damp(b.push, walk || (backing && b.v < -0.1) ? 1 : 0, 7, DT); if (walk) { b.gear = 0; const top = 1.5 * (1 - 0.7 * smooth(0.05, 0.16, slope(b))); if (b.v < top) b.v = Math.min(top, v0 + 1.4 * DT); }
  if (S.car && !b.running && !b.crank && Math.abs(b.v) < 0.45) { b.v = damp(b.v, 0, 9, DT); if (Math.abs(b.v) < 0.02) b.v = 0; b.push = 0; } /* CAR: handbrake holds it parked, no gravity creep */
  b.acc = damp(b.acc, (b.v - v0) / DT, 10, DT); b.stopped = damp(b.stopped, Math.abs(b.v) < 1.1 || backing || (walk && b.v < 1.7) ? 1 : 0, 7, DT); b.odo += Math.abs(b.v) * DT; b.fx = b.acc;

  // ---- falls
  if (sure > 0.9) { // help: the rider catches the bike when it tips or slides. Only a hard crash, water or the end of the land brings it down
    const tip = b.pitch - slope(b); if (!b.air && Math.abs(b.trick) < 0.02 && Math.abs(tip) > 0.5) { b.pitch = damp(b.pitch, slope(b) + Math.sign(tip) * 0.3, 10, DT); b.pitchV *= 0.7; } b.wash = 0; b.slip = clamp(b.slip, -0.5, 0.5);
  }
  const relPitch = b.pitch - slope(b), held = help && Math.abs(b.trick) > 0.02; if (!held && !b.air && relPitch > (sure > 0.9 ? 9 : help && v < 4 ? 1.6 : 1.05)) return void crash(b, 'loop'); if (!held && !b.air && relPitch < (sure > 0.9 ? -9 : -0.95)) return void crash(b, 'stoppie');
  if (!b.air && sure <= 0.9 && !S.car) { const lost = (b.spinF < -1 && Math.abs(b.lean) > 0.14 && v > 3.5) || share > 1.14; b.wash = lost ? b.wash + DT * (b.spinF < -1 ? 1.5 : 1) : Math.max(0, b.wash - DT * 2); if (b.wash > lerp(0.3, 0.7, help) || Math.abs(b.slip) > 1.05) return void crash(b, 'lowside'); }
  if (gR.water > 0.55 || gF.water > 0.8) return void crash(b, 'water');
  if (b.x < EDGE.x0 || b.x > EDGE.x1 || b.z < EDGE.z0 || b.z > EDGE.z1) { say(b, 'edge'); return rescue(b); }

  // ---- remember good places to come back to
  b.spotT += DT; if (b.spotT > 0.4 && !b.air && !gR.water && !gF.water && v > 1 && Math.abs(b.lean) < 0.5 && Math.abs(slope(b)) < 0.42 && b.surf !== 'mud' && b.surf !== 'bush' && b.wash === 0) { const l = b.spots[b.spots.length - 1]; if ((!l || Math.hypot(l.x - b.x, l.z - b.z) > 7) && clear(b.x, b.z, 1.1)) { b.spots.push({ x: b.x, z: b.z, h: b.h }); if (b.spots.length > 12) b.spots.shift(); b.spotT = 0; } }
}
/** Wheelies and stoppies. b.trick is the angle the rider is holding above (+) or below (-) the ground line; it always moves smoothly.
 *  With help the rider balances it for as long as the button is held. Without help a wheelie keeps rising: let go or touch the rear brake in time. */
function tricks(b, up, nose, rear, v, help) { if (b.spec.car) { up = nose = false; } // cars do not wheelie
  const upright = smooth(0.8, 0.4, Math.abs(b.lean)); let goal = 0, rate = 3.4; // setting down
  if (up) { goal = (help ? 0.56 + 0.1 * b.thr + 0.018 * Math.sin(b.time * 2.3) : 1.3) * smooth(1.8, 4, v) * upright * (1 - 0.75 * rear); rate = help ? 3 : 0.95; } else if (nose) { goal = -(0.44 + 0.012 * Math.sin(b.time * 2.9)) * smooth(0.8, 3.2, v) * upright; rate = 3.6; }
  if (b.air && b.airT > 0.2) goal = 0; b.trickV = damp(b.trickV, clamp((goal - b.trick) * rate, -1.5, 1.7), 9, DT); b.trick += b.trickV * DT; if (!goal && Math.abs(b.trick) < 0.004 && Math.abs(b.trickV) < 0.03) b.trick = b.trickV = 0;
  const kind = b.trick > 0.16 ? 1 : b.trick < -0.13 ? -1 : 0; if (kind) { if (b.trickKind !== kind) b.trickM = b.trickS = 0; b.trickKind = kind; b.trickM += v * DT; b.trickS += DT; } else if (b.trickKind) { say(b, 'trick', { kind: b.trickKind > 0 ? 'wheelie' : 'stoppie', m: b.trickM, s: b.trickS }); b.trickKind = 0; }
}
/** Angle of the ground under the wheels, radians. */
const slope = b => Math.atan(b.slope || 0);
/** Help between trees: a nudge round a trunk that is straight ahead. The rider's own steering picks the side. */
function dodge(b, inp, v, most) {
  if (Math.abs(b.lat) < 4.5 || v < 1.2) return 0; const reach = Math.min(13, 2.5 + v * 1.1), k = b.kappa; let h = b.m, x = b.x, z = b.z;
  for (let d = 0.7; d < reach; d += 0.7) {
    h -= k * 0.7; x += Math.sin(h) * 0.7; z += Math.cos(h) * 0.7; const c = hit(x, z, 0.62); if (!c || c.o.r === undefined) continue;
    const off = -(c.o.x - b.x) * Math.cos(b.m) + (c.o.z - b.z) * Math.sin(b.m), ahead = Math.max(1.2, (c.o.x - b.x) * Math.sin(b.m) + (c.o.z - b.z) * Math.cos(b.m)), side = Math.abs(inp.steer) > 0.2 ? Math.sign(inp.steer) : off > 0 ? -1 : 1; // off + = trunk to the right
    const need = 2 * Math.max(0, c.o.r + 0.75 - off * -side) / (ahead * ahead); return side * Math.min(need * 1.5, most / (v * v + 6)) * (1 - Math.abs(inp.steer) * 0.5);
  }
  return 0;
}

function gearbox(b, inp, env) {
  const S = b.spec, auto = env.gearbox === 'auto' || !env.gearbox, own = env.gearbox === 'clutch', v = Math.abs(b.v), n = rpm(b), q = revs(S); b.sinceShift += DT; b.cut = Math.max(0, b.cut - DT);
  if (b.shift > 0) { b.shift += DT; if (b.shift > 0.07 && b.shiftTo >= 0) { const from = b.gear; b.gear = b.shiftTo; b.shiftTo = -1; b.locked = false; b.sinceShift = 0; say(b, 'shift', { from, to: b.gear, rpm: n, thr: inp.throttle || 0 }); if (from > b.gear && b.gear && b.running) b.we = Math.max(b.we, Math.min(v / S.rR * S.gears[b.gear - 1], S.redline / RPM) * 0.96); } if (b.shift > 0.15) b.shift = 0; } // a blip matches revs on the way down
  else if (auto && b.running && !b.air) {
    const top = S.gears.length, th = inp.throttle || 0, up = lerp(4300 * q, S.redline - 250 * q, th ** 1.2), dn = lerp(2500 * q, 5300 * q, th), low = b.gear > 1 ? n * S.gears[b.gear - 2] / S.gears[b.gear - 1] : 0;
    if (b.gear === 0) { if (th > 0.04) change(b, 1); } else if (v < 0.4 && th < 0.02 && b.sinceShift > 1.2 && !inp.steer) { if (b.gear > 1) { b.gear = 1; } else if (b.stopped > 0.98 && b.sinceShift > 1.5) change(b, 0); }
    else if (b.locked && n > up && b.gear < top && b.sinceShift > 0.45 && Math.abs(b.spinR) < 2) change(b, b.gear + 1); else if (b.gear > 1 && n < dn && low < S.redline * 0.88 && b.sinceShift > 0.35) change(b, b.gear - 1);
  }
  // clutch: how firmly the plates are pressed, 0..1
  let c; if (own) c = 1 - smooth(0.12, 0.88, inp.clutch || 0); else { const grab = smooth((S.car ? 1200 : 1650) + 1300 * b.thr, (S.car ? 2600 : 3500) + 2300 * b.thr, n) * (S.car ? 1 : q) + (S.car ? 0 : smooth((1650 + 1300 * b.thr) * q, (3500 + 2300 * b.thr) * q, n) * 0); c = b.locked ? (n < 1500 ? 0 : 1) : v / S.rR * (ratio(b) || 1) * RPM > 2300 * q ? 1 : grab * 0.85; if (b.v < -0.05) c = 0; }
  if (b.shift > 0) c = 0; else if (b.sinceShift < 0.16 && !own) c = Math.min(c, b.sinceShift / 0.16); b.clutch = b.gear ? c : 0;
}

/** Grip at one wheel. want = force asked for along the road, cap = what the tyre can give, spin = wheel speed minus road speed. */
function tyre(want, cap, spin, inertia, v) {
  if (Math.abs(spin) < 1e-6) { if (Math.abs(want) <= cap) return [want, 0]; const f = Math.sign(want) * cap * KIN; return [f, clamp((want - f) / inertia * dt, -Math.max(v, 0), 60)]; }
  const f = Math.sign(spin) * cap * KIN; let n = spin + (want - f) / inertia * dt; if (n * spin <= 0) n = 0; return [f, clamp(n, -Math.max(v, 0), 60)];
}

function sub(b, S, M, mu, front, rear, help, backing) {
  const sh = Math.sin(b.h), ch = Math.cos(b.h), L = S.lf + S.lr, sp = Math.sin(b.pitch), cp = Math.cos(b.pitch);
  ground(b.x + sh * S.lf, b.z + ch * S.lf, gF); ground(b.x - sh * S.lr, b.z - ch * S.lr, gR); if (b.running && b.fuel <= 0) stop(b, 'fuel');
  if (gF.y - (b.y + sp * S.lf) > 0.62 && b.v > 2.5) { if (b.hold <= 0.9) return void crash(b, 'edge'); if (b.bumpT <= 0) { b.bumpT = 0.35; say(b, 'bump', { v: b.v * 0.6, kind: 'edge' }); b.v = Math.max(2.4, b.v * 0.55); } } // rode into a bank too steep to climb

  // ---- springs. Compression is measured from the resting position; each wheel leaves the ground at full droop.
  const load = (g, arm, stat, c0) => { const c = clamp(g.y - (b.y + sp * arm), -S.droop - 1, 0.4), cd = clamp((c - c0) / dt, -3.5, 2.6), k = stat / S.droop; return [c, c <= -S.droop ? 0 : Math.max(0, stat + k * c + S.damp * cd * (cd > 0 ? 0.8 : 1.15) + Math.max(0, c - S.travel) * 95000)]; };
  const [cF, nF] = load(gF, S.lf, M * G * S.lr / L, b.cF), [cR, nR] = load(gR, -S.lr, M * G * S.lf / L, b.cR); b.cF = cF; b.cR = cR; b.nF = nF; b.nR = nR; b.rearT = damp(b.rearT ?? 0.5, nR / (M * G), 30, dt); b.loadT = damp(b.loadT ?? 1, (nF + nR) / (M * G), 6, dt);
  const down = nF + nR > 0, touchd = b.air && down; b.surf = nR > 0 || !down ? gR.surf : gF.surf; b.s = gR.s; b.lat = gR.lat; b.d = gR.d;
  b.slope = damp(b.slope || 0, clamp((gF.y - gR.y) / L, -1.4, 1.4), 40, dt);

  // ---- engine, clutch, gearbox
  let force = 0, extra = 0; const R = ratio(b), wg = (b.v + b.spinR) / S.rR * R, n = rpm(b); let te = 0;
  if (b.running) { const relP = b.pitch - Math.atan(b.slope); let t = b.shift > 0 ? 0 : b.thr; if (help && !b.air) { const lift = 0.1 + 0.14 * smooth(0.12, 0.35, Math.abs(slope(b))); if (relP > lift && b.trick < 0.01) t *= clamp(1 - (relP - lift) * 9 * help - b.pitchV * 0.25 * help); t *= 1 - 0.7 * b.turning; if (b.spinR > 1.2) t *= clamp(1 - (b.spinR - 1.2) * 0.35 * help, 0.12); }
    if (n > S.limit && b.cut <= 0) { b.cut = 0.055; say(b, 'limiter'); } if (b.cut > 0) t = 0;
    const idle = clamp((S.idle - n) / 260, 0, 1) * (own(b) && b.locked ? 0.35 : 1), pull = S.drag + S.dragRise * n; te = b.cut > 0 ? -pull : lerp(-pull, torqueAt(S, n), Math.max(t, idle * 0.5)); if (n > S.idle * 1.05 || t > 0) te += 0; else te += idle * 6; }
  else te = -(9 + n * 0.002) * (b.crank > 0 ? 0 : 1);
  b.load = te; const cap = b.clutch * S.clutch;
  if (!R || cap < 0.5 || backing) { b.locked = false; if (b.crank <= 0) b.we = Math.max(0, b.we + te / S.flywheel * dt); if (b.running && b.we < S.idle / RPM) b.we = S.idle / RPM; } // CAR: idle floor follows the spec
  else if (b.locked && Math.abs(te) <= cap) { force = te * R * (te > 0 ? S.eff : 1 / S.eff) / S.rR; extra = S.flywheel * R * R / (S.rR * S.rR); b.we = Math.max(0, wg); }
  else { b.locked = false; const d0 = b.we - wg, tc = (Math.sign(d0) || 1) * cap; force = tc * R * S.eff / S.rR; b.we = Math.max(0, b.we + (te - tc) / S.flywheel * dt); if ((b.we - wg) * d0 <= 0) { b.we = Math.max(0, wg); b.locked = true; } }
  if (b.running && b.we * RPM < 620 && own(b)) { stop(b, 'stall'); }

  // ---- tyres: turning uses up grip first, driving and braking share the rest
  const turn = M * b.v * b.v * Math.abs(b.kappa), capF = mu * nF, capR = mu * nR * (S.car ? 1 - b.hand * 0.55 : 1), uF = capF > 1 ? clamp(turn * S.lr / L / capF * mu / b.gripT, 0, 1.5) : 0, uR = capR > 1 ? clamp(turn * S.lf / L / capR * mu / b.gripT, 0, 1.5) : 0, room = u => Math.sqrt(Math.max(0.06, 1 - u * u));
  const rolling = b.v > 0.02 ? 1 : 0, safe = b.hold * (b.skid ? 0.6 : 1), bF = lerp(front * S.brakeF, Math.min(front * S.brakeF, capF * room(uF) * 0.93), b.hold), bR = lerp(rear * S.brakeR, Math.min(rear * S.brakeR, Math.max(0, capR * room(uR) * 0.93 + Math.min(0, force))) * (b.spinR < -0.3 ? 0 : 1), safe); let fF = 0, fR = 0;
  [fF, b.spinF] = nF > 0 ? tyre(-bF * rolling, capF * room(uF), b.spinF, 7, b.v) : [0, bF > 0 ? Math.max(-b.v, b.spinF - bF / 7 * dt * rolling) : damp(b.spinF, 0, 1, dt)];
  if (b.hold && nR > 0) { const g = capR * room(uR) * 0.94; force = lerp(force, clamp(force, -g, g), b.hold); } // help: the engine never pushes or drags harder than the rear tyre can hold
  if (nR > 0) [fR, b.spinR] = tyre(force - bR * (b.v + b.spinR > 0.02 ? 1 : 0), capR * room(uR), b.spinR, 8 + extra, b.v); else b.spinR = clamp(b.spinR + (force - bR * (b.v + b.spinR > 0.05 ? 1 : 0)) / (8 + extra) * dt, -b.v, 45);
  if (backing) fF = fR = 0;

  // ---- forward motion
  const share = clamp((nF + nR) / (M * G), 0, 1.6), air = 0.5 * RHO * S.cda * b.v * Math.abs(b.v), roll = b.v > 0.02 ? (ROLL[b.surf] + 0.05 * (1 - b.airF) + 0.06 * (1 - b.airR)) * (nF + nR) * (b.surf === 'bush' ? smooth(0, 5, b.v) + 0.3 : 1) : 0, inert = M + (nR > 0 && b.spinR === 0 ? extra : 0);
  const inc = Math.sin(Math.atan(b.slope)), pull = b.round * 7.5 * (nF + nR > 0 ? 1 : 0) + b.hold * 24 * smooth(0.06, 0.4, Math.max(gF.water || 0, gR.water || 0)) * smooth(0.8, 3, b.v) + G * (help && Math.abs(inc) > 0.26 ? Math.sign(inc) * (0.26 + (Math.abs(inc) - 0.26) * lerp(1, 0.25, help)) : inc) * share, // help: steep banks pull less
     push = (fF + fR - air - roll) / inert; let nv = b.v + (push - pull) * dt;
  const hold = (bF + bR + (b.locked ? 60 : 0) + (S.car && !b.running && !b.crank ? 1e7 : b.stopped > 0.5 && (b.thr < 0.05 || !b.gear) ? 700 : 0)) / M; /* CAR: parked handbrake */ if (!backing && b.v >= 0 && nv < 0) nv = 0; if (b.v < 0.06 && nv < 0.12 && hold > Math.abs(pull) && force < 60 && !backing) nv = 0; // brakes, or a foot on the ground, hold it on a hill
  b.v = nv;

  // ---- heave and pitch
  b.vy += ((nF + nR) / M - G) * dt; b.y += b.vy * dt;
  const armF = S.lf * cp + S.hcg * sp, armR = S.lr * cp - S.hcg * sp, hc = S.hcg * cp + S.lr * sp; let tq = nF * armF - nR * armR + (fF + fR) * hc * (nF > 0 ? 0.72 : 1); // some of the weight shift goes through the chain and fork, not the springs
  if (!down) { const goal = help ? clamp(Math.atan(b.slope) * 0.7 + 0.03, -0.5, 0.5) : b.pitch, body = (b.thr * 26 - (front + rear) * 34) * (help ? 0.4 : 1); tq += (goal - b.pitch) * 420 * help - b.pitchV * 300 * help + body; } else {
    tq -= b.pitchV * 30; if (S.car) tq += clamp(b.acc, -9, 7) * M * 0.55; const off = slope(b) - b.pitch, steep = help * Math.max(smooth(0.12, 0.35, Math.abs(slope(b))), smooth(0.3, 0.55, Math.abs(off)) * smooth(6, 3, b.v)); // on a steep bank the rider moves back or forward to keep both wheels down
    if (steep) tq += steep * ((off - clamp(off, -0.05, 0.05)) * 9000 - b.pitchV * 560);
  }
  if (down && b.trick) { const w = smooth(0, 0.1, Math.abs(b.trick)), hold = S.inertia * (90 * (slope(b) + b.trick - b.pitch) + 17 * (b.trickV - b.pitchV)); tq = lerp(tq, hold, w); if (b.trick < -0.06) b.spinR = 0; }
  b.pitchV = clamp(b.pitchV + tq / S.inertia * dt, -6, 6); b.pitch += b.pitchV * dt;

  // ---- air time and landings
  if (!down) { if (!b.air) { b.airT += dt; if (b.airT > 0.05) { b.air = true; b.apex = 0; say(b, 'takeoff', { v: b.v }); } } else { b.airT += dt; b.apex = Math.max(b.apex, b.y - Math.max(gF.y, gR.y)); } }
  else if (touchd) { const fall = Math.max(0, (nF > 0 && nR > 0 ? (gF.y - gR.y) / L * b.v : b.slope * b.v) - b.vy); b.air = false; const tilt = b.pitch - Math.atan(b.slope); if (b.airT > 0.16) say(b, 'land', { fall, airT: b.airT, apex: b.apex }); if (b.hold > 0.9 && fall < 17) { b.v *= 1 - 0.35 * smooth(4, 14, fall) - 0.2 * smooth(0.5, 1.2, Math.abs(tilt)); b.lean *= 0.5; b.leanV = 0; b.pitchV = -tilt * 5; } else if (fall > 9.5 || (b.airT > 0.3 && !(help && b.v < 4) && (tilt < -0.62 || tilt > 0.95 || Math.abs(b.lean) > 0.8))) return void crash(b, 'landing'); b.airT = 0; } else b.airT = 0;

  // ---- turning: the course bends with grip, and the tail steps out when the rear tyre is overloaded
  if (down) { const top = b.gripT * G * clamp(Math.max(share, b.loadT * 0.85), 0, 1.6) * (b.spinF < -1 ? 0.35 : 1); let k = b.kappa; const v2 = b.v * b.v; if (v2 * Math.abs(k) > top) k = Math.sign(k) * top / v2; b.m -= k * b.v * dt;
    const loose = Math.abs(b.spinR) > 0.8 || (S.car && b.hand > 0.4) ? 1 : 0, over = Math.max(0, uR - 0.96) * 3 * (1 - b.hold), sd = clamp(b.lean * 9, -1, 1); const kick = (loose * (0.16 + uR * 1.9) + over) * smooth(1.5, 6, b.v) * (1 - 0.6 * b.hold * (1 - b.hand)) * (1 + b.hand * 1.6), lim = S.car ? (b.hand > 0.3 ? 0.85 : 0.12) : help ? lerp(0.8, 0.12, b.hold) : 2;
    const was = b.slip; if (kick > 0 && Math.abs(b.slip) < lim) b.slip += sd * kick * dt; else b.slip = damp(b.slip, 0, loose ? 1.2 : 5.5, dt); if (!help && Math.abs(was) > 0.5 && !loose && Math.abs(b.lean) > 0.35 && b.v > 9) return void crash(b, 'highside', -Math.sign(b.lean)); }
  b.h = b.m - b.slip; b.side = b.slip * b.v; b.x += Math.sin(b.m) * b.v * dt; b.z += Math.cos(b.m) * b.v * dt;
  b.wheelF += (b.v + b.spinF) / S.rF * dt; b.wheelR += (b.v + b.spinR) / S.rR * dt;

  // ---- solid things: tree trunks, walls, houses
  for (const o of [0.62, -0.55]) { const c = hit(b.x + sh * o, b.z + ch * o, c0(b)); if (c && !(c.o.kind === 'wall' && b.y - gR.y > 1)) bounce(b, c.n, c.e, c.o.kind || 'tree', 0, c.o.r !== undefined && help); if (b.crash) return; }
}
const inpSteer = b => b.steerIn || 0;
const own = b => b.ownClutch, c0 = b => (Math.abs(b.lat) > 4.5 ? 0.22 : 0.3); // between trees the bars are turned and tucked in

/** Push out of a contact with normal n and depth e. vn0 = speed of the other thing along n. */
export function bounce(b, n, e, kind, vn0, round = 0) {
  b.x += n.x * e; b.z += n.z * e; const vx = Math.sin(b.m) * b.v, vz = Math.cos(b.m) * b.v, vn = vx * n.x + vz * n.z - vn0; if (vn >= 0) return;
  const f = -vn; if (round && f < 4.5) { // help: a slow nudge into a trunk scrapes round it instead of stopping dead
    const r = n.x * -Math.cos(b.h) + n.z * Math.sin(b.h), turn = Math.sign(r || b.steer || 1); b.m -= turn * 0.05 * round; b.h = b.m - b.slip; b.v = Math.max(Math.min(b.v, 1.2), b.v * (1 - clamp(f * 0.03))); if (f > 1.2 && b.bumpT <= 0) { b.bumpT = 0.35; say(b, 'bump', { v: f, kind }); } return; }
  if (f > lerp(round ? 6.5 : 5.2, HARD, b.hold)) { if (crash(b, kind, -Math.sign(n.x * Math.cos(b.h) - n.z * Math.sin(b.h)) || 1)) { b.crashF = n.x * Math.sin(b.h) + n.z * Math.cos(b.h); b.crashL = n.x * Math.cos(b.h) - n.z * Math.sin(b.h); } return; } // the rider lands on the open side
  const k = 1.12, tx = vx - vn * n.x * k, tz = vz - vn * n.z * k, v2 = Math.hypot(tx, tz) * (1 - clamp(f * 0.05)); if (Math.abs(b.v) > 0.3) { const along = tx * Math.sin(b.h) + tz * Math.cos(b.h); if (along > 0 && v2 > 0.4) { const m = Math.atan2(tx, tz); b.m = b.m + wrapPi(m - b.m) * 0.75; b.h = b.m; b.slip = 0; b.v = v2; } else b.v = 0; } else b.v = 0;
  if (f > 0.7 && b.bumpT <= 0) { b.bumpT = 0.35; say(b, 'bump', { v: f, kind }); }
}

function crashStep(b, env) {
  const t0 = b.crash, S = b.spec; b.crash += DT; b.thr = 0; b.clutch = 0; b.brakeOn = false; const mu = b.surf === 'mud' ? 0.65 : b.surf === 'tar' ? 0.52 : 0.6;
  b.v = Math.max(0, Math.abs(b.v) - (b.y > gR.y + 0.25 ? 0.3 : mu * G) * DT); b.crashSpin = damp(b.crashSpin, 0, 1.6, DT); b.h = wrapPi(b.h + b.crashSpin * DT * smooth(0, 4, b.v)); b.wheelR += b.v / S.rR * DT * 0.6; b.wheelF += b.v / S.rF * DT * 0.6;
  b.x += Math.sin(b.m) * b.v * DT; b.z += Math.cos(b.m) * b.v * DT; for (let i = 0; i < 2; i++) { const c = hit(b.x, b.z, 0.55); if (c) { b.x += c.n.x * c.e; b.z += c.n.z * c.e; b.v *= 0.35; } }
  const sh = Math.sin(b.h), ch = Math.cos(b.h); ground(b.x + sh * S.lf, b.z + ch * S.lf, gF, b.s); ground(b.x - sh * S.lr, b.z - ch * S.lr, gR, b.s); b.s = gR.s; b.lat = gR.lat; b.d = gR.d; b.surf = gR.surf;
  const L = S.lf + S.lr, y = Math.max((gF.y * S.lr + gR.y * S.lf) / L, gR.y - 0.4); if (b.y > y + 0.02) { b.vy -= G * DT; b.y = Math.max(y, b.y + b.vy * DT); } else { b.y = damp(b.y, y, 25, DT); b.vy = 0; } b.air = false; b.airT = 0;
  b.pitch = damp(b.pitch, Math.atan2(gF.y - gR.y, L), 9, DT); b.pitchV = 0; b.lean = damp(b.lean, S.car ? 0 : b.crashSide * 1.22, 7, DT); /* CAR: stays on its wheels */ b.leanV = 0; b.slip = 0; b.spinF = b.spinR = 0; b.cF = damp(b.cF, 0, 8, DT); b.cR = damp(b.cR, 0, 8, DT); b.kappa = 0;
  if (S.car) { // CAR (GTA-style): stays on its wheels, driver seated, engine running.
    // Brief slide/spin while it sheds speed, then control returns in place — no fall,
    // no ejection, no teleport. Only water / off-the-edge still recover to the road.
    if (b.running) b.we = damp(b.we, S.idle / RPM, 3, DT); else b.we = damp(b.we, 0, 4, DT);
    const stranded = b.crashKind === 'water' || b.crashKind === 'edge';
    if (stranded ? b.crash >= 1.2 : (b.crash > 0.85 || (b.crash > 0.4 && b.v < 0.4))) {
      if (stranded) recover(b, env);
      else { b.crash = 0; b.crashSpin = 0; b.grace = 1.2; b.m = b.h; b.slip = 0; say(b, 'recover'); }
    }
    return;
  }
  if (b.running) { b.we = damp(b.we, 700 / RPM, 3, DT); if (b.crash > 0.6) stop(b, 'fall'); } else b.we = damp(b.we, 0, 4, DT); if (t0 < CRASH_TIME && b.crash >= CRASH_TIME) recover(b, env);
}
/** Stand up again at the last good place before the fall. */
export function recover(b, env = {}) {
  const x = b.x, z = b.z; let q = null; for (let i = b.spots.length - 1; i >= 0; i--) { const s = b.spots[i]; if (Math.hypot(s.x - x, s.z - z) > 6 && clear(s.x, s.z, 1)) { q = s; b.spots.length = i + 1; break; } }
  if (q) standAt(b, q.x, q.z, q.h); else toRoad(b); b.grace = 2.6; ready(b, env); say(b, 'recover');
}
/** The way out of anywhere: back to the nearest stretch of road, on the correct side. */
export function rescue(b, env = {}) { toRoad(b); b.spots.length = 0; b.grace = 2.6; ready(b, env); say(b, 'recover'); }
function toRoad(b) { const q = project(b.x, b.z), r = roadOf(q.s), s = clamp(q.s, r.from, r.to); at(s, p); const way = Math.cos(wrapPi(b.h - p.h)) >= 0 ? 1 : -1; for (let i = 0; i < 30; i++) for (const e of [i, -i]) { const t = clamp(s + e * 2, r.from, r.to), l = -1.3 * way; place(t, l, p); if (clear(p.x, p.z, 1)) return stand(b, t, l, way); } stand(b, s, -1.3 * way, way); }
/** With the automatic box the engine is running again after a fall; otherwise the rider restarts it. */
function ready(b, env) { b.gear = 0; b.shift = 0; b.crank = 0; if (env.gearbox !== 'clutch' && b.key && !b.kill && b.fuel > 0) { b.running = true; b.we = b.spec.idle / RPM; } }
export { touch };
