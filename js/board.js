// The shared leaderboard over plain fetch: anonymous sign-in, then a few database functions that decide by themselves what to believe.
// Nothing is sent, and nobody is signed in, until the rider asks to be on the board.
import { flag, countries } from './flags.js?v=car2';
export function makeBoard({ url, key, store, fetch = (...a) => globalThis.fetch(...a), now = Date.now }) {
  let who = store.get('board', null), going = null, trip = null, starting = null, sentAt = 0, sentM = 0, sending = false, n = 0; const save = v => { who = v; store.set('board', v); };
  const oops = (kind, text) => Object.assign(new Error(text), { kind });
  async function call(path, body, token, keepalive = false) {
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
    try { r = await fetch(url + path, { method: 'POST', keepalive, signal: stop.signal, headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); } catch { throw oops('net', 'No answer from the leaderboard'); } finally { clearTimeout(t); }
    const j = await r.json().catch(() => null); if (r.ok) return j; const code = String(j?.error_code || j?.code || '');
    throw oops(r.status === 401 || r.status === 403 ? 'auth' : r.status === 429 ? 'busy' : r.status === 404 || code === 'anonymous_provider_disabled' || code === 'signup_disabled' || code.startsWith('PGRST2') ? 'setup' : r.status >= 500 ? 'net' : 'bad', j?.msg || j?.message || 'Error ' + r.status);
  }
  const keep = j => { if (!j?.access_token) throw oops('bad', 'No sign-in came back'); save({ a: j.access_token, r: j.refresh_token, until: now() + (j.expires_in || 3600) * 1000 }); return j.access_token; };
  /** One sign-in at a time. A refresh token works once, so two at once would lose the rider's record. */
  const token = (create = false) => going ||= (async () => {
    if (who && who.until - now() > 60000) return who.a; if (who) try { return keep(await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: who.r })); } catch (e) { if (e.kind !== 'bad' && e.kind !== 'auth') throw e; save(null); throw oops('auth', 'The sign-in has ended'); }
    if (!create) throw oops('auth', 'Not signed in'); return keep(await call('/auth/v1/signup', { data: {} }));
  })().finally(() => { going = null; });
  const rpc = async (name, body, o = {}) => { const t = o.open && !who ? null : o.now ? who.a : await token(o.create); try { return await call('/rest/v1/rpc/' + name, body, t, o.now); } catch (e) { if (e.kind === 'auth' && who?.a === t) who.until = 0; throw e; } }; // a refused sign-in is renewed next time
  const B = {
    get on() { return Boolean(who); },
    /** Go on the board. Throws with kind 'setup' when the database has not been prepared. */
    async join(name, bike, country) { await rpc('start_trip', { p_name: name, p_bike: bike, p_country: country || null }, { create: true }); trip = null; },
    /** A new name or flag for somebody who is on the board. */
    async rename(name, country) { await rpc('set_rider', { p_name: name, p_country: country || null }); },
    /** Take the name and everything recorded off the board. */
    async leave() { try { await rpc('leave_board', {}); } catch (e) { if (e.kind !== 'auth') throw e; } save(null); trip = null; },
    /** Best riders by 'metres', 'places' or 'trips': { rows: [{ rank, name, value, me }], me: { rank, metres, places, trips } | null }. */
    async top(by) { try { return await rpc('board', { p_by: by }, { open: true }); } catch (e) { if (e.kind !== 'auth') throw e; return call('/rest/v1/rpc/board', { p_by: by }); } },
    /** A ride begins. */
    async begin(name, bike, country) { const k = ++n; trip = null; sentM = 0; if (!who) return; starting = rpc('start_trip', { p_name: name, p_bike: bike, p_country: country || null }).then(id => { if (k === n) { trip = id; sentAt = now(); } }).catch(() => {}); return starting; },
    end() { n++; trip = null; },
    /** Send what is new, at most every half minute, or sooner after a stop. The server answers with the stops it has counted. `last`: the page is closing. */
    async tell(log, last = false) {
      const gap = now() - sentAt, m = Math.floor(log.ride); if (!who || !trip || (sending && !last) || (m - sentM < 20 && !log.stops.length) || gap < (last ? 5500 : log.stops.length ? 8000 : 30000) || (last && who.until < now())) return; sending = true; sentAt = now(); const stops = log.stops.slice(0, 12), k = n;
      try { const r = await rpc('log_trip', { p_trip: trip, p_metres: m, p_places: stops }, { now: last }); if (k !== n) return; if (r.gone) trip = null; else { if (!r.wait) sentM = m; for (const id of r.took || []) { const i = log.stops.indexOf(id); if (i >= 0) log.stops.splice(i, 1); } } } catch (e) { if (e.kind === 'auth' && !who) trip = null; } finally { sending = false; }
    },
  }; return B;
}
const KIND = { metres: ['Distance', v => (v / 1000).toFixed(v < 1e5 ? 1 : 0) + ' km'], places: ['Places', v => String(v)], trips: ['Trips', v => String(v)] };
/** The leaderboard screen. */
export function boardPage({ el, btn, row, P, seg, body, api, still }) {
  let by = 'metres', turn = 0, busy = false; const why = e => (e.kind === 'setup' ? 'The leaderboard has not been switched on for this game yet. Your own record is kept in this browser.' : e.kind === 'busy' ? 'Too many drivers are signing in. Try again in a few minutes.' : e.kind === 'auth' ? 'Your sign-in has ended. You can join again.' : 'No connection to the leaderboard. Try again in a moment.');
  return function board() {
    const L = api.log(), B = api.board, list = el('div', { className: 'ranks', 'aria-live': 'polite' }), was = { ...api.me() }, face = el('i', { className: 'face' }), show = () => face.replaceChildren(flag(el, api.me().country)),
      name = el('input', { type: 'text', maxLength: 16, value: was.name, autocomplete: 'nickname', spellcheck: false, placeholder: 'Your name', oninput: () => { api.setMe({ name: name.value }); note.textContent = ''; buttons(); } }), land = el('select', { onchange: () => { api.setMe({ country: land.value }); show(); buttons(); } }, el('option', { value: '', text: 'No flag' }), ...countries().map(([c, t]) => el('option', { value: c, text: t }))), field = (t, ...k) => el('label', { className: 'field' }, el('span', { text: t }), ...k), foot = el('div', { className: 'row' }), note = P('', 'note');
    const cell = (big, small) => el('div', {}, el('b', { text: big }), el('span', { text: small }));
    body.append(el('h2', { text: 'Leaderboard' }), el('div', { className: 'mine' }, cell(KIND.metres[1](L.metres), 'ridden'), cell(`${L.places.length} of ${api.placeCount}`, 'places'), cell(String(L.trips), L.trips === 1 ? 'trip' : 'trips')), P('A trip is at least 3 km with stops at two different places.', 'note'), el('div', { className: 'who' }, field('Name', name), field('Country', el('div', { className: 'land' }, face, land))), seg('Best by', by, Object.entries(KIND).map(([k, v]) => [k, v[0]]), v => { by = v; load(); }), list, note, foot);
    const act = async (fn, done) => { if (busy) return; busy = true; foot.querySelectorAll('button').forEach(b => { b.disabled = true; }); try { await fn(); note.textContent = done; } catch (e) { note.textContent = why(e); } busy = false; if (still(list)) { buttons(); load(true); } };
    const buttons = (sure = false) => foot.replaceChildren(...(!B.on ? [btn('Join the leaderboard', () => { if (!api.me().name) { note.textContent = 'Write your name first.'; name.focus(); return; } act(async () => { await api.joinBoard(); Object.assign(was, api.me()); }, 'You are in. What you ride from now on counts.'); }, true)] : sure ? [btn('Yes, remove me', () => act(() => B.leave(), 'Your name and record are off the board.')), btn('Stay', () => buttons())] : [...(api.me().name !== was.name || api.me().country !== was.country ? [btn('Save name and flag', () => act(async () => { await api.renameBoard(); Object.assign(was, api.me()); }, 'Saved.'), true)] : []), btn('Leave the leaderboard', () => buttons(true))]));
    async function load(quiet) {
      const k = ++turn; if (!quiet) note.textContent = B.on ? '' : 'Joining shows your name, flag, distance, places and trips to everybody. It needs no email or password.'; list.classList.add('wait'); let r; try { r = await B.top(by); } catch (e) { if (k !== turn || !still(list)) return; list.classList.remove('wait'); list.replaceChildren(P(why(e))); if (e.kind === 'setup' && !B.on) foot.replaceChildren(btn('Try again', () => { buttons(); load(); })); return; }
      if (k !== turn || !still(list)) return; list.classList.remove('wait'); const line = x => el('li', { className: x.me ? 'me' : '' }, el('i', { text: x.rank }), flag(el, x.country), el('b', { text: x.name + (x.me ? ' (you)' : '') }), el('span', { text: KIND[by][1](x.value) }));
      const rows = r?.rows || []; list.replaceChildren(rows.length ? el('ol', {}, ...rows.map(line), ...(r.me && r.me[by] > 0 && !rows.some(x => x.me) ? [line({ rank: r.me.rank, name: r.me.name, country: r.me.country, value: r.me[by], me: true })] : [])) : P('Nobody is on the board yet.'));
    }
    land.value = was.country || ''; show(); buttons(); load();
  };
}
