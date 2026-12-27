// El bozulmamalı: her kare ve her üçgende yerel esneme ölçülür.
import { test, expect } from 'vitest';
import fs from 'node:fs';
import { DOMParser } from 'linkedom';
import { parseMusicXML } from '../src/score.js';
import { assignFingers } from '../src/fingering.js';
import { HandMotion } from '../src/hand.js';
import { buildSkin, rigPose, skinPoint } from '../src/skin.js';
const bits = fs.readFileSync('test/fixtures/hand-alpha.bin');export const skin = buildSkin((x, y) => { const k = y * 864 + x; return bits[k >> 3] >> (7 - (k & 7)) & 1 ? 255 : 0; });
const v = { x: 0, y: 0, w: 40, h: 164, lo: 20 };
export function stretch(R, B) { // en küçük ve en büyük yerel ölçek
  const P = skin.V.map((p, i) => skinPoint(p, skin.W[i], R, B)); let lo = 9, hi = 0, at, an;
  for (const [a, b, c] of skin.tri) { const A = skin.V[a], s = q => [(skin.V[q][0] - A[0]) * R.S * R.sd, (skin.V[q][1] - A[1]) * R.S], [x1, y1] = s(b), [x2, y2] = s(c), D = x1 * y2 - x2 * y1, e = q => [P[q][0] - P[a][0], P[q][1] - P[a][1]], [X1, Y1] = e(b), [X2, Y2] = e(c);
    const m = (X1 * y2 - X2 * y1) / D, n = (X2 * x1 - X1 * x2) / D, p = (Y1 * y2 - Y2 * y1) / D, q = (Y2 * x1 - Y1 * x2) / D, E = Math.hypot(m + q, p - n) / 2, F = Math.hypot(m - q, p + n) / 2;
    if (E + F > hi) { hi = E + F; at = A; } if (E - F < lo) { lo = E - F; an = A; } }
  return { lo, hi, at, an };
}
test('ağırlıklar her noktada 1 eder ve parmaklar birbirine karışmaz', () => {
  skin.W.forEach(w => expect(w.reduce((a, b) => a + b)).toBeCloseTo(1, 2));
  const near = (x, y) => skin.W[skin.V.reduce((b, p, i) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(skin.V[b][0] - x, skin.V[b][1] - y) ? i : b, 0)];
  expect(near(488, 340)[3]).toBeGreaterThan(.8); expect(near(585, 385)[4]).toBeGreaterThan(.8); expect(near(375, 380)[2]).toBeGreaterThan(.8);
});
const files = [...fs.readdirSync('public/ornekler').filter(f => f.endsWith('.musicxml')).map(f => 'public/ornekler/' + f), ...fs.readdirSync('test/fixtures').filter(f => f.endsWith('.xml')).map(f => 'test/fixtures/' + f)];
test.each(files)('el esnemiyor: %s', f => {
  const s = parseMusicXML(fs.readFileSync(f, 'utf8'), DOMParser), g = assignFingers(s.notes), r = [];
  for (const h of 'RL') { if (!g[h].length) continue; const mo = new HandMotion(h, s.notes, g[h]), end = Math.min(s.end, 40); for (let t = -.5; t < end; t += .07) { const R = rigPose(mo, t, .7, v); r.push({ h, t, p: Object.values(R.F).map(q => (q.x - q.nat).toFixed(1) + '/' + q.w.toFixed(1)).join(' '), ...stretch(R, R.bones(1)) }); } }
  const hi = r.sort((a, b) => b.hi - a.hi)[0], q = r[Math.floor(r.length * .02)].hi, lo = r.sort((a, b) => a.lo - b.lo)[0];
  expect(hi.hi).toBeLessThan(3); expect(lo.lo).toBeGreaterThan(0);
}, 60000);

test('el notadan önce gelip bekler, uzun boşlukta çekilir', () => {
  const n = [[48, 0], [50, 1], [60, 12], [64, 13]].map(([m, t]) => ({ h: 'L', m, t, s: 1, f: null })), mo = new HandMotion('L', n, assignFingers(n).L);
  for (const sp of [.5, 1, 2]) {
    expect(mo.presence(-1, sp)).toBe(1); expect(mo.presence(1.5, sp)).toBe(1); expect(mo.presence(6.5, sp)).toBe(0);
    for (let s = 0; s <= 1.5; s += .1) { expect(mo.presence(12 - s * sp, sp)).toBe(1); expect(mo.center(12 - s * sp, sp)).toBeCloseTo(mo.center(12, sp), 3); }
    expect(mo.presence(14 + 1.3 * sp, sp)).toBe(0);
  }
});
test.each(files)('basan el hep ekranda: %s', f => {
  const s = parseMusicXML(fs.readFileSync(f, 'utf8'), DOMParser), g = assignFingers(s.notes);
  for (const h of 'RL') if (g[h].length) { const mo = new HandMotion(h, s.notes, g[h]); for (const n of s.notes) if (n.h === h) expect(mo.presence(n.t + n.s * .5, .7)).toBe(1); }
});

test('yan yana duran parmaklar arasında ağ yok', () => {
  const own = i => { const w = skin.W[i], f = w.indexOf(Math.max(...w)); return f && w[f] > .5 ? f : 0; };
  expect(skin.tri.filter(t => new Set(t.map(own).filter(Boolean)).size > 1).length).toBe(0);
});
test('akorlarda parmak dibi kıvrılmaz', () => {
  for (const h of 'LR') for (let b = 48; b < 60; b++) for (const c of [[0, 3, 7], [0, 4, 7], [0, 5, 9], [0, 3, 8], [0, 5, 8], [0, 4, 9], [0, 4, 7, 12], [0, 3, 7, 12], [0, 4, 7, 10], [0, 12], [0, 7, 12]]) {
    const n = c.map(x => ({ h, m: b + x, t: 0, s: 2, f: null })), g = assignFingers(n), R = rigPose(new HandMotion(h, n, g[h]), 1, 1, v), q = stretch(R, R.bones(1)); expect(q.lo, h + n.map(x => x.m)).toBeGreaterThan(.25); expect(q.hi).toBeLessThan(2.8);
  }
}, 60000);
