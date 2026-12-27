// Parmak hesabı: her el için, o an basılı tüm notaları kapsayan durumlar üzerinde en düşük maliyetli yol (Viterbi).
export const OFF = { R: { 1: -2, 2: -1, 3: 0, 4: 1, 5: 2 }, L: { 1: 2, 2: 1, 3: 0, 4: -1, 5: -2 } };
export const isBlack = m => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
export const white = m => (Math.floor(m / 12) - 1) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][m % 12];
export const keyX = m => white(m) + (isBlack(m) ? 1 : .5);
const MAX_SPAN = 8; // beyaz tuş (dokuzlu); bundan geniş açıklıkta eski nota elden bırakılır (pedal)

const REACH = { 12: 5, 13: 6, 14: 6, 15: 9, 23: 2.6, 24: 4, 25: 5.5, 34: 2.6, 35: 4, 45: 2.6 };

const COMBOS = [[], [], [], [], [], []];
(function rec(start, cur) { if (cur.length) COMBOS[cur.length].push(cur); for (let f = start; f <= 5; f++) rec(f + 1, [...cur, f]); })(1, []);

// Tek ele sığmayan akor iki ele bölünür: pes taraf sola, tiz taraf sağa. Sığan yerlere dokunulmaz.
const spanOf = a => a.length ? Math.max(...a.map(n => keyX(n.m))) - Math.min(...a.map(n => keyX(n.m))) : 0;
const fits = a => a.length <= 5 && spanOf(a) <= MAX_SPAN;
export function splitHands(notes) {
  let held = [], i = 0, moved = 0;
  while (i < notes.length) {
    const t = notes[i].t, fresh = []; while (i < notes.length && notes[i].t - t < .03) fresh.push(notes[i++]);
    held = held.filter(n => n.t + n.s > t + .04); fresh.sort((a, b) => a.m - b.m);
    const side = (h, k, hold) => [...hold.filter(n => n.h === h), ...(k == null ? fresh.filter(n => n.h === h) : h === 'L' ? fresh.slice(0, k) : fresh.slice(k))];
    if (!fits(side('L', null, held)) || !fits(side('R', null, held))) {
      let best = null; for (const hold of [held, []]) { // önce tutulan notalarla, olmazsa onları bırakarak
        if (!hold.length && held.length && fits(side('L', null, [])) && fits(side('R', null, []))) break;
        for (let k = 0; k <= fresh.length; k++) { const l = side('L', k, hold), r = side('R', k, hold); if (!fits(l) || !fits(r)) continue;
          const ch = fresh.filter((n, j) => n.h !== (j < k ? 'L' : 'R')).length, v = ch + .05 * Math.max(spanOf(l), spanOf(r)); if (!best || v < best.v) best = { v, k }; }
        if (best) break; }
      if (best) fresh.forEach((n, j) => { const h = j < best.k ? 'L' : 'R'; if (n.h !== h) { n.h = h; n.f = null; n.moved = true; moved++; } });
    }
    held.push(...fresh);
  }
  return moved;
}

export function assignFingers(notes) {
  splitHands(notes);
  const groups = { R: [], L: [] };
  for (const h of 'RL') groups[h] = solve(notes.filter(n => n.h === h), h);
  return groups;
}

function solve(ns, h) {
  const G = [];
  for (const n of ns) { n.rel = n.t + n.s; const g = G.at(-1); if (g && n.t - g.t < .03) g.fresh.push(n); else G.push({ t: n.t, fresh: [n] }); }
  let held = [];
  for (const g of G) {
    held = held.filter(n => n.rel > g.t + .04);
    // 5'ten fazla nota: dıştakiler kalır, ortadakiler parmaksız
    g.fresh.sort((a, b) => a.m - b.m);
    while (g.fresh.filter(n => !n.skip).length > 5) { const a = g.fresh.filter(n => !n.skip); a[a.length >> 1].skip = true; }
    // öteki el de doluysa: ele sığmayan uçtaki nota parmaksız kalır, el çarpılmaz
    for (;;) { const a = g.fresh.filter(n => !n.skip); if (spanOf(a) <= MAX_SPAN) break; const x = a.map(n => keyX(n.m)), mid = x.reduce((p, q) => p + q, 0) / x.length; (mid - x[0] > x.at(-1) - mid ? a[0] : a.at(-1)).skip = true; }
    const fresh = g.fresh.filter(n => !n.skip);
    const span = a => Math.max(...a.map(n => keyX(n.m))) - Math.min(...a.map(n => keyX(n.m)));
    const drop = n => { n.rel = g.t; held = held.filter(x => x !== n); };
    while (held.length && (held.length + fresh.length > 5 || span([...held, ...fresh]) > MAX_SPAN)) {
      const c = fresh.reduce((s, n) => s + keyX(n.m), 0) / fresh.length;
      drop(held.reduce((a, b) => Math.abs(keyX(b.m) - c) > Math.abs(keyX(a.m) - c) ? b : a));
    }
    g.on = [...held, ...fresh].sort((a, b) => a.m - b.m);
    g.states = COMBOS[g.on.length].map(c => { const f = h === 'R' ? c : [...c].reverse(); return { f, c: center(g.on, f, h), cost: chordCost(g, f, h) }; });
    held = g.on;
  }
  let prev = null;
  for (const g of G) {
    for (const s of g.states) {
      s.best = s.cost; s.from = null;
      if (prev) { s.best = Infinity; for (const p of prev.states) { const v = p.best + s.cost + move(prev, p, g, s, h); if (v < s.best) { s.best = v; s.from = p; } } }
    }
    prev = g;
  }
  let s = prev && prev.states.reduce((a, b) => b.best < a.best ? b : a);
  for (let i = G.length - 1; i >= 0; i--) {
    const g = G[i];
    g.pick = s; s = s.from;
  }
  for (const g of G) {
    g.on.forEach((n, i) => { if (g.fresh.includes(n)) n.f = g.pick.f[i]; });
    g.fresh.forEach(n => { if (n.skip) n.f = null; });
  }
  // El merkezi: gerçekten kullanılan parmaklarla
  return G.map(g => ({ t: g.t, end: Math.max(...g.on.map(n => n.rel)), c: g.on.reduce((a, n) => a + keyX(n.m) - OFF[h][n.f], 0) / g.on.length }));
}

