import { test, expect } from 'vitest'; import fs from 'node:fs'; import { DOMParser } from 'linkedom'; import { parseMusicXML } from '../src/score.js'; import { leftHand, melody, mood } from '../src/accompany.js';
const F = ['nese', 'mavi-tuna', 'fur-elise'].map(f => 'public/ornekler/' + f + '.musicxml').concat(fs.readdirSync('test/fixtures').filter(f => f.endsWith('.xml')).map(f => 'test/fixtures/' + f));
test.each(F)('akıcı eşlik eşit aralıkla vurur, uzayan sesi melodiyle çakışmaz: %s', f => {
  const s = parseMusicXML(fs.readFileSync(f, 'utf8'), DOMParser), R = s.notes.filter(n => n.h === 'R'), L = leftHand(s, R), on = [...new Set(L.map(n => n.b))], gap = on.slice(1).map((b, i) => b - on[i]);
  expect(gap.filter(g => Math.abs(g - gap[0]) < .01).length / gap.length).toBeGreaterThan(.95);
  for (const n of L) for (const q of R) if (Math.min(q.t + q.s, n.t + n.ring) - Math.max(q.t, n.t) > .12) expect([1, 11]).not.toContain((q.m - n.m) % 12);
});
test.each(F)('ritimli eşlik: bir bas, ardından en çok ikili kısa ses, el açıklığı bir oktavı aşmaz: %s', f => {
  const s = parseMusicXML(fs.readFileSync(f, 'utf8'), DOMParser), R = s.notes.filter(n => n.h === 'R'), L = leftHand(s, R, 'ritimli'), at = new Map(); for (const n of L) at.set(n.b, [...(at.get(n.b) ?? []), n]);
  const G = [...at.values()].slice(0, -1); let pairs = 0; for (const [i, g] of G.entries()) { expect(g.length).toBeLessThanOrEqual(3); if (g.length === 2 && G[i - 1]?.length === 1) { pairs++; expect(g[1].m - G[i - 1][0].m).toBeLessThanOrEqual(12); } }
  expect(pairs / G.length).toBeGreaterThan(.25);
  for (const n of L) for (const q of R) if (Math.min(q.t + q.s, n.t + n.ring) - Math.max(q.t, n.t) > .12) expect([1, 11]).not.toContain((q.m - n.m) % 12);
});
test.each(F)('duygusal eşlik: pes bastan geniş açılır, eşit aralıkla vurur, melodinin altında kalır: %s', f => {
  const s = parseMusicXML(fs.readFileSync(f, 'utf8'), DOMParser), R = s.notes.filter(n => n.h === 'R'), L = leftHand(s, R, 'duygusal'), old = leftHand(s, R), low = L => { const m = L.map(n => n.m).sort((a, b) => a - b); return m[Math.floor(m.length * .1)]; }, on = [...new Set(L.map(n => n.b))], gap = on.slice(1).map((b, i) => b - on[i]).sort((a, b) => a - b), mid = gap[gap.length >> 1];
  expect(low(L)).toBeLessThanOrEqual(low(old)); expect(low(L)).toBeLessThanOrEqual(43); expect(Math.min(...L.map(n => n.m))).toBeGreaterThanOrEqual(33); expect(gap.filter(g => Math.abs(g - mid) < .01).length / gap.length).toBeGreaterThan(.9);
  for (const n of L) for (const q of R) if (Math.min(q.t + q.s, n.t + n.ring) - Math.max(q.t, n.t) > .12) { expect(q.m).toBeGreaterThan(n.m); expect((q.m - n.m) % 12).not.toBe(1); if (q.m - n.m <= 14) expect((q.m - n.m) % 12).not.toBe(11); }
});

test.each(F.slice(0, 3))('kendi sol eli olan parçada sol el değişir, asıl notalar ve sağ el bozulmaz: %s', f => {
  const s = parseMusicXML(fs.readFileSync(f, 'utf8'), DOMParser), before = JSON.stringify(s.notes), R = melody(s), right = s.notes.filter(n => n.h === 'R');
  expect(R.map(n => [n.m, n.t, n.s])).toEqual(right.map(n => [n.m, n.t, n.s])); expect(R[0]).not.toBe(right[0]);
  for (const k of ['duygusal', 'akici', 'ritimli', 'sade']) { const L = leftHand(s, R, k); expect(L.length).toBeGreaterThan(8); expect(L.every(n => n.h === 'L')).toBe(true); }
  expect(JSON.stringify(s.notes)).toBe(before);
});
