<div align="center">

<a href="https://yusufesan.github.io/piyanoDefteri/" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/%E2%96%B6%20S%C4%B0TEY%C4%B0%20A%C3%87%20VE%20%C3%87AL-yusufesan.github.io%2FpiyanoDefteri-2350e6?style=for-the-badge&labelColor=111827" alt="Siteyi aç ve çal: yusufesan.github.io/piyanoDefteri" height="40"></a>

<br>

<a href="https://yusufesan.github.io/piyanoDefteri/"><img src="docs/kapak.png" alt="Piyano Defteri. Notanı yükle, eller sana göstersin." width="100%"></a>

</div>

Hiç piyano bilmiyorsan bile çalabilirsin. Notalar yukarıdan akar, iki el hangi tuşa **hangi parmakla** ve **kaç saniye** basacağını gösterir.

<div align="center">
<img src="docs/calma.gif" alt="Notalar yukarıdan akarken iki el Für Elise çalıyor" width="100%">
</div>

## Kendi hızında öğren

Adım adım modunda parça her notada durur ve seni bekler. Renkli tuşa bas, sıradakine geçsin. Fareyle, boşluk çubuğuyla ya da bağladığın gerçek klavyeyle.

<div align="center">
<img src="docs/adim.gif" alt="Adım adım modunda renkli tuşa basıldıkça parça ilerliyor" width="100%">
</div>

## Kendin çal, kaydet

<img src="docs/kayit.gif" alt="Bilgisayar tuşlarıyla bir ezgi çalınıp kaydediliyor, sonra el aynısını geri çalıyor" width="100%">

MIDI klavyenle, bilgisayarının tuşlarıyla, farenle ya da telefonda dokunarak çal. Kaydı bitirince parça Projelerim'e eklenir ve iki el aynısını geri çalar. Vuruş gücü ve pedal MIDI klavyeden alınır.

## Telefonda da çalışır

<img src="docs/telefon.png" alt="Telefonda açılış, dik ve yatay çalma ekranı" width="100%">

Dik tutunca kontroller elinin altında, yan çevirince ekranın tamamı klavye. Tuşlara birkaç parmakla birden basabilirsin. Fotoğraf ve PDF okumak telefonu zorlar; bellek yetmezse notayı bilgisayarda okutup projeyi telefona aktar.

## Neler yapabilir

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/parmak.png" alt="Basılan tuşların üstünde parmak numarası ve kalan süre">
<h3>Doğru parmak, doğru süre</h3>
Basılan her tuşta parmak numarası ve tuşu daha kaç saniye tutacağın yazar.
</td>
<td width="50%" valign="top">
<img src="docs/liste.png" alt="Besteciye göre arama yapılmış parça listesi">
<h3>81 hazır parça</h3>
Beş parmak alıştırmasından Ay Işığı'na. Parça ya da besteci adıyla ara, üstüne gel, eller çalsın.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/solel.png" alt="Yalnız ezgisi olan parçaya eklenmiş sol el">
<h3>Eksik sol eli tamamlar</h3>
Notada yalnız ezgi varsa ona uyan bir sol el yazar. Duygusal, akıcı, ritimli ya da sade. Kendi sol eli olan parçada da orijinali bırakıp bunlardan birine geçebilirsin.
</td>
<td width="50%" valign="top">
<img src="docs/ses.png" alt="Piyano sesi ve MIDI klavye ayarları">
<h3>Gerçek piyano sesi</h3>
Yamaha, Steinway ve duvar piyanosu kayıtları. Kendi klavyeni bağlayıp siteyi susturabilirsin.
</td>
</tr>
</table>

## Kendi notanı yükle

Fotoğraf, ekran görüntüsü, PDF, MusicXML, MXL ve MIDI yükleyebilirsin. Fotoğraf ve PDF'yi de sitenin kendisi okur, bir şey kurman gerekmez.

İlk fotoğraf ya da PDF'de nota okuyucu bir kez iner (yaklaşık 170 MB), sonra tarayıcında durur. Sade bir sayfa 15 ile 30 saniye, yoğun bir sayfa daha uzun sürer. Okuma arada nota kaçırabilir, aslıyla karşılaştır.

Yüklediklerin yalnız senin tarayıcında durur, hiçbir yere gönderilmez. Tek dosyaya aktarıp başka bilgisayarda açabilirsin.

