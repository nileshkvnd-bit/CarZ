// Police checkpoints. An officer looks at each rider coming near and either waves them on or puts a hand up. Pure rules, stepped at 60 Hz.
import { POSTS } from './sites.js?v=car4';
import { PRICE } from './purse.js?v=car4';
import { at, roadOf } from './route.js?v=car4';
import { DT } from './physics.js?v=car4';
import { rng, wrapPi } from './math.js?v=car4';

export const SEE = 125, HALT = [-6, 40], PAST = -12, HEAR = 60; // metres before the line: seen; where to stop; gone through; a bang is heard
export function makePolice(seed = 1) {
  const R = rng(seed ^ 0x2f6b1), all = POSTS.map(p => ({ p, mode: 'idle', way: 1, d: 1e9, noise: false, cool: 0 })), o = {};
  const g = {
    all, /** The post whose officers are dealing with us, or null. */ now: null,
    /** Hands off the throttle near a checkpoint: riders do not show off there. */
    near: b => POSTS.some(p => Math.abs(p.s - b.s) < 80 && Math.abs(b.lat) < 14),
    /** Standing where the officer wants us. */
    offer(b) { const q = g.now; return q && q.mode === 'stop' && Math.abs(b.v) < 0.5 && q.d > HALT[0] && q.d < HALT[1] && Math.abs(b.lat) < 7 ? { kind: 'papers', post: q } : null; },
    /** What the officer on that side is doing: 'stop', 'wave' or 'idle'. */
    sign: (i, way) => (all[i].way !== way ? 'idle' : all[i].mode === 'stop' || all[i].mode === 'check' ? 'stop' : all[i].mode === 'wave' ? 'wave' : 'idle'),
    /** The papers have been looked at. Returns { fines: [[why, rupees]], total }. */
    checked(purse) {
      const q = g.now, fines = []; if (!q) return { fines, total: 0 }; if (!purse.insured) { fines.push(['Riding without insurance', purse.fine(PRICE.lapsed, 'Fine: no insurance')]); purse.cover = 300; purse.changed = true; } // a slip that covers the way to the office
      if (q.noise) fines.push(['Backfiring at the checkpoint', purse.fine(PRICE.noise, 'Fine: noise')]); q.mode = 'done'; q.noise = false; return { fines, total: fines.reduce((a, f) => a + f[1], 0) };
    },
    step(b, purse, ev) {
      g.now = null; const up = Math.cos(wrapPi(b.h - at(b.s, o).h)) >= 0 ? 1 : -1;
      for (const q of all) {
        q.cool = Math.max(0, q.cool - DT); const same = roadOf(b.s).i === roadOf(q.p.s).i && Math.abs(b.lat) < 26, gap = q.p.s - b.s, dist = Math.abs(gap); if (!same || dist > SEE + 15) { if (q.mode !== 'idle') { if (q.mode !== 'wave') q.cool = 30; q.mode = 'idle'; } q.noise = false; continue; }
        if (q.mode === 'idle') { q.d = gap * up; if (q.d < 30 || q.d > SEE || q.cool || b.v < 1) continue; q.way = up; q.mode = !purse.insured ? (R() < 0.85 ? 'stop' : 'wave') : R() < 0.45 ? 'stop' : 'wave'; ev.push({ type: 'police', what: q.mode }); } else q.d = gap * q.way;
        g.now = q; if (b.crash) { if (q.mode === 'stop') { q.mode = 'done'; ev.push({ type: 'police', what: 'help' }); } continue; }
        const bang = ev.some(e => e.type === 'pop' && e.a > 0.35 && e.why !== 'rev') && dist < HEAR && q.mode !== 'done' && !q.noise;
        if (bang) { q.noise = true; if (q.mode === 'wave') { if (q.d > 25) { q.mode = 'stop'; ev.push({ type: 'police', what: 'heard' }); } else { q.mode = 'done'; ev.push({ type: 'police', what: 'noted', n: purse.fine(PRICE.noise, 'Fine: noise') }); } } }
        if (q.mode === 'stop' && q.d < PAST) { const n = purse.fine(PRICE.run + (q.noise ? PRICE.noise : 0), 'Fine: did not stop'); q.mode = 'done'; q.noise = false; ev.push({ type: 'police', what: 'ran', n }); }
      }
    },
  }; return g;
}
