// The rules of a lobby: who is in, who is ready, who is host, and what happens when somebody drops out. No graphics, no sockets,
// so the tests can run a whole room in memory. One rider is host and owns the list; if they vanish the next in line takes over.
export const VERSION = 6, MAX = 3, KEEP = 90000, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0 or 1, which look alike
export const makeCode = (rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n) => Array.from({ length: 6 }, () => LETTERS[rnd(LETTERS.length)]).join('');
/** What a person typed, or a whole invite link, down to a code; '' if it cannot be one. */
export const readCode = t => { let s = String(t || ''); const m = s.match(/[?&]join=([a-z0-9]+)/i); if (m) s = m[1]; s = s.toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length === 6 && [...s].every(c => LETTERS.includes(c)) ? s : ''; };
export const cleanName = t => String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

/**
 * me: { id, name, look }. connect(handlers) returns a link (see net.js). saved: the room as last known, to pick up after a reload.
 * hear(type, data): 'in', 'room', 'refused' {why}, 'start', 'joined' {r}, 'left' {r}, 'lost' {r}, 'back' {r}, 'host' {me, r}, 'down', 'up', 'msg' {event, data}
 */
export function makeRoom({ me, create, connect, hear, max = MAX, now = Date.now, saved = null, patience = 4500 }) {
  let room = null, link = null, inside = false, over = false, asked = 0, askT = 0, sayT = 0, heardHost = 0, t0 = 0, soloT = 0;
  const hosting = () => Boolean(room && room.host === me.id), find = id => room?.riders.find(r => r.id === id), mine = () => ({ id: me.id, name: me.name, look: me.look }), trip = () => (room?.go ? (now() - t0) / 1000 : 0);
  const send = (event, data) => link.send(event, { v: VERSION, ...data });
  const publish = () => { sayT = now(); room.t = trip(); if (link.live) send('room', { room }); hear('room', room); };
  const clean = v => (Number.isFinite(v) && v >= 0 && v < 1e7 ? Math.round(v) : 0); // minutes slept through so far
  const better = (a, b) => a.e > b.e || (a.e === b.e && (a.host === b.host || a.host < b.host)); // the newer list wins; if two hosts appear at once, the lower id
  const slot = () => { for (let i = 0; i < max; i++) if (!room.riders.some(r => r.slot === i)) return i; return -1; };
  function lead(e, base) { room = { e, host: me.id, go: false, t: 0, skip: 0, riders: [], ...base, }; room.e = e; room.host = me.id; t0 = now() - (room.t || 0) * 1000; const r = find(me.id); if (r) Object.assign(r, mine(), { off: 0 }); else room.riders.push({ ...mine(), slot: Math.max(0, slot()), ready: false, off: 0 }); }
  function takeOver() { const was = find(room.host), base = structuredClone(room); base.t = trip(); lead(room.e + 1, base); if (was && was.id !== me.id && !was.off) { const w = find(was.id); if (w) w.off = now(); } hear('host', { me: true, r: find(me.id) }); publish(); }
  const enter = () => { if (!inside) { inside = true; hear('in', room); } };
  const changes = (a, b) => { // tell the screen what is different between two lists
    if (!a) return; for (const r of b.riders) { if (r.id === me.id) continue; const o = a.riders.find(x => x.id === r.id); if (!o) hear('joined', { r }); else if (o.off && !r.off) hear('back', { r }); else if (!o.off && r.off) hear('lost', { r }); } for (const o of a.riders) if (o.id !== me.id && !b.riders.some(r => r.id === o.id)) hear('left', { r: o }); };
  function receive(d) {
    const n = d.room; if (!n || !Array.isArray(n.riders) || n.riders.length > 8 || typeof n.host !== 'string') return; n.riders = n.riders.filter(r => r && typeof r.id === 'string').map(r => ({ id: r.id.slice(0, 24), name: cleanName(r.name) || 'Driver', look: String(r.look || '').slice(0, 60), slot: r.slot | 0, ready: Boolean(r.ready), off: Number(r.off) || 0 })); n.skip = clean(n.skip);
    if (room && !better(n, room)) { if (hosting() && n.host !== me.id) publish(); return; } const was = room, wasHost = hosting(), listed = n.riders.some(r => r.id === me.id); if (!was && !listed) return; // still at the door
    if (inside && (!listed || n.riders.find(r => r.id === me.id).off)) { if (now() - askT > 900) { askT = now(); send('hello', { r: mine() }); } }
    const started = was && n.go && !was.go; room = n; heardHost = now(); t0 = now() - (n.t || 0) * 1000; changes(was, n); if (was && was.host !== n.host) hear('host', { me: false, r: find(n.host) }); if (wasHost && !hosting() && !listed) return; if (listed) enter(); hear('room', room); if (started) hear('start', room);
  }
  function hello(r) { // only the host answers
    if (!r || typeof r.id !== 'string') return; const o = find(r.id), p = { name: cleanName(r.name) || 'Driver', look: String(r.look || '').slice(0, 60) };
    if (o) { const was = o.off; Object.assign(o, p, { off: 0 }); publish(); if (was) hear('back', { r: o }); return; }
    let i = slot(); if (i < 0) { const gone = room.riders.filter(x => x.off).sort((a, b) => a.off - b.off)[0]; if (gone && now() - gone.off > 20000) { room.riders.splice(room.riders.indexOf(gone), 1); hear('left', { r: gone }); i = slot(); } } // a place kept for someone long gone goes to whoever is at the door
    if (i < 0) return void send('no', { to: r.id, why: 'full' }); const n = { id: r.id.slice(0, 24), ...p, slot: i, ready: false, off: 0 }; room.riders.push(n); room.riders.sort((a, b) => a.slot - b.slot); hear('joined', { r: n }); publish();
  }
  const away = id => { const r = find(id); if (!r || r.off || id === me.id) return; if (hosting()) { r.off = now(); r.ready = false; hear('lost', { r }); publish(); } else if (id === room.host) heardHost = Math.min(heardHost, now() - 9000); }; // give a host three more seconds
  const handlers = {
    up() { hear('up'); asked = 0; askT = now(); if (create && !inside) { lead(1); enter(); publish(); } else if (hosting()) { send('hello', { r: mine() }); publish(); } else { heardHost = now(); send('hello', { r: mine() }); } }, down() { hear('down'); },
    here() { if (hosting()) sayT = 0; }, gone: away,
    msg(event, d) {
      if (!d || over) return; if (d.v !== VERSION) { if (event === 'hello' && hosting()) send('no', { to: d.r?.id, why: 'version' }); else if (event === 'room' && !inside) refuse('version'); return; }
      if (event === 'room') receive(d); else if (event === 'hello' && hosting()) hello(d.r); else if (event === 'no') { if (d.to === me.id && !inside) refuse(d.why); }
      else if (event === 'me' && hosting()) { const r = find(d.r?.id); if (r) { r.name = cleanName(d.r.name) || r.name; r.look = String(d.r.look || r.look).slice(0, 60); r.ready = Boolean(d.r.ready); r.off = 0; publish(); } }
      else if (event === 'bye' && room) { const r = find(d.id); if (!r) return; if (hosting()) { room.riders.splice(room.riders.indexOf(r), 1); hear('left', { r }); publish(); } else if (d.id === room.host) { room.riders.splice(room.riders.indexOf(r), 1); hear('left', { r }); heardHost = -1e9; api.tick(); } }
      else if (inside) hear('msg', { event, data: d });
    } };
  function refuse(why) { if (over) return; over = true; link.close(); hear('refused', { why }); }
  const next = () => room.riders.filter(r => r.id !== room.host && !r.off).sort((a, b) => a.slot - b.slot);
  const api = {
    get room() { return room; }, get inside() { return inside; }, get hosting() { return hosting(); }, get live() { return Boolean(link?.live); }, get trip() { return trip(); }, me, find, get link() { return link; },
    /** Everyone but me has pressed ready. */
    get allReady() { return Boolean(room) && room.riders.every(r => r.id === me.id || r.off || r.ready); },
    change(p) { Object.assign(me, p); const r = find(me.id); if (r) Object.assign(r, { name: me.name, look: me.look }, 'ready' in p ? { ready: p.ready } : {}); if (!inside) return; if (hosting()) publish(); else { send('me', { r: { ...mine(), ready: Boolean(r?.ready) } }); hear('room', room); } },
    start() { if (!hosting() || room.go || !api.allReady) return false; room.go = true; t0 = now(); for (const r of room.riders) r.ready = false; publish(); hear('start', room); return true; },
    /** The host moves everybody's clock on, once all of them rest. */
    sleep(min) { if (!hosting() || !room.go) return false; room.skip = clean((room.skip || 0) + min); publish(); return true; },
    send(event, data) { return inside && link.live && send(event, data); },
    /** Call about four times a second. */
    tick() {
      if (over) return; const t = now(); if (!inside) { if (link.live && t - askT > 1100) { askT = t; asked++; if (asked * 1100 > patience) { if (saved) { lead((saved.e || 1) + 1, structuredClone(saved)); for (const r of room.riders) if (r.id !== me.id) r.off ||= t; enter(); publish(); } else refuse('nobody'); } else send('hello', { r: mine() }); } return; }
      if (!link.live) return; if (hosting()) { for (const r of [...room.riders]) if (r.off && t - r.off > KEEP) { room.riders.splice(room.riders.indexOf(r), 1); hear('left', { r }); publish(); } if (t - sayT > 6000) publish(); }
      else if (t - heardHost > 12000 + Math.max(0, next().findIndex(r => r.id === me.id)) * 2500) takeOver(); // first in line goes first
    },
    leave() { if (over) return; over = true; if (link.live && inside) send('bye', { id: me.id }); link.close(); },
  };
  link = connect(handlers); return api;
}
