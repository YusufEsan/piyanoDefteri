// Telifsiz örnekleri MusicXML olarak üretir: node scripts/make-samples.mjs
import fs from 'node:fs';
import { DOMParser } from 'linkedom';
import { parseMusicXML } from '../src/score.js';
import { peek } from '../src/projects.js';
import { SONGS, SHEETS } from './songs.mjs';
import { MORE, MORE2 } from './songs2.mjs';
const T = { 8: ['whole', 0], 1.5: ['eighth', 1], 6: ['half', 1], 4: ['half', 0], 3: ['quarter', 1], 2: ['quarter', 0], 1: ['eighth', 0], .5: ['16th', 0], 12: ['whole', 1] };
const pitch = p => { const [, s, a, o] = p.match(/^([A-G])([#b]?)(\d)$/); return `<pitch><step>${s}</step>${a ? `<alter>${a === '#' ? 1 : -1}</alter>` : ''}<octave>${o}</octave></pitch>`; };
// ses: "C4:2 E4+G4:2 r:2" ; süre birimi sekizlik
const voice = (src, v, staff, acc, SG = {}) => src.trim().split(/\s+/).map(tok => {
  const [p, d] = tok.split(':'), [ty, dot] = T[+d], tail = c => `<duration>${d * 2}</duration><voice>${v}</voice><type>${ty}</type>${dot ? '<dot/>' : ''}${c}<staff>${staff}</staff>`;
  if (p === 'r') return `<note><rest/>${tail('')}</note>`;
  return p.split('+').map((q, i) => { const [, s, a, o] = q.match(/^([A-G])([#b]?)(\d)$/), k = s + o, was = acc[k] ?? SG[s] ?? ''; let c = ''; if (a !== was) { c = `<accidental>${a === '#' ? 'sharp' : a === 'b' ? 'flat' : 'natural'}</accidental>`; acc[k] = a; } return `<note>${i ? '<chord/>' : ''}${pitch(q)}${tail(c)}</note>`; }).join('');
}).join('');
const len = s => s.trim().split(/\s+/).reduce((a, t) => a + +t.split(':')[1], 0);
function score(title, composer, [beats, type], bpm, unit, bars, pickup, fifths = 0) {
  const SG = {}; for (let i = 0; i < Math.abs(fifths); i++) SG[(fifths > 0 ? 'FCGDAEB' : 'BEADGCF')[i]] = fifths > 0 ? '#' : 'b';
  const ms = bars.map((b, i) => { const acc = {}, acl = {}; const [r, ...ls] = b; let x = voice(r, 1, 1, acc, SG); ls.forEach((l, k) => x += `<backup><duration>${len(k ? ls[k - 1] : r) * 2}</duration></backup>` + voice(l, 5 + k, 2, acl, SG));
    const at = i ? '' : `<attributes><divisions>4</divisions><key><fifths>${fifths}</fifths></key><time><beats>${beats}</beats><beat-type>${type}</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>${unit}</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><staff>1</staff><sound tempo="${unit === 'eighth' ? bpm / 2 : bpm}"/></direction>`;
    return `<measure number="${pickup ? i : i + 1}"${pickup && !i ? ' implicit="yes"' : ''}>${at}${x}${i === bars.length - 1 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : ''}</measure>`; }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><work><work-title>${title}</work-title></work><identification><creator type="composer">${composer}</creator></identification><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">\n${ms}\n</part></score-partwise>\n`;
}
const write = (id, xml) => fs.writeFileSync(`public/ornekler/${id}.musicxml`, xml);
const C = ['r:2 E3+G3:2 E3+G3:2', 'C3:6'], G = ['G2:2 D3+F3:2 D3+F3:2'];
fs.writeFileSync('public/ornekler/mavi-tuna.musicxml', score('Mavi Tuna (kolay)', 'Johann Strauss II', [3, 4], 100, 'quarter', [
  ['C4:2 E4:2 G4:2', 'r:6'], ['G4:2 r:2 G5:2', ...C], ['G5:2 r:2 E5:2', ...C], ['E5:2 r:2 C4:2', ...C], ['C4:2 E4:2 G4:2', ...C], ['G4:2 r:2 G5:2', ...C], ['G5:2 r:2 F5:2', ...G], ['F5:2 r:2 B3:2', ...G],
  ['B3:2 D4:2 A4:2', ...G], ['A4:2 r:2 A5:2', ...G], ['A5:2 r:2 F5:2', ...G], ['F5:2 r:2 B3:2', ...G], ['B3:2 D4:2 A4:2', ...G], ['A4:2 r:2 A5:2', ...G], ['A5:2 r:2 E5:2', ...C], ['E5:6', 'C3:6']]));
const a = 'r:.5 C4:.5 E4:.5', am = 'A2:.5 E3:.5 A3:.5 r:.5 r:1', em = 'E2:.5 E3:.5 G#3:.5 r:.5 r:1';
const A1 = [['E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5', 'r:3'], ['A4:1 r:.5 C4:.5 E4:.5 A4:.5', am], ['B4:1 r:.5 E4:.5 G#4:.5 B4:.5', em]];
fs.writeFileSync('public/ornekler/fur-elise.musicxml', score('Für Elise (açılış)', 'Ludwig van Beethoven', [3, 8], 100, 'eighth', [
  ['E5:.5 D#5:.5', 'r:1'], ...A1, ['C5:1 r:.5 E4:.5 E5:.5 D#5:.5', am], ...A1, ['A4:1 r:.5 B4:.5 C5:.5 D5:.5'.replace('A4:1 r:.5 ', 'C5:.5 B4:.5 A4:.5 '), am],
  ['E5:1 r:.5 G4:.5 F5:.5 E5:.5', 'C3:.5 G3:.5 C4:.5 r:.5 r:1'], ['D5:1 r:.5 F4:.5 E5:.5 D5:.5', 'G2:.5 G3:.5 B3:.5 r:.5 r:1'], ['C5:1 r:.5 E4:.5 D5:.5 C5:.5', am], ['B4:2 r:1', 'E2:.5 E3:.5 r:.5 r:.5 r:1'], ...A1, ['C5:1 r:.5 E4:.5 E5:.5 D#5:.5', am], ['E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5', 'r:3'], A1[1], ['B4:1 r:.5 E4:.5 C5:.5 B4:.5', em], ['A4:3', 'A2:.5 E3:.5 A3:2']], true));
fs.writeFileSync('public/ornekler/do-majör-gam.musicxml'.replace('ö', 'o'), score('Do majör gam', 'Alıştırma', [4, 4], 80, 'quarter', [
  ['C4:2 D4:2 E4:2 F4:2', 'C3:2 D3:2 E3:2 F3:2'], ['G4:2 A4:2 B4:2 C5:2', 'G3:2 A3:2 B3:2 C4:2'], ['C5:2 B4:2 A4:2 G4:2', 'C4:2 B3:2 A3:2 G3:2'], ['F4:2 E4:2 D4:2 C4:2', 'F3:2 E3:2 D3:2 C3:2']]));
const o1 = ['E4:2 E4:2 F4:2 G4:2', 'C3+G3:4 C3+G3:4'], o2 = ['G4:2 F4:2 E4:2 D4:2', 'C3+G3:4 G2+G3:4'.replace('G2+G3', 'B2+G3')], o3 = ['C4:2 C4:2 D4:2 E4:2', 'C3+G3:4 C3+G3:4'];
const end = ['D4:3 C4:1 C4:4', 'B2+G3:4 C3+G3:4'], half = ['E4:3 D4:1 D4:4', 'C3+G3:4 B2+G3:4'];
fs.writeFileSync('public/ornekler/nese.musicxml', score('Neşeye Övgü', 'Ludwig van Beethoven', [4, 4], 100, 'quarter', [o1, o2, o3, half, o1, o2, o3, end,
  ['D4:2 D4:2 E4:2 C4:2', 'B2+G3:4 C3+G3:4'], ['D4:2 E4:1 F4:1 E4:2 C4:2', 'B2+G3:4 C3+G3:4'], ['D4:2 E4:1 F4:1 E4:2 D4:2', 'B2+G3:4 C3+G3:4'], ['C4:2 D4:2 G3:4', 'C3:4 B2:4'], o1, o2, o3, end]));

// --- scripts/songs.mjs: sağ el elle yazılı, sol el ölçü başındaki akordan kurulur ---
const midi = p => { const [, s, a, o] = p.match(/^([A-G])([#b]?)(\d)$/); return { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[s] + (a === '#' ? 1 : a ? -1 : 0) + 12 * (+o + 1); };
const low = src => Math.min(...src.split(' ').flatMap(t => t[0] === 'r' ? [] : t.split(':')[0].split('+').map(midi)));
// Akorun sesleri yazımıyla: kök, üçlü, beşli
const tones = c => { const [, r, a, m] = c.match(/^([A-G])([#b]?)(m?)$/), L = 'CDEFGAB', i = L.indexOf(r), root = midi(r + a + '3') % 12; return [[0, 0], [2, m ? 3 : 4], [4, 7]].map(([d, k]) => { const l = L[(i + d) % 7]; for (const x of ['', '#', 'b']) if (midi(l + x + '3') % 12 === (root + k) % 12) return l + x; throw new Error('akor yazılamadı: ' + c); }); };
function left(chord, bar, len, meter, style) {
  if (!chord) return `r:${len}`;
  const cs = chord.split(' '), d = len / cs.length;
  return cs.map(c => {
    const t = tones(c); let o = midi(t[0] + '3') >= 53 ? 2 : 3; const stack = o => { let last = midi(t[0] + o), out = [t[0] + o]; for (const x of t.slice(1)) { let k = o; while (midi(x + k) <= last) k++; last = midi(x + k); out.push(x + k); } return out; };
    while (midi(stack(o).at(-1)) >= low(bar) && o > 1) o--; const [a, b, e] = stack(o);
    if (cs.length > 1 && meter === '3/4') return null;
    if (d === 8) return style ? `${a}:2 ${e}:2 ${b}:2 ${e}:2` : `${a}+${e}:4 ${a}+${e}:4`;
    if (d === 4) return style ? `${a}:2 ${b}+${e}:2` : `${a}+${e}:4`;
    if (d === 6 && meter === '3/4') return style ? `${a}:2 ${b}+${e}:2 ${b}+${e}:2` : `${a}+${e}:6`;
    if (d === 6) return `${a}:3 ${b}+${e}:3`; if (d === 3 || d === 2) return `${a}+${e}:${d}`;
    throw new Error('sol el kalıbı yok: ' + d);
  }).join(' ');
}
const ids = [...SONGS, ...MORE, ...SHEETS, ...MORE2].map(x => x.id); if (new Set(ids).size !== ids.length) throw new Error('aynı kimlik iki kez');
const meta = { 'do-major-gam': 'İlk adım', nese: 'Kolay', 'mavi-tuna': 'Kolay', 'fur-elise': 'Orta' };
for (const { id, title, by, meter, bpm, key = 0, level, pickup, rh, ch, style = level !== 'İlk adım' } of [...SONGS, ...MORE]) {
  const [n, t] = meter.split('/').map(Number), full = n * 8 / t, bars = rh.split('|').map(b => b.trim().split(/\s+/).map(x => x.includes(':') ? x : x + ':2').join(' ')), cs = ch.split('|').map(x => x.trim());
  if (bars.length !== cs.length) throw new Error(`${id}: ${bars.length} ölçü, ${cs.length} akor`);
  const out = bars.map((b, i) => { const L = len(b); if (L !== full && !(pickup && !i) && !(pickup && i === bars.length - 1)) throw new Error(`${id} ${i}. ölçü ${L}/${full}: ${b}`); return [b, L === full || !cs[i] ? left(cs[i], b, L, meter, style) : left(cs[i], b, L, meter, false)]; });
  write(id, score(title, by, [n, t], bpm, 'quarter', out, !!pickup, key)); meta[id] = level;
}
for (const { id, title, by, meter, bpm, unit = 'quarter', key = 0, level, bars } of [...SHEETS, ...MORE2]) {
  const [n, t] = meter.split('/').map(Number); bars.forEach((b, i) => b.forEach(v => { if (Math.abs(len(v) - n * 8 / t) > 1e-9) throw new Error(`${id} ${i + 1}. ölçü ${len(v)}: ${v}`); }));
  write(id, score(title, by, [n, t], bpm, unit, bars, false, key)); meta[id] = level;
}
// Açılış listesi: parçayı açmadan arama ve küçük resim için yeterli bilgi
const order = ['İlk adım', 'Kolay', 'Orta'], r2 = x => Math.round(x * 100) / 100;
const index = Object.entries(meta).map(([id, level]) => { const x = fs.readFileSync(`public/ornekler/${id}.musicxml`, 'utf8'), s = parseMusicXML(x, DOMParser), p = peek(s), by = x.match(/type="composer">([^<]*)/)[1];
  for (const a of s.notes) for (const b of s.notes) if (a.h === 'L' && b.h === 'R' && a.m >= b.m && Math.min(a.b + a.d, b.b + b.d) - Math.max(a.b, b.b) > .01) throw new Error(`${id}: eller çakışıyor, vuruş ${a.b}: ${a.m} ${b.m}`);
  return { id, title: s.title, by, level, end: r2(p.end), notes: p.notes.map(n => [r2(n.t), r2(n.s), n.m, n.h]) }; }).sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level) || a.title.localeCompare(b.title, 'tr'));
fs.writeFileSync('public/ornekler/liste.json', JSON.stringify(index)); console.log(index.length + ' parça');
