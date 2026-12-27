import { HandMotion } from './hand.js';
import { HandRig } from './rig.js';
import { isBlack, white, keyX } from './fingering.js';
const TR = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' }, SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const COLOR = { R: '#2450e6', L: '#d8361e' }, SOFT = { R: '#7f9af2', L: '#ea8a7a' };
const C = { ground: '#eceef6', lane: '#fbfbfe', stripe: '#f3f4fa', grid: '#dfe2ee', ink: '#14141c', dim: '#62637a', case: '#24232b' };
export const fmt = s => s.toFixed(1).replace('.', ',');

export class Stage {
  constructor(cv) { this.cv = cv; this.latin = false; this.hands = true; this.mode = 'both'; this.rig = new HandRig(); this.wait = null; this.down = new Map(); this.wrong = null; this.user = new Map(); this.fx = []; this.amt = new Map(); this.calm = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches; }
  // Fareyle ya da bağlı klavyeyle basılan tuş: çöker, renklenir, ışık ve ad çıkar
  press(m, h = m < 60 ? 'L' : 'R', at = null, ok = true) { const t = performance.now(); this.user.set(m, { h, t, up: 0 }); this.burst(m, h, ok ? 12 : 0); this.fx.push({ k: 'ring', m, h, t, at }, { k: 'name', m, h, t }); }
  lift(m) { const p = this.user.get(m); if (p && !p.up) p.up = Math.max(performance.now(), p.t + 110); }
  burst(m, h, n) { if (this.calm) return; const t = performance.now(); for (let i = 0; i < n && this.fx.length < 220; i++) this.fx.push({ k: 'dot', m, h, t: t + Math.random() * 40, x: (Math.random() - .5) * .7, vx: (Math.random() - .5) * 3.4, vy: 3 + Math.random() * 5.5, r: .05 + Math.random() * .075, life: 420 + Math.random() * 380 }); }
  name(n) { const s = n.step ? n.step + (n.alter > 0 ? '#' : n.alter < 0 ? 'b' : '') : SH[n.m % 12]; return (this.latin ? s[0] : TR[s[0]]) + (s[1] === '#' ? '♯' : s[1] === 'b' ? '♭' : ''); }
  load(score, groups) {
    this.score = score; this.notes = score.notes;
    this.motion = {}; for (const h of 'RL') if (groups[h].length) this.motion[h] = new HandMotion(h, score.notes, groups[h]);
    this.maxS = Math.max(0, ...this.notes.map(n => n.s));
    this.short = (score.own ?? this.notes).map(n => n.s).sort((a, b) => a - b)[Math.floor((score.own ?? this.notes).length * .15)] ?? .4; /* otomatik sol el düşme hızını değiştirmesin */ // kısa notalara etiket sığsın
    this.vw = 0;
    this.byMidi = new Map(); this.notes.forEach(n => { if (!this.byMidi.has(n.m)) this.byMidi.set(n.m, []); this.byMidi.get(n.m).push(n); });
  }
  // Klavye pencereye göre: geniş ekranda en az 4,5, dik telefonda 2 oktav; parçanın bütün notaları sığar, telefonda tek el seçilince yalnız onunkiler
  range(W) {
    if (this.free) return this.freeRange(W); this.vw = W; const tel = W < 700, mine = tel && this.mode !== 'both' ? this.notes.filter(n => n.h === this.mode) : this.notes, w = (mine.length ? mine : this.notes).map(n => white(n.m)), min = tel ? 14 : Math.max(18, Math.min(32, Math.round(W / 28))); this.vm = this.mode; let lo = Math.min(...w) - 1, hi = Math.max(...w) + 1;
    while (hi - lo + 1 < min) { lo--; if (hi - lo + 1 < min) hi++; }
    if (lo < 5) { hi += 5 - lo; lo = 5; } if (hi > 56) { lo -= hi - 56; hi = 56; } this.lo = Math.max(5, lo); this.hi = hi;
  }
  // Serbest çalma: geniş ekranda beş oktav, telefonda iki; shift ile oktav oktav kayar
  freeRange(W) { this.vw = W; const n = W < 700 ? 15 : W < 1000 ? 29 : 36, c = W < 700 ? 28 : 21; this.lo = Math.max(5, Math.min(57 - n, c + (this.shift ?? 0) * 7)); this.hi = this.lo + n - 1; }
  slide(d) { const a = this.lo; this.shift = (this.shift ?? 0) + d; this.freeRange(this.vw); if (this.lo === a) this.shift -= d; }
  reveal(m) { const i = white(m); while (i < this.lo && this.lo > 5) this.lo--; while (i > this.hi && this.hi < 56) this.hi++; } // MIDI klavyede ekranda olmayan tuş
  // Ekrandaki noktanın tuşu
  keyAt(x, y) {
    const k = this.kb; if (!k || y < k.y || y > k.y + k.h) return null; let hit = null;
    for (let m = 21; m <= 108; m++) { const i = white(m); if (isBlack(m)) { if (y < k.y + k.h * .61 && Math.abs(x - (i + 1 - this.lo) * k.w) < k.w * .3) return m; } else if (i === this.lo + Math.floor(x / k.w)) hit = m; }
    return hit;
  }
  keyX(m) { return (keyX(m) - this.lo) * this.kb.w; }
  active(h) { return this.mode === 'both' || this.mode === h; }
  first(t) { let a = 0, b = this.notes.length; while (a < b) { const c = (a + b) >> 1; this.notes[c].t < t ? a = c + 1 : b = c; } return a; }
  draw(T, sp) {
    const cv = this.cv, W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (!W || !this.score) return; if (this.vw !== W || W < 700 && this.vm !== this.mode) this.range(W);
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
    const n = this.hi - this.lo + 1, w = W / n, kh = this.free ? Math.min(w * 5.4, H * .46) : Math.min(w * 4.1, H * .3), below = this.hands ? Math.min(w * 4.7, H * (H < 420 ? .25 : .31)) : 0;
    const y = H - below - kh - w * .16, hy = y - w * .3, X = m => (keyX(m) - this.lo) * w; this.kb = { y, h: kh, w };
    const font = (s, b = 700) => { g.font = `${b} ${s}px "Rethink Sans Variable",system-ui,sans-serif`; };
    const text = (s, x, y, c, z, b) => { font(z, b); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
    g.fillStyle = C.ground; g.fillRect(0, 0, W, H); g.fillStyle = C.lane; g.fillRect(0, 0, W, hy);
    for (let i = this.lo; i <= this.hi; i++) { const k = ((i % 7) + 7) % 7; if ([0, 2, 4, 6].includes(k)) { g.fillStyle = C.stripe; g.fillRect((i - this.lo) * w, 0, w, hy); } if (k === 0) { g.fillStyle = C.grid; g.fillRect((i - this.lo) * w - .5, 0, 1, hy); } }
    const look = Math.max(.85, Math.min(1.9, hy * this.short / (Math.min(w * .54, 24) * 2 + 8))) * Math.max(1, Math.min(2, sp)), pps = hy / look;
    // ölçü çizgileri
    font(Math.max(10, w * .32), 500);
    for (const m of this.score.measures) { const Y = hy - (m.t - T) * pps; if (Y < -5 || Y > hy) continue; g.fillStyle = C.grid; g.fillRect(0, Y, W, 1); g.fillStyle = C.dim; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(m.num, 6, Y - 2); }
    // düşen notalar
    g.save(); g.beginPath(); g.rect(0, 0, W, hy); g.clip();
    // çalan tuşun üstünde ışık sütunu
    for (const [m, a] of this.amt) if (a.v > .02) { const bw = w * (isBlack(m) ? .78 : .97), top = hy - Math.min(hy, w * 7), gr = g.createLinearGradient(0, hy, 0, top); gr.addColorStop(0, COLOR[a.h] + Math.round(a.v * 70).toString(16).padStart(2, '0')); gr.addColorStop(1, COLOR[a.h] + '00'); g.fillStyle = gr; g.fillRect(X(m) - bw / 2, top, bw, hy - top); }
    const i0 = this.first(T - this.maxS), i1 = this.first(T + look + .1), live = new Map();
    for (let i = i0; i < i1; i++) {
      const q = this.notes[i], blk = isBlack(q.m), on = T >= q.t && T < q.t + q.s, act = this.active(q.h);
      if (on && act) live.set(q.m, q);
      const y1 = hy - (q.t - T) * pps, y0 = y1 - q.s * pps + 3; if (y0 > hy || y1 < 0) continue;
      const age = (T - q.t) / sp, pop = on && act && !this.calm ? Math.exp(-age * 9) * .16 : 0; // vuruşta kısa bir genişleme
      const bw = w * (blk ? .78 : .97) * (1 + pop), x = X(q.m), bh = Math.max(4, y1 - y0);
      g.globalAlpha = act ? 1 : .22;
      g.beginPath(); g.roundRect(x - bw / 2, y0, bw, bh, Math.min(bw * .22, bh / 2)); g.fillStyle = blk ? (q.h === 'R' ? '#1535a8' : '#9c2210') : COLOR[q.h]; g.fill();
      if (on && act) {
        g.save(); g.clip(); const gr = g.createLinearGradient(0, hy, 0, hy - w * 2.4), a = .2 + (this.calm ? 0 : .08 * Math.sin(age * 9)); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - bw / 2, hy - w * 2.4, bw, w * 2.4); // çizgide eriyen ışık
        if (!this.calm) { const sy = hy - (age * 5 % 7) * w; g.fillStyle = '#ffffff20'; g.fillRect(x - bw / 2, sy - w * .5, bw, w * .5); } g.restore(); g.beginPath(); g.roundRect(x - bw / 2, y0, bw, bh, Math.min(bw * .22, bh / 2)); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
      }
      // yalnızca nota adı; parmak numarası basılan tuştaki rozette
      const nm = this.name(q), z = Math.min(w * .54, 24, bw / (nm.length * .6)), yb = Math.min(y1, hy); if (z > 8.5 && yb - Math.max(y0, 0) > z * 1.15) text(nm, x, yb - z * .72, '#fff', z, 750);
      else if (z <= 8.5) { const v = Math.min(bw * .95, 12.5); if (yb - Math.max(y0, 0) > v * nm.length * .62 + 4) { g.save(); g.translate(x, yb - v * nm.length * .31 - 3); g.rotate(-Math.PI / 2); text(nm, 0, 0, '#fff', v, 750); g.restore(); } } // dar notada ad dikey
    }
    // serbest çalmada basılan notalar tuştan yukarı yükselir
    if (this.free) for (const q of this.free) { const p = hy / 3.2, y1 = q.e == null ? hy : hy - (T - q.e) * p, y0 = hy - (T - q.t) * p; if (y1 < 0) continue; const bw = w * (isBlack(q.m) ? .78 : .97), bh = Math.max(6, y1 - y0), x = X(q.m); g.beginPath(); g.roundRect(x - bw / 2, y1 - bh, bw, bh, Math.min(bw * .22, bh / 2)); g.fillStyle = isBlack(q.m) ? (q.h === 'R' ? '#1535a8' : '#9c2210') : COLOR[q.h]; g.fill(); const nm = this.name({ m: q.m, step: null }), z = Math.min(w * .5, 22, bw / (nm.length * .6)); if (z > 6 && bh > z * 1.3) text(nm, x, y1 - bh + z * .78, '#fff', z, 750); }
    g.globalAlpha = 1; g.restore();
    // klavye
    g.fillStyle = C.case; g.fillRect(0, hy, W, y - hy + 1);
    // sıradaki notanın yeri: nota yaklaştıkça çizgide dolan iz
    for (let i = this.first(T + .001), e = this.first(T + .7 * sp); i < e; i++) { const q = this.notes[i]; if (!this.active(q.h)) continue; const a = 1 - (q.t - T) / sp / .7, bw = w * (isBlack(q.m) ? .78 : .97) * a; g.globalAlpha = .35 + a * .65; g.fillStyle = SOFT[q.h]; g.beginPath(); g.roundRect(X(q.m) - bw / 2, hy, bw, y - hy, (y - hy) / 2); g.fill(); } g.globalAlpha = 1;
    const now = performance.now(), dt = Math.min(100, now - (this.now ?? now - 100)); this.now = now;
    for (const [m, p] of this.user) { const v = p.up && now > p.up ? 0 : 1; if (!v) this.user.delete(m); else if (!live.has(m)) live.set(m, { h: p.h, held: Math.min(1, (now - p.t) / 45 + .35) }); }
    // yeni başlayan notalardan kıvılcım; ileri geri sarınca çıkmaz
    if (T > this.was && T - this.was < .3 * sp + .05) for (let i = this.first(this.was + 1e-6), e = this.first(T + 1e-6); i < e; i++) { const q = this.notes[i]; if (this.active(q.h)) this.burst(q.m, q.h, 7); } this.was = T;
    for (const [m, h] of this.down) if (!live.has(m)) live.set(m, { h, held: 1 });
    const press = m => { const q = live.get(m); if (!q) return 0; if (q.held) return q.held; const a = this.byMidi.get(m), nx = a[a.indexOf(q) + 1], end = nx ? Math.min(q.t + q.s, nx.t - Math.min(.1 * sp, q.s * .3)) : q.t + q.s; return Math.min(1, (T - q.t) / sp / .035 + .25) * (T < end ? 1 : 0); };
    // bırakılan tuş bir anda değil, yaylanarak kalkar
    for (const m of new Set([...live.keys(), ...this.amt.keys()])) { const t = press(m), a = this.amt.get(m) ?? { v: 0, h: 'R' }; if (t) a.h = live.get(m).h; a.v = t >= a.v ? t : t + (a.v - t) * Math.exp(-dt / 45); if (a.v < .02) this.amt.delete(m); else this.amt.set(m, a); }
    const amt = m => this.amt.get(m)?.v ?? 0, hue = m => this.amt.get(m)?.h, shake = m => this.wrong?.m === m && !this.calm ? Math.sin(now / 14) * w * .05 : 0;
    for (let m = 21; m <= 108; m++) if (!isBlack(m)) {
      const i = white(m); if (i < this.lo || i > this.hi) continue; const x = (i - this.lo) * w + shake(m), p = amt(m), dn = p * w * .13;
      g.fillStyle = '#a5a9bb'; g.fillRect(x, y, w, kh + w * .16);
      const gr = g.createLinearGradient(0, y, 0, y + kh); gr.addColorStop(0, '#eceef4'); gr.addColorStop(.12, '#fff'); gr.addColorStop(1, '#fbfbfd');
      g.fillStyle = gr; g.beginPath(); g.roundRect(x + .6, y, w - 1.2, kh + dn, [0, 0, w * .11, w * .11]); g.fill();
      if (p) { const c = g.createLinearGradient(0, y, 0, y + kh); c.addColorStop(0, COLOR[hue(m)]); c.addColorStop(1, SOFT[hue(m)]); g.globalAlpha = p; g.fillStyle = c; g.fill(); g.fillStyle = '#0003'; g.fillRect(x + .6, y, w * .07, kh); g.fillRect(x + w - .6 - w * .07, y, w * .07, kh); g.globalAlpha = 1; }
      const wt = !p && this.wait?.get(m); if (wt) { g.fillStyle = SOFT[wt] + (this.calm ? '88' : Math.round(120 + 70 * Math.sin(now / 190)).toString(16)); g.beginPath(); g.roundRect(x + .6, y, w - 1.2, kh, [0, 0, w * .11, w * .11]); g.fill(); }
      if (this.wrong?.m === m) { g.fillStyle = '#14141c55'; g.fillRect(x + .6, y, w - 1.2, kh); }
      if (w > 17) text(this.name({ m, step: null }), x + w / 2, y + kh - w * .26 + dn, p > .5 ? '#fff' : i % 7 === 0 ? C.ink : C.dim, Math.max(8.5, Math.min(w * .36, 15)), i % 7 === 0 ? 800 : 500);
      else if (w > 8 && (i % 7 === 0 || p > .5)) text(this.name({ m, step: null }), x + w / 2, y + kh - 8 + dn, p > .5 ? '#fff' : C.ink, Math.min(w * .62, 11), 800); // dar tuşta yalnız Do'lar
    }
    for (let m = 21; m <= 108; m++) if (isBlack(m)) {
      const i = white(m) + 1; if (i <= this.lo || i > this.hi) continue; const x = (i - this.lo) * w + shake(m), p = amt(m), pr = p > .4, bh = kh * .61;
      g.fillStyle = '#0003'; g.beginPath(); g.roundRect(x - w * .27, y, w * .66 * (1 - p * .12), bh + w * .06, w * .08); g.fill();
      g.fillStyle = pr ? (hue(m) === 'R' ? '#1535a8' : '#9c2210') : '#16151a'; g.beginPath(); g.roundRect(x - w * .3, y - 1, w * .6, bh, [0, 0, w * .09, w * .09]); g.fill();
      g.fillStyle = pr ? COLOR[hue(m)] : this.wait?.get(m) ? SOFT[this.wait.get(m)] : this.wrong?.m === m ? '#8b8c9c' : '#3a3944'; g.beginPath(); g.roundRect(x - w * .21, y - 1, w * .42, bh * (.88 + p * .06), [0, 0, w * .08, w * .08]); g.fill();
    }
    if (this.caps) for (const [m, c] of this.caps) { const x = X(m), b = isBlack(m), r = Math.min(w * .27, 13), Y = y + kh * (b ? .47 : .72); if (x < 0 || x > W || amt(m) > .3) continue; g.fillStyle = b ? '#ffffff2b' : '#e9ebf5'; g.beginPath(); g.roundRect(x - r, Y - r, r * 2, r * 2, r * .4); g.fill(); text(c, x, Y + 1, b ? '#fff' : C.dim, r * 1.15, 700); } // bilgisayar tuşlarının yeri
    g.fillStyle = '#0002'; g.fillRect(0, y, W, w * .09);
    // vuruş anı: çizgide parlama
    for (let i = this.first(T - .3 * sp), e = this.first(T + .001); i < e; i++) { const q = this.notes[i]; if (!this.active(q.h)) continue; const a = 1 - (T - q.t) / sp / .3, x = X(q.m); if (a <= 0) continue;
      const r = w * (.55 + (1 - a) * .6), gr = g.createRadialGradient(x, hy, 0, x, hy, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(.35, COLOR[q.h] + Math.round(a * 120).toString(16).padStart(2, '0')); gr.addColorStop(1, COLOR[q.h] + '00'); g.fillStyle = gr; g.beginPath(); g.arc(x, hy, r, Math.PI, 0); g.fill(); }
    this.fx = this.fx.filter(f => now - f.t < (f.life ?? (f.k === 'ring' ? 420 : 800)));
    for (const f of this.fx) if (f.k === 'dot' && now >= f.t) { const s = (now - f.t) / 1000, a = 1 - (now - f.t) / f.life; g.globalAlpha = a; g.fillStyle = a > .75 ? '#fff' : a > .4 ? SOFT[f.h] : COLOR[f.h]; g.beginPath(); g.arc(X(f.m) + (f.x + f.vx * s) * w, hy - (f.vy * s - 6 * s * s) * w, f.r * w * (.5 + a * .5), 0, 7); g.fill(); } g.globalAlpha = 1;
    this.top(g, now, w, y, kh, hy, X, text);
    if (!this.hands) return;
    const v = { x: 0, y, w, h: kh, lo: this.lo, bottom: H, W };
    for (const h of 'LR') { if (!this.motion[h] || !this.active(h)) continue;
      const tips = this.rig.draw(g, this.motion[h], T, sp, v, SOFT[h]);
      for (let f = 1; f <= 5; f++) { const q = tips?.[f]; if (!q?.on) continue; const [tx, ty] = q.ground, a = q.hit / .28;
        if (a < 1) { g.globalAlpha = 1 - a; g.strokeStyle = COLOR[h]; g.lineWidth = w * .1 * (1 - a) + 1; g.beginPath(); g.arc(tx, ty, w * (.3 + a * .55), 0, 7); g.stroke(); g.globalAlpha = 1; }
        // rozet: parmak numarası, boşalan halka ve altında kalan saniye
        const left = Math.max(0, q.on.t + q.on.s - T), k = left / q.on.s, r = Math.max(9, Math.min(w * .4, 22)), z = Math.max(9.5, r * .78), ph = z * 1.35, Y = Math.max(y + r + 2, ty - w * .3 - ph - r);
        g.fillStyle = '#fff'; g.beginPath(); g.arc(tx, Y, r + 2, 0, 7); g.fill(); g.strokeStyle = SOFT[h] + '66'; g.lineWidth = r * .24; g.beginPath(); g.arc(tx, Y, r * .9, 0, 7); g.stroke();
        g.strokeStyle = COLOR[h]; g.beginPath(); g.arc(tx, Y, r * .9, -Math.PI / 2, -Math.PI / 2 + k * 6.283); g.stroke(); text(f, tx, Y + 1, COLOR[h], r * 1.15, 800);
        g.fillStyle = COLOR[h]; g.beginPath(); g.roundRect(tx - z * 1.05, Y + r, z * 2.1, ph, ph / 2); g.fill(); text(fmt(left / sp), tx, Y + r + ph * .53, '#fff', z, 750); } }
  }
  // Elle basılan tuşun halkası ve yükselen adı
  top(g, now, w, y, kh, hy, X, text) {
    for (const f of this.fx) { const s = now - f.t; if (f.k === 'ring') { const a = 1 - s / 420, cx = f.at?.[0] ?? X(f.m), cy = f.at?.[1] ?? y + kh * (isBlack(f.m) ? .45 : .72); g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = w * .14 * a + 1; g.beginPath(); g.arc(cx, cy, w * (.2 + (1 - a) * .7), 0, 7); g.stroke(); g.strokeStyle = COLOR[f.h]; g.lineWidth *= .5; g.stroke(); }
      else if (f.k === 'name') { const k = s / 800, r = Math.max(13, Math.min(w * .46, 24)) * Math.min(1, .6 + s / 200), Y = hy - r - w * (.3 + (this.calm ? .6 : 1.5 * (1 - (1 - k) ** 3))); g.globalAlpha = Math.min(1, (1 - k) * 2.2); g.fillStyle = COLOR[f.h]; g.beginPath(); g.arc(X(f.m), Y, r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); text(this.name({ m: f.m, step: null }), X(f.m), Y + 1, '#fff', r * .8, 750); } }
    g.globalAlpha = 1;
  }
}
