// Ortak nota modeli. Her nota: {h:'R'|'L', m:midi, b:vuruş, d:vuruş süresi, wb:yazılı vuruş, step, alter, f:parmak|null}
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const kids = (e, n) => [...e.children].filter(c => c.tagName === n);
const kid = (e, n) => kids(e, n)[0];
const text = (e, n) => kid(e, n)?.textContent.trim();
const num = (e, n, d = 0) => { const v = parseFloat(text(e, n)); return Number.isFinite(v) ? v : d; };

export function parseMusicXML(xml, Parser = globalThis.DOMParser) {
  const doc = new Parser().parseFromString(xml, 'text/xml');
  const root = doc.documentElement;
  if (!root || root.tagName !== 'score-partwise') throw new Error('Bu dosya okunabilir bir MusicXML değil. MuseScore’da Dosya › Dışa aktar › MusicXML ile kaydedip yeniden dene.');
  const warnings = [];
  const parts = kids(root, 'part');
  const staves = p => Math.max(1, ...[...p.getElementsByTagName('staves')].map(s => +s.textContent || 1));
  const piano = parts.find(p => staves(p) >= 2);
  const used = piano ? [piano] : parts.slice(0, 2);
  if (!used.length) throw new Error('Dosyada hiç nota yok.');
  if (parts.length > used.length) warnings.push('Dosyada birden fazla çalgı var; yalnızca piyano kısmı alındı.');

  const M = []; // yazılı ölçüler
  const raw = [];
  const tempos = [];
  let grace = 0, fifths = null;
  used.forEach((part, pi) => {
    let div = 1, transpose = 0, start = 0, ts = [4, 4];
    let clefF = false;
    kids(part, 'measure').forEach((me, i) => {
      let t = 0, last = 0, max = 0;
      const info = (M[i] ??= { wb: start, len: 0, num: me.getAttribute('number') || String(i + 1), fwd: false, back: 0, ends: null, endStop: false });
      if (pi) start = info.wb;
      for (const e of me.children) {
        const tag = e.tagName;
        if (tag === 'attributes') {
          div = num(e, 'divisions', div) || div;
          const tm = kid(e, 'time');
          if (tm && text(tm, 'beats')) ts = [text(tm, 'beats').split('+').reduce((a, b) => a + +b, 0) || 4, num(tm, 'beat-type', 4) || 4];
          const ky = kid(e, 'key'); if (ky && fifths == null && !pi) fifths = num(ky, 'fifths');
          const tr = kid(e, 'transpose');
          if (tr) transpose = num(tr, 'chromatic') + 12 * num(tr, 'octave-change');
          const c = kid(e, 'clef');
          if (c && i === 0) clefF = text(c, 'sign') === 'F';
        } else if (tag === 'backup') t -= num(e, 'duration') / div;
        else if (tag === 'forward') { t += num(e, 'duration') / div; max = Math.max(max, t); }
        else if (tag === 'direction' || tag === 'sound') {
          const s = tag === 'sound' ? e : kid(e, 'sound');
          let bpm = parseFloat(s?.getAttribute('tempo'));
          if (!bpm) {
            const mt = e.getElementsByTagName('metronome')[0];
            if (mt) {
              const u = { whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25 }[text(mt, 'beat-unit')] || 1;
              bpm = num(mt, 'per-minute') * u * (kid(mt, 'beat-unit-dot') ? 1.5 : 1);
            }
          }
          if (bpm > 0 && !pi) tempos.push({ wb: start + t, bpm });
          if (s && ['dacapo', 'dalsegno', 'tocoda'].some(a => s.hasAttribute(a))) warnings.push('D.C. / D.S. dönüşleri uygulanmadı; parça baştan sona bir kez çalınır.');
        } else if (tag === 'barline') {
          const r = kid(e, 'repeat')?.getAttribute('direction'), en = kid(e, 'ending');
          if (r === 'forward') info.fwd = true;
          if (r === 'backward') info.back = Math.max(info.back, (+kid(e, 'repeat').getAttribute('times') || 2) - 1);
          if (en?.getAttribute('type') === 'start') info.ends = (en.getAttribute('number') || '1').split(/[ ,]+/).map(Number);
          if (en && en.getAttribute('type') !== 'start') info.endStop = true;
        } else if (tag === 'note') {
          if (kid(e, 'grace')) { if (kid(e, 'pitch')) grace++; continue; }
          const d = num(e, 'duration') / div, chord = !!kid(e, 'chord'), on = chord ? last : t;
          const p = kid(e, 'pitch');
          if (p && !kid(e, 'cue')) {
            const step = text(p, 'step'), alter = Math.round(num(p, 'alter'));
            const ties = kids(e, 'tie').map(x => x.getAttribute('type'));
            const staff = num(e, 'staff', 1);
            const h = used.length === 2 ? 'RL'[pi] : staves(part) >= 2 ? (staff === 1 ? 'R' : 'L') : clefF ? 'L' : 'R';
            const fe = e.getElementsByTagName('fingering')[0], f = fe ? parseInt(fe.textContent) : NaN;
            raw.push({ i, h, m: 12 * (num(p, 'octave') + 1) + STEP[step] + alter + transpose, off: on, d, step: transpose ? null : step, alter, f: f >= 1 && f <= 5 ? f : null, stop: ties.includes('stop'), start: ties.includes('start') });
          }
          if (!chord) { last = t; t += d; max = Math.max(max, t); }
        }
      }
      if (!pi) info.ts = ts;
      if (!max) max = ts[0] * 4 / ts[1];
      if (!pi) info.len = max;
      else if (max > info.len) { const k = max - info.len; info.len = max; for (let j = i + 1; j < M.length; j++) M[j].wb += k; }
      start = info.wb + info.len;
    });
  });
  if (!raw.length) throw new Error('Dosyada çalınacak nota bulunamadı.');
  if (grace) warnings.push(`${grace} süsleme notası atlandı.`);
  if (!tempos.length) warnings.push('Dosyada tempo yazmıyor; 90 BPM ile açıldı, alttan değiştirebilirsin.');

  // Tekrarları aç
  const order = unroll(M);
  const byM = M.map(() => []);
  raw.forEach(n => byM[n.i].push(n));
  const notes = [], measures = [], tm = [];
  const open = new Map();
  let b = 0;
  const tAt = w => { let v = 90, best = -1; for (const x of tempos) if (x.wb <= w + 1e-6 && x.wb >= best) { best = x.wb; v = x.bpm; } return best < 0 && tempos.length ? tempos[0].bpm : v; };
  for (const i of order) {
    const me = M[i];
    measures.push({ b, len: me.len, num: me.num, wb: me.wb, ts: me.ts });
    tm.push({ b, bpm: tAt(me.wb) });
    for (const x of tempos) if (x.wb > me.wb + 1e-6 && x.wb < me.wb + me.len - 1e-6) tm.push({ b: b + x.wb - me.wb, bpm: x.bpm });
    for (const r of [...byM[i]].sort((p, q) => p.off - q.off)) {
      const on = b + r.off, key = r.h + r.m, prev = open.get(key);
      if (r.stop && prev && Math.abs(prev.b + prev.d - on) < .02) { prev.d += r.d; if (!r.start) open.delete(key); continue; }
      const n = { h: r.h, m: r.m, b: on, d: r.d, wb: me.wb + r.off, step: r.step, alter: r.alter, f: r.f };
      notes.push(n);
      if (r.start) open.set(key, n);
    }
    b += me.len;
  }
  const title = text(kid(root, 'work') ?? root, 'work-title') || text(root, 'movement-title') || '';
  return finish({ title, notes, measures, tempos: tm, warnings: [...new Set(warnings)], xml, fifths });
}

