// One Supabase Realtime channel over a plain WebSocket: broadcast messages and who is present. Reconnects by itself.
// Needs no library. The socket and timers are passed in by the tests.
export function makeLink({ url, key, topic, me, on, WS = globalThis.WebSocket, beat = 15000, slow = 8000 }) {
  // on: { up(first), down(), msg(event, data), here(id), gone(id) }
  const T = 'realtime:' + topic, address = `${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`, here = new Map();
  let ws = null, ref = 0, joinRef = '', live = false, shut = false, tries = 0, again = 0, beats = 0, waiting = 0, sentAt = 0, beatRef = '', rtt = 120, first = true, limit = 0;
  const push = (t, event, payload) => { if (!ws || ws.readyState !== 1) return ''; const r = String(++ref); ws.send(JSON.stringify({ topic: t, event, payload, ref: r, join_ref: joinRef || r })); return r; };
  const drop = () => { clearInterval(beats); clearTimeout(waiting); clearTimeout(limit); const old = ws; ws = null; joinRef = ''; if (old) { old.onopen = old.onclose = old.onmessage = old.onerror = null; try { old.close(); } catch { /* already closed */ } } if (live) { live = false; here.clear(); on.down?.(); } if (!shut) { clearTimeout(again); again = setTimeout(open, Math.min(8000, 400 * 2 ** tries++) * (0.8 + Math.random() * 0.4)); } };
  const pulse = () => { if (beatRef) return drop(); sentAt = Date.now(); beatRef = push('phoenix', 'heartbeat', {}); waiting = setTimeout(() => { if (beatRef) drop(); }, slow); };
  /** The same rider can be listed twice for a moment while reconnecting, so entries are counted by their server reference. */
  const enter = (id, metas) => { let s = here.get(id); const fresh = !s; if (!s) here.set(id, s = new Set()); for (const m of metas || []) s.add(m.phx_ref); if (fresh) on.here?.(id); };
  const exit = (id, metas) => { const s = here.get(id); if (!s) return; for (const m of metas || []) s.delete(m.phx_ref); if (!s.size) { here.delete(id); on.gone?.(id); } };
  function open() {
    if (shut) return; clearTimeout(again); beatRef = ''; const w = ws = new WS(address); limit = setTimeout(() => { if (!live) drop(); }, slow);
    w.onopen = () => { joinRef = String(ref + 1); push(T, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: me, enabled: true }, postgres_changes: [], private: false } }); };
    w.onclose = w.onerror = () => { if (w === ws) drop(); };
    w.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; } const p = m.payload || {};
      if (m.event === 'phx_reply' && m.ref === beatRef) { beatRef = ''; clearTimeout(waiting); rtt += (Math.min(1000, Date.now() - sentAt) - rtt) * 0.4; return; } if (m.topic !== T) return;
      if (m.event === 'phx_reply' && m.ref === joinRef && !live) { if (p.status !== 'ok') return drop(); live = true; tries = 0; clearTimeout(limit); push(T, 'presence', { type: 'presence', event: 'track', payload: {} }); beats = setInterval(pulse, beat); pulse(); const f = first; first = false; on.up?.(f); }
      else if (m.event === 'broadcast') on.msg?.(p.event, p.payload); else if (m.event === 'presence_state') for (const id in p) enter(id, p[id].metas); else if (m.event === 'presence_diff') { for (const id in p.joins) enter(id, p.joins[id].metas); for (const id in p.leaves) exit(id, p.leaves[id].metas); }
      else if (m.event === 'phx_error' || m.event === 'phx_close') drop();
    };
  }
  open();
  return {
    get live() { return live; }, get rtt() { return rtt; }, here: id => here.has(id),
    send(event, payload) { return live && Boolean(push(T, 'broadcast', { type: 'broadcast', event, payload })); },
    /** Try again now: the phone woke up or the network came back. */
    nudge() { if (!shut && !live) { tries = 0; drop(); clearTimeout(again); open(); } else if (live && !beatRef) pulse(); },
    close() { if (shut) return; shut = true; clearTimeout(again); if (live) push(T, 'phx_leave', {}); live = false; drop(); },
  };
}
