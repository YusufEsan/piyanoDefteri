// Sol eli olmayan parçaya eşlik: tonu bul, her ölçüye melodiye uyan akoru seç, kolay bir kalıpla çal.
// Kural tabanlıdır; bestecinin yazdığı sol el değildir.
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const mod = x => ((x % 12) + 12) % 12, fifthsOf = k => { const M = k.minor ? mod(k.pc + 3) : k.pc; let f = mod(M * 7); return f > 6 ? f - 12 : f; };
const corr = (a, b) => { const m = v => v.reduce((x, y) => x + y, 0) / v.length, p = m(a), q = m(b); let s = 0, x = 0, y = 0; a.forEach((v, i) => { s += (v - p) * (b[i] - q); x += (v - p) ** 2; y += (b[i] - q) ** 2; }); return s / Math.sqrt(x * y || 1); };

export function findKey(notes, fifths = null, home = null) {
  const h = Array(12).fill(0); for (const n of notes) h[mod(n.m)] += Math.min(n.d, 4); const last = mod(notes.at(-1).m); let best = null;
  for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) { const k = { pc, minor }, v = corr(h, h.map((_, i) => (minor ? MIN : MAJ)[mod(i - pc)])) + (fifths != null && fifthsOf(k) === fifths ? (home ? .12 : .3) : 0) + (home ? (home.pc === pc && home.minor === minor ? K.local : 0) : last === pc ? .12 : 0) + (minor ? (h[mod(pc + 11)] ? .08 : -.1) : .05); if (!best || v > best.v) best = { ...k, v }; }
  return best;
}
// Akorun tondaki yeri: ne kadar olağan
function prior(c, k) {
  const d = mod(c.pc - k.pc), t = d + (c.minor ? 'm' : '');
  return (k.minor ? { '0m': .5, 7: .35, '5m': .3, 8: .2, 3: .15, 10: .1, '7m': -.3, 5: -.7 } : { 0: .5, 7: .35, 5: .3, '9m': .15, '2m': .05, '4m': -.25, 2: -.8, 4: -.8, 9: -1 })[t] ?? -2;
}
// Ağırlıklar altı parçanın gerçek sol eliyle karşılaştırılarak ayarlandı
export const K = { prior: .6, far: -.7, semi: -.85, third: 1, fifth: 1.1, first: 1.5, beat: 1.5, off: 1.3, same: 2.3, hold: 0, desc: .28, local: .5, seventh: .6 };
const CH = []; for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) CH.push({ pc, minor, tones: [pc, mod(pc + (minor ? 3 : 4)), mod(pc + 7)] });

const sounding = (notes, a, b) => notes.filter(n => n.b < b - 1e-6 && n.b + n.d > a + 1e-6);
// Eşliğin çalınacağı ölçüler: melodinin başladığı ve bittiği yer arası, sol elin boş olduğu ölçüler
function room(s, own) {
  const R = own.filter(n => n.h === 'R'), L = own.filter(n => n.h === 'L'); if (R.length < 4) return null;
  const native = s.measures.filter(m => sounding(L.filter(n => !n.moved), m.b, m.b + m.len).length).length; if (native > s.measures.length * .15) return null;
  const a = R[0].b, z = Math.max(...R.map(n => n.b + n.d)), ms = s.measures.filter((m, i) => m.b + m.len > a + 1e-6 && m.b < z - 1e-6 && !sounding(L, m.b, m.b + m.len).length && !(m.b < a - 1e-6 && a - m.b > m.len * .45) && !(i === 0 && s.measures[1] && m.len < s.measures[1].len - 1e-6)); // eksik ölçüde sol el susar
  return ms.length >= Math.max(1, s.measures.length * .3) ? { R, ms } : null;
}
export const needsLeft = (s, own = s.notes) => !!room(s, own);
// Kendi sol eli olan parça: sağ eli kopyalanır, istenirse altına başka bir sol el yazılır. Uygun değilse null
export function melody(s, own = s.notes) { const R = own.filter(n => n.h === 'R').map(n => ({ ...n })); return room(s, R) ? R : null; }

