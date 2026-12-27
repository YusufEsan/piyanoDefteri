// Gerçek nota yazısı (Verovio), tek satır; çalan yere göre kayar.
let tkP;
const toolkit = () => tkP ??= Promise.all([import('verovio/wasm'), import('verovio/esm')]).then(async ([w, e]) => new e.VerovioToolkit(await w.default())).catch(e => { tkP = null; throw e; });
export class Strip {
  constructor(el) { this.el = el; this.ok = false; }
  async load(score, colors) {
    this.ok = false; this.el.textContent = ''; const me = this.job = {};
    if (!score.xml) return false;
    const tk = await toolkit(); if (this.job !== me) return false;
    tk.setOptions({ breaks: 'none', adjustPageWidth: true, adjustPageHeight: true, header: 'none', footer: 'none', scale: 40, pageMarginTop: 25, pageMarginBottom: 25, pageMarginLeft: 60, pageMarginRight: 60, svgViewBox: true, expandNever: true });
    if (!tk.loadData(score.xml)) throw new Error('Nota şeridi çizilemedi.');
    const box = document.createElement('div'); box.className = 'sheet'; box.innerHTML = tk.renderToSVG(1); this.el.append(box);
    this.svg = box.querySelector('svg'); this.box = box; this.colors = colors;
    const vb = this.svg.viewBox.baseVal; this.ratio = vb.width / vb.height;
    this.fit();
    const pos = new Map(), ids = new Map(), W = box.getBoundingClientRect();
    for (const e of tk.renderToTimemap({ includeRests: true })) for (const id of [...(e.on || []), ...(e.restsOn || [])]) {
      const el = this.svg.getElementById?.(id) ?? document.getElementById(id); if (!el) continue;
      const q = Math.round(e.qstamp * 1000), hd = (el.querySelector('.notehead') || el).getBoundingClientRect(), x = (hd.left + hd.width / 2 - W.left) / W.width;
      if (!pos.has(q) || x < pos.get(q)) pos.set(q, x);
      if (e.on?.includes(id)) { const m = tk.getMIDIValuesForElement(id)?.pitch; if (m != null) ids.set(q + ':' + m, el); }
    }
    this.pos = [...pos].map(([q, x]) => [q / 1000, x]).sort((a, b) => a[0] - b[0]);
    let hit = 0; for (const n of score.notes) { n.el = ids.get(Math.round(n.wb * 1000) + ':' + n.m); if (n.el) hit++; }
    this.match = hit / score.notes.length; this.score = score; this.lit = new Set(); this.ok = this.pos.length > 1;
    if (this.ok) { this.cur = document.createElement('i'); box.append(this.cur); }
    return this.ok;
  }
  fit() { if (!this.box) return; const h = this.el.clientHeight; this.box.style.height = h + 'px'; this.box.style.width = h * this.ratio + 'px'; this.w = h * this.ratio; this.vw = this.el.clientWidth; this.h = h; }
  draw(T, live) {
    if (!this.ok) return;
    if (this.h !== this.el.clientHeight || this.vw !== this.el.clientWidth) this.fit();
    const ms = this.score.measures; let a = 0, b = ms.length - 1; while (a < b) { const c = (a + b + 1) >> 1; ms[c].t <= T ? a = c : b = c - 1; }
    const m = ms[a], wb = m.wb + m.len * Math.max(0, Math.min(1, (T - m.t) / Math.max(.001, m.end - m.t))), p = this.pos;
    let i = 0, j = p.length - 1; while (i < j) { const c = (i + j + 1) >> 1; p[c][0] <= wb + 1e-4 ? i = c : j = c - 1; }
    const n = p[i + 1], x = (n ? p[i][1] + (n[1] - p[i][1]) * Math.min(1, Math.max(0, (wb - p[i][0]) / (n[0] - p[i][0]))) : p[i][1]) * this.w;
    this.el.scrollLeft = x - this.vw * .33; this.cur.style.transform = `translateX(${x}px)`;
    const now = new Set(live.filter(q => q.el).map(q => q.el));
    for (const e of this.lit) if (!now.has(e)) { e.style.color = e.style.fill = e.style.stroke = ''; e.classList.remove('lit'); this.lit.delete(e); }
    for (const q of live) if (q.el && !this.lit.has(q.el)) { q.el.style.color = q.el.style.fill = q.el.style.stroke = this.colors[q.h]; q.el.classList.add('lit'); this.lit.add(q.el); }
  }
}