function unroll(M) {
  const out = [];
  let i = 0, from = 0, pass = 1, guard = 0;
  // Volta aralıkları: başlangıçtan 'stop'a kadar
  const volta = M.map(() => null);
  let cur = null;
  M.forEach((m, k) => { if (m.ends) cur = m.ends; volta[k] = cur; if (m.endStop) cur = null; });
  while (i < M.length && guard++ < 5000) {
    if (M[i].fwd && from !== i) { from = i; pass = 1; }
    if (volta[i] && !volta[i].includes(pass)) { i++; continue; }
    out.push(i);
    const times = volta[i] ? Math.max(M[i].back, ...volta[i]) : M[i].back;
    if (M[i].back && pass <= times) { pass++; i = from; continue; }
    if (M[i].back) { from = i + 1; pass = 1; }
    i++;
  }
  return out;
}

// Birden çok çalgı varsa hangi partilerin çalınacağı sorulur
export const midiTracks = midi => midi.tracks.filter(t => t.notes.length && t.channel !== 9);
export function fromMidi(midi, name = '', pick = null) {
  const ppq = midi.header.ppq, warnings = [];
  const tracks = midiTracks(midi);
  if (!tracks.length) throw new Error('MIDI dosyasında piyano notası bulunamadı.');
  let L, R;
  const mean = t => t.notes.reduce((s, n) => s + n.midi, 0) / t.notes.length;
  if (pick) { R = tracks[pick.R]?.notes ?? []; L = tracks[pick.L]?.notes ?? []; }
  else if (tracks.length === 2) [L, R] = [...tracks].sort((a, b) => mean(a) - mean(b)).map(t => t.notes);
  else {
    const all = tracks.flatMap(t => t.notes);
    R = all.filter(n => n.midi >= 60); L = all.filter(n => n.midi < 60);
    warnings.push('Dosyada eller ayrı değil; orta Do ve üstü sağ ele, altı sol ele verildi.');
  }
  const mk = h => n => ({ h, m: n.midi, b: n.ticks / ppq, d: Math.max(n.durationTicks / ppq, .05), v: n.velocity, step: null, alter: 0, f: null });
  const notes = [...R.map(mk('R')), ...L.map(mk('L'))];
  const end = Math.max(...notes.map(n => n.b + n.d));
  const sig = midi.header.timeSignatures.map(s => ({ b: s.ticks / ppq, len: s.timeSignature[0] * 4 / s.timeSignature[1], ts: s.timeSignature }));
  if (!sig.length || sig[0].b > 0) sig.unshift({ b: 0, len: 4, ts: [4, 4] });
  const measures = [];
  for (let b = 0, k = 0; b < end - 1e-6;) { while (sig[k + 1] && sig[k + 1].b <= b + 1e-6) k++; measures.push({ b, len: sig[k].len, num: String(measures.length + 1), wb: b, ts: sig[k].ts }); b += sig[k].len; }
  const tempos = midi.header.tempos.map(t => ({ b: t.ticks / ppq, bpm: t.bpm }));
  if (!tempos.length || tempos[0].b > 0) tempos.unshift({ b: 0, bpm: tempos[0]?.bpm ?? 120 });
  warnings.push('MIDI’de nota yazısı olmadığı için üstteki nota şeridi gösterilmez.');
  return finish({ title: midi.header.name || name, notes, measures, tempos, warnings, xml: null });
}

