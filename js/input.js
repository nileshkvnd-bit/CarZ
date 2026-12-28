// Keyboard, on-screen buttons and touch pads, merged into one state that the physics reads once per step.
import { clamp, lerp, smooth } from './math.js?v=car3';
import { idle } from './sim.js?v=car3';
const KEY = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'both', KeyS: 'both', KeyF: 'front', Space: 'rear', ArrowLeft: 'sl', KeyA: 'sl', ArrowRight: 'sr', KeyD: 'sr', ShiftLeft: 'clutch', ShiftRight: 'clutch', KeyE: 'up', KeyQ: 'down', KeyI: 'key', KeyK: 'kill', Enter: 'start', KeyL: 'light', KeyZ: 'left', KeyX: 'right', KeyH: 'horn', KeyB: 'horn', KeyR: 'rescue', KeyJ: 'wheelie', KeyN: 'stoppie', KeyG: 'use', KeyT: 'leave' };
/** Some tablet keyboards send the letter but not the place of the key. */
export const codeOf = e => (e.code && e.code !== 'Unidentified' ? e.code : /^[a-z]$/i.test(e.key || '') ? 'Key' + e.key.toUpperCase() : { ' ': 'Space', Shift: 'ShiftLeft', Esc: 'Escape', Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight' }[e.key] || e.key || ''), keyOf = e => KEY[codeOf(e)];
const SWITCH = ['key', 'start', 'kill', 'up', 'down', 'light', 'left', 'right', 'horn', 'rescue', 'use', 'leave'];
/** How far the steering moves in one step. A tap is gentle and a held key goes on to full lean; the faster the bike, the more gradually. */
export function keyRate(t, steer, v) { const fast = smooth(8, 24, v), a = Math.abs(steer); if (t === 0) return lerp(0.2, 0.09, fast); if (t * steer < 0) return lerp(0.18, 0.11, fast); return lerp(a < 0.5 ? 0.075 : 0.035, a < 0.35 ? 0.055 : 0.021, fast); }
/** At speed the middle of the steering pad is finer; its ends still give everything. */
export const padCurve = (p, v) => p * lerp(1, 0.4 + 0.6 * Math.abs(p), smooth(8, 24, v));
export function makeInput() {
  const keys = new Set(), touch = {}, taps = new Set(), state = idle(), $ = s => document.querySelector(s); let steer = 0, gas = 0, clutch = 0, pad = 0, slide = 0;
  const inp = { state, onKey: null, onDevice: null, clear() { keys.clear(); taps.clear(); for (const k in touch) touch[k] = 0; steer = gas = clutch = pad = slide = 0; document.querySelectorAll('.on[data-k],#steer.on,#gas.on').forEach(e => e.classList.remove('on')); knob(0); fill(0); } };
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; /* the browser's own shortcuts, such as reload */ const field = e.target.matches?.('input,select,textarea'); if (field && !e.target.closest('#photo')) return; if (inp.onKey?.(e)) { e.preventDefault(); return; } if (field) return; const k = keyOf(e); if (!k) return; const onButton = e.target.closest?.('button,a') && (e.code === 'Space' || e.code === 'Enter'); if (onButton && !document.body.classList.contains('riding')) return; inp.onDevice?.(false); if (!e.repeat) { keys.add(k); taps.add(k); } e.preventDefault(); });
  addEventListener('keyup', e => { const k = keyOf(e); if (k) keys.delete(k); }); addEventListener('blur', () => inp.clear()); addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') inp.onDevice?.(true); }, true); for (const t of ['gesturestart', 'gesturechange']) addEventListener(t, e => e.preventDefault(), { passive: false }); // Safari would zoom the page
  const sp = $('#steer'), kn = sp.querySelector('i'), knob = v => { kn.style.transform = `translateX(${v * 100}%)`; }, gp = $('#gas'), gf = gp.querySelector('i'), fill = v => { gf.style.transform = `scaleY(${v})`; };
  /** A pad follows one finger. fn(event, rect) while it is down, end() when it lifts. */
  const track = (el, fn, end) => { let id = null; el.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); el.classList.add('on'); fn(e, el.getBoundingClientRect()); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) fn(e, el.getBoundingClientRect()); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === id) { id = null; el.classList.remove('on'); end(); } }); el.addEventListener('contextmenu', e => e.preventDefault()); };
  track(sp, (e, r) => { const v = clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.36), -1, 1); pad = Math.sign(v) * Math.max(0, Math.abs(v) - 0.05) / 0.95; knob(v); }, () => { pad = 0; knob(0); });
  track(gp, (e, r) => { slide = clamp(0.22 + 0.9 * (1 - (e.clientY - r.top) / r.height), 0.15, 1); fill(slide); }, () => { slide = 0; fill(0); }); // higher on the pad = more throttle
  document.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k, ids = new Set(); b.addEventListener('pointerdown', e => { e.preventDefault(); ids.add(e.pointerId); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } touch[k] = 1; taps.add(k); b.classList.add('on'); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { ids.delete(e.pointerId); if (!ids.size) { touch[k] = 0; b.classList.remove('on'); } }); b.addEventListener('contextmenu', e => e.preventDefault()); });
  /** Called once per physics step, so keys ease in at the same rate on every screen. v = speed in m/s. */
  inp.step = (v = 0) => {
    const has = k => keys.has(k) || !!touch[k], t = (has('sr') ? 1 : 0) - (has('sl') ? 1 : 0), rate = keyRate(t, steer, v);
    steer += clamp(t - steer, -rate, rate); gas += clamp((has('gas') ? 1 : 0) - gas, -0.14, 0.05); clutch += clamp((has('clutch') ? 1 : 0) - clutch, -0.03, 0.2); // the lever is let out over half a second
    state.throttle = Math.max(gas, slide); state.steer = clamp(steer + padCurve(pad, v), -1, 1); state.front = has('front') ? 0.95 : has('both') ? 0.7 : 0; state.rear = has('rear') ? 1 : has('both') ? 0.55 : 0; state.clutch = clutch; state.wheelie = has('wheelie'); state.stoppie = has('stoppie'); for (const k of SWITCH) state[k] = has(k) || taps.has(k); taps.clear(); return state;
  };
  return inp;
}