export function harmony(s, own = s.notes) {
  const r = room(s, own); if (!r) return null; const { R, ms } = r, key = findKey(R, s.fifths), seg = [];
  for (const m of ms) { const ts = m.ts ?? [m.len, 4], half = ts[1] === 8 && ts[0] % 3 === 0 ? ts[0] === 6 || ts[0] === 12 : m.len === 4; for (let k = 0; k < (half ? 2 : 1); k++) seg.push({ m, k, b: m.b + k * m.len / 2, len: half ? m.len / 2 : m.len }); }
  // Parça içinde ton değişebilir: her bölüm, çevresindeki dört ölçüye ve bütüne birlikte bakar
  const keys = seg.map(g => { const near = R.filter(n => n.b < g.b + g.len + g.m.len * 4 && n.b + n.d > g.b - g.m.len * 4); if (near.length < 8) return key; const k = findKey(near, s.fifths, key); return k; });
  const emit = (g, c, key) => { let v = 0; for (const n of sounding(R, g.b, g.b + g.len)) {
    const o = Math.min(n.b + n.d, g.b + g.len) - Math.max(n.b, g.b), off = n.b - g.b, w = Math.min(o, 2) * (Math.abs(off) < .02 ? K.first : Math.abs(off - Math.round(off)) < .02 ? K.beat : K.off), i = c.tones.indexOf(mod(n.m));
    v += w * (i === 0 ? 1 : i === 1 ? K.third : i === 2 ? K.fifth : c.pc === mod(key.pc + 7) && !c.minor && mod(n.m - c.pc) === 10 ? K.seventh : c.tones.some(t => mod(t - n.m) === 1 || mod(n.m - t) === 1) ? K.semi : K.far); } return v; };
  let V = null; const back = [];
  seg.forEach((g, i) => { const same = i && seg[i - 1].m === g.m, end = i === seg.length - 1, ky = keys[i];
    const now = CH.map((c, x) => { const e = emit(g, c, ky) + prior(c, ky) * K.prior * (g.len > 2 ? 1.3 : 1) + (c.pc === key.pc && c.minor === key.minor ? (end ? 2 : i ? 0 : .8) : 0); if (!V) return { v: e, p: -1 };
      let b = null; V.forEach((q, y) => { const p = CH[y], t = (x === y ? (same ? K.same : K.hold) : 0) + (mod(p.pc - c.pc) === 7 ? K.desc : 0) + (mod(p.pc - ky.pc) === 7 && c.pc === ky.pc ? .3 : 0); if (!b || q.v + t > b.v) b = { v: q.v + t, p: y }; }); return { v: b.v + e, p: b.p }; });
    V = now; back.push(now.map(n => n.p)); });
  let x = V.reduce((b, q, i) => q.v > V[b].v ? i : b, 0); for (let i = seg.length - 1; i >= 0; i--) { seg[i].c = CH[x]; x = back[i][x]; }
  return { key, seg, R };
}

// Parçanın havası: ağır ve seyrek ezgi, özellikle minörse, duygusal eşlik ister
export function mood(s, own = s.notes) {
  const R = own.filter(n => n.h === 'R'); if (R.length < 4) return 'akici'; const on = [...new Set(R.map(n => n.b))], bpm = s.tempos[0]?.bpm || 90, rate = on.length / Math.max(1, Math.max(...R.map(n => n.b + n.d)) - on[0]) * bpm / 60, { minor } = findKey(R, s.fifths);
  return rate <= (minor ? 2.4 : 1.9) && bpm <= (minor ? 112 : 96) ? 'duygusal' : 'akici';
}

