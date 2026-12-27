# Piyano Defteri

Notanı yükle; hangi tuşa, hangi parmakla, kaç saniye basacağını iki elle birlikte gör.

## Çalıştırma

```bash
npm install
npm start
```

Sonra http://localhost:5173 adresini aç.

PDF ve fotoğraf okumak için bir kez (Mac, `uv` gerekir):

```bash
npm run kur
```

## Çalışma biçimleri

- **Akış:** parça seçtiğin hızda akar.
- **Adım adım:** her notada durur; renkli tuşa, boşluk çubuğuna ya da bağlı MIDI piyanoda doğru tuşa basınca devam eder.
- **BPM:** hızı − ve + ile ya da sayıyı yazarak ayarla (20–300). Yüzdeye basınca parçanın kendi hızına döner.
- Klavye: boşluk çal/durdur, sağ ve sol ok nota nota ilerler.

## Dosya türleri

| Tür | Bilgisayarında | GitHub Pages |
|---|---|---|
| MusicXML, MXL, MIDI | çalışır | çalışır |
| PDF, fotoğraf | `npm run kur` sonrası çalışır | çalışmaz (sunucu gerekir) |

Uzun parçada birkaç ekran görüntüsünü birlikte seçebilirsin; dosya adına göre sıralanıp birleşir. Koyu zeminli görüntüler de okunur.

## GitHub Pages

Depoyu `main` dalına gönder, sonra depo ayarlarında Pages › Source › **GitHub Actions** seç. Yayını `.github/workflows/pages.yml` yapar.

## Bilinmesi gerekenler

- Dosyada parmak numarası varsa o kullanılır, yoksa hesaplanır (`src/fingering.js`).
- Süsleme notaları ve D.C. / D.S. dönüşleri çalınmaz; uygulama bunu söyler.
- Otomatik sol el: sol eli olmayan parçada tonu bulur, melodiye uyan kolay bir eşlik üretir (`src/accompany.js`, kural tabanlı), melodiyle yarım ses çakışan notaları ayıklar; "Otomatik" parçanın havasına bakar: ağır ve seyrek ezgide "Duygusal" (pes bastan geniş açılan, pedallı kırık akor), ötekilerde "Akıcı"; istersen "Ritimli" ya da "Sade" seçilir (şarkıya özel saklanır), düğmeyle açılıp kapanır.
- Çok sayfalı şarkı: görüntü, PDF ve MusicXML sayfaları eklenir, sıralanır, tek parça olarak okunur. Kayıtlı projeye + ile sonradan sayfa eklenir.
- Projelerim: yüklenen notalar, kaldığın yer, hız ve el seçimi yalnızca o tarayıcıda (IndexedDB) saklanır; site verisi silinirse gider. “Projeleri dışa aktar” hepsini tek `.piyano` dosyasına koyar, “İçe aktar” geri alır (`src/backup.js`).
- Hazır parçalar: telifi bitmiş 81 ezgi ve alıştırma; `scripts/songs.mjs` ve `songs2.mjs` içinde yazılı, `node scripts/make-samples.mjs` üretir. Çoğu kısa ya da kolaylaştırılmış düzenlemedir.
- Piyano sesleri: Salamander (Yamaha C5), Splendid (Steinway) ve VCSL Knight (duvar piyanosu); kuyruklular üç, duvar piyanosu iki basış gücünde kayıtlı. Vuruş gücünü `src/touch.js` seçer, dosyaları `scripts/make-piano.py` üretir. Lisanslar: `public/sesler/LISANS.txt`.
- MIDI klavye: ayarlardaki “Bağla” ile bağlanır (Chrome ya da Edge). “Ses siteden / Ses klavyemden” düğmesi sitenin sesini açar ya da susturur; tuş gücü ve pedal da işlenir.
- Nota çizimi: Verovio (LGPL-3.0). PDF okuma: homr (AGPL-3.0, ayrı program). El çizimi Gemini ile üretildi (`art/hand-source.png`).
