// Kendi çaldığını kaydetme: basılan tuşlar MIDI'ye çevrilir, sonra her parça gibi açılıp ellerle çalınır.
import { keyX } from './fingering.js';
const TEMPO = 100; // kayıtta ölçü yoktur; 100, hızı yüzde gibi okutur (50 = yarı hız)

// Hangi nota hangi elin: her el en son çaldığı yere yakın olanı alır, susan el kolay araya girmez
export function hands(notes) {
  const c = { L: keyX(48), R: keyX(67) }, was = { L: -9, R: -9 }, out = []; let i = 0; const ns = [...notes].sort((a, b) => a.t - b.t || a.m - b.m);
  while (i < ns.length) {
    const t = ns[i].t, g = []; while (i < ns.length && ns[i].t - t < .04) g.push(ns[i++]); g.sort((a, b) => a.m - b.m); let best = null;
    const held = out.filter(n => n.e > t + .04), cost = (h, a) => { if (!a.length) return 0; const x = a.map(n => keyX(n.m)), mid = (x[0] + x.at(-1)) / 2, all = [...x, ...held.filter(n => n.h === h).map(n => keyX(n.m))], span = Math.max(...all) - Math.min(...all);
      return Math.abs(mid - c[h]) + (t - was[h] > 1.5 ? 2.5 : 0) + Math.max(0, span - 7) * 4 + Math.max(0, a.length - 5) * 20 + held.filter(n => n.h !== h && (h === 'L' ? a.at(-1).m > n.m : a[0].m < n.m)).length * 6; };
    for (let k = 0; k <= g.length; k++) { const v = cost('L', g.slice(0, k)) + cost('R', g.slice(k)); if (!best || v < best.v) best = { v, k }; }
    for (const [h, a] of [['L', g.slice(0, best.k)], ['R', g.slice(best.k)]]) if (a.length) { c[h] = (keyX(a[0].m) + keyX(a.at(-1).m)) / 2; was[h] = Math.max(...a.map(n => n.e)); a.forEach(n => out.push({ ...n, h })); }
  }
  return out;
}

// notes: { m, v, t, e } saniye; pedal: { t, on }. Proje kaynağı döner
export async function toSource(notes, pedal = []) {
  const { default: pkg, Midi } = await import('@tonejs/midi'), m = new (Midi ?? pkg.Midi)(), t0 = Math.min(...notes.map(n => n.t)), by = hands(notes); m.header.setTempo(TEMPO);
  const pick = { R: -1, L: -1 }; for (const h of 'RL') { const a = by.filter(n => n.h === h); if (!a.length) continue; pick[h] = m.tracks.length; const tr = m.addTrack(); tr.name = h === 'R' ? 'Sağ el' : 'Sol el';
    a.forEach(n => tr.addNote({ midi: n.m, time: n.t - t0, duration: Math.max(.05, n.e - n.t), velocity: Math.max(.02, Math.min(1, n.v)) })); if (m.tracks.length === 1) pedal.forEach(p => tr.addCC({ number: 64, value: p.on ? 1 : 0, time: Math.max(0, p.t - t0) })); }
  return { midi: m.toArray().slice().buffer, pick, kayit: true };
}
// Pedal inikken bırakılan notanın sesi, pedal kalkana ya da aynı tuşa yeniden basılana dek sürer
export function sustain(notes, cc) {
  if (!cc?.length) return; const next = new Map();
  for (const n of [...notes].sort((a, b) => b.t - a.t)) { const end = n.t + n.s, last = cc.findLast(c => c.time <= end + .005); if (last?.value >= .5) { const up = cc.find(c => c.time > end + .005 && c.value < .5)?.time ?? end + 4; n.ring = Math.max(n.s, Math.min(up, next.get(n.m) ?? 1e9, end + 12) - n.t); } next.set(n.m, n.t); }
}
