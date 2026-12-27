// Gerçek piyano kayıtları (public/sesler, bkz. LISANS.txt). Yalnızca parçada gereken tuşlar yüklenir;
// kayıt henüz gelmediyse ya da açılamadıysa küçük sentez piyano devreye girer.
export const SOUNDS = {
  kuyruklu: { name: 'Kuyruklu', dir: 'kuyruklu', gain: 2.6, room: .1 },
  steinway: { name: 'Steinway', dir: 'steinway', gain: 2.2, room: .14 },
  duvar: { name: 'Duvar piyanosu', dir: 'duvar', gain: 2.2, room: .06 },
  salon: { name: 'Salon', dir: 'kuyruklu', gain: 1.9, room: 1.1 },
  yumusak: { name: 'Yumuşak', dir: 'steinway', gain: 2.5, room: .2, tone: 1500, soft: true },
};
// Her üç yarım seste bir kayıt, her kayıt üç basışla: 0 hafif, 1 orta, 2 sert
const near = m => Math.max(21, Math.min(108, 21 + Math.round((m - 21) / 3) * 3)), USUAL = .64;
const layer = (v, soft) => soft || v < .45 ? 0 : v < .8 ? 1 : 2, force = v => (Math.max(.05, v) / USUAL) ** 1.5;
const cache = {}; // dir → katman/tuş → Promise<{ buf, at }>
const sample = (dir, k) => (cache[dir] ??= new Map()).get(k) ?? (() => {
  const p = fetch(`sesler/${dir}/${k}.mp3`).then(r => { if (!r.ok) throw new Error('Ses dosyası yok: ' + k); return r.arrayBuffer(); }).then(b => new OfflineAudioContext(2, 1, 44100).decodeAudioData(b)).then(buf => {
    const d = buf.getChannelData(0); let top = 0, i = 0; for (let j = 0; j < Math.min(d.length, 44100); j++) top = Math.max(top, Math.abs(d[j]));
    while (i < d.length && Math.abs(d[i]) < top * .04) i++; // baştaki boşluğu atla: ses vuruşla aynı anda çıksın
    const s = { buf, at: Math.max(0, i / buf.sampleRate - .002) }; p.done = s; return s;
  });
  p.catch(() => cache[dir]?.delete(k)); cache[dir].set(k, p); return p;
})();

