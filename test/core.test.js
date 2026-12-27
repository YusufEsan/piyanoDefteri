import { test, expect } from 'vitest';
import fs from 'node:fs';
import { DOMParser } from 'linkedom';
import MidiPkg from '@tonejs/midi';
import { parseMusicXML, fromMidi } from '../src/score.js';
import { needsLeft, leftHand, findKey } from '../src/accompany.js';
import { mergeXML } from '../src/files.js';
import { assignFingers, splitHands, keyX } from '../src/fingering.js';
const X = x => parseMusicXML(x, DOMParser), load = f => X(fs.readFileSync(f, 'utf8'));
const line = (ms, h, s = .5) => ms.map((m, i) => ({ h, m, t: i * s, s, f: null }));
const fing = (ms, h, s) => { const n = line(ms, h, s); assignFingers(n); return n.map(x => x.f).join(''); };
const CM = [60, 62, 64, 65, 67, 69, 71, 72];
test('Do majör gam parmakları', () => {
  expect(fing(CM, 'R')).toBe('12312345');
  expect(fing([...CM].reverse(), 'R')).toBe('54321321');
  expect(fing(CM.map(m => m - 12), 'L')).toBe('54321321');
  expect(fing(CM.map(m => m - 12).reverse(), 'L')).toBe('12312345');
});
test('üç sesli akor 1-3-5', () => {
  for (const [h, w] of [['R', '135'], ['L', '531']]) { const n = [60, 64, 67].map(m => ({ h, m, t: 0, s: 1, f: null })); assignFingers(n); expect(n.map(x => x.f).join('')).toBe(w); }
});
test('Mavi Tuna açılışı görseldeki parmaklarla aynı', () => {
  const s = load('public/ornekler/mavi-tuna.musicxml'); assignFingers(s.notes);
  expect(s.notes.filter(n => n.h === 'R').slice(0, 9).map(n => n.f).join('')).toBe('135555331');
  expect(s.notes.find(n => n.h === 'L').f).toBe(5);
  expect(s.notes.find(n => n.h === 'L').s).toBeCloseTo(1.8);
});
const HD = '<score-partwise><part-list/><part id="P1">', A = '<attributes><divisions>1</divisions></attributes>';
const nt = (s, o, d, x = '') => `<note><pitch><step>${s}</step><octave>${o}</octave></pitch><duration>${d}</duration>${x}</note>`;
test('bağlı nota tek basış olur', () => {
  const s = X(`${HD}<measure number="1">${A}${nt('C', 4, 4, '<tie type="start"/>')}</measure><measure number="2">${nt('C', 4, 2, '<tie type="stop"/>')}${nt('D', 4, 2)}</measure></part></score-partwise>`);
  expect(s.notes.map(n => [n.m, n.b, n.d])).toEqual([[60, 0, 6], [62, 6, 2]]);
});
test('tekrar ve dolaplar açılır', () => {
  const bar = (n, s, x = '', y = '') => `<measure number="${n}">${n === 1 ? A : ''}${x}${nt(s, 4, 4)}${y}</measure>`;
  const e = (k, t) => `<barline><ending number="${k}" type="${t}"/></barline>`, back = '<barline><repeat direction="backward"/></barline>';
  const s = X(`${HD}${bar(1, 'C')}${bar(2, 'D', e(1, 'start'), e(1, 'stop') + back)}${bar(3, 'E', e(2, 'start'), e(2, 'stop'))}${bar(4, 'F')}</part></score-partwise>`);
  expect(s.notes.map(n => n.m)).toEqual([60, 62, 60, 64, 65]);
});
test('tempo değişimi saniyeye yansır', () => {
  const s = X(`${HD}<measure number="1">${A}<sound tempo="60"/>${nt('C', 4, 4)}</measure><measure number="2"><sound tempo="120"/>${nt('C', 4, 4)}</measure></part></score-partwise>`);
  expect(s.notes.map(n => [n.t, n.s])).toEqual([[0, 4], [4, 2]]);
});
test.each(['MuzioClementi_SonatinaOpus36No1_Part1', 'ScottJoplin_The_Entertainer', 'JohannSebastianBach_PraeludiumInCDur_BWV846_1'])('gerçek nota: %s', f => {
  const s = load(`test/fixtures/${f}.xml`), g = assignFingers(s.notes);
  const by = h => s.notes.filter(n => n.h === h);
  expect(by('R').length).toBeGreaterThan(20); expect(by('L').length).toBeGreaterThan(20);
  let clash = 0, order = 0, far = 0, nul = 0;
  for (const h of 'RL') { const a = by(h); a.forEach((n, i) => { if (!n.f) nul++; for (let j = i + 1; j < a.length && a[j].t < n.rel - .04; j++) { const q = a[j]; if (q.f === n.f && q.f) clash++; if (Math.abs(q.t - n.t) < .01 && q.f && n.f && ((q.m > n.m) === (q.f > n.f)) !== (h === 'R')) order++; if (Math.abs(keyX(q.m) - keyX(n.m)) > 9.01) far++; } }); }
  console.log(f, 'nota', s.notes.length, 'ölçü', s.measures.length, 'sn', s.end.toFixed(1), { clash, order, far, nul }, s.warnings);
  expect(order).toBe(0); expect(clash / s.notes.length).toBeLessThan(.01); expect(far).toBeLessThan(3);
});
test('MIDI iki el', () => {
  const m = new MidiPkg.Midi(); m.header.setTempo(120); const a = m.addTrack(), b = m.addTrack(); a.addNote({ midi: 72, time: 0, duration: .5 }); b.addNote({ midi: 48, time: 0, duration: 1 });
  const s = fromMidi(new MidiPkg.Midi(m.toArray()));
  expect(s.notes.map(n => [n.h, n.m, +n.s.toFixed(2)])).toEqual([['L', 48, 1], ['R', 72, .5]]);
});

