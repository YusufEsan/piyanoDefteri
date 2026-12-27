import { OFF, keyX, isBlack } from './fingering.js';
const AWAY = 4; // bu kadar saniyeden uzun boşlukta el ekrandan çıkar
export const sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;
const lastLE = (a, t) => { let lo = 0, hi = a.length; while (lo < hi) { const c = (lo + hi) >> 1; a[c].t <= t ? lo = c + 1 : hi = c; } return lo - 1; };

// --- Hareket: hepsi yalnızca zamana bağlı, ileri/geri sarınca kaymaz -------------------------
export class HandMotion {
  constructor(h, notes, groups) {
    this.h = h; this.groups = groups;
    this.by = [0, 1, 2, 3, 4, 5].map(f => notes.filter(n => n.h === h && n.f === f));
  }
  // Büyük sıçrama: eski tuş bırakılır, bütün el taşınır, sonra basılır
  leap(k, sp) { const a = this.groups[k], b = this.groups[k + 1]; return b && Math.abs(b.c - a.c) > 1.6 ? b.t - Math.min(.3 * sp, (b.t - a.t) * .55) : null; }
  // Uzun boşlukta el çekilir; sıradaki notadan önce gelip hazır bekler (süreler gerçek saniye)
  away(k, sp) { const a = this.groups[k], b = this.groups[k + 1]; return !b || b.t - a.end > AWAY * sp; }
  presence(T, sp) {
    const g = this.groups; if (!g.length) return 0; const i = lastLE(g, T), nx = g[i + 1], cur = g[i];
    const come = nx ? nx.t < 2.5 && i < 0 ? 1 : sm((T - nx.t + 2.3 * sp) / (.7 * sp)) : 0;
    if (!cur) return come; if (!this.away(i, sp)) return 1;
    return Math.max(come, 1 - sm((T - cur.end - .5 * sp) / (.7 * sp)));
  }
  center(T, sp) {
    const g = this.groups, i = lastLE(g, T);
    // Bağlı çalışta el, vuruşun iki yanına yayılarak kayar (başparmak alttan geçer); sus varsa önceden varır
    const span = k => { const a = g[k], b = g[k + 1], gap = b.t - a.t, lp = this.leap(k, sp);
      if (lp != null && b.t - a.end <= .12 * sp) return [lp, b.t - Math.min(.03 * sp, gap * .08)];
      if (this.away(k, sp)) return [a.end + 1.2 * sp, b.t - 2.3 * sp]; // görünmezken yer değiştirir
      const r = b.t - a.end; if (r > .5 * sp) { const e = b.t - Math.min(.6 * sp, r * .4); return [Math.max(a.end, e - .45 * sp), e]; } // sus: erken git, bekle
      if (b.t - a.end > .12 * sp) return [Math.max(a.t + gap * .3, Math.min(a.end, b.t - .45 * sp)), b.t - Math.min(.07 * sp, gap * .15)];
      const nx = g[k + 2] ? g[k + 2].t - b.t : 1, w = Math.min(.16 * sp, gap * .45); return [b.t - w, b.t + Math.min(.12 * sp, nx * .4)]; };
    let c = g[Math.max(0, i)].c;
    for (const k of [i - 1, i]) if (k >= 0 && k + 1 < g.length) { const [a, b] = span(k), w = sm((T - a) / Math.max(.001, b - a)), d = g[k + 1].c - g[k].c; c += k < i ? -d * (1 - w) : d * w; }
    return c;
  }
  // Parmak: x (beyaz tuş birimi), z (tuştan yükseklik), on (basılı nota), hit (vuruştan geçen süre)
  finger(f, T, sp, c) {
    const a = this.by[f], i = lastLE(a, T), cur = a[i], nx = a[i + 1], nat = c + OFF[this.h][f];
    let x = nat, z = .2, on = null, hit = 9, black = 0, rel = -1, pull = 0;
    if (cur) {
      rel = Math.min(cur.rel, nx ? nx.t - Math.min(.14 * sp, cur.s * .35) : 1e9);
      for (let k = Math.max(0, lastLE(this.groups, cur.t + .001)); k < this.groups.length && this.groups[k].t < rel; k++) { const l = this.leap(k, sp); if (l != null && l > cur.t) { rel = Math.min(rel, l); break; } }
      const back = (T - rel) / (.13 * sp), w = T < rel ? 1 : sm(1 - back);
      x = mix(nat, keyX(cur.m), w); pull = w; if (isBlack(cur.m)) black = w;
      hit = (T - cur.t) / sp;
      if (T < rel) { on = cur; z = 0; } else z = .2 * sm(back);
    }
    if (nx && !on) {
      const dt = (nx.t - T) / sp, st = Math.max(rel, nx.t - .38 * sp), w = sm((T - st) / Math.max(.001, nx.t - .05 * sp - st));
      x = mix(x, nat + keyX(nx.m) - this.center(nx.t, sp) - OFF[this.h][f], w); // elle birlikte varır
      pull = Math.max(pull, w); black = mix(black, isBlack(nx.m) ? 1 : 0, w);
      const up = Math.min(.24, (nx.t - rel) / sp);          // vuruştan önce kalk
      if (dt < up) z = dt > .06 ? mix(z, .62, sm((up - dt) / Math.max(.01, up - .06))) : .62 * (dt / .06);
    }
    // w: parmağın bir tuşa ne kadar bağlı olduğu
    return { f, x, nat, w: on ? 1 : Math.min(1, Math.abs(x - nat) > .001 ? pull : 0), z, on, hit, black };
  }
  // Bütün el: boştaki parmaklar basan komşularıyla birlikte kayar, el çatallanmaz
  pose(T, sp) {
    const c = this.center(T, sp), F = [1, 2, 3, 4, 5].map(f => this.finger(f, T, sp, c)), dir = this.h === 'R' ? 1 : -1;
    // boştaki parmak, iki yanındaki basan parmaklar arasında eşit açılır; dışta kalan en yakınını izler
    const D = F.map((_, i) => { const side = (from, to, st) => { let left = 1, a = 0, b = 0; for (let j = from; j !== to; j += st) { const k = left * F[j].w; a += (F[j].x - F[j].nat) * k; b += k; left -= k; } return [a, b]; };
      const [la, lb] = side(i, -1, -1), [ra, rb] = side(i, 5, 1), dist = (st, to) => { let left = 1, d = 0; for (let j = i; j !== to; j += st) { const k = left * F[j].w; d += Math.abs(i - j) * k; left -= k; } return d; };
      const ld = lb ? dist(-1, -1) / lb : 9, rd = rb ? dist(1, 5) / rb : 9, wl = lb * (rd + .001) / (ld + rd + .002), wr = rb * (ld + .001) / (ld + rd + .002), s = Math.max(.001, lb, rb);
      return wl + wr < 1e-4 ? 0 : (la / Math.max(lb, 1e-4) * wl + ra / Math.max(rb, 1e-4) * wr) / (wl + wr) * s; });
    F.forEach((q, i) => { const free = q.nat + D[i]; q.disp = D[i]; q.x = mix(free, q.x, q.w); });
    for (let r = 0; r < 3; r++) for (let i = 1; i < 4; i++) { const a = F[i], b = F[i + 1], lack = .8 - (b.x - a.x) * dir; if (lack > 0) { const wa = 1 - a.w, wb = 1 - b.w, t = wa + wb; if (t > .01) { a.x -= dir * lack * wa / Math.max(1, t); b.x += dir * lack * wb / Math.max(1, t); } } }
    return { c, F: Object.fromEntries(F.map(q => [q.f, q])), shift: (D[1] + D[2] + D[3] + D[4]) / 4 };
  }
}
