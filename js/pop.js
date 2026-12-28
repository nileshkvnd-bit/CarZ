// The sound of one backfire, worked out sample by sample: a pressure crack, a low thump and a noise tail ringing in the pipe.
// Pure maths, so it can be measured in Node. P = the bike's pop character, tone = its exhaust, hard 0..1 = crackle to bang.
import { rng } from './math.js';
export function popWave(P, tone, hard, seed, sr) {
  const R = rng(seed), n = Math.floor(sr * (0.22 + hard * 0.38)), o = new Float32Array(n), d = Math.max(8, Math.round(tone.pipe * sr * (0.8 + R() * 0.4) / P.pitch)), ring = new Float32Array(d), f0 = (150 + R() * 60) * P.pitch, f1 = (52 + R() * 14) * P.pitch, tail = 0.012 + hard * 0.05 + R() * 0.02, second = 0.006 + R() * 0.02; let ph = 0, lp = 0, bp = 0, w = 0, peak = 0, slow = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, at = Math.min(1, t / 0.0004), crack = at * (Math.exp(-t / 0.0016) - 0.55 * Math.exp(-t / 0.006)), again = t > second ? 0.45 * Math.exp(-(t - second) / 0.0022) : 0; ph += (f1 + (f0 - f1) * Math.exp(-t / 0.028)) / sr * Math.PI * 2;
    const hiss = R() * 2 - 1; lp += (hiss - lp) * (0.16 + 0.5 * Math.exp(-t / 0.02)); bp += (lp - bp) * 0.05; const mid = lp - bp, x = crack * (2.6 + tone.rasp) + again * hiss * 1.6 + mid * Math.exp(-t / tail) * (3.4 + tone.rasp * 1.6) + Math.sin(ph) * Math.exp(-t / (0.016 + hard * 0.034)) * P.body * (0.16 + hard * 0.5);
    const e = ring[w], y = x - e * 0.58; ring[w] = y * 0.7 + (ring[(w + 1) % d] || 0) * 0.3; w = (w + 1) % d; const v = Math.tanh(y * (1.1 + hard * 1.4)); slow += (v - slow) * 0.002; o[i] = (v - slow) * Math.min(1, (n - i) / (sr * 0.03)); peak = Math.max(peak, Math.abs(o[i]));
  }
  for (let i = 0; i < n; i++) o[i] *= 0.95 / peak; return o;
}
