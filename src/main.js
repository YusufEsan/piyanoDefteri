import '@fontsource-variable/rethink-sans';
import './style.css';
import { Stage, COLOR, fmt } from './stage.js';
import { Strip } from './strip.js';
import { Piano, SOUNDS } from './audio.js';
import { touch } from './touch.js';
import { assignFingers } from './fingering.js';
import { readScore, fromSource, needsReading, canJoin, inOrder, fromPage, pageOf } from './files.js';
import { needsLeft, melody, leftHand, mood } from './accompany.js';
import * as projects from './projects.js';
import { isBackup, pack, restore } from './backup.js';
import { parseMusicXML } from './score.js';
import { toSource } from './kayit.js';
const $ = i => document.getElementById(i), all = (q, e = document) => [...e.querySelectorAll(q)], stage = new Stage($('cv')), strip = new Strip($('strip')), piano = new Piano();
const LEAD = 1.2, PRE = .05, AHEAD = .18; // ilk notadan önce düşme payı; adım adımda vuruştan önce bekleme
let S = null, T = 0, speed = 1, playing = false, last = 0, next = 0, job = 0, loop = null, home = true, demo = null, stepping = false;
let steps = [], done = -9, hold = null; // adım adım: nota grupları, en son geçilen, beklenen
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const icon = (b, n, label) => { b.querySelector('use').setAttribute('href', '#i-' + n); b.setAttribute('aria-label', label); };
const press = (box, v) => all('button', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));

