// Feet walking the bike along. Pure maths, so the tests run it too.
import { lerp, smooth } from './math.js?v=car1';
const REACH = 0.24; // metres ahead of and behind the rider that a boot comes down
export const PER_METRE = Math.PI / (2 * REACH); // step angle for each metre rolled; negative metres (backwards) play the steps in reverse
/** Where one boot is at a step angle: z ahead of the rider and height. For half the cycle it is planted, so it moves back exactly as fast as the bike moves on; then it lifts and swings through. */
export function boot(a, o = {}) { const f = ((a / (2 * Math.PI)) % 1 + 1) % 1; if (f < 0.5) { o.z = REACH * (1 - 4 * f); o.y = 0; } else { const u = (f - 0.5) * 2; o.z = -REACH * Math.cos(u * Math.PI); o.y = Math.sin(u * Math.PI) * 0.09; } return o; }
/** How much a rider is walking the bike. A friend's bike does not send it, so it is worked out from how the bike moves. */
export const walking = p => p.push ?? (p.crash || p.air || Math.abs(p.v) < 0.12 || Math.abs(p.v) > 1.8 || (p.v > 0 && p.running) ? 0 : 1);
/** How a person moves at v m/s: how far a foot lands ahead, the part of a step cycle it stays down, and cycles per metre. A planted foot never slides. */
export function pace(v) { v = Math.abs(v); const run = smooth(2.0, 3.2, v), reach = lerp(lerp(0.15, 0.31, smooth(0.2, 1.4, v)), 0.42, run), duty = lerp(0.56, 0.4, run); return { run, reach, duty, per: duty / (2 * reach) }; }
/** One foot at u (0..1) of the cycle: z ahead of the hips, y of the ankle above standing, tip = heel up (+) or toes up (-). */
export function stride(u, v, o = {}) {
  const g = pace(v), go = smooth(0.05, 0.6, Math.abs(v)); u = (u % 1 + 1) % 1; if (u < g.duty) { const q = u / g.duty; o.z = g.reach * (1 - 2 * q); const e = smooth(0.62, 1, q); o.y = 0.05 * e; o.tip = 0.55 * e - 0.22 * (1 - smooth(0, 0.18, q)); }
  else { const q = (u - g.duty) / (1 - g.duty), S = Math.sin(q * Math.PI); o.z = -g.reach * Math.cos(q * Math.PI); o.y = 0.05 * (1 - q) + S * lerp(0.07, 0.22, g.run); o.tip = lerp(0.55, -0.22, q) + S * 0.5 * g.run; } o.z *= go; o.y *= go; o.tip *= go; return o;
}