export function leftHand(s, own = s.notes, style = 'akici') { // duygusal: pes bas, geniş açılan kırık akor; sade: kök ve beşli, uzun sesler; ritimli: bir bas, ardından kısa ikili ses
  const plain = style === 'sade', bounce = style === 'ritimli', deep = style === 'duygusal';
  const H = harmony(s, own); if (!H) return []; const { key, seg, R } = H, out = [], flat = fifthsOf(key) < 0, beat = 60 / (s.tempos[0]?.bpm || 90);
  // Vuruş sıklığı bütün parçada aynıdır ve tempoya göre seçilir: iki ses arası .34–.68 saniye kalsın, sol el melodinin gerisinde sürüklenmesin
  const pulse = beat > .68 ? .5 : beat >= .3 ? 1 : 2;
  const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const name = (n, m) => { const nm = (flat && !(key.minor && mod(m) === mod(key.pc + 11)) ? FL : SH)[mod(m)]; return Object.assign(n, { m, step: nm[0], alter: nm[1] === '#' ? 1 : nm[1] ? -1 : 0 }); };
  const put = (m, b, d, top, v = []) => { if (m >= top) return; const t = s.at(b); out.push(name({ h: 'L', m, b, d, t, s: s.at(b + d) - t, f: null, auto: true, v }, m)); };
  const inversion = (m, c) => mod(m) !== c.pc;
  let prev = null;
  const voice = (c, top) => { let best = null; for (let inv = 0; inv < 3; inv++) for (let o = 36; o <= 55; o++) if (mod(o) === c.tones[inv]) {
      const v = [o]; for (const k of [1, 2]) { let n = v.at(-1) + 1; while (mod(n) !== c.tones[(inv + k) % 3]) n++; v.push(n); } if (v[2] >= top || v[2] > 60) continue;
      const cost = [0, 2.2, 3.5][inv] + .2 * Math.abs(v[1] - 52) + (prev ? .14 * v.reduce((a, n, i) => a + Math.abs(n - prev[i]), 0) : 0); if (!best || cost < best.cost) best = { v, cost }; }
    return best?.v; };
  // Geniş dizilim: pes bas, beşli, oktav, üstündeki üçlü. Bas komşu adımlarla iniyorsa üçlü basa geçer (Do – Sol/Si – Lam gibi)
  let low = null; const bass = (c, next) => {
    const near = pc => [33, 45, 57].map(b => b + mod(pc - 9)).filter(m => m >= 33 && m <= 48).sort((x, y) => (Math.abs(x - (low ?? 42)) + (x < 36 ? 3 : 0)) - (Math.abs(y - (low ?? 42)) + (y < 36 ? 3 : 0)))[0]; let b = near(c.pc);
    if (low != null && next) { const t = low - mod(low - c.tones[1]), z = t - mod(t - next.pc); if (low - t >= 1 && low - t <= 2 && t - z >= 1 && t - z <= 2 && t >= 36) b = t; } return b; };
  const wide = (c, b, top) => { const up = from => { let m = from; while (!c.tones.includes(mod(m))) m++; return m; }, v = [b, up(b + 6), b + 12, up(b + 14)]; return v.filter((m, i) => !i || m < top); };
  for (let i = 0; i < seg.length; i++) {
    const g = seg[i], whole = seg[i + 1]?.m === g.m && seg[i + 1].c === g.c, end = whole ? i + 1 : i, len = whole ? g.len * 2 : g.len, mel = sounding(R, g.b, g.b + len), top = Math.min(61, ...mel.map(n => n.m)); if (whole) i++;
    if (deep) {
      const b = bass(g.c, seg[end + 1]?.c), v = wide(g.c, b, Math.min(65, ...mel.map(n => n.m))), ts = g.m.ts ?? [g.m.len, 4], three = ts[1] === 8 && ts[0] % 3 === 0, last = end === seg.length - 1; low = b;
      let u = three ? (beat * .5 >= .22 ? .5 : 1.5) : beat >= .58 ? .5 : 1; if (!Number.isInteger(Math.round(len / u * 1e6) / 1e6)) u = len;
      const n = Math.round(len / u), q = n % 6 === 0 ? [0, 1, 2, 3, 2, 1] : n === 4 ? [0, 1, 2, 3] : n === 3 ? [0, 1, 2] : n === 2 ? [0, 2] : [0, 1, 2, 3, 2, 1, 2, 1];
      for (let x = 0; x < (last ? Math.min(n, v.length) : n); x++) { let j = q[x % q.length]; if (last) j = x; if (j >= v.length) j = v.length > 2 ? 1 : v.length - 1; const k = out.length, hold = last && x === Math.min(n, v.length) - 1; put(v[j], g.b + x * u, hold ? len - x * u : u, 99, v); Object.assign(out[k], { till: g.b + len, vol: j ? .5 - .04 * j : .74, root: !j }); }
      continue;
    }
    const v = voice(g.c, top); if (!v) { const o = [48, 36].map(b => b + g.c.pc).find(o => o < top && o <= 55); if (o) put(o, g.b, len, top); continue; } prev = v;
    const [a, t, f] = v, P = (b, d, ...ms) => ms.forEach(m => { const k = out.length; put(m, g.b + b, d, top, v); if (out.length > k) Object.assign(out[k], { till: g.b + len, vol: b ? .5 : .64 }); }), ts = g.m.ts ?? [g.m.len, 4], three = ts[1] === 8 && ts[0] % 3 === 0;
    const roll = (u, ...q) => { for (let x = 0, n = Math.round(len / u); x < n; x++) P(x * u, u, q[x % q.length]); }; // kırık akor: eşit aralıklı tek sesler
    if (plain) P(0, len, a, inversion(a, g.c) ? f : v.find(m => mod(m) === g.c.tones[2]));
    else if (end === seg.length - 1) P(0, len, a, t, f); // yalnız bitişte akor uzar
    else if (bounce) {
      const u = three ? (beat * .5 >= .2 ? .5 : 1.5) : beat >= .5 && len !== 3 ? .5 : 1, group = three ? (u === .5 ? 3 : 2) : len === 3 ? 3 : 2, low = a === v[0] && !inversion(a, g.c) && f - 12 >= 36 ? f - 12 : a; // bas, kökle beşli arasında gidip gelir
      const n = Math.max(1, Math.round(len / u)); for (let x = 0; x < n; x++) { const from = out.length, first = x % group === 0; if (first) P(x * u, u, x % (group * 2) ? low : a); else P(x * u, u * .6, t, f); for (const q of out.slice(from)) { q.till = q.b + q.d; q.low = low; q.vol = first ? .66 : .54; } } // ikili ses kısa kesilir: zıplama hissi
    }
    else if (three) { if (beat * .5 >= .24) roll(.5, a, t, f); else for (let x = 0; x < len - 1e-6; x += 1.5) { P(x, .5, a); P(x + .5, 1, t, f); } }
    else if (len === 3) { if (pulse === .5) roll(.5, a, f, t, f, t, f); else { P(0, 1, a); P(1, 1, t, f); P(2, 1, t, f); } }
    else if (Number.isInteger(len / 2)) { if (pulse === 2) P(0, len, a, f); else roll(pulse, a, f, t, f); }
    else if (Number.isInteger(len)) roll(Math.min(1, pulse), a, f, t, f);
    else P(0, len, a, t, f);
  }
  // Melodiyle yarım ses çakışan eşlik notası yerine akorun çakışmayan sesi; yoksa o nota susar
  const rub = (q, m, n) => { const i = mod(q.m - m); return i === 1 || (i === 11 && !(n.root && q.m - m > 14)); }; // derin basın büyük yedilisi çirkin değil, sıcak duyulur
  const bad = (m, n) => R.some(q => Math.min(q.b + q.d, n.b + n.d) - Math.max(q.b, n.b) > .12 && rub(q, m, n));
  const kept = []; out.sort((x, y) => x.b - y.b || x.m - y.m);
  for (const n of out) {
    if (bad(n.m, n)) { const mates = out.filter(x => x !== n && Math.abs(x.b - n.b) < .02), alt = [...n.v, n.v[0] + 12].filter(m => m !== n.m && m < (deep ? 65 : 61) && m - (n.low ?? m) <= 12 && !R.some(q => q.m <= m && Math.min(q.b + q.d, n.b + n.d) > Math.max(q.b, n.b)) && !mates.some(x => x.m === m) && !bad(m, n)).sort((x, y) => Math.abs(x - n.m) - Math.abs(y - n.m))[0]; if (alt == null) continue; name(n, alt); }
    kept.push(n);
  }
  // Pedal gibi: ses akor bitene dek uzar, ama melodi çakışan bir sese geçince susar
  return kept.map(({ v, till, low, root, ...n }) => { const e = Math.min(till, ...R.filter(q => q.b < till && q.b + q.d > n.b + n.d && rub(q, n.m, { root })).map(q => Math.max(q.b, n.b + n.d))); return { ...n, ring: s.at(e) - n.t }; }).sort((x, y) => x.b - y.b || x.m - y.m);
}
