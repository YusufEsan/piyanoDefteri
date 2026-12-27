"""Kayıpsız piyano kayıtlarından sitenin ses dosyalarını üretir (numpy + ffmpeg).
python3 -I scripts/make-piano.py KAYNAK ÇIKTI   KAYNAK/{sal,spl,kni}: public/sesler/LISANS.txt'teki depolardan inen kayıtlar
Her set 3 basış katmanı (0 hafif, 1 orta, 2 sert), üç yarım seste bir tuş. Katmanlar aynı yüksekliğe getirilir; basış gücünü çalarken src/audio.js verir."""
import sys, re, subprocess as sp, numpy as np
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
SR = 44100; src, dst = Path(sys.argv[1]), Path(sys.argv[2]); PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def pc(n, sharp): return PC[n] + (1 if sharp else 0)
def index(d):
    out = {}
    for f in (src / d).glob('*.*'):
        if d == 'sal': m = re.match(r'([A-G])([s#]?)(\d)v(\d+)$', f.stem); k = 12 * (int(m[3]) + 1) + pc(m[1], m[2]); l = {4: 0, 8: 1, 12: 2}[int(m[4])]
        elif d == 'kni': m = re.match(r'Player_vl(\d)_rr1_([A-G])([s#]?)(-?\d)$', f.stem); k = 12 * (int(m[4]) + 2) + pc(m[2], m[3]); l = int(m[1]) - 1
        else:
            m = re.match(r'(PP|MF|FF) ([A-G])([s#]?)(-?\d)$', f.stem, re.I)
            if not m: continue
            k = 12 * (int(m[4]) + 2) + pc(m[2], m[3]); l = {'PP': 0, 'MF': 1, 'FF': 2}[m[1].upper()]
        out[l, k] = f
        if d == 'kni' and l == 1: out[2, k] = f  # iki katmanlı kayıt: sert basışta da aynısı
    return out
def read(f, rate=1.0):
    r = sp.run(['ffmpeg', '-v', 'error', '-i', str(f), '-af', f'aresample={SR},asetrate={SR * rate:.4f},aresample={SR}', '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).copy()
def cents(x, k):  # beklenen perdeden sapma: ilk kısmi seslerin tayfta en iyi oturduğu yer
    f0 = 440 * 2 ** ((k - 69) / 12); y = x[int(.08 * SR):int(1.6 * SR)].mean(1); n = 1 << 19; S = np.abs(np.fft.rfft(y * np.hanning(len(y)), n)); c = np.arange(-160, 161, 4); tot = 0
    for h in (1, 2, 3) if k > 40 else (2, 3, 4, 5):
        if f0 * h < 12000: i = (f0 * h * 2 ** (c / 1200) * n / SR).astype(int); tot = tot + S[i] / (S[i].max() + 1e-12)
    return int(c[np.argmax(tot)])
def one(a):
    idx, l, k = a; near = min((q for (L, q) in idx if L == l), key=lambda q: (abs(q - k), q)); x = read(idx[l, near], 2 ** ((k - near) / 12))
    m = np.abs(x).max(1); on = int(np.argmax(m[:SR * 2] > m[:SR * 2].max() * .03)); x = x[max(0, on - int(.004 * SR)):]
    T = np.interp(k, [21, 48, 72, 90, 108], [12, 10, 7, 4, 2]); x = x[:int(T * SR)]; f = min(len(x), int(.25 * len(x))); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f))[:, None] ** 2; x[:88] *= np.linspace(0, 1, 88)[:, None]
    y = x[:int(.5 * SR)]; return l, k, near, x, 10 * np.log10((y ** 2).mean() + 1e-12), cents(x, k)
with ThreadPoolExecutor(6) as ex:
    for d, name in (('sal', 'kuyruklu'), ('spl', 'steinway'), ('kni', 'duvar')):
        idx = index(d); R = list(ex.map(one, [(idx, l, k) for l in range(3) for k in range(21, 109, 3)]))
        mid = [(k, dB) for l, k, _, _, dB, _ in R if l == 1]; line = np.poly1d(np.polyfit(*zip(*mid), 1)); lift = -20 - line(60)
        gain = {(l, k): line(k) + lift - dB for l, k, _, _, dB, _ in R}; over = max(20 * np.log10(np.abs(x).max()) + gain[l, k] for l, k, _, x, _, _ in R); down = min(0, -1 - over)
        def save(r):
            l, k, _, x, _, _ = r; o = dst / name / str(l); o.mkdir(parents=True, exist_ok=True)
            sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '4', str(o / f'{k}.mp3')], input=(x * 10 ** ((gain[l, k] + down) / 20)).astype(np.float32).tobytes(), check=True)
        list(ex.map(save, R))
        dev = [c for *_, c in R]; print(name, len(R), 'kayıt; düzey', round(-20 + down, 1), 'dB; en büyük düzeltme', round(max(abs(g - lift) for g in gain.values()), 1), 'dB; en uzak kaydırma', max(abs(k - n) for _, k, n, *_ in R), 'yarım ses; perde sapması ort', round(float(np.mean(dev))), 'cent; 30 üstü:', [(l, k, c) for l, k, *_, c in R if abs(c) > 30])
