// Friends in the world: their bikes and riders, flames, sound, name tags, and what our own bike tells them.
import { THREE, U } from './gfx.js?v=car3';
import { makeRider } from './rider.js?v=car3';
import { makeFlame } from './flame.js?v=car3';
import { makeGhost, makeSender, makeWalker, EVENTS } from './wire.js?v=car3';
import { makeBike, stand } from './physics.js?v=car3';
import { unpack } from './looks.js?v=car3';
import { enclosed } from './course.js?v=car3';
import { clamp, damp } from './math.js?v=car3';

/** Places on the start line, two abreast. */
export const SPOT = i => ({ s: 7.6 - (i >> 1) * 2.7, lat: i % 2 ? -0.35 : -1.85 });
import { carSpec } from './car-specs.js?v=car3';
export function makeFriends({ scene, audio, hq, coarse, onPop }) {
  const all = new Map(), send = makeSender(), tags = document.getElementById('tags'), V = new THREE.Vector3(), tip = new THREE.Vector3(), dir = new THREE.Vector3(), vel = new THREE.Vector3(); let sentT = 0, room = null, was = -1;
  function add(r) {
    const look = unpack(r.look), spec = carSpec(look.car), el = document.createElement('div'), name = document.createElement('b'), far = document.createElement('span'); el.append(name, far); el.hidden = true; tags.append(el); const rider = makeRider(scene, spec, { coarse, hq, lamp: false, look }), flame = makeFlame(scene), ghost = makeGhost(spec);
    const f = { id: r.id, spec, look: r.look, rider, flame, ghost, foot: makeWalker(), at: null, voice: null, el, name, far, queue: [], rtt: 120, d: 0, tun: 0, body: { solid: false, x: 0, y: 0, z: 0, h: 0, m: 0, v: 0, s: 0, lat: 0, scare: false }, park: null, blend: 0, shown: null, last: 0 }; all.set(r.id, f); place(f, r.slot); return f;
  }
  /** Before any news arrives a friend waits at their place on the start line. */
  function place(f, slot) { const q = SPOT(slot), b = makeBike(f.spec, q.s, q.lat); b.key = true; f.park = { ...b, rpm: 0, wheelF: 0, wheelR: 0, revIn: 0, away: false }; f.slot = slot; }
  function remove(id) { const f = all.get(id); if (!f) return; f.rider.free(); for (const m of f.flame.parts) { scene.remove(m); m.material.dispose(); } f.voice?.free(); f.el.remove(); all.delete(id); }
  return {
    all, sender: send, get(id) { return all.get(id); },
    /** Match the riders on screen to the list in the lobby. */
    roster(r, me) { room = r; const ids = new Set(); if (r) for (const x of r.riders) { if (x.id === me) continue; ids.add(x.id); let f = all.get(x.id); if (f && carSpec(unpack(x.look).car) !== f.spec) { remove(x.id); f = null; } if (!f) f = add(x); else if (f.look !== x.look) { f.look = x.look; f.rider.wear(unpack(x.look)); } if (f.slot !== x.slot) place(f, x.slot); f.name.textContent = x.name; f.off = Boolean(x.off); } for (const id of [...all.keys()]) if (!ids.has(id)) remove(id); },
    line() { for (const f of all.values()) { f.ghost = makeGhost(f.spec); f.foot = makeWalker(); f.queue.length = 0; } send.reset(); },
    /** A message from a friend's bike. d: { i, s, e?, w?, r } */
    hear(d, now, rtt) { const f = all.get(d.i); if (!f) return null; f.rtt = clamp(+d.r || 120, 0, 1000); if (!f.ghost.take(d.s, now, clamp((rtt + f.rtt) / 2, 10, 300))) return null; f.foot.take(d.f, d.o, now); if (Array.isArray(d.e)) for (const e of d.e.slice(0, 12)) if (Array.isArray(e) && EVENTS[e[0]] && e.every(Number.isFinite)) f.queue.push({ type: EVENTS[e[0]], at: f.ghost.local(e[1]) + 110, a: clamp(e[2], 0, 20), n: clamp(e[3], 0, 1) }); return f; },
    /** Which rider's game moves the traffic: the first in line who is here and awake. */
    driver(me, awake) { if (!room) return me; for (const r of [...room.riders].sort((a, b) => a.slot - b.slot)) { if (r.id === me) { if (awake) return me; continue; } const f = all.get(r.id); if (f && !r.off && f.ghost.known && !f.ghost.away && f.ghost.quiet(performance.now()) < 6000) return r.id; } return me; },
    /** What our bike has to say now, or null. */
    /** The friend on this rider's back seat, or null. */
    behind(id) { for (const f of all.values()) if (f.foot.on === id && !f.lost) return f; return null; },
    tell(b, evs, now, rtt, away, force, foot) { for (const e of evs) send.event(e, now); const m = send.step(b, now, away, force, foot); if (m) m.r = Math.round(rtt); return m; },
    update(dt, now, { cam, p, rtt, far, playing, tun, level, dark, quiet, w, h, tagsOn, mine }) {
      U.uPop.value.w = 0; const t = U.uTime.value;
      for (const f of all.values()) {
        const g = f.ghost, live = g.known, q = live ? g.step(now, dt, clamp((rtt + f.rtt) / 2, 10, 300)) : f.park, W = f.foot; f.p = q; W.step(now, dt); const seat = W.mode === 'pillion' ? (W.on === mine.id ? mine.p : all.get(W.on)?.p) : null, at = f.at = W.mode === 'walk' ? W : seat || q, d = Math.hypot(at.x - p.x, at.z - p.z), bikeD = Math.hypot(q.x - p.x, q.z - p.z), near = Math.min(d, bikeD) < far; f.d = d; f.soft = live ? q.soft || 0 : 0; f.rider.show(bikeD < far, d < far && W.act !== 7); f.lost = f.off || (playing && live && g.quiet(now) > 5000); const o = f.body; o.x = q.x; o.y = q.y; o.z = q.z; o.h = q.h; o.m = q.m; o.v = q.v; o.s = q.s; o.lat = q.lat; o.solid = playing && live && !f.lost && !g.away && !q.crash; o.scare = false;
        if (near) { f.rider.update(dt, q, { throttle: q.thr || 0, steer: q.steer * 1.6 }, W); f.rider.root.updateMatrixWorld(true); f.rider.car.tipAt(tip, dir); vel.set(Math.sin(q.h), 0, Math.cos(q.h)).multiplyScalar(q.v); }
        // sound: left or right of the way we are looking
        if (playing && !f.voice && audio.on) f.voice = audio.voice(f.spec); const fx = q.x - cam.position.x, fz = q.z - cam.position.z, tx = at.x - cam.position.x, tz = at.z - cam.position.z, L = Math.hypot(fx, fz) || 1, e = cam.matrixWorld.elements, side = (fx * e[0] + fz * e[2]) / L, closing = (f.was === undefined ? 0 : (f.was - L) / Math.max(dt, 0.001)); f.was = L; f.cl = damp(f.cl || 0, clamp(closing, -60, 60), 5, dt); f.tun = damp(f.tun, enclosed(q.s, q.lat), 3, dt); f.voice?.set({ d: L, side, rpm: q.rpm || 0, load: q.load || 0, on: live && q.running && !f.lost, tunnel: Math.max(f.tun, tun * 0.6), closing: f.cl, quiet: quiet || !playing });
        for (let i = f.queue.length - 1; i >= 0; i--) { const v = f.queue[i]; if (v.at > now && v.at < now + 3000) continue; f.queue.splice(i, 1); if (!playing) continue; if (v.type === 'pop') { f.voice?.pop(clamp(v.a), v.n, level < 2); if (near && bikeD < 120) { f.flame.pop(clamp(v.a), v.n, f.spec.pop.size, level, Math.max(dark, f.tun * 0.8), vel); onPop(clamp(v.a), tip, dir, vel, d); } } else if (v.type === 'horn') { f.voice?.horn(); o.scare = true; } else if (v.type === 'crash') { f.voice?.crash(); } }
        f.flame.update(dt, tip, dir);
        // name over the head
        V.set(at.x, at.y + (at.crash ? 1.1 : 2.05), at.z); if (seat) { V.x -= Math.sin(at.h) * 0.6; V.z -= Math.cos(at.h) * 0.6; V.y += 0.05; } const on = tagsOn && d < 600 && (tx * -e[8] + tz * -e[10]) > 0.5; if (on) V.project(cam); const vis = on && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05; if (f.el.hidden === vis) f.el.hidden = !vis; if (vis) { f.el.style.transform = `translate(${((V.x * 0.5 + 0.5) * w).toFixed(1)}px,${((0.5 - V.y * 0.5) * h).toFixed(1)}px) translate(-50%,-100%)`; const txt = f.lost ? 'lost connection' : g.away ? 'away' : W.off ? (W.ok ? 'mended wheel' : 'flat wheel') + (d > 25 ? ', ' + Math.round(d / 5) * 5 + ' m' : '') : W.act > 6 ? 'resting' : f.soft ? 'flat tyre' + (d > 25 ? ', ' + Math.round(d / 5) * 5 + ' m' : '') : d > 25 ? Math.round(d / 5) * 5 + ' m' : ''; if (txt !== f.shown) { f.shown = txt; f.far.textContent = txt; } f.el.style.opacity = f.lost || g.away ? 0.6 : 1; }
      }
      for (const f of all.values()) { const W = f.foot; if (W.mode !== 'pillion') continue; const own = W.on === mine.id, h = own ? null : all.get(W.on), host = own ? mine.rider : h?.rider, q = own ? mine.p : h?.p; if (!host || !q || f.d > far || (own ? mine.foot.away : h.foot.mode !== 'ride')) { f.rider.show(f.rider.root.visible, false); continue; } f.rider.sit(host, q, W, dt); }
    },
  };
}
