// Engine sound, made sample by sample: every firing stroke sends a pressure pulse down a pipe that rings, leaks noise and distorts.
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 16000, automationRate: 'k-rate' }, { name: 'load', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' }, { name: 'on', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor(o) {
    super(); const s = o.processorOptions || {}; this.fire = s.fire || [0]; this.tone = s.tone || { bore: 1, pipe: 0.0088, rasp: 0.5, thump: 1 }; this.ph = 0; this.r = 0; this.ld = 0; this.g = 0; this.pulses = []; this.seed = 1234567;
    this.port.onmessage = () => { this.gone = true; }; this.N = 4096; this.buf = new Float32Array(this.N); this.box = new Float32Array(this.N); this.w = 0; this.lp = 0; this.lp2 = 0; this.dc = 0; this.px = 0; this.nz = 0; this.mech = 0; this.hb = 0; this.lo = 0;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741823.5 - 1; }
  process(_, outs, P) {
    if (this.gone) return false;
    const out = outs[0][0], n = out.length, T = this.tone, sr = sampleRate, rpm = P.rpm[0], load = P.load[0], on = P.on[0], F = this.fire, N = this.N;
    for (let i = 0; i < n; i++) {
      this.r += (rpm - this.r) * 0.0012; this.ld += (load - this.ld) * 0.0015; this.g += (on - this.g) * 0.002; if (this.r < 40 && on < 0.5) { out[i] = 0; continue; }
      const step = this.r / 120 / sr, was = this.ph; this.ph += step; const open = Math.max(0, this.ld), shut = Math.max(0, -this.ld);
      const wrap = this.ph >= 1, np = wrap ? this.ph - 1 : this.ph; for (const f of F) if (wrap ? f <= np || f > was : f > was && f <= np) { const miss = shut > 0.3 && this.rnd() > 0.45 ? 0.35 : 1; this.pulses.push({ t: 0, a: (0.34 + 0.66 * open + 0.1 * shut) * miss * (1 + this.rnd() * (0.07 + 0.22 * shut)), d: 0.0016 + 0.0034 * (1 - Math.min(1, this.r / 11000)) }); if (this.pulses.length > 8) this.pulses.shift(); }
      this.ph = np;
      let p = 0; for (const q of this.pulses) { const x = q.t / q.d; p += q.a * (x < 1 ? Math.sin(x * Math.PI) : 0) - q.a * 0.32 * Math.exp(-x * 0.55) * (x > 1 ? 1 : 0); q.t += 1 / sr; } if (this.pulses.length && this.pulses[0].t > 0.06) this.pulses.shift();
      const hiss = this.rnd(); this.nz += (hiss - this.nz) * 0.45; const x = p + this.nz * Math.max(0, p) * (0.35 + 0.65 * T.rasp * open);
      // the header pipe and the silencer: two echoes that feed back, the longer one softer
      const d1 = Math.max(2, T.pipe * sr), i1 = Math.floor(d1), f1 = d1 - i1, e1 = this.buf[(this.w - i1 + N) % N] * (1 - f1) + this.buf[(this.w - i1 - 1 + N) % N] * f1, i2 = Math.floor(T.pipe * 2.63 * sr), e2 = this.box[(this.w - i2 + N) % N];
      const y = x - e1 * (0.44 + 0.1 * open); this.lp += (y - this.lp) * (0.30 + 0.36 * open); this.buf[this.w] = this.lp; const z = this.lp + e2 * 0.36; this.lp2 += (z - this.lp2) * 0.22; this.box[this.w] = this.lp2; this.w = (this.w + 1) % N;
      let v = z * (1.5 + open * 2.1); v = Math.tanh(v * 1.2) * 0.8 + v * 0.06; this.lo += (v - this.lo) * 0.02; v += this.lo * 0.9 * T.thump;
      // valve gear and chain whirr, and intake honk under load
      this.mech = this.mech * 0.86 + hiss * 0.14 * (0.4 + 0.6 * Math.abs(Math.sin(this.ph * Math.PI * 8))); this.hb += (Math.max(0, Math.sin((this.ph * 2 % 1) * Math.PI * 2)) * hiss - this.hb) * 0.12; v += this.mech * 0.10 * Math.min(1, this.r / 6000) + this.hb * 0.32 * open;
      const dc = v - this.px + 0.996 * this.dc; this.px = v; this.dc = dc; out[i] = dc * this.g * 0.42 * Math.min(1, this.r / 500);
    }
    return true;
  }
}
registerProcessor('engine', Engine);