export class Piano {
  constructor(ctx) { this.on = true; this.voices = new Set(); this.kind = 'kuyruklu'; this.need = [[48, USUAL], [60, USUAL], [72, USUAL]]; this.live = new Map(); this.pedal = false; if (ctx) this.build(ctx); }
  build(ac) {
    this.ac = ac; this.bus = ac.createGain(); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 6; const out = ac.createGain(); out.gain.value = .58; lim.connect(out).connect(ac.destination); // kalabalık akorda cızırtı olmasın
    // oda: sönümlenen gürültüden yankı
    const n = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; y += ((Math.random() * 2 - 1) - y) * (.5 * Math.exp(-t * 1.1) + .08); d[i] = y * Math.exp(-t * 2.7) * Math.min(1, t / .012); } }
    this.tone = ac.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.Q.value = .3; const cv = ac.createConvolver(); cv.buffer = ir; this.wet = ac.createGain(); this.bus.connect(this.tone); this.tone.connect(lim); this.tone.connect(cv).connect(this.wet).connect(lim); this.shape();
  }
  shape() { if (!this.ac) return; const s = SOUNDS[this.kind]; this.wet.gain.value = s.room; this.bus.gain.value = s.gain; this.tone.frequency.value = s.tone ?? 20000; }
  async start() { if (!this.ac) { if (navigator.audioSession) navigator.audioSession.type = 'playback'; /* iPhone sessizdeyken de çalsın */ this.build(new AudioContext()); } if (this.ac.state !== 'running') await this.ac.resume(); }
  // Parçanın tuşlarını, çalınacakları basışla hazırla: [[midi, vuruş gücü], …]
  load(ms = this.need, kind = this.kind) { this.need = ms; const { dir, soft } = SOUNDS[kind]; return Promise.allSettled([...new Set(ms.map(([m, v]) => `${layer(v, soft)}/${near(m)}`))].map(k => sample(dir, k))); }
  // Yeni sesin kayıtları inene dek eskisi çalar; inince geçilir, eskisi bellekten atılır
  async use(kind) {
    this.want = kind = SOUNDS[kind] ? kind : 'kuyruklu'; if (this.ac && this.kind !== kind) await this.load(this.need, kind); if (this.want !== kind) return;
    this.kind = kind; this.shape(); for (const d in cache) if (d !== SOUNDS[kind].dir) delete cache[d]; return this.load();
  }
  play(m, delay, dur, vol = 1, v = USUAL) {
    if (!this.on || !this.ac) return;
    const { dir, soft } = SOUNDS[this.kind], k = near(m), l = layer(v, soft), get = l => cache[dir]?.get(`${l}/${k}`)?.done; sample(dir, `${l}/${k}`).catch(() => {});
    const s = get(l) ?? get(1) ?? get(0) ?? get(2), ac = this.ac, at = ac.currentTime + Math.max(0, delay);
    vol *= force(v); if (!s) return this.synth(m, at, dur, vol);
    const q = ac.createBufferSource(), g = ac.createGain(), end = at + Math.max(.09, dur); q.buffer = s.buf; q.playbackRate.value = 2 ** ((m - k) / 12);
    // tuş bırakılınca keçe teli susturur: pes teller biraz daha geç susar, en tizlerde keçe yoktur
    const damp = m > 88 ? .5 : .05 + Math.max(0, 60 - m) * .0022; g.gain.setValueAtTime(.9 * vol, at); q.connect(g).connect(this.bus); q.start(at, s.at);
    const V = { o: g, os: [q], off: t => { g.gain.setTargetAtTime(0, t, damp); q.stop(t + damp * 7); } }; if (dur < 99) V.off(end); return this.keep(V);
  }
  keep(V) { this.voices.add(V); V.os[0].onended = () => { this.voices.delete(V); V.o.disconnect(); }; return V; }
  // Bağlı klavye: tuş basılı kaldıkça ya da pedal inikken ses sürer
  down(m, v) { this.up(m, true); const V = this.play(m, 0, 100, 1, v); if (V?.off) this.live.set(m, V); }
  up(m, now) { const V = this.live.get(m); if (!V) return; if (this.pedal && !now) { V.held = true; return; } this.live.delete(m); V.off(this.ac.currentTime + .02); }
  setPedal(on) { this.pedal = on; if (!on) for (const [m, V] of [...this.live]) if (V.held) this.up(m); }
  synth(m, at, dur, vol = 1) {
    dur = Math.min(dur, 3);
    const ac = this.ac, f = 440 * 2 ** ((m - 69) / 12), o = ac.createGain(), decay = Math.max(.35, 2.6 - (m - 36) * .035), end = at + dur + .5;
    o.gain.setValueAtTime(0, at); o.gain.linearRampToValueAtTime(.1 * vol, at + .004); o.gain.setTargetAtTime(.0001, at + .004, decay * .6); o.gain.setTargetAtTime(.00001, at + dur, .07); o.connect(this.bus);
    return this.keep({ o, os: [1, 2, 3, 4].map((k, i) => { const q = ac.createOscillator(), v = ac.createGain(); q.frequency.value = f * k * Math.sqrt(1 + .0004 * k * k); v.gain.value = [1, .4, .15, .06][i]; q.connect(v).connect(o); q.start(at); q.stop(end); return q; }) });
  }
  silence(h) { if (!this.ac) return; const t = this.ac.currentTime; for (const V of [...this.voices]) { const { o, os } = V; if (h && V.h !== h) continue; this.voices.delete(V); o.gain.cancelScheduledValues(t); o.gain.setTargetAtTime(0, t, .03); os.forEach(q => { try { q.stop(t + .2); } catch {} }); } if (!h) this.live.clear(); }
}
