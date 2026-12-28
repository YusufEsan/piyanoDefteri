import { unzipSync, strFromU8 } from 'fflate';
import { parseMusicXML, fromMidi, midiTracks } from './score.js';
import { sustain } from './kayit.js';
const decode = u8 => u8[0] === 0xFF && u8[1] === 0xFE ? new TextDecoder('utf-16le').decode(u8) : u8[0] === 0xFE && u8[1] === 0xFF ? new TextDecoder('utf-16be').decode(u8) : new TextDecoder().decode(u8);
export const helper = () => fetch('api/omr').then(r => r.ok && r.headers.get('x-learnpiano') === '1' ? r.json() : null).catch(() => null);

// Aynı parçanın art arda görüntüleri: ölçüler sırayla birleşir
export function mergeXML(xs, Parser = DOMParser) {
  const ds = xs.map(x => new Parser().parseFromString(x, 'text/xml')), kids = (e, q) => [...e.children].filter(c => c.tagName.toLowerCase() === q), parts = d => [...d.querySelectorAll('part')];
  const base = ds.reduce((a, d) => parts(d).length > parts(a).length ? d : a), out = parts(base), first = out.map(p => kids(kids(p, 'measure')[0] ?? p, 'attributes')[0]?.cloneNode(true)), rows = out.map(() => []);
  for (const d of ds) {
    const ps = parts(d), n = Math.max(...ps.map(p => kids(p, 'measure').length)), at = Array(out.length).fill(null);
    // Eksik dizek: Fa anahtarlı tek dizek sol el, yoksa sırasıyla; kalan el o sayfada susar
    if (ps.length === 1 && out.length > 1) at[ps[0].querySelector('clef sign')?.textContent.trim() === 'F' ? out.length - 1 : 0] = ps[0]; else ps.forEach((p, k) => { at[k] = p; });
    at.forEach((p, k) => { const ms = p ? kids(p, 'measure').map(m => base.importNode ? base.importNode(m, true) : m.cloneNode(true)) : [];
      while (ms.length < n) { const m = kids(out[k], 'measure')[0].cloneNode(false); if (!ms.length && !rows[k].length && first[k]) m.appendChild(first[k].cloneNode(true)); ms.push(m); } rows[k].push(...ms); });
  }
  out.forEach((p, k) => { kids(p, 'measure').forEach(m => m.remove()); rows[k].forEach((m, i) => { m.setAttribute('number', i + 1); p.appendChild(m); }); });
  return typeof XMLSerializer === 'undefined' ? base.toString() : new XMLSerializer().serializeToString(base);
}
const omr = async (file, ext, signal) => {
  const r = await fetch('api/omr', { method: 'POST', signal, body: file, headers: { 'x-file-ext': ext, 'content-type': 'application/octet-stream' } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Nota okunamadı.'); return r.text();
};
const mb = b => Math.round(b / 1e6);
const isPic = f => /\.(png|jpe?g|webp|heic|heif)$/i.test(f.name) || f.type.startsWith('image/');

const midi = async buf => { const { default: pkg, Midi } = await import('@tonejs/midi'); try { return new (Midi ?? pkg.Midi)(buf); } catch { throw new Error('Bu MIDI dosyası okunamadı; bozuk olabilir.'); } };
const extOf = f => /\.\w+$/.test(f.name) ? f.name.toLowerCase().split('.').pop() : f.type.split('/')[1], isXml = f => /\.(xml|musicxml|mxl)$/i.test(f.name);
const done = new WeakMap(); // okunan sayfa: başka sayfa hata verirse yeniden okutma
export const canJoin = f => isPic(f) || isXml(f) || /\.pdf$/i.test(f.name);
export const needsReading = files => files.some(f => isPic(f) || /\.pdf$/i.test(f.name));
// Projede saklanan sayfa, yeniden okunmayan bir dosya gibi davranır
const kept = new WeakMap();
export const pageOf = f => kept.get(f);
export function fromPage(p) { const f = new File([p.xml], p.name + '.musicxml'); kept.set(f, p); done.set(f, p.xml); return f; }
// Saklanan projeyi yeniden kur
export async function fromSource(src, title) {
  const m = src.xml ? null : await midi(src.midi), s = m ? fromMidi(m, title, src.pick) : parseMusicXML(src.xml); s.title = title; s.src = src;
  if (src.kayit) { s.warnings = []; s.auto = null; sustain(s.notes, m.tracks.flatMap(t => t.controlChanges[64] ?? []).sort((a, b) => a.time - b.time)); } return s; // kendi kaydı: çalındığı gibi kalır, sol el kendiliğinden eklenmez
}
export const inOrder = files => [...files].sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));