## Bilgisayarında çalıştır

```bash
git clone https://github.com/YusufEsan/piyanoDefteri.git
cd piyanoDefteri
npm install
npm start
```

Sonra `http://localhost:5173` adresini aç. İlk açılışta nota okuyucunun dosyaları da iner.

Daha hızlı okumak istersen bir kez `npm run kur` çalıştır (Mac, [`uv`](https://docs.astral.sh/uv/) gerekir). Kuruluysa okumayı tarayıcı yerine bilgisayarın yapar.

<details>
<summary><b>Kısayollar</b></summary>
<br>

| Tuş | Ne yapar |
|:--|:--|
| <kbd>Boşluk</kbd> | Çalar, durdurur. Adım adım modunda sıradaki notaya geçer |
| <kbd>→</kbd> <kbd>←</kbd> | Nota nota ilerler, geri gelir |

</details>

<details>
<summary><b>Nasıl çalışıyor</b></summary>
<br>

- Dosyada parmak numarası varsa o kullanılır, yoksa hesaplanır (`src/fingering.js`).
- Süsleme notaları ve D.C. / D.S. dönüşleri çalınmaz; uygulama bunu söyler.
- Otomatik sol el: sol eli olmayan parçada tonu bulur, melodiye uyan kolay bir eşlik üretir (`src/accompany.js`, kural tabanlı), melodiyle yarım ses çakışan notaları ayıklar; "Otomatik" parçanın havasına bakar: ağır ve seyrek ezgide "Duygusal" (pes bastan geniş açılan, pedallı kırık akor), ötekilerde "Akıcı"; istersen "Ritimli" ya da "Sade" seçilir (şarkıya özel saklanır), düğmeyle açılıp kapanır; kendi sol eli olan parçada "Orijinal" seçili gelir, başka stil seçilirse sağ el korunur, sol el yeniden yazılır.
- Çok sayfalı şarkı: görüntü, PDF ve MusicXML sayfaları eklenir, sıralanır, tek parça olarak okunur. Kayıtlı projeye + ile sonradan sayfa eklenir.
- Projelerim: yüklenen notalar, kaldığın yer, hız ve el seçimi yalnızca o tarayıcıda (IndexedDB) saklanır; site verisi silinirse gider. “Projeleri dışa aktar” hepsini tek `.piyano` dosyasına koyar, “İçe aktar” geri alır (`src/backup.js`).
- Hazır parçalar: telifi bitmiş 81 ezgi ve alıştırma; `scripts/songs.mjs` ve `songs2.mjs` içinde yazılı, `node scripts/make-samples.mjs` üretir. Çoğu kısa ya da kolaylaştırılmış düzenlemedir.
- MIDI klavye: ayarlardaki “Bağla” ile bağlanır (Chrome ya da Edge). “Ses siteden / Ses klavyemden” düğmesi sitenin sesini açar ya da susturur; tuş gücü ve pedal da işlenir.

</details>

<details>
<summary><b>Kendi kopyanı yayınla</b></summary>
<br>

Depoyu `main` dalına gönder, sonra depo ayarlarında Pages › Source › **GitHub Actions** seç. Yayını `.github/workflows/pages.yml` yapar.

</details>

<details>
<summary><b>Kullanılan kaynaklar ve lisanslar</b></summary>
<br>

- Nota okuyucu: Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0. Kodu değiştirilmeden kullanılıyor. Model ağırlıkları: homr contributors, CC BY-SA 4.0.
- Okuyucu tarayıcıda [Pyodide](https://pyodide.org) ve [ONNX Runtime](https://onnxruntime.ai) ile çalışır, PDF'yi [PDF.js](https://mozilla.github.io/pdf.js/) açar. Dosyaların sürümleri ve özetleri `src/oku.json` içinde.
- Piyano sesleri: Salamander (Yamaha C5), Splendid (Steinway) ve VCSL Knight (duvar piyanosu); kuyruklular üç, duvar piyanosu iki basış gücünde kayıtlı. Vuruş gücünü `src/touch.js` seçer, dosyaları `scripts/make-piano.py` üretir. Lisanslar: `public/sesler/LISANS.txt`.
- Nota çizimi: Verovio (LGPL-3.0). El çizimi Gemini ile üretildi (`art/hand-source.png`).

</details>