let undo = null, cur = null; // geri alma işi; açık proje
// Bilgi kutusu okunacak kadar durup kapanır; çalma başlayınca da çekilir, hatalar elle kapatılır
let fade = 0, stay = 0;
const arm = () => { clearTimeout(fade); if (stay) fade = setTimeout(() => say(''), stay); };
const say = (m, bad, back = null) => { undo = back; $('msgu').hidden = !back; $('msg').hidden = !m; $('msgt').textContent = m || ''; $('msg').classList.toggle('bad', !!bad); stay = m && !bad ? back ? 8000 : Math.max(3500, Math.min(6500, 1800 + m.length * 38)) : 0; arm(); };
$('msg').onpointerenter = arm; // üstüne gelince süre baştan başlar, ama kutu yine kendi kapanır
function setPlay(p) { if (p && stay && !undo) say(''); playing = p; document.body.classList.toggle('playing', p); icon($('play'), p ? 'pause' : 'play', p ? 'Durdur' : 'Çal'); if (!p) { piano.silence(); release(); } last = performance.now(); wake(); awake(p); }
// Çalarken telefonun ekranı kararmasın
let lamp = null; async function awake(on) { if (!on) { lamp?.release().catch(() => {}); lamp = null; } else if (!lamp && navigator.wakeLock) try { const l = await navigator.wakeLock.request('screen'); if (playing) { lamp = l; l.onrelease = () => { if (lamp === l) lamp = null; }; } else l.release(); } catch { /* izin yok */ } }
function release() { hold = null; stage.wait = null; stage.down.clear(); $('hint').hidden = true; }
function seek(t) { T = t; done = t - .001; release(); piano.silence(); next = S.notes.findIndex(n => n.t >= T - .001); if (next < 0) next = S.notes.length; }
function group() { steps = []; for (const n of S.notes) if (stage.active(n.h)) { const g = steps.at(-1); if (g && n.t - g.t < .03) g.n.push(n); else steps.push({ t: n.t, n: [n] }); } }
function show(score) { S = score; stage.load(S, S.groups ??= assignFingers(S.notes)); group(); }
// Otomatik sol el: parçanın kendi notaları S.own'da durur, açılınca eşlik onlara karışır.
// Kendi sol eli olan parçada (auto.swap) "Orijinal" seçilidir; başka stil seçilince yalnız sağ el kalır, sol el yeniden yazılır
function version(style) { return S.auto[style] ??= (() => { const mel = S.auto.swap ?? S.own, notes = [...mel, ...leftHand(S, mel, style)].sort((a, b) => a.t - b.t || a.m - b.m); touch(notes, S.measures); return { notes, groups: assignFingers(notes) }; })(); }
function setLeft(on) {
  if (!S.auto) return; S.left = on; const v = on ? version(S.style === 'oto' ? S.mood : S.style) : S.auto.off;
  S.notes = v.notes; S.groups = v.groups; show(S); $('left').setAttribute('aria-pressed', on); tune();
}
// Stil çalarken değişince melodi kesilmez; yeni sol el olduğu yerden hemen girer
function restyle() {
  if (!playing || stepping) { piano.silence(); setLeft(S.style !== 'orijinal'); return seek(hold ? hold.t - .01 : T); }
  const sent = S.notes[next - 1]?.t ?? -1e9; piano.silence('L'); setLeft(S.style !== 'orijinal'); next = S.notes.findIndex(n => n.t > sent); if (next < 0) next = S.notes.length;
  for (const n of S.notes) if (n.h === 'L' && n.t <= Math.max(T, sent) && n.t + n.s - T > .12) sound(n);
}
const sound = n => { if (!stage.active(n.h) || loop && n.t >= S.measures[loop[1]].end - .001) return; const late = Math.max(0, T - n.t), V = piano.play(n.m, (n.t - T) / speed, ((n.ring ?? n.s) - late) / speed, n.vol ?? 1, n.vel); if (V) V.h = n.h; };
const styles = own => { const o = $('style').querySelector('[value=orijinal]'); if (own && !o) $('style').prepend(new Option('Orijinal', 'orijinal')); else if (!own) o?.remove(); };
let homeY = 0; // telefonda listenin kaldığı yer
async function use(score, p = null, fresh = true) {
  leaveFree();
  if (home) homeY = $('app').scrollTop; setPlay(false); keep(); cur = p; home = false; document.body.classList.remove('home', 'nostrip'); show(score);
  S.own ??= S.notes; if (S.auto === undefined) S.auto = needsLeft(S, S.own) ? { off: { notes: S.own, groups: S.groups } } : null;
  if (!S.auto) { const swap = melody(S, S.own); if (swap) S.auto = { off: { notes: S.own, groups: S.groups }, swap }; } const own = !S.auto || !!S.auto.swap;
  S.mood = S.auto ? mood(S, S.auto.swap ?? S.own) : 'akici'; styles(own); $('style').querySelector('[value=oto]').textContent = `Otomatik (${S.mood === 'duygusal' ? 'Duygusal' : 'Akıcı'})`; S.style = own ? S.auto && p?.solel || 'orijinal' : p?.eslik ?? (p?.style !== 'akici' ? p?.style : null) ?? store.get('eslik') ?? 'oto'; /* eski kayıtlardaki 'akici' seçim değil varsayılandı */ $('style').value = S.style; $('style').disabled = !S.auto; $('style').title = S.auto ? '' : 'Bu parçaya başka sol el yazılamıyor'; $('left').hidden = own; const added = !own && (p?.left ?? S.left ?? true); if (S.auto) setLeft(own ? S.style !== 'orijinal' : added);
  $('title').textContent = S.title || 'Adsız parça'; document.title = (S.title || 'Adsız parça') + ' – Piyano Defteri';
  hush(); tune();
  $('seek').max = S.end; for (const i of ['from', 'to']) $(i).replaceChildren(...S.measures.map((m, k) => new Option(m.num, k)));
  loop = null; $('loop').setAttribute('aria-pressed', 'false'); $('range').hidden = true;
  speed = 1; setBpm(base()); seek(-LEAD); if (p) resume(p); say(!fresh ? '' : [...S.warnings, added ? 'Sol el otomatik eklendi, alttan kapatabilirsin.' : '', S.own.some(n => n.moved) ? 'Tek ele sığmayan akorlar iki ele paylaştırıldı.' : ''].filter(Boolean).join(' '));
  const ok = await strip.load(S, COLOR).catch(e => { console.error(e); return false; }); if (S === score) document.body.classList.toggle('nostrip', !ok);
}
// Kaldığın yer: konum, hız, el ve tekrar aralığı projede durur
function keep() { if (!cur || home) return; Object.assign(cur, { at: T, bpm: bpm(), hand: stage.mode, loop, ...(!S.auto || S.auto.swap ? { solel: S.style } : { left: S.left, eslik: S.style }), opened: Date.now() }); projects.put(cur).catch(console.error); }
function resume(p) {
  if (p.bpm) setBpm(p.bpm); stage.mode = p.hand || 'both'; press($('hand'), stage.mode); group();
  if (p.loop?.[1] < S.measures.length) { loop = p.loop; $('from').value = loop[0]; $('to').value = loop[1]; $('loop').setAttribute('aria-pressed', 'true'); $('range').hidden = false; }
  if (p.at > .5 && p.at < S.end - 1) seek(p.at);
}
// Çalarken fare durunca kontroller çekilir; kıpırdayınca ya da klavyeyle gezinince döner
let idle = 0;
function wake() { document.body.classList.remove('calm'); clearTimeout(idle); if (playing && !home) idle = setTimeout(() => { if (playing && !home && !$('opts').matches(':popover-open') && !document.querySelector('footer :focus-visible')) document.body.classList.add('calm'); }, 2200); }
let mx = 0, my = 0; addEventListener('pointermove', e => { if (Math.abs(e.clientX - mx) + Math.abs(e.clientY - my) < 4) return; mx = e.clientX; my = e.clientY; wake(); }); addEventListener('pointerdown', wake); addEventListener('focusin', wake); $('opts').addEventListener('toggle', wake);
setInterval(() => playing && keep(), 4000); addEventListener('pagehide', () => keep()); document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); else { last = performance.now(); if (playing) awake(true); } });
function goHome() { leaveFree(); job++; setPlay(false); keep(); cur = null; say(''); home = true; speed = .7; document.title = 'Piyano Defteri'; document.body.classList.add('home'); stage.mode = 'both'; press($('hand'), 'both'); if (demo) { show(demo); T = -LEAD; } list().then(() => { if (home) $('app').scrollTop = homeY; }); }
// Çok çalgılı MIDI: varsayılan sağ el en tiz, sol el en pes parti
function choose(tr) {
  say(''); const by = [...tr].sort((a, b) => b.mean - a.mean), D = $('parts');
  $('pR').replaceChildren(...tr.map(t => new Option(`${t.name} (${t.count} nota)`, t.i)), new Option('Çalmasın', -1)); $('pL').replaceChildren(...tr.map(t => new Option(`${t.name} (${t.count} nota)`, t.i)), new Option('Çalmasın', -1));
  $('pR').value = by[0].i; $('pL').value = by.at(-1).i; D.returnValue = ''; D.showModal();
  return new Promise((ok, no) => { D.onclose = () => { const R = +$('pR').value, L = +$('pL').value; if (D.returnValue !== 'ok') no(new Error('Dosya açılmadı: parti seçilmedi.')); else if (R < 0 && L < 0) no(new Error('En az bir el için parti seç.')); else ok({ R, L: L === R ? -1 : L }); }; });
}
// Bekleme ekranı: kısa işlerde hiç görünmez; okuma sürerken sayfanın kendisini ve kalan süreyi gösterir
let wait = null;
const SHEET = (() => { let o = ''; for (let r = 0; r < 5; r++) { const y = 50 + r * 82; for (let l = 0; l < 5; l++) o += `<path d="M28 ${y + l * 8}H332"/>`; for (let k = 0; k < 9; k++) { const q = y + 32 - (k * 5 + r * 3) % 9 * 4, x = 52 + k * 32; o += `<ellipse cx="${x}" cy="${q}" rx="5.500" ry="4"/><path class="k" d="M${x + 5} ${q}v-25"/>`; } } return `<svg viewBox="0 0 360 480" aria-hidden="true">${o}</svg>`; })();
function busy(m, i = 0, pre = null) { // pre: okuyucu inerken ne kadarı geldi (0-1)
  if (!m) sessionStorage.removeItem('okuma');
  if (!m) { if (wait) { clearTimeout(wait.show); clearInterval(wait.tick); wait.urls.forEach(u => u && URL.revokeObjectURL(u)); wait = null; $('load').close(); } return; }
  $('loadt').textContent = m; if (!wait) return; if (pre != null) { wait.pre = pre < 1 ? pre : null; if (pre >= 1) { const t = performance.now(); wait.skip = t - wait.born; wait.t = t; } }
  if (i !== wait.i) { wait.i = i; wait.t = performance.now(); const u = wait.urls[i], im = new Image(); $('page').innerHTML = SHEET; if (u) { im.alt = ''; im.onload = () => { if (wait?.i === i) $('page').replaceChildren(im); }; im.src = u; }
    $('tabs').replaceChildren(...(wait.urls.length > 1 ? wait.urls.map((_, k) => { const e = document.createElement('i'); e.className = k < i ? 'ok' : k === i ? 'on' : ''; e.textContent = k + 1; return e; }) : [])); }
}
function waitFor(files) {
  busy(''); const read = needsReading(files), key = 'sure-' + (/\.pdf$/i.test(files.find(f => !pageOf(f))?.name) ? 'pdf' : 'resim'), est = Math.max(4, +store.get(key) || 30), n = files.length;
  wait = { stop: new AbortController(), i: -1, t: 0, born: performance.now(), skip: 0, pre: null, urls: files.map(f => read && f.type.startsWith('image/') ? URL.createObjectURL(f) : null), key: read && key };
  $('loadf').textContent = n > 1 ? `${files[0].name} ve ${n - 1} sayfa daha` : files[0].name; $('loadn').hidden = !read;
  const tick = () => { const t = (performance.now() - wait.t) / 1000, x = t / est, p = (wait.i + (x < .8 ? x : 1 - .2 * Math.exp(-(x - .8) * 3))) / n, left = est * (n - wait.i) - t; // tahmini aşınca çubuk yavaşlar, bitmiş gibi durmaz
    $('bar').style.width = (wait.pre ?? (read ? p : .5)) * 100 + '%'; $('loads').textContent = wait.pre != null ? 'Yalnız ilk sefer iner, sonra tarayıcında durur' : !read ? '' : left > 3 ? `Yaklaşık ${left > 90 ? Math.round(left / 60) + ' dakika' : Math.ceil(left / 5) * 5 + ' saniye'} kaldı` : x < 1.5 ? 'Bitmek üzere' : 'Beklenenden uzun sürüyor, okuma devam ediyor'; };
  busy('Dosya açılıyor'); if (read) sessionStorage.setItem('okuma', '1'); tick(); wait.tick = setInterval(tick, 200); wait.show = setTimeout(() => $('load').showModal(), 250); return wait.stop.signal;
}
addEventListener('pagehide', () => sessionStorage.removeItem('okuma')); // kendi kapanan sayfada iz kalmaz; bellek yetmeyip düşen sayfada kalır
const giveUp = () => { job++; clearPages(); wait?.stop.abort(); busy(''); };
$('stop').onclick = giveUp; $('load').oncancel = e => { e.preventDefault(); giveUp(); };
// Sayfalar: bir şarkının bütün sayfaları eklenir, sıraya dizilir, tek parça olarak okunur
let pages = [], named = false, editing = null; // editing: sayfaları değiştirilen proje
const bare = f => f.name.replace(/\.[^.]+$/, '');
function take(files) {
  if (wait || $('parts').open || !files.length) return; if (rec?.take) return say('Önce kaydı bitir, sonra dosyayı aç.', true); if (files.some(isBackup)) return load(files.filter(isBackup)); files = inOrder(files);
  if (!$('tray').open) { if (files.length === 1 && (!canJoin(files[0]) || !needsReading(files))) return open(files); clearPages(); named = false; }
  const good = files.filter(canJoin); if (!good.length && !$('tray').open) return say('Bu dosyalar birleştirilemez. Birden çok sayfa için görüntü, PDF ya da MusicXML yükle.', true);
  pages.push(...good.map(f => ({ f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : null })));
  tray(good.length < files.length ? 'Yalnızca görüntü, PDF ve MusicXML sayfa olarak eklenebilir; diğer dosyalar alınmadı.' : '');
}
function clearPages() { pages.forEach(p => p.url && URL.revokeObjectURL(p.url)); pages = []; editing = null; }
async function edit(p) {
  const q = await projects.get(p.id); if (!q || $('tray').open) return; clearPages(); editing = q; named = true; $('trayn').value = q.title;
  pages = (q.src.pages ?? [{ name: q.title, xml: q.src.xml }]).map(x => ({ f: fromPage(x), url: x.thumb ? URL.createObjectURL(x.thumb) : null })); tray();
}
// Sayfanın küçük resmi projede durur
async function small(f) {
  if (!f.type.startsWith('image/')) return null;
  try { const b = await createImageBitmap(f), k = Math.min(1, 480 / Math.max(b.width, b.height)), c = el('canvas', { width: Math.max(1, b.width * k), height: Math.max(1, b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); return await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); } catch { return null; }
}
function tray(err = '') {
  $('traye').textContent = err; $('traye').hidden = !err; if (!named) $('trayn').value = pages[0] ? bare(pages[0].f) : '';
  const extra = pages.filter(p => !pageOf(p.f)).length; $('trayh').textContent = editing ? 'Sayfaları düzenle' : 'Şarkının sayfaları';
  const move = (a, b) => { if (b < 0 || b >= pages.length || a === b) return; pages.splice(b, 0, pages.splice(a, 1)[0]); tray(); };
  const act = (n, label, go, off) => { const b = el('button', { type: 'button', className: 'icon', title: label, disabled: !!off, onclick: go }, pic(n)); b.setAttribute('aria-label', label); return b; };
  $('trayl').replaceChildren(...pages.map((p, i) => {
    const face = el('div', { className: 'face' }), nm = pageOf(p.f)?.name ?? p.f.name, text = () => face.replaceChildren(el('span', { textContent: /\.(\w{2,8})$/.exec(nm)?.[1].toUpperCase() ?? 'Kayıtlı sayfalar' })); if (p.url) face.append(el('img', { src: p.url, alt: '', draggable: false, onerror: text })); else text();
    const c = el('li', { draggable: true, title: nm }, face, el('div', { className: 'pg' }, el('b', { textContent: i + 1 }), act('back', `${i + 1}. sayfayı öne al`, () => move(i, i - 1), !i), act('fwd', `${i + 1}. sayfayı arkaya al`, () => move(i, i + 1), i === pages.length - 1), act('bin', `${i + 1}. sayfayı çıkar`, () => { if (p.url) URL.revokeObjectURL(p.url); pages.splice(i, 1); tray(); })));
    c.ondragstart = e => { e.dataTransfer.setData('text/x-sayfa', i); e.dataTransfer.effectAllowed = 'move'; }; c.ondragover = e => { if (e.dataTransfer.types.includes('text/x-sayfa')) { e.preventDefault(); c.classList.add('here'); } }; c.ondragleave = () => c.classList.remove('here');
    c.ondrop = e => { const a = e.dataTransfer.getData('text/x-sayfa'); if (a !== '') { e.preventDefault(); e.stopPropagation(); move(+a, i); } }; return c;
  }), el('li', { className: 'plus' }, el('button', { type: 'button', onclick: () => $('file').click() }, pic('plus'), 'Sayfa ekle')));
  $('trayw').hidden = true; if (matchMedia('(hover: none)').matches && pages.some(p => !pageOf(p.f) && needsReading([p.f]))) globalThis.caches?.keys().then(k => { $('trayw').hidden = k.some(x => x.startsWith('oku-')); }).catch(() => {});
  $('trayok').disabled = !pages.length; $('trayok').textContent = editing ? (extra ? `${extra} yeni sayfayı ekle` : 'Kaydet') : pages.length > 1 ? `${pages.length} sayfayı tek şarkı olarak oku` : 'Notayı oku'; if (!$('tray').open) $('tray').showModal();
}
$('trayn').oninput = () => { named = true; }; $('trayx').onclick = () => { $('tray').close(); clearPages(); }; $('tray').oncancel = clearPages;
$('trayf').onsubmit = e => { e.preventDefault(); if (!pages.length) return; $('tray').close(); open(pages.map(p => p.f), $('trayn').value.trim(), true); };
addEventListener('paste', e => { const f = [...e.clipboardData?.files ?? []]; if (!f.length) return; e.preventDefault(); take(f); }); // ekran görüntüsü doğrudan yapıştırılabilir
async function open(files, name = '', paged = false) {
  const me = ++job; if (!home) setPlay(false); say(''); const sig = waitFor(files), t0 = performance.now(), read = needsReading(files);
  try {
    const ed = paged ? editing : null, id = ed?.id ?? await projects.idOf(files).catch(() => null), old = ed ?? (id && await projects.get(id).catch(() => null)); if (me !== job) return;
    if (old && paged && !ed) { if (named && name && name !== old.title) await projects.put({ ...old, title: name }).catch(console.error); clearPages(); busy(''); return await openProject(old, 'Bu notayı daha önce okutmuştun, kayıtlı projen açıldı.'); } // aynı sayfayı yeniden bekletme
    const s = await readScore(files, (m, i, pre) => me === job && busy(m, i, pre), tr => { busy(''); return choose(tr); }, sig); if (me !== job) return;
    const each = Math.round((performance.now() - t0 - (wait?.skip ?? 0)) / 1000 / Math.max(1, files.filter(f => !pageOf(f)).length)); if (read && each >= 3) store.set('sure-' + (/\.pdf$/i.test(files.find(f => !pageOf(f)).name) ? 'pdf' : 'resim'), each); // kısa süre: sayfalar zaten okunmuştu
    if (s.src.pages) for (const [i, x] of s.src.pages.entries()) x.thumb ??= await small(files[i]); if (me !== job) return;
    busy(''); if (paged) clearPages(); if (ed) s.title = name || ed.title; else if (old) s.title = old.title; else if (name) s.title = name;
    const p = id && { ...old, id, title: s.title, src: s.src, peek: projects.peek(s), at: ed?.at ?? 0, bpm: ed?.bpm ?? null, loop: null, made: old?.made ?? Date.now(), opened: Date.now() };
    const saved = p && await projects.put(p).then(() => true, e => { console.error(e); return false; }); if (me !== job) return; if (saved) navigator.storage?.persist?.().catch(() => {});
    if (!saved) s.warnings.push('Bu nota tarayıcıya kaydedilemedi; sayfayı kapatınca yeniden yüklemen gerekir.'); tab = 'mine'; await use(s, saved ? p : null);
  } catch (e) { if (me === job) { console.error(e); busy(''); paged ? tray(e.message) : say(e.message, true); } }
}
async function openProject(p, note = '') { const me = ++job; try { p = await projects.get(p.id) ?? p; const s = await fromSource(p.src, p.title); if (me === job) { const u = use(s, p, false); if (note) say(note); await u; } } catch (e) { console.error(e); if (me === job) say('Proje açılamadı: ' + e.message, true); } }

// Açılış: her parçanın kendi notalarından küçük resim
function thumb(cv, s, t0 = null) {
  const d = Math.min(2, devicePixelRatio || 1), W = Math.round(cv.clientWidth * d), H = Math.round(cv.clientHeight * d); if (!W || !H || !s.notes.length) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'), end = Math.min(s.end, 16), [lo, hi] = cv.range ??= s.notes.reduce(([a, b], n) => [Math.min(a, n.m), Math.max(b, n.m)], [127, 0]), k = Math.max(16, hi - lo + 1), h = Math.max(2.5 * d, H / k), y0 = (H - (hi - lo + 1) * H / k) / 2; g.clearRect(0, 0, W, H);
  for (const n of s.notes) { if (n.t > end) break; g.fillStyle = COLOR[n.h]; g.globalAlpha = t0 == null || n.t <= t0 ? 1 : .35; g.beginPath(); g.roundRect(n.t / end * W, y0 + (hi - n.m) * H / k, Math.max(2 * d, n.s / end * W - 1.5 * d), h, h / 2); g.fill(); }
  g.globalAlpha = 1;
}
const long = s => { s = Math.round(s); return s >= 60 ? `${Math.floor(s / 60)} dk ${s % 60} sn` : s + ' sn'; };
const el = (n, p = {}, ...c) => { const e = Object.assign(document.createElement(n), p); e.append(...c); return e; }, pic = n => { const b = document.createElement('span'); b.innerHTML = `<svg><use href="#i-${n}"/></svg>`; return b.firstChild; };
let ready4 = null, tab = null, drawn = 0;
// Üstüne gelinen sütunu alttaki eller çalar
let live = null, liveKey = null, ask = 0, asks = 0;
function preview(tile, wait = 220) {
  clearTimeout(ask); const me = ++asks; if (live === tile) return;
  ask = setTimeout(async () => { try { const s = await tile.get(); if (me !== asks || !home || !tile.isConnected) return; mark(tile); demo = s; show(s); T = Math.max(-LEAD, s.notes[0].t - .7); } catch (e) { console.error(e); } }, wait);
}
function mark(tile) { if (live) { live.classList.remove('on'); thumb(live.cv, live.view); } live = tile; liveKey = tile.key; tile.classList.add('on'); $('nowt').textContent = tile.name; $('now').hidden = false; }
function row(title, sub, view, go, key, get) {
  const cv = el('canvas'), b = el('button', { className: 'main', onclick: go }, el('span', {}, el('strong', { textContent: title, title }), el('small', { textContent: sub })), cv), r = el('div', { className: 'tile' }, b);
  Object.assign(r, { cv, view, key, get, go, name: title }); r.onpointerenter = () => preview(r); r.onpointerleave = () => { if (demo) { clearTimeout(ask); asks++; } }; b.onfocus = () => preview(r); $('pieces').append(r); return r;
}
const heard = new Map(), hear = async p => { if (!heard.has(p.id)) { if (heard.size > 8) heard.clear(); const q = await projects.get(p.id) ?? p; heard.set(p.id, await fromSource(q.src, q.title)); } return heard.get(p.id); };
function rename(p, r) {
  const i = el('input', { value: p.title, maxLength: 120 }), f = el('form', { className: 'name' }, i, el('button', { className: 'ok2', textContent: 'Kaydet' })); i.setAttribute('aria-label', 'Proje adı'); let out = false;
  const end = async save => { if (out) return; out = true; const t = i.value.trim(); if (save && t && t !== p.title) { const q = await projects.get(p.id); if (q) await projects.put({ ...q, title: t }).catch(() => say('Ad kaydedilemedi.', true)); } list(); };
  f.onsubmit = e => { e.preventDefault(); end(true); }; i.onkeydown = e => { if (e.key === 'Escape') end(false); }; f.onfocusout = e => { if (!f.contains(e.relatedTarget)) end(true); }; r.replaceChildren(f); i.focus(); i.select();
}
async function remove(p) { const q = await projects.get(p.id); await projects.del(p.id); await list(); say(`“${p.title}” silindi.`, false, async () => { await projects.put(q); say(''); tab = 'mine'; list(); }); }
// Arama: büyük/küçük harf, Türkçe harf ve aksan fark etmez; bütün kelimeler geçmeli
const plain = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[’'`]/g, ''), hit = (q, ...f) => { const words = s => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean), t = words(f.join(' ')); return words(q).every(w => t.some(x => x.startsWith(w))); };
const readyScore = new Map(), readyGet = p => { if (!readyScore.has(p.id)) { const w = fetch(`ornekler/${p.id}.musicxml`).then(r => { if (!r.ok) throw new Error('Parça indirilemedi.'); return r.text(); }).then(x => parseMusicXML(x)); w.catch(() => readyScore.delete(p.id)); readyScore.set(p.id, w); } return readyScore.get(p.id); };
async function openReady(p) { const me = ++job; try { const s = await readyGet(p); if (me === job) await use(s); } catch (e) { console.error(e); if (me === job) say('Parça açılamadı. Bağlantını denetleyip yeniden dene.', true); } }
const head = t => $('pieces').append(el('h2', { textContent: t })), none = t => $('pieces').append(el('p', { className: 'none', textContent: t }));
function rowReady(p) { row(p.title, `${p.by}, ${long(p.end)}`, p, () => openReady(p), p.id, () => readyGet(p)); }
function rowMine(p) {
  const at = p.at > .5 && p.at < p.peek.end - 1 ? `, kaldığın yer ${Math.floor(p.at / 60)}:${String(Math.floor(p.at % 60)).padStart(2, '0')}` : '', r = row(p.title, (p.src.kayit ? 'Kendi kaydın, ' : '') + long(p.peek.end) + at, p.peek, () => openProject(p), p.id, () => hear(p));
  const act = (n, t, go, err) => { const b = el('button', { className: 'icon', title: t, onclick: () => Promise.resolve(go()).catch(e => { console.error(e); say(err, true); }) }, pic(n)); b.setAttribute('aria-label', `${p.title}: ${t.toLocaleLowerCase('tr')}`); return b; };
  const dots = act('dots', 'Seçenekler', () => { const on = !r.classList.contains('act'); document.querySelectorAll('.tile.act').forEach(t => t.classList.remove('act')); r.classList.toggle('act', on); dots.setAttribute('aria-expanded', on); }); dots.classList.add('dots');
  r.append(dots, el('div', { className: 'acts' }, ...(p.src.xml ? [act('plus', 'Sayfa ekle', () => edit(p), 'Proje açılamadı.')] : []), act('pen', 'Adını değiştir', () => rename(p, r)), act('down', 'Dışa aktar', () => save([p]), 'Proje dışa aktarılamadı.'), act('bin', 'Sil', () => remove(p), 'Proje silinemedi.')));
}
async function list() {
  const me = ++drawn, mine = await projects.all().catch(e => { console.error(e); return []; }); if (me !== drawn || !home) return;
  asks++; heard.clear(); tab ??= mine.length ? 'mine' : 'ready'; const q = $('q').value.trim(), box = $('pieces'), key = q ? '' : tab, top = box.dataset.v === key ? box.scrollTop : 0; press($('which'), q ? '' : tab); box.replaceChildren(); box.classList.toggle('in', box.dataset.v !== key && !q); box.dataset.v = key;
  $('count').textContent = mine.length ? `${mine.length} projen var` : ''; $('exp').disabled = !mine.length; const lost = 'Hazır parçalar açılamadı. Sayfayı yenile ya da kendi notanı yükle.';
  if (q) { // arama iki listeye birden bakar
    const a = mine.filter(p => hit(q, p.title)), b = (ready4 ?? []).filter(p => hit(q, p.title, p.by, p.level)); if (a.length) { head('Projelerim'); a.forEach(rowMine); } if (b.length) { head('Hazır parçalar'); b.forEach(rowReady); } if (!a.length && !b.length) none(`“${q}” bulunamadı. Notası sende varsa yükleyebilirsin.`);
  } else if (tab === 'ready') { let lv; for (const p of ready4 ?? []) { if (p.level !== lv) head(lv = p.level); rowReady(p); } if (ready4 && !ready4.length) none(lost); }
  else { mine.forEach(rowMine); if (!mine.length) none('Yüklediğin notalar burada durur. Bir kez yüklemen yeter, sonra kaldığın yerden açarsın. Başka bilgisayardaki projelerini “İçe aktar” ile getirebilirsin.'); }
  box.scrollTop = top; settle();
}
// Resimleri çiz, çalan satırı bul; yoksa ilkini seç
function settle() {
  const t = [...document.querySelectorAll('.tile')]; live = null; for (const r of t) thumb(r.cv, r.view);
  const on = t.find(r => r.key === liveKey); if (on && demo) mark(on); else if (t.length && !($('q').value && demo)) preview(t.find(r => r.key === 'mavi-tuna') ?? t[0], 0);
}
addEventListener('resize', () => home && document.querySelectorAll('.tile').forEach(r => thumb(r.cv, r.view)));
let typing = 0; $('q').oninput = () => { clearTimeout(typing); typing = setTimeout(list, 90); }; $('q').onkeydown = e => { if (e.key === 'Escape' && $('q').value) { e.preventDefault(); $('q').value = ''; list(); } if (e.key === 'Enter') { clearTimeout(typing); list().then(() => document.querySelector('.tile')?.go()); } };
$('nowgo').onclick = () => { const r = live?.isConnected ? live : null; if (r) r.go(); else if (demo) { job++; use(demo); } };
// Yedek: bütün projeler ya da tek proje bir dosyaya
async function save(ps) {
  const u8 = await pack(ps), a = el('a', { href: URL.createObjectURL(new Blob([u8], { type: 'application/octet-stream' })), download: (ps.length === 1 ? ps[0].title.replace(/[\\/:*?"<>|]/g, '').trim() || 'proje' : 'Piyano Defteri projelerim ' + new Date().toLocaleDateString('sv')) + '.piyano' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); say(ps.length === 1 ? `“${ps[0].title}” dosyaya aktarıldı.` : `${ps.length} proje tek dosyaya aktarıldı.`);
}
async function load(files) {
  let added = 0, same = 0, bad = 0; try { for (const f of files) { const r = await restore(new Uint8Array(await f.arrayBuffer()), projects); added += r.added; same += r.same; bad += r.bad; } } catch (e) { console.error(e); if (home) list(); return say(e.message || 'Yedek alınamadı.', true); }
  if (added || same) { tab = 'mine'; $('q').value = ''; } if (home) await list(); say([added ? `${added} proje eklendi.` : '', same ? `${same} proje zaten günceldi.` : '', bad ? `${bad} proje okunamadığı için alınmadı.` : ''].filter(Boolean).join(' ') || 'Dosyada proje yok.', !!bad && !added);
}
$('exp').onclick = async () => { try { await save(await projects.all()); } catch (e) { console.error(e); say('Projeler dışa aktarılamadı.', true); } };
$('imp').onclick = () => $('impf').click(); $('impf').onchange = e => { const f = [...e.target.files]; e.target.value = ''; load(f); };
async function library() {
  $('kinds').textContent = 'Görüntü, PDF, MusicXML, MIDI';
  await list(); ready4 = await fetch('ornekler/liste.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(x => x.map(p => ({ ...p, notes: p.notes.map(([t, s, m, h]) => ({ t, s, m, h })) }))).catch(e => { console.error(e); return []; }); if (home) await list();
}
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Kendin çal: boş piyano; kayıt ilk tuşla başlar, bitince proje olur ve geri çalınır
let rec = null; const EMPTY = () => ({ title: 'Kendin çal', notes: [], groups: { R: [], L: [] }, measures: [], tempos: [], warnings: [], end: 1, auto: null });
const PC = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14 }, pcDown = new Map();
const caps = () => { stage.caps = matchMedia('(pointer: fine)').matches ? Object.entries(PC).map(([c, i]) => [rec.base + i, c[3]]) : null; };
function openFree() {
  job++; homeY = home ? $('app').scrollTop : homeY; setPlay(false); keep(); cur = null; say(''); home = false; rec = { trail: [], take: null, armed: false, base: 60 }; stage.mode = 'both'; stage.hands = false; stage.free = rec.trail; stage.shift = 0; show(EMPTY()); loop = null; caps();
  document.body.classList.remove('home', 'taking'); document.body.classList.add('rec', 'nostrip'); document.title = 'Kendin çal – Piyano Defteri'; styles(true); $('style').value = 'orijinal'; $('style').disabled = true; label(); piano.start(); piano.load(Array.from({ length: 30 }, (_, i) => [21 + i * 3, .64])); listen(); hush();
}
function leaveFree() { if (!rec) return; allUp(); rec = null; stage.free = stage.caps = null; stage.hands = true; stage.vw = 0; awake(false); $('hint').hidden = true; document.body.classList.remove('rec', 'taking'); }
function label() { const on = rec.armed; document.body.classList.toggle('taking', on); $('rtext').textContent = on ? 'Bitir ve dinle' : 'Kaydı başlat'; $('rtime').hidden = !rec.take; const h = rec.take ? '' : on ? 'İlk tuşa bastığında kayıt başlar' : stage.caps ? 'Farenle, klavyendeki harflerle ya da MIDI klavyenle çal' : 'Tuşlara dokunarak çal'; $('hint').textContent = h; $('hint').hidden = !h; }
function heardOn(m, v) {
  const t = performance.now() / 1000; heardOff(m); if (rec.armed && !rec.take) { rec.take = { t, notes: [], pedal: piano.pedal ? [{ t, on: true }] : [] }; label(); }
  const n = { m, v, t, e: null, h: m < 60 ? 'L' : 'R' }; rec.trail.push(n); rec.take?.notes.push(n); if (stage.lo > 5 || stage.hi < 56) stage.reveal(m);
}
function heardOff(m) { for (const n of rec.trail) if (n.m === m && n.e == null) n.e = performance.now() / 1000; }
function allUp() { for (const id of [...held.keys()]) lift(id); for (const m of pcDown.values()) { stage.lift(m); piano.up(m); } pcDown.clear(); for (const n of rec.trail) if (n.e == null) heardOff(n.m); }
function drawFree(now) {
  const t = now / 1000; for (let i = rec.trail.length; i--;) if (rec.trail[i].e != null && rec.trail[i].e < t - 5) rec.trail.splice(i, 1); T = t; stage.draw(t, 1);
  if (rec.take) { const s = Math.floor(t - rec.take.t), x = `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`; if ($('rtime').textContent !== x) $('rtime').textContent = x; if (s >= 1800) finishTake(); }
}
async function finishTake(listenNow = true) {
  allUp(); const { take } = rec; rec.armed = false; rec.take = null; awake(false); label(); if (!take?.notes.length) return false;
  const me = ++job, d = new Date(), title = `Kaydım, ${d.toLocaleDateString('tr', { day: 'numeric', month: 'long' })} ${d.toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' })}`;
  try {
    const src = await toSource(take.notes, take.pedal), s = await fromSource(src, title), id = await projects.idOf([new Blob([src.midi])]), p = { id, title, src, peek: projects.peek(s), at: 0, bpm: null, loop: null, made: Date.now(), opened: Date.now() };
    const saved = await projects.put(p).then(() => true, e => { console.error(e); return false; }); if (saved) { tab = 'mine'; navigator.storage?.persist?.().catch(() => {}); } if (me !== job) return true;
    if (!listenNow && saved) return true; await use(s, saved ? p : null, false);
    if (saved) say('Kaydın Projelerim’e eklendi.', false, async () => { await projects.del(id); cur = null; openFree(); }); else say('Kayıt tarayıcıya saklanamadı; sayfayı kapatınca gider.', true); await toggle();
  } catch (e) { console.error(e); if (me === job) say('Kayıt açılamadı: ' + e.message, true); } return true;
}
$('free').onclick = openFree; $('rgo').onclick = () => { piano.start(); if (rec.armed) return finishTake(); rec.armed = true; say(''); awakeRec(); label(); };
const awakeRec = () => navigator.wakeLock?.request('screen').then(l => { if (rec?.armed) lamp = l; else l.release(); }).catch(() => {});
$('rback').onclick = async () => { const kept = await finishTake(false); if (kept && home) return; goHome(); if (kept) say('Kaydın Projelerim’e eklendi.'); };
$('oct').onclick = e => { const d = +e.target.closest('button')?.dataset.d; if (d) shift(d); };
function shift(d) { allUp(); const b = rec.base + d * 12; if (b >= 24 && b <= 84) rec.base = b; caps(); stage.slide(d); stage.reveal(rec.base); if (stage.caps) stage.reveal(rec.base + 14); }
addEventListener('keydown', e => {
  if (!rec || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || e.target.closest('select,input')) return;
  if (e.code === 'Space' && !e.target.closest('button')) { e.preventDefault(); if (!e.repeat) $('rgo').click(); } if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); shift(e.key === 'ArrowLeft' ? -1 : 1); }
  if (e.code in PC && !e.repeat && !pcDown.has(e.code)) { e.preventDefault(); const m = rec.base + PC[e.code]; pcDown.set(e.code, m); piano.start(); key(m, .64); }
});
addEventListener('keyup', e => { const m = pcDown.get(e.code); if (m == null) return; pcDown.delete(e.code); stage.lift(m); if (rec) heardOff(m); piano.up(m); }); addEventListener('blur', () => rec && allUp());
addEventListener('beforeunload', e => { if (rec?.take?.notes.length) e.preventDefault(); });

// Adım adım: sıradaki notada dur, doğru tuş ya da boşluk çubuğu gelince devam et
function stop(g) {
  hold = g; T = g.t - PRE * speed; stage.wait = new Map(g.n.map(n => [n.m, n.h])); stage.down.clear();
  $('hint').textContent = matchMedia('(pointer: coarse)').matches ? 'Renkli tuşa dokun' : 'Renkli tuşa ya da boşluk çubuğuna bas'; $('hint').hidden = false;
}
function pass() { const g = hold; for (const n of g.n) if (stage.wait.has(n.m)) piano.play(n.m, 0, n.s / speed, n.vol ?? 1, n.vel); done = g.t; release(); $('hint').hidden = true; last = performance.now(); }
function key(m, vel, at) { // vel: vuruş gücü; at: farenin değdiği yer
  const n = hold?.n.find(n => n.m === m); piano.down(m, vel); if (rec) heardOn(m, vel); stage.press(m, n?.h, at, !hold || !!n);
  if (!hold) return;
  if (!n) { const w = stage.wrong = { m }; setTimeout(() => { if (stage.wrong === w) stage.wrong = null; }, 350); return; }
  stage.wait.delete(m); stage.down.set(m, n.h); if (!stage.wait.size) pass();
}
// MIDI klavye: ses siteden de gelebilir, yalnız klavyenin kendisinden de
let midi = null, keys = [], loud = true, bySite = store.get('midises') !== 'klavye';
function hush() {
  const own = keys.length && !bySite && !(S?.src?.kayit && !home && !rec); /* kendi kaydını dinlerken ses siteden gelir */ piano.on = loud && !own; if (!piano.on) piano.silence(); icon($('sound'), piano.on ? 'sound' : 'mute', piano.on ? 'Sesi kapat' : 'Sesi aç');
  $('mkey').hidden = $('mline').hidden = !keys.length; press($('msrc'), own ? 'own' : 'site'); $('mkeyt').textContent = own ? 'Ses klavyemden' : 'Ses siteden'; $('mkeyt').dataset.kisa = own ? 'Klavyemden' : 'Siteden'; $('mbtn').textContent = keys[0] ?? 'Bağla'; $('mbtn').disabled = !!keys.length;
}
function source(site) { bySite = site; store.set('midises', site ? 'site' : 'klavye'); if (site) loud = true; hush(); if (site) wide(); }
const wide = () => { if (keys.length && piano.on) tune(); };
const tune = () => { touch(S.notes, S.measures); return piano.load([...S.notes.map(n => [n.m, n.vel]), ...(keys.length && piano.on ? Array.from({ length: 30 }, (_, i) => [21 + i * 3, .64]) : [])]); };
function heardKey({ data: [s, m, v] }) {
  const c = s & 0xf0; if (c === 0xb0 && m === 64) { if (rec?.take && !home) rec.take.pedal.push({ t: performance.now() / 1000, on: v >= 64 }); return piano.setPedal(v >= 64); } if (c === 0x80 || (c === 0x90 && !v)) { stage.lift(m); if (rec) heardOff(m); return piano.up(m); }
  if (c === 0x90 && !home) { piano.start(); key(m, v / 127); }
}
const listen = () => midi ??= (navigator.requestMIDIAccess ? navigator.requestMIDIAccess() : Promise.reject(new Error('yok'))).then(a => {
  const on = () => { const had = keys.length; keys = []; a.inputs.forEach(i => { if (i.state !== 'disconnected') { keys.push(i.name || 'Bağlı'); i.onmidimessage = heardKey; } }); if (!keys.length !== !had) { hush(); if (keys.length) { if (S && !home) wide(); say(rec ? `${keys[0]} bağlandı, çalabilirsin.` : `${keys[0]} bağlandı. Ses ${bySite ? 'siteden geliyor; yalnız kendi klavyenden gelsin istersen alttaki “Ses siteden” düğmesine bas.' : 'yalnız klavyenden geliyor, site susuyor.'}`); } else say('MIDI klavye ayrıldı; ses yeniden siteden geliyor.'); } };
  on(); a.onstatechange = on; return true;
}).catch(e => { midi = null; return e.message === 'yok' ? 'yok' : false; });
$('mbtn').onclick = async () => { const r = await listen(); if (r === 'yok') say('Bu tarayıcı MIDI klavyeyi desteklemiyor. Chrome ya da Edge ile aç.', true); else if (!r) say('MIDI izni verilmedi. Adres çubuğundaki site ayarlarından izin verip yeniden dene.', true); else if (!keys.length) say('Klavye bulunamadı. USB kablosunu takıp klavyeyi aç, kendiliğinden bağlanır.'); };
$('msrc').onclick = e => { const v = e.target.dataset.v; if (v) source(v === 'site'); }; $('mkey').onclick = () => source(!bySite);
navigator.permissions?.query({ name: 'midi' }).then(p => p.state === 'granted' && listen()).catch(() => {}); // önceden izin verildiyse kendiliğinden bağlan

function frame(now) {
  requestAnimationFrame(frame); if (!S) return; const dt = Math.max(0, Math.min(2, (now - last) / 1000)) * speed; /* takılan kare müziği yavaşlatmasın */ last = now;
  if (rec) return drawFree(now);
  if ($('load').open) return; // okuma sürerken işlemciyi ona bırak
  if (home) { if (document.body.classList.contains('home')) { T = still.matches ? Math.max(T, .3) : T + dt; if (T > S.end) T = -LEAD; stage.draw(T, speed); if (live?.cv && demo) thumb(live.cv, demo, T); } return; }
  if (playing && !hold) {
    T += dt; const end = loop ? S.measures[loop[1]].end : S.end + .4;
    const g = stepping && steps.find(g => g.t > done + .001);
    if (g && T >= g.t - PRE * speed && !(loop && g.t >= end - .001)) stop(g);
    else if (T >= end) { if (loop) seek(S.measures[loop[0]].t); else { setPlay(false); seek(-LEAD); } }
    if (!stepping) while (playing && next < S.notes.length && S.notes[next].t <= T + AHEAD * speed) sound(S.notes[next++]);
  }
  stage.draw(T, speed);
  strip.draw(T, S.notes.slice(stage.first(T - stage.maxS), stage.first(T + .001)).filter(n => T < n.t + n.s && stage.active(n.h)));
  const k = $('seek'), pc = t => Math.max(0, Math.min(100, (t + LEAD) / (S.end + LEAD) * 100)) + '%'; k.value = T; k.style.setProperty('--p', pc(T)); k.style.setProperty('--a', loop ? pc(S.measures[loop[0]].t) : '0%'); k.style.setProperty('--b', loop ? pc(S.measures[loop[1]].end) : '0%');
}
// Kayıtlar gelene dek kısa süre bekle; gelmezse sentezle başla
const ready = () => Promise.race([piano.load(), new Promise(r => setTimeout(r, 4000))]);
const toggle = async () => { if (!S || home) return; if (!playing) { await piano.start(); await ready(); if (loop && (T < S.measures[loop[0]].t - .01 || T >= S.measures[loop[1]].end)) seek(S.measures[loop[0]].t); } setPlay(!playing); };
const step = async d => { if (!S || home) return; if (hold && d > 0) return pass(); await piano.start(); await ready(); setPlay(false); const g = d > 0 ? steps.find(g => g.t > T + .005) : steps.findLast(g => g.t < T - .05); if (!g) return; seek(g.t); T = g.t + .04 * speed; done = g.t; next = stage.first(g.t + .03); g.n.forEach(n => piano.play(n.m, 0, n.s / speed, n.vol ?? 1, n.vel)); };
$('play').onclick = toggle; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('back').onclick = goHome;
// Hız: dörtlük nota vuruşu (BPM); yüzde, parçanın kendi temposuna göredir ve basınca ona döner
const base = () => S?.tempos?.[0]?.bpm || 90, bpm = () => Math.round(base() * speed);
function setBpm(v) {
  v = Math.max(20, Math.min(300, Math.round(v) || bpm())); speed = v / base(); if (hold) T = hold.t - PRE * speed;
  if (playing && !hold) { piano.silence(); next = stage.first(T); } // eski hızla sıralanmış sesler uzamasın
  $('bpm').value = v; $('own').textContent = '%' + Math.round(speed * 100); $('own').title = `Parçanın kendi hızı: ${Math.round(base())} BPM`; $('slow').disabled = v <= 20; $('fast').disabled = v >= 300;
}
$('slow').onclick = () => setBpm(Math.ceil(bpm() / 5) * 5 - 5); $('fast').onclick = () => setBpm(Math.floor(bpm() / 5) * 5 + 5); $('own').onclick = () => setBpm(base());
$('bpm').onchange = e => setBpm(+e.target.value); $('bpm').onfocus = e => e.target.select();
$('bpm').onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') e.target.value = bpm(); e.target.blur(); } if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setBpm(+e.target.value + (e.key === 'ArrowUp' ? 1 : -1)); } };
$('seek').oninput = e => seek(+e.target.value);
$('hand').onclick = e => { const v = e.target.dataset.v; if (!v) return; stage.mode = v; press($('hand'), v); group(); seek(hold ? hold.t - .01 : T); };
$('mode').onclick = async e => { const v = e.target.dataset.v; if (!v) return; press($('mode'), v); stepping = v === 'step'; seek(hold ? hold.t - .01 : T); if (stepping) { listen(); await piano.start(); await ready(); setPlay(true); } else setPlay(false); };
$('tone').replaceChildren(...Object.entries(SOUNDS).map(([k, s]) => new Option(s.name, k))); piano.use(store.get('ses') || 'kuyruklu'); $('tone').value = piano.kind;
$('tone').onchange = async e => { // seçince kısa örnek; çalarken müziği kesmeden geçer
  const k = e.target.value; e.target.blur(); store.set('ses', k); piano.start(); const need = piano.need; piano.need = [...[60, 64, 67, 72].map(m => [m, .64]), ...need]; await piano.use(k); if (piano.kind !== k || playing) return;
  piano.silence(); [60, 64, 67, 72].forEach((m, i) => { piano.play(m, i * .22, 2 - i * .22); setTimeout(() => { stage.press(m, 'R'); setTimeout(() => stage.lift(m), 380); }, i * 220); });
};
$('left').onclick = () => { piano.silence(); setLeft(!S.left); seek(hold ? hold.t - .01 : T); };
$('style').value = store.get('eslik') || 'oto'; $('style').onchange = e => { if (home || !S?.auto?.swap) store.set('eslik', e.target.value); e.target.blur(); if (S && !home) S.style = e.target.value; if (!home && S?.auto) restyle(); };
$('opts').addEventListener('toggle', e => { if (e.newState === 'open' && !home && S?.auto) piano.load(['duygusal', 'akici', 'ritimli', 'sade'].flatMap(k => version(k).notes).map(n => [n.m, n.vel])); }); // bütün stillerin sesleri hazır olsun
$('names').onclick = () => { stage.latin = !stage.latin; $('names').textContent = stage.latin ? 'C D E' : 'Do Re Mi'; };
$('sound').onclick = () => { if (loud && !piano.on) return source(true); loud = !loud; hush(); };
const setLoop = () => { const a = +$('from').value, b = +$('to').value, on = $('loop').getAttribute('aria-pressed') === 'true'; $('range').hidden = !on; loop = on ? [Math.min(a, b), Math.max(a, b)] : null; if (loop) seek(S.measures[loop[0]].t); };
$('loop').onclick = () => { const on = $('loop').getAttribute('aria-pressed') !== 'true'; if (on) { const k = Math.max(0, S.measures.findLastIndex(m => m.t <= T + .01)); $('from').value = k; $('to').value = Math.min(k + 3, S.measures.length - 1); } $('loop').setAttribute('aria-pressed', on); setLoop(); }; $('from').onchange = $('to').onchange = setLoop;
// Fareyle ya da parmaklarla çalma: basılı tutunca ses sürer, kaydırınca tuştan tuşa geçer; her parmak ayrı tuşa basar
const held = new Map(), lift = id => { const q = held.get(id); if (!q) return; held.delete(id); if ([...held.values()].some(o => o.m === q.m)) return; stage.lift(q.m); if (rec) heardOff(q.m); setTimeout(() => ![...held.values()].some(o => o.m === q.m) && piano.up(q.m), Math.max(0, 300 - (performance.now() - q.t))); };
// Dar tuşta parmak tam denk gelmez: beklenen tuşa yakın dokunuş ona sayılır
const near = (e, m) => { if (m == null || !hold || e.pointerType !== 'touch' || stage.wait?.has(m)) return m; let best = m, d = 24; for (const k of stage.wait?.keys() ?? []) { const x = Math.abs(stage.keyX(k) - e.offsetX); if (x < d) { d = x; best = k; } } return best; };
const poke = e => { if (home) return; const m = near(e, stage.keyAt(e.offsetX, e.offsetY)); if (m === held.get(e.pointerId)?.m) return; lift(e.pointerId); if (m == null) return; held.set(e.pointerId, { m, t: performance.now() }); key(m, .64, [e.offsetX, e.offsetY]); };
$('cv').onpointerdown = e => { if (e.button) return; piano.start(); if (!home && stage.keyAt(e.offsetX, e.offsetY) != null) $('cv').setPointerCapture(e.pointerId); poke(e); }; $('cv').onpointermove = e => { if (held.has(e.pointerId) && e.buttons) poke(e); else if (!held.size) $('cv').style.cursor = !home && stage.keyAt(e.offsetX, e.offsetY) != null ? 'pointer' : ''; }; $('cv').onpointerup = $('cv').onpointercancel = $('cv').onlostpointercapture = e => lift(e.pointerId);
$('cv').onclick = () => { if (home && matchMedia('(max-width:820px),(max-width:1000px) and (max-height:500px)').matches) $('nowgo').click(); };
$('open').onclick = () => $('file').click(); $('file').onchange = e => { const f = [...e.target.files]; take(f); e.target.value = ''; };
$('msgx').onclick = () => say(''); $('msgu').onclick = () => undo?.(); $('which').onclick = e => { const v = e.target.dataset.v; if (v) { tab = v; $('q').value = ''; list(); } };
addEventListener('dragover', e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); document.body.classList.add('drag'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drag'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drag'); take([...e.dataTransfer.files]); });
// Fareyle basılan düğme odağı bırakır: boşluk çubuğu hep çalmaya kalır
addEventListener('click', e => { if (e.detail) e.target.closest('button,#seek')?.blur(); });
addEventListener('keydown', e => { if (rec || home || wait || $('parts').open || $('tray').open || e.target.closest('select,button,#bpm') || (e.target.id === 'seek' && e.code !== 'Space')) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) hold ? pass() : toggle(); } if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
if (import.meta.env.DEV) window.__lp = { seek: t => { setPlay(false); seek(t); }, get S() { return S; }, get T() { return T; }, get hold() { return hold; }, stage, strip, piano, Piano, SOUNDS };
// Alt çubuk: çal düğmesi ortada kalacak kadar sadeleşir; en sade hâlde de sığmazsa MIDI düğmesi ayarlara kalır
function fit() {
  const f = $('bar2'), L = ['nt', 'k1', 'k2', 'k3', 'k4']; f.classList.remove(...L); if (!f.clientWidth || !matchMedia('(min-width:1001px)').matches) return;
  const over = () => f.scrollWidth > f.clientWidth, off = () => { const g = f.querySelector('.go'); return over() || Math.abs(g.offsetLeft + g.offsetWidth / 2 - f.clientWidth / 2) > 3; };
  for (const k of ['k1', 'k2', 'k3']) { if (!off()) break; f.classList.add(k); } if (over()) f.classList.add('k4'); if ($('title').offsetWidth < 80) f.classList.add('nt');
}
new ResizeObserver(fit).observe($('bar2')); new MutationObserver(fit).observe($('bar2'), { subtree: true, attributeFilter: ['hidden'], characterData: true, childList: true }); document.fonts?.ready.then(fit);
library(); requestAnimationFrame(frame);
if (sessionStorage.getItem('okuma')) { sessionStorage.removeItem('okuma'); say('Okurken cihazın belleği yetmedi ve sayfa yenilendi. Öteki uygulamaları kapatıp sayfaları tek tek dene ya da bilgisayarda okutup projeyi buraya aktar.', true); }
// Çok çekirdekli okuma için sayfa yalıtımlı açılmalı: ilk gelişte, hiçbir şeye dokunulmadan bir kez yenilenir
if (import.meta.env.PROD && 'serviceWorker' in navigator && !crossOriginIsolated) {
  let used = false; for (const t of ['pointerdown', 'keydown', 'dragenter', 'paste']) addEventListener(t, () => { used = true; }, { once: true, capture: true });
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => { if (used || !home || wait || performance.now() > 5000 || sessionStorage.getItem('yalitim')) return; sessionStorage.setItem('yalitim', '1'); location.reload(); }).catch(e => console.warn(e));
}
