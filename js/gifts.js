// Petrol from a friend. A rider with an empty tank asks by themselves when a friend stops close by; the friend presses the action button to give.
// Messages can be lost or come twice, so a gift has a number: it is poured in once, and only leaves the giver's tank when the other side says it arrived.
import { GIFT } from './needs.js?v=car2';
export const REACH = 4.5; // metres between the bikes
/** me: id. bike(): our car. friends(): [{ id, d metres, v }]. send(data). say(type, data): 'given' { id, l }, 'got' { id, l }, 'lost' { id }. now(): ms. */
export function makeGifts({ me, bike, friends, send, say, now }) {
  const asks = new Map(), seen = new Map(), still = v => Math.abs(v) < 0.6, close = id => friends().find(f => f.id === id && f.d < REACH && still(f.v)); let askT = -1e9, out = null, n = 0;
  const g = {
    /** The friend we could give petrol to right now, or null. */
    offer() { const b = bike(); if (out || b.crash || !still(b.v) || b.fuel < GIFT + 0.5) return null; for (const [id, t] of asks) if (now() - t < 5000 && close(id)) return { kind: 'give', id }; return null; },
    give(id) { if (out || !g.offer()) return false; out = { id, n: `${me}.${now()}.${++n}`, l: GIFT, t: now(), at: now() }; send({ k: 'give', i: me, to: id, n: out.n, l: out.l }); return true; },
    /** Call a few times a second. */
    tick() {
      const t = now(), b = bike(); if (b.fuel < 0.25 && still(b.v) && t - askT > 1600 && friends().some(f => f.d < REACH + 2)) { askT = t; send({ k: 'ask', i: me }); }
      if (out) { if (t - out.t > 9000) { say('lost', { id: out.id }); out = null; } else if (t - out.at > 1000) { out.at = t; send({ k: 'give', i: me, to: out.id, n: out.n, l: out.l }); } }
    },
    hear(d) {
      if (!d || typeof d.i !== 'string' || d.i === me) return; if (d.k === 'ask') { asks.set(d.i, now()); return; } if (d.to !== me || typeof d.n !== 'string') return; const b = bike();
      if (d.k === 'give') { if (!seen.has(d.n)) { const l = Math.min(GIFT, Number(d.l) || 0, b.spec.tank - b.fuel); if (!(l > 0)) return; b.fuel += l; seen.set(d.n, l); if (seen.size > 40) seen.delete(seen.keys().next().value); say('got', { id: d.i, l }); } send({ k: 'got', i: me, to: d.i, n: d.n, l: seen.get(d.n) }); }
      else if (d.k === 'got' && out && d.n === out.n) { const l = Math.min(out.l, Math.max(0, Number(d.l) || 0)); b.fuel = Math.max(0, b.fuel - l); asks.delete(out.id); say('given', { id: out.id, l }); out = null; }
    },
  }; return g;
}
