// PDF ve fotoğrafı sitenin içinde okur: PDF burada resme çevrilir, okuma ayrı bir işçide yapılır.
const at = () => new URL('./oku/', document.baseURI).href;
async function pdfPages(buf, signal) {
  const [pdf, { default: src }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]); pdf.GlobalWorkerOptions.workerSrc = src;
  const task = pdf.getDocument({ data: buf, wasmUrl: at() + 'pdf/' }), out = [];
  try { const d = await task.promise; for (let i = 1; i <= d.numPages; i++) { signal?.throwIfAborted(); const p = await d.getPage(i), v = p.getViewport({ scale: 300 / 72 }), c = document.createElement('canvas'); c.width = Math.ceil(v.width); c.height = Math.ceil(v.height); await p.render({ canvas: c, viewport: v, background: 'white', intent: 'print' }).promise; out.push(await (await new Promise(r => c.toBlob(r))).arrayBuffer()); c.width = 0; p.cleanup(); } }
  finally { task.destroy(); } return out;
}
export function reader(signal, onLoad) {
  let w = null; const close = () => { w?.terminate(); w = null; }; signal?.addEventListener('abort', close);
  return { close, async read(file, ext) {
    const pdf = ext === 'pdf', buf = await file.arrayBuffer(); let pages; try { pages = pdf ? await pdfPages(buf, signal) : [buf]; } catch (e) { signal?.throwIfAborted(); console.error(e); throw new Error('PDF açılamadı; bozuk ya da şifreli olabilir.'); } signal?.throwIfAborted();
    w ??= new Worker(new URL('./okuyucu-isci.js', import.meta.url), { type: 'module' });
    return new Promise((ok, no) => {
      signal?.addEventListener('abort', () => no(signal.reason), { once: true }); const lost = why => { console.error('Nota okuyucu:', why); close(); no(new Error('Nota okuyucu açılamadı. Bağlantını denetleyip yeniden dene; tarayıcın eskiyse güncelle.')); };
      w.onerror = e => lost(e.message || e); w.onmessage = ({ data: d }) => { if (d.total) onLoad?.(d.got, d.total); else if (d.ready) onLoad?.(1, 1); else if (d.xml) ok(d.xml); else if (d.err === 'kurulum') lost(d.why); else { console.error(d.why); no(new Error('Bu görüntüde nota okunamadı. Sayfayı düz, aydınlık ve yakından çekip yeniden dene.')); } };
      w.postMessage({ at: at(), pages, pdf, heic: /^hei/.test(ext) }, pages);
    });
  } };
}
