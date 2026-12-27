import { test, expect } from 'vitest'; import fs from 'node:fs'; import { DOMParser } from 'linkedom'; import { pack, unpack, restore } from '../src/backup.js'; import { fromSource } from '../src/files.js'; import { peek } from '../src/projects.js'; import { strToU8 } from 'fflate';
globalThis.DOMParser = DOMParser;
const xml = fs.readFileSync('public/ornekler/nese.musicxml', 'utf8'), id = 'ab'.repeat(32);
const make = async o => { const src = { xml, pages: [{ name: 'nese.png', xml, thumb: new Blob([new Uint8Array([1, 2, 250])], { type: 'image/jpeg' }) }] }; return { id, title: 'Neşe', src, peek: peek(await fromSource(src, 'Neşe')), at: 5, bpm: 80, hand: 'R', loop: [1, 3], left: true, style: 'sade', made: 1, opened: 10, ...o }; };
test('dışa aktarılan proje aynen geri gelir', async () => {
  const p = await make(), { good: [g], bad } = await unpack(await pack([p])); expect(bad).toBe(0); expect({ ...g, src: 0 }).toEqual({ ...p, src: 0 }); expect(g.src.xml).toBe(xml); expect(g.src.pages[0].xml).toBe(xml); expect([...new Uint8Array(await g.src.pages[0].thumb.arrayBuffer())]).toEqual([1, 2, 250]);
  const midi = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 12, 0, 0x90, 60, 64, 96, 0x80, 60, 0, 0, 0xff, 0x2f, 0]).buffer, m = await unpack(await pack([{ ...p, src: { midi, pick: null } }])); expect(m.bad).toBe(0); expect([...new Uint8Array(m.good[0].src.midi)]).toEqual([...new Uint8Array(midi)]);
});
test('yeni olan kalır, bozuk kayıt ötekileri düşürmez, yabancı dosya geri çevrilir', async () => {
  const db = new Map(), store = { get: async i => db.get(i), put: async p => { db.set(p.id, p); } }, p = await make(), f = await pack([p, { ...p, id: 'cd'.repeat(32), src: { xml: '<x/>', pages: [] } }]);
  expect(await restore(f, store)).toEqual({ added: 1, same: 0, bad: 1 }); expect(await restore(f, store)).toEqual({ added: 0, same: 1, bad: 1 }); expect((await restore(await pack([await make({ opened: 20 })]), store)).added).toBe(1);
  await expect(unpack(strToU8('merhaba'))).rejects.toThrow('açılamadı'); await expect(unpack(strToU8('{"a":1}'))).rejects.toThrow('yedeği değil');
});
test('eski uzantılı yedek de tanınır', async () => { const { isBackup } = await import('../src/backup.js'); expect(['a.piyano', 'a.learnpiano', 'a.mid'].map(name => isBackup({ name }))).toEqual([true, true, false]); });
