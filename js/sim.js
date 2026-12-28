// One session in the world: car, traffic and contact between them, stepped together at 60 Hz. Browser and tests share this.
import { makeBike, step, bounce, crash, rescue, DT, HARD } from './physics.js?v=car3';
import { makeTraffic, rainAt, HALF } from './course.js?v=car3';
import { carSpec } from './car-specs.js?v=car3';
import { touch } from './world.js?v=car3';
import { place } from './route.js?v=car3';
import { lerp, damp } from './math.js?v=car3';
import { makeBackfire } from './backfire.js?v=car3';
import { makeRevs } from './revs.js?v=car3';
import { makeNeeds } from './needs.js?v=car3';
import { makePolice } from './police.js?v=car3';
import { makeFoot } from './foot.js?v=car3';
import { soft } from './needs.js?v=car3';
import { RATE, START, restFor } from './clock.js?v=car3';

export const idle = () => ({ throttle: 0, front: 0, rear: 0, clutch: 0, steer: 0, key: false, start: false, kill: false, up: false, down: false, light: false, left: false, right: false, horn: false, rescue: false, use: false, leave: false, wheelie: false, stoppie: false });
export function makeRide({ bike: id, car, help = 0.6, assist = 0, gearbox = 'auto', s, lat, dice } = {}) {
  const spec = carSpec(car ?? id ?? 'sultan'), bike = makeBike(spec, s, lat), traffic = makeTraffic(), fire = makeBackfire(spec, dice), revs = makeRevs(spec, dice), needs = makeNeeds(dice), police = needs.police = makePolice(dice), foot = makeFoot(), others = [], mine = { s: 0, lat: 0, v: 0, scare: false }, n = { x: 0, z: 0 }, o = {}, box = {}; let resc = false;
  const ride = { others, bike, foot, traffic, fire, revs, needs, police, env: { revs: true, nails: true, wet: 0, help, assist, gearbox }, acc: 0, time: 0,
    /** The clock. shared: the lobby sets it; passes: false holds it still. */ day: { min: START, shared: false, passes: true },
    /** Everybody rests: the hours go by at once. */
    night(min) { needs.purse?.body.pass(min, foot.bed); if (!ride.day.shared && ride.day.passes) ride.day.min += min; foot.up(bike, 'woke'); },
    /** Where the player is: on foot, on a friend's bike, or on their own. */ get here() { return foot.away ? foot : bike; },
    /** What the action button and its progress show now: { job, offer, gift, door }. */
    task() {
      const F = foot, P = needs.purse; if (F.away) return { job: F.job, offer: F.job ? null : F.offer(bike), gift: null, door: F.door(bike) }; const job = needs.job, gift = job || bike.crash ? null : needs.gift?.(); let offer = job || bike.crash ? null : needs.offer(bike);
      const door = P && !job ? F.door(bike, police) : ''; if (!job && !offer && !gift && door && soft(bike)) offer = { kind: 'off' }; return { job, offer, gift, door };
    },
    tick(inp, out) {
      if (!ride.day.shared && ride.day.passes) ride.day.min += DT * RATE;
      const ev = bike.events; ev.length = 0; if (foot.away) { afoot(inp, ev); if (out) for (const e of ev) out.push(e); return; }
      { const use = inp.use && !foot.use, leave = inp.leave && !foot.leave; foot.use = Boolean(inp.use); foot.leave = Boolean(inp.leave); foot.resc = Boolean(inp.rescue); if (use || leave) { const T = ride.task(); if ((leave && T.door) || (use && T.offer?.kind === 'off')) { foot.off(bike); needs.held = true; ride.time += DT; if (out) for (const e of ev) out.push(e); return; } } }
      bike.ownClutch = ride.env.gearbox === 'clutch'; if (inp.rescue && !resc && bike.crash === 0) rescue(bike, ride.env); resc = inp.rescue;
      const rain = rainAt(bike.s); ride.env.wet = damp(ride.env.wet, rain, rain > ride.env.wet ? 0.6 : 0.12, DT); bike.revIn = revs.step(bike, inp, ride.env.revs && !(needs.purse && police.near(bike)), fire); step(bike, inp, ride.env); needs.step(bike, inp, ride.env); if (ev.some(e => e.type === 'jobEnd' && e.kind === 'room' && e.done)) { foot.off(bike); foot.lie(bike, 1); } fire.step(bike, ev); traffic.step(DT, bike, ev.some(e => e.type === 'horn'), others); ev.push(...traffic.events); ride.time += DT; contacts(); if (needs.purse) { police.step(bike, needs.purse, ev); needs.purse.step(bike, ev); } bike.parcel = Boolean(needs.purse?.parcel); if (out) for (const e of ev) out.push(e);
    },
    /** Feed any frame time; runs whole 60 Hz steps and returns the leftover fraction for smooth drawing. */
    advance(frame, inp, out, before) { ride.acc += Math.min(frame, 0.1); while (ride.acc >= DT - 1e-9) { before && before(); ride.tick(inp, out); ride.acc -= DT; } return Math.max(0, ride.acc / DT); } };
  needs.time = () => ride.day.min; foot.service = () => needs.service(foot); foot.serve = o => needs.serve(o); foot.body = () => needs.purse?.body || null;
  /** One step while the rider is off their own bike, which stands where they left it. */
  function afoot(inp, ev) {
    foot.step(bike, inp, needs.purse); needs.held = Boolean(inp.use); resc = Boolean(inp.rescue); const rain = rainAt(foot.s); ride.env.wet = damp(ride.env.wet, rain, rain > ride.env.wet ? 0.6 : 0.12, DT); mine.s = bike.s; mine.lat = bike.lat; traffic.step(DT, foot, false, [...others, mine]); ev.push(...traffic.events); ride.time += DT; needs.purse?.step(foot, ev);
    if (foot.mode === 'walk' && !foot.job) for (const t of traffic.tuks) if (Math.abs(t.s - foot.s) < 6 + t.half && foot.d < 12) { const [w, l] = t.bus ? HALF.bus : HALF.tuk; place(t.s, t.lat, o); Object.assign(box, { x: o.x, z: o.z, h: o.h, w, l }); foot.clearOf(box); }
  }
  function contacts() {
    if (bike.crash > 0 || bike.grace > 0) return; const sh = Math.sin(bike.h), ch = Math.cos(bike.h);
    const test = (s, lat, w, l, turn, kind, vs, thing) => { place(s, lat, o); box.x = o.x; box.z = o.z; box.h = o.h + turn; box.w = w; box.l = l; for (const f of [0.62, -0.55]) { const e = touch(box, bike.x + sh * f, bike.z + ch * f, 0.32, n); if (!e) continue; const vn = vs * (Math.sin(o.h) * n.x + Math.cos(o.h) * n.z), was = bike.crash; bounce(bike, n, e, kind, vn); if (kind === 'cow') thing.spook = 3; else if (bike.crash > was || vs) thing.cur *= 0.3; if (bike.crash) return; } };
    for (const f of others) if (f.solid) nudge(f, sh, ch); if (bike.crash) return;
    for (const c of traffic.cows) if (Math.abs(c.s - bike.s) < 6 && bike.d < 12) test(c.s, c.lat, 1.05, 0.34, 0, 'cow', 0, c);
    for (const t of traffic.tuks) if (Math.abs(t.s - bike.s) < 6 + t.half && bike.d < 12) { const [w, l] = t.bus ? HALF.bus : HALF.tuk; test(t.s, t.lat, w, l, 0, t.bus ? 'bus' : 'tuktuk', t.cur, t); }
  }
  /** Another rider's bike: lean on it and both drift apart. Only a hard hit knocks anybody down. Each player moves their own bike. */
  function nudge(f, sh, ch) {
    if (Math.abs(f.x - bike.x) > 3 || Math.abs(f.z - bike.z) > 3 || Math.abs(f.y - bike.y) > 1.2) return; const fs = Math.sin(f.h), fc = Math.cos(f.h); let best = null;
    for (const a of [0.66, 0, -0.6]) for (const c of [0.66, 0, -0.6]) { const x = bike.x + sh * a - f.x - fs * c, z = bike.z + ch * a - f.z - fc * c, d = Math.hypot(x, z), e = 0.6 - d; if (e > 0 && (!best || e > best.e)) best = { e, x: d > 0.01 ? x / d : ch, z: d > 0.01 ? z / d : -sh }; }
    if (!best) return; const vn = (Math.sin(bike.m) * bike.v - Math.sin(f.m) * f.v) * best.x + (Math.cos(bike.m) * bike.v - Math.cos(f.m) * f.v) * best.z; if (vn < -lerp(7.5, HARD, bike.hold)) return void crash(bike, 'rider', Math.sign(best.x * ch - best.z * sh) || 1);
    bike.x += best.x * best.e * 0.5; bike.z += best.z * best.e * 0.5; if (vn >= 0) return; const along = best.x * sh + best.z * ch, across = best.x * ch - best.z * sh; bike.v -= vn * along * 0.6; if (Math.abs(bike.v) > 2) { const t = -vn * across * 0.5 / Math.abs(bike.v); bike.m += Math.max(-0.05, Math.min(0.05, t)); bike.h = bike.m - bike.slip; } if (vn < -1 && bike.bumpT <= 0) { bike.bumpT = 0.4; bike.events.push({ type: 'bump', v: -vn, kind: 'rider' }); }
  }
  return ride;
}
export { crash, restFor };
