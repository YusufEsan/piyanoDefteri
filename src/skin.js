// Elin iskeleti: resmin her noktasının hangi parmağa ne kadar bağlı olduğu ve o noktanın yeni yeri.
// Bağlılık resmin dolu alanında yayılarak bulunur (Laplace); parmak arasındaki boşluktan karşıya geçmez.
export const IW = 864, IH = 1152, KEY = 102, CELL = 9; // KEY: çizimde bir beyaz tuş genişliği
export const TIP = { 1: [182, 447], 2: [322, 256], 3: [432, 216], 4: [532, 256], 5: [652, 359] };
export const ROOT = { 1: [240, 650], 2: [359, 546], 3: [452, 541], 4: [537, 557], 5: [592, 597] };
const REACH = { 1: 1.22, 2: .27, 3: 0, 4: .24, 5: .78 }; // parmak uçlarının tuş üzerindeki derinliği
const LEN = 2.6; // eklem–uç uzaklığı: kıvrık parmak üstten kısa görünür
// Parmakların gerçek orta çizgileri (eklemlerde kıvrılır)
const LINE = { 1: [[182, 447], [205, 535], [225, 600]], 2: [[322, 256], [336, 360], [345, 450]], 3: [[432, 216], [453, 345], [450, 440]], 4: [[532, 256], [552, 380], [537, 450]], 5: [[652, 359], [655, 400], [630, 470], [606, 520]] };
const FREE = { 1: .72, 2: .62, 3: .62, 4: .64, 5: .74 }; // bu orandan sonrası tümüyle parmağın
const PALM = [[300, 660], [365, 600], [450, 592], [535, 606], [580, 650], [565, 780], [330, 760]];
const AX = {}; for (let f = 1; f <= 5; f++) { const [kx, ky] = ROOT[f], dx = TIP[f][0] - kx, dy = TIP[f][1] - ky, l = Math.hypot(dx, dy); AX[f] = { kx, ky, l, x: dx / l, y: dy / l }; }
const inside = (P, x, y) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; };

