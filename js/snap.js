// The looks a photo can have. Each is a colour matrix used twice: live as an SVG filter over the picture, and on the pixels that are saved, so what you see is what you get.
const L = [0.2126, 0.7152, 0.0722], I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
/** b after a. Rows of [r, g, b, offset]. */
export const join = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(b[r * 4] * a[c] + b[r * 4 + 1] * a[4 + c] + b[r * 4 + 2] * a[8 + c] + (c === 3 ? b[r * 4 + 3] : 0)); return o; };
const sat = s => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(c === 3 ? 0 : L[c] * (1 - s) + (r === c ? s : 0)); return o; }, gain = (r, g, b, lift = 0) => [r, 0, 0, lift, 0, g, 0, lift, 0, 0, b, lift], con = k => gain(k, k, k, (1 - k) / 2);
export const LOOKS = [
  { id: 'none', name: 'Plain', m: I, edge: 0 },
  { id: 'gold', name: 'Golden', m: join(sat(1.08), gain(1.1, 1.0, 0.82, 0.01)), edge: 0.25 },
  { id: 'mist', name: 'Hill mist', m: join(sat(0.72), gain(0.88, 0.95, 1.0, 0.06)), edge: 0 },
  { id: 'rich', name: 'Rich', m: join(sat(1.38), con(1.12)), edge: 0.2 },
  { id: 'faded', name: 'Old print', m: join(sat(0.6), gain(0.86, 0.79, 0.66, 0.11)), edge: 0.3 },
  { id: 'mono', name: 'Black and white', m: join(sat(0), con(1.22)), edge: 0.35 },
];
export const lookOf = id => LOOKS.find(l => l.id === id) || LOOKS[0];
/** For feColorMatrix. */
export const svg = m => [...m.slice(0, 3), 0, m[3], ...m.slice(4, 7), 0, m[7], ...m.slice(8, 11), 0, m[11], 0, 0, 0, 1, 0].map(v => +v.toFixed(4)).join(' ');
/** Change RGBA bytes in place. */
export function tint(d, m) { const [a, b, c, e, f, g, h, i, j, k, l, n] = m, E = e * 255, I2 = i * 255, N = n * 255; for (let p = 0; p < d.length; p += 4) { const r = d[p], q = d[p + 1], s = d[p + 2]; d[p] = a * r + b * q + c * s + E; d[p + 1] = f * r + g * q + h * s + I2; d[p + 2] = j * r + k * q + l * s + N; } return d; }
export const cleanNote = t => String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2060-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

export const REACH = 22; // metres a photo camera may wander from the rider
/** Keep a camera near its subject and above the ground. c, me: { x, y, z }; floor(x, z) = height of the land. */
export function tether(c, me, floor) { const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz); if (d > REACH) { c.x = me.x + dx / d * REACH; c.z = me.z + dz / d * REACH; } c.y = Math.max(floor(c.x, c.z) + 0.25, Math.min(c.y, me.y + 14)); return c; }