export async function readScore(files, onStatus = () => {}, choose = null, signal) {
  const file = files[0];
  if (files.length > 1 && !files.every(canJoin)) throw new Error('MIDI dosyaları birleştirilemez; tek başına yükle.');
  const ext = file.name.toLowerCase().split('.').pop(), base = file.name.replace(/\.[^.]+$/, '');
  let s;
  if (['mid', 'midi'].includes(ext)) {
    const buf = await file.arrayBuffer(), m = await midi(buf), tr = midiTracks(m);
    const pick = tr.length > 2 && choose ? await choose(tr.map((t, i) => ({ i, name: t.name || t.instrument?.name || 'Parti ' + (i + 1), count: t.notes.length, mean: t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length }))) : null;
    s = fromMidi(m, base, pick); s.src = { midi: buf, pick };
  } else if (files.length === 1 && isXml(file)) { const xml = await xmlFrom(file, ext); s = parseMusicXML(xml); s.src = { xml, pages: [{ name: file.name, xml }] }; }
  else if (files.every(canJoin)) {
    const web = files.some(f => !isXml(f) && !done.has(f)) && !await helper() ? (await import('./okuyucu.js')).reader(signal, (got, all) => onStatus(got < all ? `Nota okuyucu iniyor: ${mb(got)} / ${mb(all)} MB` : 'Notan okunuyor', at, got / all)) : null; let at = 0; // bilgisayarda kurulu okuyucu varsa o, yoksa sitenin kendisi okur
    try {
    const xs = []; for (const [i, f] of files.entries()) { at = i; onStatus(files.length > 1 ? `${files.length} sayfadan ${i + 1}. okunuyor` : 'Notan okunuyor', i); 
      const x = extOf(f); try { if (!done.has(f)) done.set(f, isXml(f) ? await xmlFrom(f, x) : web ? await web.read(f, x) : await omr(f, x, signal)); } catch (e) { if (files.length > 1 && !signal?.aborted) e.message = `${i + 1}. sayfa: ${e.message}`; throw e; } xs.push(done.get(f)); }
    const xml = xs.length > 1 ? mergeXML(xs) : xs[0]; s = parseMusicXML(xml); s.src = { xml, pages: files.map((f, i) => kept.get(f) ?? { name: f.name, xml: xs[i] }) }; s.title = ''; if (files.some(f => !isXml(f))) s.warnings.unshift('Görüntüden okundu, yanlış nota olabilir.');
    } finally { web?.close(); }
  } else if (/^gp[x345]?$/.test(ext)) throw new Error('Guitar Pro dosyası doğrudan açılamıyor. MuseScore’da açıp MusicXML ya da MIDI olarak kaydet, sonra onu yükle.');
  else throw new Error(`.${ext} dosyaları desteklenmiyor. MusicXML, MXL, MIDI, PDF veya nota fotoğrafı yükle.`);
  s.title ||= base; return s;
}
async function xmlFrom(file, ext) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  if (ext !== 'mxl' && !(u8[0] === 0x50 && u8[1] === 0x4B)) return decode(u8);
  let z; try { z = unzipSync(u8, { filter: f => f.originalSize < 6e7 && /\.(xml|musicxml)$/i.test(f.name) }); } catch { throw new Error('MXL dosyası açılamadı; bozuk olabilir.'); }
  const c = z['META-INF/container.xml'], p = c && strFromU8(c).match(/full-path="([^"]+)"/)?.[1], k = p && z[p] ? p : Object.keys(z).find(n => !n.startsWith('META-INF'));
  if (!k) throw new Error('MXL dosyasının içinde nota bulunamadı.'); return decode(z[k]);
}
