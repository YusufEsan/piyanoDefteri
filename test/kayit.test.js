import { test, expect } from 'vitest';
import { hands, toSource } from '../src/kayit.js';
import { fromSource } from '../src/files.js';
import { pack, unpack } from '../src/backup.js';
import { peek } from '../src/projects.js';
const n = (m, t, d = .4, v = .6) => ({ m, v, t, e: t + d });
test('kayıt çalındığı gibi geri gelir: zaman, süre, güç, el', async () => {
  const src = await toSource([n(48, 10, 1.8, .3), n(64, 10.01, .37, .9), n(67, 10.533, .2, .5), n(72, 11.2, .5, .7)]), s = await fromSource(src, 'x');
  expect(s.notes.map(q => [q.h, q.m])).toEqual([['L', 48], ['R', 64], ['R', 67], ['R', 72]]);
  [[0, 1.8, .3], [.01, .37, .9], [.533, .2, .5], [1.2, .5, .7]].forEach(([t, d, v], i) => { expect(s.notes[i].t).toBeCloseTo(t, 2); expect(s.notes[i].s).toBeCloseTo(d, 2); expect(s.notes[i].v).toBeCloseTo(v, 1); });
  expect(s.auto).toBe(null); expect(s.warnings).toEqual([]);
});
test('pedal: ses uzar, basılı süre değişmez', async () => {
  const s = await fromSource(await toSource([n(60, 5, .3), n(60, 7, .3), n(64, 5, .3), n(65, 8.5, .3)], [{ t: 5.1, on: true }, { t: 8, on: false }]), 'x'), [a, b, c, d] = s.notes;
  expect([a.m, b.m]).toEqual([60, 64]); expect(a.s).toBeCloseTo(.3, 2); expect(a.ring).toBeCloseTo(2, 1); expect(b.ring).toBeCloseTo(3, 1); expect(c.ring).toBeCloseTo(1, 1); expect(d.ring).toBeUndefined();
});
test('tek elle çalınan ezgi orta Do altına inince el değiştirmez', () => {
  expect(new Set(hands([67, 65, 64, 62, 60, 59, 57, 59, 60].map((m, i) => n(m, i * .4))).map(q => q.h))).toEqual(new Set(['R']));
  expect(new Set(hands([48, 50, 52, 53, 55].map((m, i) => n(m, i * .4))).map(q => q.h))).toEqual(new Set(['L']));
});
test('yalnız sol el ve yedek dosyası', async () => {
  const src = await toSource([n(40, 0), n(43, .5), n(47, 1)]), s = await fromSource(src, 'x'); expect(s.notes.every(q => q.h === 'L')).toBe(true);
  const { good, bad } = await unpack(await pack([{ id: 'a'.repeat(64), title: 'Kaydım', src, peek: peek(s), at: 0, made: 1, opened: 1 }])); expect(bad).toBe(0); expect(good[0].src.kayit).toBe(true); expect((await fromSource(good[0].src, 'x')).notes.length).toBe(3);
});