test('çok çalgılı MIDI: yalnızca seçilen partiler', () => {
  const M = MidiPkg.Midi, m = new M(); [[76, 'Melodi'], [60, 'Akor'], [40, 'Bas']].forEach(([p, n], i) => { const t = m.addTrack(); t.name = n; t.channel = i; for (let k = 0; k < 4; k++) t.addNote({ midi: p + k, time: k * .5, duration: .5 }); });
  const s = fromMidi(m, 'x', { R: 0, L: 2 }); expect(s.notes.filter(n => n.h === 'R').map(n => n.m)).toEqual([76, 77, 78, 79]); expect(s.notes.filter(n => n.h === 'L').map(n => n.m)).toEqual([40, 41, 42, 43]);
  expect(fromMidi(m, 'x', { R: 0, L: -1 }).notes.length).toBe(4); fs.mkdirSync('test/tmp', { recursive: true }); fs.writeFileSync('test/tmp/grup.mid', m.toArray());
});

test('art arda görüntüler tek parçada birleşir', () => {
  const x = fs.readFileSync('public/ornekler/nese.musicxml', 'utf8'), a = X(x), b = X(mergeXML([x, x], DOMParser));
  expect(b.notes.length).toBe(a.notes.length * 2); expect(b.measures.length).toBe(a.measures.length * 2); expect(b.end).toBeCloseTo(a.end * 2, 2);
});

test('tek ele sığmayan akor iki ele bölünür, sığan bölünmez', () => {
  const ch = (ms, t, h = 'R', s = 2) => ms.map(m => ({ h, m, t, s, f: null })), big = [48, 55, 60, 63, 67];
  const n = [...ch([60, 64, 67], 0), ...ch(big, 2), ...ch([72], 4)]; assignFingers(n);
  expect(n.slice(0, 3).every(x => x.h === 'R')).toBe(true); expect(n.at(-1).h).toBe('R');
  for (const h of 'LR') { const k = n.filter(x => x.t === 2 && x.h === h).map(x => keyX(x.m)); expect(k.length).toBeGreaterThan(0); expect(Math.max(...k) - Math.min(...k)).toBeLessThanOrEqual(8); }
  expect(n.every(x => x.f)).toBe(true);
  // sol el başka yerde meşgulse dokunma, ama eli de çarpıtma
  const b = [...ch([24, 28, 31, 36], 0, 'L'), ...ch([60, 67, 72, 79, 88], 0)]; splitHands(b); expect(b.filter(x => x.h === 'L').length).toBe(4); assignFingers(b); const r = b.filter(x => x.h === 'R' && x.f).map(x => keyX(x.m)); expect(Math.max(...r) - Math.min(...r)).toBeLessThanOrEqual(8);
});
test('tek dizekli sayfa iki dizekli sayfayla birleşir, eksik el susar', () => {
  const m = (n, clef, step, oct) => `<measure number="${n}">${clef ? `<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>${clef}</sign><line>${clef === 'G' ? 2 : 4}</line></clef></attributes>` : ''}<note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>4</duration><type>whole</type></note></measure>`;
  const doc = (...ps) => `<score-partwise><part-list>${ps.map((_, i) => `<score-part id="P${i}"><part-name/></score-part>`).join('')}</part-list>${ps.map((p, i) => `<part id="P${i}">${p}</part>`).join('')}</score-partwise>`;
  const one = doc(m(1, 'G', 'C', 5) + m(2, '', 'D', 5)), two = doc(m(1, 'G', 'E', 5), m(1, 'F', 'C', 3)), low = doc(m(1, 'F', 'G', 2));
  const s = parseMusicXML(mergeXML([one, two, low], DOMParser), DOMParser);
  expect(s.measures.map(x => x.len)).toEqual([4, 4, 4, 4]);
  expect(s.notes.map(n => [n.h, n.m, n.b]).sort((a, b) => a[2] - b[2] || b[1] - a[1])).toEqual([['R', 72, 0], ['R', 74, 4], ['R', 76, 8], ['L', 48, 8], ['L', 43, 12]]);
});

test('sol eli olmayan parçaya eşlik: tonda, melodinin altında, tek ele sığar', () => {
  for (const [f, pc, minor] of [['nese', 0, false], ['mavi-tuna', 0, false], ['fur-elise', 9, true]]) {
    const s = load(`public/ornekler/${f}.musicxml`); expect(needsLeft(s)).toBe(false);
    const own = s.notes.filter(n => n.h === 'R'); expect(needsLeft(s, own)).toBe(true); expect(findKey(own, s.fifths)).toMatchObject({ pc, minor });
    const L = leftHand(s, own); expect(L.length).toBeGreaterThan(20);
    for (const n of L) { expect(n.m).toBeGreaterThanOrEqual(36); for (const q of own) if (q.b < n.b + n.d - 1e-6 && q.b + q.d > n.b + 1e-6) expect(q.m).toBeGreaterThan(n.m); expect(n.t).toBeCloseTo(s.at(n.b), 6); expect(n.b + n.d).toBeLessThanOrEqual(s.measures.at(-1).b + s.measures.at(-1).len + 1e-6); }
    for (const X of [L, leftHand(s, own, 'sade'), leftHand(s, own, 'ritimli')]) for (const n of X) for (const q of own) if (Math.min(q.b + q.d, n.b + n.d) - Math.max(q.b, n.b) > .13) expect([1, 11]).not.toContain((q.m - n.m) % 12); // yarım ses çakışması yok
    const all = [...own, ...L].sort((a, b) => a.t - b.t || a.m - b.m); assignFingers(all); expect(L.every(n => n.f && n.h === 'L')).toBe(true);
  }
});
