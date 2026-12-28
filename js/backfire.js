// When the exhaust pops. Unburnt fuel reaches a hot pipe when the throttle snaps shut at high revs, on a downshift,
// on the rev limiter, or when the kill switch cuts the spark. Pure logic with its own seeded dice, stepped at 60 Hz,
// so it can be tested, and later sent to friends as plain events: { type: 'pop', a: strength 0..1, n: dice 0..1, why }.
import { DT, rpm } from './physics.js';
import { clamp, smooth, damp, rng } from './math.js';

export function makeBackfire(spec, seed = 11) {
  const R = rng(seed), P = spec.pop, queue = []; let heat = 0.35, peak = 0, armed = false, gap = 0, limGap = 0;
  const later = (t, a, why) => queue.push({ t, a: clamp(a), why });
  /** A ragged run of pops, usually the loudest first. */
  const run = (n, a, t0, why) => { let t = t0 + R() * 0.07; for (let i = 0; i < n; i++) { later(t, a * (0.55 + R() * 0.55) * (i ? 0.45 + R() * 0.45 : 1), why); t += 0.05 + R() * R() * 0.24; } };
  return {
    get heat() { return heat; }, /** A sure one, for showing off at a standstill. */ bark(a) { armed = false; run(1 + Math.floor(R() * 2.6 * P.crackle), a, 0.03, 'rev'); }, reset() { queue.length = 0; peak = 0; armed = false; heat = 0.35; },
    step(b, ev) {
      const n = rpm(b), rev = n / spec.limit, high = smooth(0.5, 0.86, rev), work = b.running ? clamp(b.load / 34) * clamp(rev * 1.3) : 0;
      heat = damp(heat, b.running ? 0.25 + work * 1.1 : 0, work > heat ? 0.55 : 0.07, DT); const hot = clamp(heat); gap -= DT; limGap -= DT;
      if (b.crash) { queue.length = 0; armed = false; return; }
      // throttle snapped shut: it was well open less than a quarter of a second ago
      peak = Math.max(b.thr, peak - DT * 2.2); if (b.thr > 0.5) armed = true;
      if (armed && b.thr < 0.13) { armed = false; if (peak > 0.24 && b.running && high > 0.05 && R() < P.eager * (0.3 + 0.7 * hot) * (0.35 + 0.65 * high)) run(1 + Math.floor(R() * R() * 5.5 * P.crackle * (0.4 + high)), 0.45 + 0.55 * high, 0.05, 'shut'); }
      for (const e of ev) {
        if (e.type === 'shift' && e.to && e.from > e.to && b.running) { const k = smooth(0.42, 0.8, n / spec.limit); if (R() < P.eager * (0.25 + 0.6 * k) * (0.4 + 0.6 * hot)) run(1 + (R() < 0.4 * P.crackle ? 1 : 0) + (R() < 0.2 * k ? 1 : 0), 0.4 + 0.5 * k, 0.04, 'downshift'); }
        else if (e.type === 'limiter' && limGap <= 0 && R() < 0.55 * P.eager) { later(0.012 + R() * 0.03, 0.45 + R() * 0.4, 'limiter'); limGap = 0.09 + R() * 0.12; }
        else if (e.type === 'engineOff' && (e.why === 'kill' || e.why === 'key') && e.rpm > spec.limit * 0.3) { const k = smooth(0.3, 0.8, e.rpm / spec.limit); run(1 + (R() < 0.55 * k ? 1 : 0), 0.6 + 0.4 * k, 0.05, 'kill'); } // a charge of raw fuel, and nothing to burn it but the pipe
      }
      // crackle on the overrun
      if (b.running && b.locked && b.thr < 0.06 && !b.air && rev > 0.48 && R() < DT * P.crackle * 2.6 * hot * smooth(0.48, 0.8, rev)) later(0, 0.12 + R() * 0.25, 'overrun');
      for (let i = queue.length - 1; i >= 0; i--) { const q = queue[i]; q.t -= DT; if (q.t <= 0 && gap <= 0) { queue.splice(i, 1); gap = 0.045; ev.push({ type: 'pop', a: q.a, n: R(), why: q.why }); } }
    },
  };
}
