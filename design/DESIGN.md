# Tasarım sözleşmesi: Güneş Payı

Güneş Payı, sitenin ortak çatı güneş santrali üretimini Monad testnet'te kWh birimi olarak basar; birimler dairelere paylarıyla dağıtılır, komşuya devredilir veya satılır, yeşil sertifika olarak bir kez yakılır. Bütün içerik Türkçedir. Karar sahibi: Zeynep (GPZ-Q5, GPZ-Q6). Referans yalnız ilhamdır: gökyüzü degradeli hero, beyaz yuvarlak kartlar, lacivert veri kartı, sarı vurgu hapları, büyük sıkı başlık, küçük mono veri etiketi, cömert boşluk.

## İlkeler

1. **Sarı üretimdir, yeşil yakılmıştır, lacivert güvendir.** Renk anlam taşır: sarı = üretim/kWh, yeşil = yakılmış sertifika, lacivert = veri ve güven. Süs için kullanılmaz.
2. **Uygulama içi sade, vitrin gökyüzü.** Panel, cüzdan, pazar ve doğrulama ekranlarında zemin beyaz veya `--gok-3`; gök degradesi yalnız hero ve vitrinde.
3. **Rakam öncelikli.** Bakiye ve kWh en büyük, en okunur öğedir; tabular-nums, tek bakışta.
4. **Yuvarlak ve cömert.** Büyük köşe yarıçapı, bol boşluk, az öğe. Bir ekranda tek birincil eylem.
5. **Sıcak ama güvenilir.** Maskot yalnız anlam taşıdığı yerde (boş hâl, başarı, sertifika) görünür; işlem ve para anlarında ciddi, açık dil.

## Renk belirteçleri

| Belirteç | Hex | Kullanım |
|---|---|---|
| `--gok` | #3D7BFF | Hero zemini, grafik vurgusu, odak halkası |
| `--gok-2` | #A9CBFF | Degrade ortası, pasif dolgu, kenarlık vurgusu |
| `--gok-3` | #EAF2FF | Açık sayfa zemini, degrade sonu, ikincil kart |
| `--bulut` | #FFFFFF | Kart, ana zemin, lacivert/mavi üstünde metin |
| `--gece` | #0E1B4D | Metin, veri kartı, başlık |
| `--gunes` | #FFC23D | Birincil düğme dolgusu, üretim/kWh vurgusu, hap |
| `--yaprak` | #22A06B | Yakılmış sertifika dolgusu, başarı simgesi |
| `--gok-koyu` | #1F4FC4 | Bağlantı ve etkileşimli metin (yalnız arayüz, SVG'lerde yok) |
| `--yaprak-koyu` | #157A4E | Yeşil metin, başarı mesajı (yalnız arayüz) |
| `--soluk` | #4A5680 | İkincil metin, mono etiket (yalnız arayüz) |
| `--hata` | #B3261E | Hata metni ve kenarlığı (yalnız arayüz) |

Gök degradesi: `linear-gradient(180deg, #3D7BFF 0%, #A9CBFF 55%, #EAF2FF 100%)`. Yalnız ilk yedi belirteç marka paletidir; son dördü okunabilirlik için türetilmiş arayüz belirteçleridir.

### Metin eşleşmeleri ve kontrast (WCAG, hesaplanmış)

| Metin / zemin | Oran | Karar |
|---|---|---|
| gece / bulut | 16.37 | Gövde, her boyut |
| gece / gok-3 | 14.54 | Gövde, her boyut |
| gece / gunes | 10.16 | Birincil düğme metni |
| gece / gok-2 | 9.88 | Her boyut |
| bulut / gece | 16.37 | Veri kartı metni, ikincil düğme |
| gok-koyu / bulut | 7.06 | Bağlantı |
| gok-koyu / gok-3 | 6.27 | Bağlantı |
| soluk / bulut | 7.16 | İkincil metin |
| soluk / gok-3 | 6.35 | İkincil metin |
| yaprak-koyu / bulut | 5.35 | Yeşil metin |
| gece / yaprak | 4.92 | Sertifika hapı metni |
| gece / gok | 4.27 | Yalnız büyük metin (≥ 24 px veya ≥ 19 px kalın); hero başlığı |
| bulut / gok | 3.84 | Yalnız büyük metin; küçük metinde kullanılmaz |
| bulut / yaprak | 3.33 | Yalnız büyük metin; hap ve düğmede kullanılmaz |
| yaprak / bulut | 3.33 | Metin olarak kullanılmaz (yalnız dolgu, ikon); metin için yaprak-koyu |
| gunes / bulut | 1.61 | Metin olarak kullanılmaz; yalnız dolgu |
| gunes / gok | 2.38 | Kullanılmaz |

Kural: gece veya bulut dışındaki renkler küçük metin rengi olarak yalnız tablodaki eşleşmeyle kullanılır. Gök degradesi üstündeki küçük metin `--gece` renginde ve degradenin açık (alt) yarısında durur.

## Tipografi

