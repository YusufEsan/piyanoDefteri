// Tarayıcıda çalışan nota okuyucunun dosyalarını public/oku'ya indirir; eksiksiz olanı yeniden indirmez.
// Liste ve özetler src/oku.json'da. --yumusak: indiremezse uyarır ama durdurmaz.
import fs from 'node:fs/promises'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), list = JSON.parse(await fs.readFile(root + 'src/oku.json', 'utf8')), ok = (b, x) => b.length === x.size && createHash('sha256').update(b).digest('hex') === x.sha256;
async function one(x) {
  const f = path.join(root, 'public/oku', x.to), old = await fs.readFile(f).catch(() => null); if (old && ok(old, x)) return 0;
  for (let k = 0; ; k++) try { const r = await fetch(x.url); if (!r.ok) throw new Error(`${r.status} ${x.url}`); const b = Buffer.from(await r.arrayBuffer()); if (!ok(b, x)) throw new Error('Beklenen dosya gelmedi: ' + x.url); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f + '.tmp', b); await fs.rename(f + '.tmp', f); return 1; } catch (e) { if (k === 2) throw e; }
}
try { const n = (await Promise.all(list.map(one))).reduce((a, b) => a + b); if (n) console.log(`Nota okuyucu: ${n} dosya indirildi.`); } catch (e) { console.error('Nota okuyucu indirilemedi, PDF ve fotoğraf okuma çalışmaz:', e.message); if (!process.argv.includes('--yumusak')) process.exit(1); }
