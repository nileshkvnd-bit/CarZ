// A rider with nothing to do plays with the throttle: a few short blips, a slow roll up, a big rev, and a bang from the silencer.
// Only in neutral, standing still, hands off everything else. Any input ends it at once. Seeded dice, 60 Hz, no graphics.
import { DT, rpm } from './physics.js?v=car3';
import { clamp, lerp, rng } from './math.js?v=car3';

export function makeRevs(spec, seed = 5) {
  const R = rng(seed), between = (a, b) => a + (b - a) * R(); let still = 0, wait = 3, plan = [], now = null, t = 0;
  const top = f => spec.idle + (spec.limit - spec.idle) * f;
  /** One bout: { up: seconds to climb, hold, to: rpm, rest: pause after, bark: strength of the backfire on closing }. */
  const bout = () => {
    const p = [], kind = R(), blips = 1 + Math.floor(R() * 3); for (let i = 0; i < blips; i++) p.push({ up: 0.12, hold: between(0.04, 0.12), to: top(between(0.24, 0.42)), rest: between(0.3, 0.65) });
    if (kind < 0.45) p.push({ up: between(0.9, 1.6), hold: between(0.1, 0.35), to: top(between(0.45, 0.62)), rest: between(0.5, 0.9), bark: R() < 0.5 ? 0.45 : 0 });
    p.push({ up: between(0.2, 0.45), hold: between(0.12, 0.4), to: top(between(0.68, 0.86)), rest: 1, bark: R() < 0.85 ? between(0.65, 1) : 0 }); return p;
  };
  return {
    get playing() { return !!now; },
    /** Returns how far to open the throttle, 0 when not playing. */
    step(b, inp, on, fire) {
      const free = on && b.running && !b.gear && !b.shift && Math.abs(b.v) < 0.15 && !b.crash && !b.air && b.crank <= 0, hands = inp.throttle > 0.02 || inp.front > 0.02 || inp.rear > 0.02 || inp.clutch > 0.05 || inp.up || inp.down || inp.wheelie || inp.stoppie || inp.horn;
      if (!free || hands) { still = 0; wait = between(2.6, 4); now = null; plan.length = 0; return 0; }
      still += DT; if (!now) { if (still < wait) return 0; if (!plan.length) plan = bout(); now = plan.shift(); t = 0; now.from = rpm(b); }
      t += DT; const n = rpm(b), open = now.up + now.hold; if (t < open) { const k = clamp(t / now.up), want = lerp(now.from, now.to, k * k * (3 - 2 * k)); return clamp(0.16 + (want - n) / 1500, 0, 0.95); }
      if (!now.shut) { now.shut = true; if (now.bark) fire.bark(now.bark); }
      if (t > open + now.rest) { now = null; if (!plan.length) { still = 0; wait = between(4, 8.5); } } return 0;
    },
  };
}
