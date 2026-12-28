// The ride diary: photos kept in this browser with the place, the day and a note. Nothing is sent anywhere.
import { cleanNote } from './snap.js?v=car4';
export const MAX_PHOTOS = 80; let db = null, spare = null; // spare: kept only until the page closes, when the browser gives us no storage
const wait = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function open() { if (db || spare) return db; try { const r = indexedDB.open('riders-diary', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }); db = await wait(r); db.onversionchange = () => { db.close(); db = null; }; } catch { spare = []; } return db; }
const all = async mode => (await open())?.transaction('photos', mode).objectStore('photos');
export const diary = {
  /** False when photos are lost with the page, as in some private windows. */ get keeps() { return !spare; },
  async count() { const s = await all('readonly'); return s ? wait(s.count()) : spare.length; },
  /** Newest first. */
  async list() { const s = await all('readonly'), l = s ? await wait(s.getAll()) : [...spare]; return l.sort((a, b) => b.t - a.t); },
  async add(e) { if (await diary.count() >= MAX_PHOTOS) throw new Error('full'); const s = await all('readwrite'); if (!s) { e.id = Date.now() + Math.random(); spare.push(e); return e.id; } return wait(s.add(e)); },
  async note(id, text) { const s = await all('readwrite'), note = cleanNote(text); if (!s) { const e = spare.find(x => x.id === id); if (e) e.note = note; return; } const e = await wait(s.get(id)); if (e) { e.note = note; await wait(s.put(e)); } },
  async remove(id) { const s = await all('readwrite'); if (!s) { spare = spare.filter(e => e.id !== id); return; } await wait(s.delete(id)); },
};
const two = n => String(n).padStart(2, '0');
/** Give the picture to the person: the share sheet on a phone, a download elsewhere. */
export async function hand(e, touchy) {
  const d = new Date(e.t), name = `riders-diary-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.jpg`; if (touchy && navigator.canShare) { const f = new File([e.blob], name, { type: 'image/jpeg' }); if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return 'shared'; } catch (x) { if (x.name === 'AbortError') return ''; } } }
  const u = URL.createObjectURL(e.blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); return 'saved';
}
/** The diary page. ctx: { el, btn, row, P, body, touchy() } */
export function diaryPage({ el, btn, row, P, body, touchy }) {
  let urls = []; const src = b => { const u = URL.createObjectURL(b); urls.push(u); return u; }, clear = () => { urls.forEach(URL.revokeObjectURL); urls = []; }, day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), hour = t => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const still = box => box.isConnected;
  async function grid(focus) {
    clear(); const box = el('div', { className: 'diary' }); body.replaceChildren(el('h2', { text: 'Ride diary' }), box); let l; try { l = await diary.list(); } catch { if (still(box)) box.append(P('The diary could not be opened. Close other tabs of the game and try again.')); return; } if (!still(box)) return;
    if (!l.length) { box.append(P(touchy() ? 'No photos yet. During a ride, open the pause menu and choose Photo mode.' : 'No photos yet. Press O during a ride to take one.')); return; } let last = '';
    for (const e of l) { const d = day(e.t); if (d !== last) { last = d; box.append(el('h3', { text: d })); } const b = el('button', { type: 'button', className: 'shot', onclick: () => one(e) }, el('img', { src: src(e.thumb || e.blob), alt: '', loading: 'lazy' }), el('b', { text: e.place }), el('span', { text: e.note || hour(e.t) })); b.setAttribute('aria-label', `Photo at ${e.place}, ${hour(e.t)}`); box.append(b); if (focus === e.id) requestAnimationFrame(() => b.focus()); }
    if (!diary.keeps) box.append(P('This window does not keep data, so save photos to your device before you close it.', 'note'));
  }
  function one(e) {
    clear(); const note = el('input', { type: 'text', maxLength: 120, value: e.note || '', placeholder: 'Write a note', onkeydown: k => { if (k.key === 'Enter') note.blur(); }, onchange: () => { e.note = cleanNote(note.value); diary.note(e.id, note.value).catch(() => {}); } }), said = P('', 'note'); said.setAttribute('role', 'status');
    const bar = row(btn('Save to device', async () => { const r = await hand(e, touchy()); said.textContent = r === 'saved' ? 'Sent to your downloads.' : ''; }, true), btn('All photos', () => grid(e.id)), btn('Delete', () => bar.replaceChildren(el('span', { text: 'Delete this photo for good?' }), btn('Delete it', async () => { await diary.remove(e.id); grid(); }, true), btn('Keep it', () => one(e)))));
    body.replaceChildren(el('h2', { text: e.place }), el('img', { className: 'big', src: src(e.blob), alt: 'Photo taken at ' + e.place }), P([day(e.t) + ', ' + hour(e.t), e.km ? e.km.toFixed(1) + ' km into the ride' : '', e.with?.length ? 'with ' + e.with.join(' and ') : ''].filter(Boolean).join('. ')), el('label', { className: 'field' }, el('span', { text: 'Note' }), note), bar, said);
  }
  return { page: () => grid(), leave: clear };
}
