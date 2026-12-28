// Projeleri tek dosyaya koyar, geri alır. Dosya: gzip'li JSON (.piyano; eski adıyla .learnpiano); her şey tarayıcıda olur, hiçbir yere gönderilmez.
import { gzipSync, gunzipSync, strToU8, strFromU8 } from 'fflate';
import { fromSource } from './files.js';
import { peek } from './projects.js';
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const bytes = async x => new Uint8Array(x.arrayBuffer ? await x.arrayBuffer() : x);
export const isBackup = f => /\.(piyano|learnpiano)$/i.test(f.name);

export async function pack(list) {
  const projects = []; for (const { peek: _, src, ...p } of list) projects.push({ ...p, src: src.xml ? { xml: src.xml, pages: await Promise.all((src.pages ?? []).map(async x => ({ name: x.name, xml: x.xml === src.xml ? null : x.xml, thumb: x.thumb ? { type: x.thumb.type, data: b64(await bytes(x.thumb)) } : null }))) } : { midi: b64(await bytes(src.midi)), pick: src.pick ?? null, ...(src.kayit ? { kayit: true } : {}) } });
  return gzipSync(strToU8(JSON.stringify({ app: 'learnPiano', v: 1, projects })));
}
const num = (x, d) => Number.isFinite(x) ? x : d, one = (x, all, d) => all.includes(x) ? x : d;
// Dosya dışarıdan gelir: yalnız bilinen alanlar alınır, her nota yeniden okunarak sınanır
export async function unpack(u8) {
  let d; try { d = JSON.parse(strFromU8(u8[0] === 0x1f ? gunzipSync(u8) : u8)); } catch { throw new Error('Yedek dosyası açılamadı; bozuk ya da eksik olabilir.'); }
  if (d?.app !== 'learnPiano' || !Array.isArray(d.projects)) throw new Error('Bu dosya bir proje yedeği değil.');
  if (d.v > 1) throw new Error('Bu yedek sitenin daha yeni bir sürümünden. Sayfayı yenileyip yeniden dene.');
  const good = []; let bad = 0;
  for (const p of d.projects) try {
    const title = String(p.title || 'Adsız parça').slice(0, 120), src = typeof p.src.xml === 'string' ? { xml: p.src.xml, pages: (Array.isArray(p.src.pages) ? p.src.pages : []).map(x => ({ name: String(x.name).slice(0, 200), xml: typeof x.xml === 'string' ? x.xml : p.src.xml, thumb: x.thumb && /^image\/(jpeg|png|webp)$/.test(x.thumb.type) ? new Blob([un64(x.thumb.data)], { type: x.thumb.type }) : null })) } : { midi: un64(p.src.midi).buffer, pick: p.src.pick && Number.isInteger(p.src.pick.R) && Number.isInteger(p.src.pick.L) ? { R: p.src.pick.R, L: p.src.pick.L } : null, ...(p.src.kayit === true ? { kayit: true } : {}) };
    if (!/^[0-9a-f]{64}$/.test(p.id)) throw new Error('kimlik'); if (src.xml && !src.pages.length) delete src.pages;
    const s = await fromSource(src, title), n = s.measures.length, lp = p.loop; good.push({ id: p.id, title, src, peek: peek(s), at: Math.max(-1.2, Math.min(s.end, num(p.at, 0))), bpm: p.bpm > 0 ? Math.max(20, Math.min(300, num(p.bpm, 90))) : null, hand: one(p.hand, ['L', 'R', 'both'], 'both'), loop: Array.isArray(lp) && lp.every(i => Number.isInteger(i) && i >= 0 && i < n) && lp.length === 2 && lp[0] <= lp[1] ? lp : null, ...(typeof p.left === 'boolean' ? { left: p.left } : {}), ...(one(p.style, ['akici', 'ritimli', 'sade']) ? { style: p.style } : {}), ...(one(p.eslik, ['oto', 'duygusal', 'akici', 'ritimli', 'sade']) ? { eslik: p.eslik } : {}), ...(one(p.solel, ['orijinal', 'oto', 'duygusal', 'akici', 'ritimli', 'sade']) ? { solel: p.solel } : {}), made: num(p.made, Date.now()), opened: num(p.opened, 0) });
  } catch (e) { console.error(e); bad++; }
  return { good, bad };
}
// Aynı proje iki yerde varsa en son açılan kalır
export async function restore(u8, store) { const { good, bad } = await unpack(u8); let added = 0, same = 0; for (const p of good) { const old = await store.get(p.id); if (old && old.opened >= p.opened) { same++; continue; } await store.put(p); added++; } return { added, same, bad }; }