const center = (on, f, h) => on.reduce((a, n, i) => a + keyX(n.m) - OFF[h][f[i]], 0) / on.length;

function chordCost(g, f, h) {
  let c = 0;
  const on = g.on;
  for (let i = 0; i < on.length; i++) {
    const n = on[i];
    if (!g.fresh.includes(n)) continue;
    if (n.f && n.f !== f[i]) c += 60; // dosyadaki parmak numarası önceliklidir
    if (isBlack(n.m)) c += (f[i] === 1 ? 1.6 : f[i] === 5 ? .9 : 0) * (on.length > 2 ? .3 : 1); // akorda başparmak siyah tuşa da basar
    if (f[i] === 4) c += .12;
    if (f[i] === 5 && on.length === 1) c += .05;
  }
  for (let i = 1; i < on.length; i++) {
    const gap = keyX(on[i].m) - keyX(on[i - 1].m), nat = Math.abs(OFF[h][f[i]] - OFF[h][f[i - 1]]);
    const thumb = f[i] === 1 || f[i - 1] === 1, e = gap - nat;
    c += e > 0 ? e * (thumb ? .5 : 1.3) + (e > (thumb ? 4 : 1.5) ? 3 : 0) : -e * .9;
  }
  // iki parmağın rahatça açılabildiği en geniş aralık
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) { const over = keyX(on[j].m) - keyX(on[i].m) - REACH[Math.min(f[i], f[j]) + '' + Math.max(f[i], f[j])]; if (over > 0) c += 5 * over; }
  return c;
}

function move(pg, p, g, s, h) {
  let c = 0;
  const gap = g.t - Math.max(...pg.on.map(n => Math.min(n.rel, g.t)));
  const rest = Math.min(1, Math.max(0, gap) / .35); // sus varsa el rahat taşınır
  for (let i = 0; i < pg.on.length; i++) { const j = g.on.indexOf(pg.on[i]); if (j >= 0 && s.f[j] !== p.f[i]) c += 40; }
  const x = Math.abs(s.c - p.c);
  c += Math.min(x, 2) + .12 * x + Math.max(0, Math.min(x, 4) - 2) * (1 - .9 * rest); // küçük kayma elin gerilmesidir; büyük kayma susta kolaylaşır
  if (pg.on.length === 1 && g.on.length === 1) {
    const a = pg.on[0].m, b = g.on[0].m, fa = p.f[0], fb = s.f[0];
    if (a === b) c += fa === fb ? 0 : 1.2;
    else {
      if (fa === fb) c += 3.5 * (1 - rest);
      const up = (b > a) === (h === 'R'); // baş parmaktan uzağa
      const cross = up ? fb < fa : fb > fa;
      if (cross) {
        const w = Math.abs(keyX(b) - keyX(a)), th = up ? fb === 1 : fa === 1, other = up ? fa : fb;
        if (th && other < 5 && w <= 4) c += .3 + (isBlack(up ? b : a) ? 1.5 : 0);
        else if (w <= 4) c += 6 * (1 - .9 * rest);
      }
    }
  } else for (const [i, n] of g.on.entries()) for (const [j, q] of pg.on.entries()) if (n !== q && s.f[i] === p.f[j] && n.m !== q.m) c += .5 * (1 - rest);
  return c;
}