export function buildSkin(alpha) { // alpha(x, y): 0–255
  const nx = IW / CELL, ny = IH / CELL, id = new Map(), V = [], tri = [], nb = [], on = (x, y) => x >= 0 && y >= 0 && x < IW && y < IH && alpha(x, y) > 8;
  // Her göz kendi köşeleriyle başlar; iki göz yalnız aralarındaki kenardan dolu piksel geçiyorsa birleşir (yan yana duran parmaklar birbirine yapışmaz)
  const up = [], cells = new Map(), root = k => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; }, join = (a, b) => { up[root(a)] = root(b); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let full = false; for (let y = j * CELL; y < (j + 1) * CELL && !full; y++) for (let x = i * CELL; x < (i + 1) * CELL; x++) if (on(x, y)) { full = true; break; }
    if (!full) continue; const o = up.length; up.push(o, o + 1, o + 2, o + 3); cells.set(j * nx + i, o); const l = i ? cells.get(j * nx + i - 1) : null, t = cells.get((j - 1) * nx + i); let a = false, b = false;
    for (let k = 0; k < CELL; k++) { a ||= on(i * CELL - 1, j * CELL + k) && on(i * CELL, j * CELL + k); b ||= on(i * CELL + k, j * CELL - 1) && on(i * CELL + k, j * CELL); }
    if (l != null && a) { join(o, l + 1); join(o + 2, l + 3); } if (t != null && b) { join(o, t + 2); join(o + 1, t + 3); }
  }
  const at = new Map(), link = (a, b) => { nb[a].add(b); nb[b].add(a); };
  for (const [c, o] of cells) {
    const i = c % nx, j = (c - i) / nx, q = [0, 1, 2, 3].map(k => { const r = root(o + k); if (!at.has(r)) { at.set(r, V.length); V.push([(i + (k & 1)) * CELL, (j + (k >> 1)) * CELL]); nb.push(new Set()); } return at.get(r); });
    id.set(j * (nx + 1) + i, q[0]); tri.push([q[0], q[1], q[2]], [q[1], q[3], q[2]]); link(q[0], q[1]); link(q[2], q[3]); link(q[0], q[2]); link(q[1], q[3]);
  }
  const N = V.length, adj = nb.map(s => [...s]), lab = new Int8Array(N).fill(-1); let Q = [];
  // hangi parmak: orta çizgiden dolu alan içinde yayıl
  for (let f = 1; f <= 5; f++) for (let k = 0; k + 1 < LINE[f].length; k++) for (let t = 0; t <= 1; t += .05) { const [a, b] = [LINE[f][k], LINE[f][k + 1]], i = id.get(Math.round((a[1] + (b[1] - a[1]) * t) / CELL) * (nx + 1) + Math.round((a[0] + (b[0] - a[0]) * t) / CELL)); if (i != null && lab[i] < 0) { lab[i] = f; Q.push(i); } }
  while (Q.length) { const n = []; for (const i of Q) for (const j of adj[i]) if (lab[j] < 0) { lab[j] = lab[i]; n.push(j); } Q = n; }
  const along = (f, [x, y]) => ((x - AX[f].kx) * AX[f].x + (y - AX[f].ky) * AX[f].y) / AX[f].l;
  const pin = V.map((v, i) => v[1] > 740 || inside(PALM, ...v) ? 0 : lab[i] > 0 && v[1] < 640 && along(lab[i], v) > FREE[lab[i]] ? lab[i] : -1);
  const W = [0, 1, 2, 3, 4, 5].map(f => {
    const w = Float64Array.from(pin, (p, i) => p >= 0 ? +(p === f) : +(lab[i] === f) * .5), free = [...pin.keys()].filter(i => pin[i] < 0);
    for (let r = 0; r < 400; r++) for (const i of free) { let s = 0; for (const j of adj[i]) s += w[j]; w[i] += 1.75 * (s / adj[i].length - w[i]); }
    let a = w; for (let r = 0; r < 8; r++) { const b = a.slice(); for (let i = 0; i < N; i++) { let s = 0; for (const j of adj[i]) s += a[j]; b[i] = (a[i] + s / adj[i].length) / 2; } a = b; } return a; // sınır izi kalmasın
  });
  const w = V.map((_, i) => W.map(a => a[i]));
  // başparmak en arkada, orta parmak en önde çizilir
  const rank = [6, 0, 2, 4, 3, 1], top = t => { const s = [0, 1, 2, 3, 4, 5].map(f => w[t[0]][f] + w[t[1]][f] + w[t[2]][f]), f = s.indexOf(Math.max(...s)); return rank[f]; };
  tri.sort((p, q) => top(p) - top(q));
  return { V, W: w, tri };
}
// Bir andaki el: kemikler ve avuç
export function rigPose(mo, T, sp, v) {
  const { c, F } = mo.pose(T, sp), all = Object.values(F), sd = mo.h === 'R' ? 1 : -1, u = v.w, wide = Math.min(1, Math.max(0, ...all.flatMap(p => all.map(q => (Math.abs(p.x - p.nat - q.x + q.nat) - .8) * Math.min(p.w, q.w)))) / 2.6), S = u / KEY * (1 + .08 * wide), // geniş açılış: avuç açılır ve geri çekilir
    px = q => v.x + (q - v.lo) * u;
  const dip = Math.max(0, ...all.map(q => q.on ? Math.exp(-q.hit * 9) : 0)), lift = Math.max(...all.map(q => q.z)), lead = mo.center(T + .12 * sp, sp) - c;
  const tipY = v.y + v.h * .66, deep = Math.max(...all.map(q => q.black * (q.f === 1 || q.f === 5 ? 1 : .4))), // başparmak ya da serçe siyahtaysa el içeri girer, beyazlara da siyahların arasından basılır
    white = f => (tipY + u * REACH[f]) * (1 - deep) + (v.y + v.h * .525 + u * REACH[f] * .28) * deep, black = f => v.y + v.h * .49 + u * REACH[f] * .25, tilt = Math.max(-.14, Math.min(.14, lead * .12)), ct = Math.cos(tilt), st = Math.sin(tilt);
  // Avuç, basan parmakların doğal durduğu yere gider; boştakiler az çeker
  let a = 0, b = 0; for (const q of all) { const k = .12 + q.w; a += (px(q.x) - (TIP[q.f][0] - ROOT[3][0]) * S * sd) * k; b += k; }
  const ox = a / b, oy0 = tipY + u * (LEN + .45 * wide + dip * .1 - lift * .08) - Math.max(...all.map(q => q.black * (white(q.f) - black(q.f)))) * .3;
  // Orta parmak ekleminin yeri: basan hiçbir parmak çok kısalıp uzamasın (kısalan parmağın dibi kıvrılıp bozulur)
  const need = all.map(q => { const r = ROOT[q.f], X = (r[0] - ROOT[3][0]) * S * sd, Y = (r[1] - ROOT[3][1]) * S, l = AX[q.f].l * S; return { w: .06 + q.w, dx: (px(q.x) - ox - X * ct + Y * st) / l, y: (white(q.f) + (black(q.f) - white(q.f)) * q.black - X * st - Y * ct) / l, l }; });
  const cost = y => { let c = .02 * ((y - oy0) / u) ** 2; for (const n of need) { const s = Math.hypot(n.dx, y / n.l - n.y); c += n.w * (s < .92 ? 9 * (.92 - s) ** 2 : s > 1.1 ? (s - 1.1) ** 2 : 0); } return c; };
  let lo = oy0 - u, hi = oy0 + 2.2 * u; for (let i = 0; i < 26; i++) { const p = lo + (hi - lo) * .382, q = lo + (hi - lo) * .618; cost(p) < cost(q) ? hi = q : lo = p; } const oy = (lo + hi) / 2 + u * (dip * .3 - lift * .5); // bilek: vuruştan önce kalkar, vuruşta iner
  const palm = (x, y) => { const X = (x - ROOT[3][0]) * S * sd, Y = (y - ROOT[3][1]) * S; return [ox + X * ct - Y * st, oy + X * st + Y * ct]; };
  const tips = {}, bones = up => { const B = {}; for (let f = 1; f <= 5; f++) { const q = F[f], a = AX[f], k = palm(a.kx, a.ky);
    const gy = white(f) + (black(f) - white(f)) * q.black, ty = gy - q.z * u * .85 * up; tips[f] = { ...q, ground: [px(q.x), gy] };
    // boştaki parmak doğal açısından az sapar, basan parmak tuşuna uzanır
    const rest = Math.atan2(a.x * sd, -a.y) + tilt, len = Math.hypot(px(q.x) - k[0], ty - k[1]), lim = .3 + .4 * wide + .5 * q.w; let an = Math.atan2(px(q.x) - k[0], k[1] - ty) - rest; an = rest + lim * Math.tanh(an / lim) * (1 - q.w) + an * q.w;
    const s = len / a.l / S; B[f] = { k, x: Math.sin(an), y: -Math.cos(an), s: S * (s + (Math.max(.74, Math.min(1.12, s)) - s) * (1 - q.w)) }; } return B; };
  return { F, palm, bones, tips, S, sd, ox, lift };
}
export function skinPoint([x, y], w, { palm, S, sd }, B) {
  // Parmak kısalıp uzarken bunu avuca karışan kısım da izler: değişim parmak boyunca eşit yayılır, tek eklemde katlanmaz
  let px = x, py = y; const sum = 1 - w[0] + .04;
  for (let f = 1; f <= 5; f++) if (w[f] > .0005) { const a = AX[f], al = (x - a.kx) * a.x + (y - a.ky) * a.y; if (al > 0) { const k = w[f] / sum * (B[f].s / S - 1) * al; px += a.x * k; py += a.y * k; } }
  const q = palm(px, py); let X = q[0] * w[0], Y = q[1] * w[0];
  for (let f = 1; f <= 5; f++) if (w[f] > .0005) { const a = AX[f], b = B[f], lx = x - a.kx, ly = y - a.ky, al = (lx * a.x + ly * a.y) * b.s, pe = (lx * -a.y + ly * a.x) * S * sd; X += (b.k[0] + b.x * al - b.y * pe) * w[f]; Y += (b.k[1] + b.y * al + b.x * pe) * w[f]; }
  return [X, Y];
}
