// Yüklenen notalar bu tarayıcıda (IndexedDB) proje olarak saklanır; hiçbir yere gönderilmez.
let db = null;
const open = () => db ??= new Promise((ok, no) => {
  const r = indexedDB.open('learnpiano', 1); r.onupgradeneeded = () => r.result.createObjectStore('projeler', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
});
const run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('projeler', mode), q = f(t.objectStore('projeler')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
export const all = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.opened - a.opened);
export const get = id => run('readonly', s => s.get(id));
export const put = p => run('readwrite', s => s.put(p));
export const del = id => run('readwrite', s => s.delete(id));
// Aynı dosyalar aynı projedir
export async function idOf(files) {
  const h = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b)), one = []; for (const f of files) one.push(...await h(await f.arrayBuffer()));
  return [...await h(new Uint8Array(one))].map(x => x.toString(16).padStart(2, '0')).join('');
}
// Listede parçayı açmadan resmini çizmeye yetecek kadarı
export const peek = s => ({ end: s.end, notes: s.notes.filter(n => n.t < 18).map(({ t, s, m, h }) => ({ t, s, m, h })) });