Başlık: **Bricolage Grotesque** 600/800. Metin: **Inter** 400/600. Veri etiketi: `ui-monospace, "JetBrains Mono", monospace` 500. Rakamlar `font-variant-numeric: tabular-nums`. Başlıklarda `letter-spacing: -0.02em`. Google Fonts çağrısında `subset=latin-ext` olmalıdır (ğ ş ı İ ö ü ç).

| Rol | Yazı tipi | px / satır | Ağırlık |
|---|---|---|---|
| display | Bricolage | 64 / 68 (mobil 40 / 44) | 800 |
| h1 | Bricolage | 44 / 50 (mobil 32 / 38) | 800 |
| h2 | Bricolage | 32 / 38 | 600 |
| h3 | Bricolage | 22 / 30 | 600 |
| gövde | Inter | 16 / 26 | 400 |
| gövde kalın | Inter | 16 / 26 | 600 |
| küçük | Inter | 14 / 22 | 400 |
| mono etiket | mono | 12 / 16, büyük harf, `letter-spacing: .08em` | 500 |
| bakiye sayısı | Bricolage, tabular | 48 / 52 (kart içi 32 / 36) | 800 |

## Boşluk, yarıçap, gölge

Boşluk (4 tabanı): `--s-1` 4, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 24, `--s-6` 32, `--s-7` 48, `--s-8` 72 px. Bölümler arası en az `--s-8`, kart içi `--s-5`.

Yarıçap: `--r-sm` 8 (girdi, küçük öğe), `--r-md` 16 (düğme değilse kart içi öğe), `--r-lg` 24 (kart), `--r-pill` 999 (düğme, hap).

Gölge: `--golge-kart: 0 8px 24px rgba(14, 27, 77, 0.08)`; tek seviye. Lacivert veri kartında gölge yok. Maskotta hiç gölge yok.

## Bileşen dili

- **Düğme birincil:** `--gunes` dolgu, `--gece` metin (10.16), pill, 48 px yükseklik, Inter 600. Hover: dolgu bir ton koyulaşmaz; 2 px `--gece` halka çıkar. Devre dışı: `--gok-2` dolgu, `--gece` metin (9.88), imleç `not-allowed`, etiket "Bekleniyor…".
- **Düğme ikincil:** `--gece` dolgu, `--bulut` metin (16.37), pill. Açık zeminde ana alternatif; üçüncül: yalnız `--gok-koyu` bağlantı metni.
- **Kart beyaz:** `--bulut`, `--r-lg`, `--golge-kart`, iç boşluk `--s-5`. Gök degradesi üstünde de beyaz kalır.
- **Veri kartı lacivert:** `--gece` zemin, `--bulut` metin, sayı `--gunes` (10.16) ile; etiket `--gok-2` mono. `--r-lg`, gölge yok.
- **Rozet/hap:** `--r-pill`, 28 px, mono etiket. Üretim: `--gunes` + `--gece`; sertifika: `--yaprak` + `--gece` (4.92); nötr: `--gok-3` + `--gece`.
- **Canlı göstergesi:** 8 px `--yaprak` nokta, 1.6 sn nabız animasyonu (opaklık, `prefers-reduced-motion` altında durur) + "Canlı" mono etiket. Renk tek başına anlam taşımaz; etiket zorunlu.
- **Bakiye sayısı:** Bricolage 800 tabular, binlik ayırıcı nokta, ondalık virgül (`1.248,5`); yanında `kWh` birimi Inter 600, küçük, `--soluk`.
- **İşlem satırı:** sol: tür simgesi + açıklama (gövde kalın) + zaman (küçük, `--soluk`); sağ: tutar (tabular) ve "Gezginde gör ↗" bağlantısı (`--gok-koyu`, yeni sekme, kısaltılmış işlem özeti `0x12ab…f9`, kopyala düğmesi). Satırlar 1 px `--gok-2` çizgiyle ayrılır.
- **Yükleniyor:** `--gok-3` iskelet kutular, soldan sağa yumuşak parıltı; 2 sn üstü sürerse "Zincirden okunuyor…" metni. Maskot kullanılmaz.
- **Boş hâl:** `gunes.svg` 96 px, tek cümle başlık, tek yönlendirici düğme.
- **Hata hâli:** `--hata` metin + `--hata` 1 px kenarlık kutusu (açık zeminde), ne olduğunu ve sonraki adımı söyler; maskot gülümsemez, kullanılmaz. İşlem hatalarında zincir hata kodu "ayrıntı" altında gizli.

## Maskot kullanım kuralları

Dosyalar: [gunes.svg](assets/maskot/gunes.svg) (ana), [gunes-isik-topu.svg](assets/maskot/gunes-isik-topu.svg) (1 kWh birimi), [gunes-yaprak.svg](assets/maskot/gunes-yaprak.svg) (sertifika). Logo: [gunes-payi-logo.svg](assets/logo/gunes-payi-logo.svg), [işaret](assets/logo/gunes-payi-isaret.svg); simge: [favicon.svg](assets/ikon/favicon.svg).

