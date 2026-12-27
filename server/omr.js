// Yerel nota okuyucu: PDF/fotoğraf -> MusicXML. Yalnızca bu bilgisayardan erişilir.
import { execFile } from 'node:child_process'; import fs from 'node:fs/promises'; import { existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { promisify } from 'node:util';
const run = promisify(execFile), bin = path.join(path.dirname(fileURLToPath(import.meta.url)), '.venv/bin/homr'), OK = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'heic', 'heif'], MAX = 40e6;
let queue = Promise.resolve();
async function read(buf, ext, signal) {
  signal.throwIfAborted();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'learnpiano-'));
  try {
    let f = path.join(dir, 'nota.' + ext); await fs.writeFile(f, buf);
    if (ext.startsWith('hei')) { const o = path.join(dir, 'nota.jpg'); await run('sips', ['-s', 'format', 'jpeg', f, '--out', o]); await fs.rm(f); f = o; }
    if (ext !== 'pdf') { const o = path.join(dir, 'temiz.png'); await run(path.join(path.dirname(bin), 'python'), ['-I', path.join(path.dirname(fileURLToPath(import.meta.url)), 'temizle.py'), f, o]); await fs.rm(f); f = o; }
    await run(bin, ['--no-title', f], { cwd: dir, signal, timeout: 15 * 60e3, maxBuffer: 5e7 });
    const out = (await fs.readdir(dir)).filter(n => n.endsWith('.musicxml')).sort((a, b) => b.startsWith('merged') - a.startsWith('merged'))[0];
    if (!out) throw new Error('çıktı yok'); return await fs.readFile(path.join(dir, out), 'utf8');
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}
async function handle(req, res, next) {
  if (!/^\/api\/omr(\?|$)/.test(req.url)) return next();
  const fail = (c, e) => { res.statusCode = c; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ error: e })); };
  const host = req.headers.host || '', org = req.headers.origin;
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || (org && org !== 'http://' + host)) return fail(403, 'Yalnızca bu bilgisayardan kullanılabilir.');
  if (!existsSync(bin)) return fail(503, 'Nota okuyucu kurulu değil. “npm run kur” yaz.');
  if (req.method === 'GET') { res.setHeader('x-learnpiano', '1'); res.setHeader('content-type', 'application/json'); return res.end('{"ok":true}'); }
  if (req.method !== 'POST') return fail(405, 'Desteklenmiyor.');
  const ext = String(req.headers['x-file-ext'] || '').toLowerCase(); if (!OK.includes(ext)) return fail(415, 'Bu dosya türü okunamıyor.');
  const parts = []; let n = 0;
  try { for await (const c of req) { n += c.length; if (n > MAX) return fail(413, 'Dosya 40 MB’tan büyük.'); parts.push(c); } } catch { return; }
  const ab = new AbortController(); res.on('close', () => { if (!res.writableEnded) ab.abort(); });
  const job = queue.then(() => read(Buffer.concat(parts), ext, ab.signal)); queue = job.catch(() => {});
  try { const x = await job; res.setHeader('content-type', 'application/xml; charset=utf-8'); res.end(x); } catch (e) { if (ab.signal.aborted) return; console.error(e); fail(422, 'Bu görüntüde nota okunamadı. Sayfayı düz, aydınlık ve yakından çekip yeniden dene.'); }
}
export const omr = () => ({ name: 'learnpiano-omr', configureServer(s) { s.middlewares.use(handle); }, configurePreviewServer(s) { s.middlewares.use(handle); } });
