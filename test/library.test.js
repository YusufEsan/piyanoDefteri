import { test, expect } from 'vitest'; import fs from 'node:fs'; import { DOMParser } from 'linkedom'; import { parseMusicXML } from '../src/score.js'; import { needsLeft } from '../src/accompany.js'; import { assignFingers } from '../src/fingering.js';
const L = JSON.parse(fs.readFileSync('public/ornekler/liste.json', 'utf8'));
test('en az 25 hazır parça, adları ayrı, dosyaları yerinde', () => { expect(L.length).toBeGreaterThanOrEqual(25); expect(new Set(L.map(p => p.title)).size).toBe(L.length); expect(new Set(fs.readdirSync('public/ornekler').filter(f => f.endsWith('.musicxml'))).size).toBe(L.length); });
test.each(L)('$title: iki el, her nota parmaklı, akor tek ele sığar', p => {
  const s = parseMusicXML(fs.readFileSync(`public/ornekler/${p.id}.musicxml`, 'utf8'), DOMParser); expect(s.warnings).toEqual([]); expect(needsLeft(s)).toBe(false); assignFingers(s.notes); expect(s.notes.every(n => n.f)).toBe(true); expect(s.notes.some(n => n.moved)).toBe(false);
});