- Boyutlar: 128 px ve üstü tam maskot (8 ışın, yüz); 24-64 px yüzsüz [işaret](assets/logo/gunes-payi-isaret.svg) veya maskot; 16-32 px yalnız favicon (sekiz ışın, yüzsüz).
- Durumlar: üretim = güneş + ışık topları; devir = ışık topu komşu daireye gider; yakma/sertifika = güneş yaprak takar (yaprak yalnız bu durumda).
- Boşluk: maskotun çevresinde ışın uzunluğunun (12 birim) en az iki katı boş alan.
- Zemin: beyaz, `--gok-3`, gök degradesi ve `--gece` üstünde kullanılır.
- Yapılmaz: degrade, gölge, yanak, dış çizgi, ışın sayısını değiştirme, yüzü gülümsemeden başka ifadeye çevirme, sarıyı başka tonla değiştirme, maskotu hata veya para kaybı anlarında gösterme, yaprağı yakılmamış kWh için kullanma, germe ve döndürme.

### Film mimikleri

5 Aralık 2026, proje sahibinin isteğiyle: "yüzü gülümsemeden başka ifadeye çevirme" kuralı yalnız film ve pazarlama yüzeyleri için gevşer. Ürün arayüzünde maskot [gunes.svg](assets/maskot/gunes.svg) gülümsemesiyle kalır. Sekiz mimik [assets/maskot/mimikler](assets/maskot/mimikler/README.md) içindedir: uyanık, endişeli, neşe, anlatıcı, heyecan, kararlı, gurur, veda. Aynı geometri; yalnız göz, ağız, ışın boyu ve küçük aksesuar değişir. Geri kalan yasaklar geçerlidir (degrade, gölge, yanak, dış çizgi yok; 8 ışın; tek sarı; gövde germe ve döndürme yok, ışın halkası kendi ekseninde dönebilir). `endiseli` yalnız sorunu dinleyen tanıktır; hata ve para kaybı anında yine kullanılmaz. Hareket parçaları: [animasyon](assets/maskot/animasyon/README.md); sahne konumları: [marketing/film/maskot-sahneleri.html](../marketing/film/maskot-sahneleri.html).

## Ses tonu

Samimi ama net; "sen" dili, kısa cümle, teknik terim yerine günlük karşılık ("blok zinciri" yerine gerekirse "zincir"). Para ve işlemde süsleme yok. Ünlem yalnız başarıda ve tek.

| Yer | Metin |
|---|---|
| Birincil düğme | "Payımı gör", "Komşuya devret", "Yeşile çevir (yak)" |
| Onay düğmesi | "Onayla ve gönder" |
| Boş hâl | "Henüz payın yok. İlk güneş birimleri yarın sabah gelir." |
| Yükleniyor | "Zincirden okunuyor…" |
| Başarı | "Devredildi! 12 kWh komşuna ulaştı." |
| Sertifika | "Yakıldı. Bu 40 kWh bir daha kullanılamaz; sertifikan hazır." |
| Hata | "İşlem gönderilemedi. Bakiyen değişmedi; birkaç saniye sonra tekrar dene." |
| Bağlantı yok | "Zincire ulaşamıyoruz. İnternetini kontrol edip tekrar dene." |

## CSS değişkenleri

```css
:root {
  --gok: #3D7BFF; --gok-2: #A9CBFF; --gok-3: #EAF2FF;
  --bulut: #FFFFFF; --gece: #0E1B4D;
  --gunes: #FFC23D; --yaprak: #22A06B;
  --gok-koyu: #1F4FC4; --yaprak-koyu: #157A4E; --soluk: #4A5680; --hata: #B3261E;
  --gok-degrade: linear-gradient(180deg, #3D7BFF 0%, #A9CBFF 55%, #EAF2FF 100%);

  --font-baslik: "Bricolage Grotesque", "Inter", system-ui, sans-serif;
  --font-metin: "Inter", system-ui, sans-serif;
  --font-mono: ui-monospace, "JetBrains Mono", monospace;

  --s-1: 4px; --s-2: 8px; --s-3: 12px; --s-4: 16px;
  --s-5: 24px; --s-6: 32px; --s-7: 48px; --s-8: 72px;
  --r-sm: 8px; --r-md: 16px; --r-lg: 24px; --r-pill: 999px;
  --golge-kart: 0 8px 24px rgba(14, 27, 77, 0.08);
}
```

Tailwind eşlemesi: `colors: { gok: {DEFAULT:'#3D7BFF',2:'#A9CBFF',3:'#EAF2FF',koyu:'#1F4FC4'}, bulut:'#FFFFFF', gece:'#0E1B4D', gunes:'#FFC23D', yaprak:{DEFAULT:'#22A06B',koyu:'#157A4E'}, soluk:'#4A5680', hata:'#B3261E' }`, `borderRadius: { sm:'8px', md:'16px', lg:'24px' }`.

[Tasarım dizini](README.md) · [Asset protokolü](../orchestration/protocols/assets.md)