function finish(s) {
  s.notes.sort((a, b) => a.b - b.b || a.m - b.m);
  // Aynı elde aynı tuş: aynı anda ise tek nota, basılıyken yeniden vuruluyorsa öncekini kısalt
  const last = new Map();
  s.notes = s.notes.filter(n => {
    const k = n.h + n.m, p = last.get(k);
    if (p && Math.abs(p.b - n.b) < 1e-3) { p.d = Math.max(p.d, n.d); p.f ??= n.f; return false; }
    if (p && p.b + p.d > n.b) p.d = n.b - p.b;
    last.set(k, n);
    return n.d > 0;
  });
  // vuruş -> saniye
  const tm = s.tempos.sort((a, b) => a.b - b.b), seg = [];
  let sec = 0;
  tm.forEach((x, i) => { if (i) sec += (x.b - tm[i - 1].b) * 60 / tm[i - 1].bpm; seg.push({ b: x.b, s: sec, k: 60 / x.bpm }); });
  const at = b => { let lo = 0, hi = seg.length - 1; while (lo < hi) { const c = (lo + hi + 1) >> 1; seg[c].b <= b + 1e-9 ? lo = c : hi = c - 1; } return seg[lo].s + (b - seg[lo].b) * seg[lo].k; };
  s.at = at;
  for (const n of s.notes) { n.t = at(n.b); n.s = at(n.b + n.d) - n.t; }
  for (const m of s.measures) { m.t = at(m.b); m.end = at(m.b + m.len); }
  s.end = Math.max(s.measures.at(-1)?.end ?? 0, ...s.notes.map(n => n.t + n.s));
  return s;
}
