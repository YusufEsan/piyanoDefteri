// Nota okuyucu işçisi: homr'u (Python) Pyodide ile, modellerini onnxruntime'ın wasm çekirdeğiyle çalıştırır. Görüntü bilgisayardan çıkmaz.
import { unzipSync } from 'fflate'; import list from './oku.json'; import { ortOpen } from './ort.js'; import kopru from './kopru.py?raw'; import temizle from '../server/temizle.py?raw';
const net = self.fetch.bind(self), mem = new Map(), mb = b => Math.round(b / 1e6), CACHE = 'oku-' + list.reduce((h, x) => { for (const c of x.sha256) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; }, 7);
let base, py = null, models = {};
// İlk okumada iner, sonra tarayıcıdaki depodan gelir
async function bring(xs) {
  const store = await self.caches?.open(CACHE).catch(() => null); for (const k of await self.caches?.keys().catch(() => []) ?? []) if (k.startsWith('oku-') && k !== CACHE) caches.delete(k);
  const need = []; await Promise.all(xs.map(async x => { const r = await store?.match(base + x.to).catch(() => null), b = r && new Uint8Array(await r.arrayBuffer()); b?.length === x.size ? mem.set(base + x.to, b) : need.push(x); }));
  const total = need.reduce((a, x) => a + x.size, 0); let got = 0, last = 0;
  await Promise.all(need.map(async x => {
    const u = base + x.to, r = await net(u); if (!r.ok) throw new Error(`${r.status} ${x.to}`); const b = new Uint8Array(x.size), rd = r.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > x.size) throw new Error('boyut ' + x.to); b.set(value, n); n += value.length; got += value.length; if (performance.now() - last > 150) { last = performance.now(); postMessage({ got, total }); } }
    if (n !== x.size) throw new Error('yarım ' + x.to); mem.set(u, b); await store?.put(u, new Response(b)).catch(() => {});
  }));
}
const take = to => { const b = mem.get(base + to); mem.delete(base + to); return b; };
// Pyodide ile onnxruntime kendi dosyalarını da buradan alır
self.fetch = (q, o) => { const u = new URL(q?.url ?? q, location.href).href, b = mem.get(u); if (!b) return net(q, o); mem.delete(u); return Promise.resolve(new Response(b, { headers: { 'content-type': u.endsWith('.wasm') ? 'application/wasm' : u.endsWith('.json') ? 'application/json' : 'application/octet-stream' } })); };
async function start() {
  await bring(list.filter(x => !x.when)); postMessage({ ready: true });
  for (const x of list) if (x.to.startsWith('model/')) for (const [n, b] of Object.entries(unzipSync(take(x.to)))) if (n.endsWith('.onnx')) models[n.split('/').pop()] = b;
  const open = new Map(); self.modelSession = n => { if (!open.has(n)) { const b = models[n]; if (!b) throw new Error('model yok: ' + n); open.set(n, self.ORT.session(b)); delete models[n]; } return open.get(n); }; // her model bir kez kurulur, ham hâli bellekten gider
  // Safari (iPhone'da bütün tarayıcılar) çok iş parçacıklı wasm'ı derlerken çöküyor: orada tek iş parçacığı
  const cores = navigator.hardwareConcurrency || 2, webkit = !/Chrom(e|ium)\/|Firefox\//.test(navigator.userAgent); self.ORT = await ortOpen(base + 'ort/', self.crossOriginIsolated && !webkit ? Math.max(1, Math.min(8, cores >> 1)) : 1, webkit ? 0 : 1); // telefonda bellek havuzu tutulmaz
  const { loadPyodide } = await import(/* @vite-ignore */ base + 'py/pyodide.mjs'), p = await loadPyodide({ indexURL: base + 'py/', stdout() {}, stderr() {} }); await p.loadPackage(['numpy', 'opencv-python', 'pillow', 'typing-extensions'], { messageCallback() {} });
  p.unpackArchive(take('homr-1.0.0-py3-none-any.whl'), 'zip', { extractDir: '/home/pyodide' }); p.runPython(kopru); return p;
}
onmessage = async ({ data: { at, pages, heic, pdf } }) => {
  base = at; try { py ??= await start(); if (heic) { await bring(list.filter(x => x.when === 'heic')); await py.loadPackage('pillow-heif', { messageCallback() {} }); py.runPython('import pillow_heif; pillow_heif.options.DECODE_THREADS = 0; pillow_heif.register_heif_opener()'); } } catch (e) { return postMessage({ err: 'kurulum', why: String(e?.stack ?? e) }); }
  try { const paths = pages.map((b, i) => { const f = `/tmp/girdi${i}`; py.FS.writeFile(f, new Uint8Array(b)); return f; }), f = py.globals.get('oku'), l = py.toPy(paths); postMessage({ xml: f(l, temizle, !!pdf) }); } catch (e) { postMessage({ err: 'okuma', why: String(e?.stack ?? e) }); }
};
