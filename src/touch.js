// Vuruş gücü (0–1). Notada yazmaz; bir piyanist gibi: ezgi öne çıkar, eşlik geride kalır, ölçü başı hafif vurguludur.
// MIDI dosyasında gerçek vuruşlar varsa onlar kullanılır.
export function touch(notes, measures) {
  const vs = notes.map(n => n.v).filter(v => v != null), played = vs.length > notes.length / 2 && Math.max(...vs) - Math.min(...vs) > .06, first = measures.map(m => m.t), top = new Map(), at = n => Math.round(n.t * 40) + n.h;
  for (const n of notes) if (!(top.get(at(n))?.m >= n.m)) top.set(at(n), n);
  const R = notes.filter(n => n.h === 'R'), mean = R.reduce((a, n) => a + n.m, 0) / (R.length || 1); let k = 0;
  notes.forEach((n, i) => {
    if (played && n.v != null) { n.vel = Math.max(.15, Math.min(1, n.v)); return; }
    while (k < first.length - 1 && first[k + 1] <= n.t + .01) k++;
    const lead = n.h === 'R' && top.get(at(n)) === n, wave = Math.sin(i * 12.9898) * 43758.5453, r = wave - Math.floor(wave) - .5; // aynı parça hep aynı çalar
    n.vel = (lead ? .64 + Math.max(-.05, Math.min(.05, (n.m - mean) * .006)) : n.h === 'R' ? .5 : .43) + (Math.abs(n.t - first[k]) < .02 ? .05 : 0) + r * .05;
  });
  return notes;
}
