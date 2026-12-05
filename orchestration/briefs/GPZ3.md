<!-- roku-record type=brief id=GPZ3 -->
# Lane brief

Görev: GPZ3 — Güneş Payı mockup sayfaları: landing, giriş, kayıt, kullanıcı dashboard'u, pazar, arama (statik HTML).
İş türü / rol: arayüz / arayüz yazarı (ui-implementer).
Lane / Task / contributor / yönetici: lane-gpz3 / GPZ3 / zeynep / manager. Plan P-01 L4. Kardeş lane: lane-gpz2 (ortak CSS + bileşen galerisi, paralel yürüyor).
Workspace / branch / base: .worktrees/lane-gpz3 / lane/gpz3 / 1c2b502 (main).
Model / effort / rapor: claude-sonnet-5-5 / high / manager.
Port: önizleme gerekirse `python3 -m http.server 4602` (lane ağacında; iş bitince kapat).

Bağlam:
- design/DESIGN.md tek otorite (palet V2 Gökyüzü + AA tonları, Bricolage Grotesque + Inter, boşluk/köşe/gölge, bileşen dili, maskot, ses tonu). design/assets/ maskot ve logo SVG'leri.
- Referans (yalnız ilham): design/referanslar/solar-landing-referans.jpeg.
- Ürün kavramları ve ekran taslakları: plans/P-02-gunes-payi-urun-ve-sistem-tasarimi.html ("Ekran taslakları": Pazar, Hesabım, Panel ayarı, Alım kuralı, Sertifika; kavramlar: Kullanıcı, Pazar, Panel, Bağlantı noktası, Üretim, Tüketim, Havuz, anlık fiyat MON/kWh + temsili TL, Satış kuralı, Alım kuralı, Alım, Sertifika; demo kullanıcıları ör. Ayşe — yalnız üretici, yalnız tüketici, ikisi birden, iki pazarda).
- Proje sahibi kararları: dashboard gezinmesi masaüstünde SOL SIDEBAR, mobilde ALT SEKME ÇUBUĞU (GPZ-Q11). Hero sahnesi: önce SVG, sonra raster karşılaştırılacak (GPZ-Q10) — hero'da sahne için değiştirilebilir bir yuva bırak (`<div class="hero__sahne">` içinde tek <img src="../../assets/sahne/hero.svg"> ya da yer tutucu); sahneyi sen çizme, yuva yeterli.
- Giriş: P-02 Karar 9 önerisi (onay bekliyor) hazır demo kullanıcılarıyla tek tık giriş ("Ayşe olarak gir") + isteğe bağlı cüzdan bağla (MetaMask). Giriş sayfası buna göre birincil akış; e-posta/şifreli kayıt sayfası "sonraki sürüm" rozetiyle mockup olarak.
- ORTAK CSS: Kardeş lane GPZ2 şu an design/mockups/ortak/gunes-payi.css (belirteçler + bileşen sınıfları) ve design/mockups/bilesenler.html yazıyor; yol: /Users/zeynepsalan/Desktop/monad-blitz/.worktrees/lane-gpz2/design/mockups/ (YALNIZ OKU, oraya yazma). Önce sayfa yapısını ve içeriği kur; sayfalarda `<link rel="stylesheet" href="../ortak/gunes-payi.css">` ve kendi sayfa düzeni için `design/mockups/sayfalar/sayfalar.css` kullan. GPZ2 dosyası mevcutsa onun sınıflarını kullan, bileşenleri yeniden icat etme; sayfalar.css yalnız sayfa yerleşimi (grid, bölüm aralıkları) ve GPZ2'de olmayan sayfaya özgü parçalar içersin. Kendi ağacında önizleme için GPZ2'nin css'ini geçici olarak design/mockups/ortak/ altına KOPYALAMA; bunun yerine önizlemeyi GPZ2 dosyası yoksa sayfalar.css'teki :root belirteçleriyle de okunur kıl. (Birleşimde GPZ2'nin dosyası gelecek.)

Amaç / kapsam (design/mockups/sayfalar/ altında):
1. landing.html — header (logo, menü, "Demoyu aç"), gök degradeli hero (büyük başlık, tek cümle söz, CTA'lar, iki yüzen veri kartı: "Bugün basılan 28,4 kWh", "Anlık fiyat 1,24 MON/kWh"), istatistik şeridi, "Sorun" bölümü (çift sayım, şeffaf olmayan paylaşım), "Nasıl çalışır" 3–4 adım (üret → havuza düş → fiyat oluşur → al / sertifika), canlı fiyat-arz grafiği kartı + lacivert "çatın canlı" kartı, "Neden blockchain ve Monad", pazar türleri (site, apartman, fabrika, OSB), SSS, CTA bandı, footer. Sınırlar dürüstçe: "İlk sürüm pay ve sertifika muhasebesidir; fiziksel elektrik ticareti değildir."
2. giris.html — demo kullanıcı seçimi (4 kart: rol açıklamasıyla), "Cüzdan bağla" ikincil, testnet notu.
3. kayit.html — kayıt formu mockup'u (ad, e-posta, şifre, pazar seçimi, kullanım rolü: üretici/tüketici/ikisi, KVKK onayı), doğrulama hâlleri, "sonraki sürüm" rozeti.
4. dashboard.html — sol sidebar (Genel bakış, Panellerim, Bağlantılarım, Pazar, Sertifikalar, Otomasyon, Ayarlar; pazar seçici; kullanıcı kartı), üst bar (arama, bildirim, canlı göstergesi), KPI kartları (bakiye kWh, bugünkü üretim, çekilebilir gelir MON, yeşil sertifika), günlük üretim/tüketim grafiği, fiyat grafiği, güneş paneli kartları (satış kuralı rozeti), bağlantı noktaları, son işlemler tablosu (gezgin bağlantısı ↗), otomasyon kuralları özeti, "Gelirimi çek" birincil eylem; mobilde (390 px) alt sekme çubuğu ve tek sütun.
5. pazar.html — pazar başlığı (Güneşli Konut Sitesi, tür rozeti, üye sayısı), anlık fiyat + arz büyük kart, fiyat eğrisi grafiği (arz arttıkça fiyat düşer), "Hemen al" kartı (kWh girişi, fiyat, toplam, kayma sınırı, onay modali görünümü), canlı işlem akışı, panel ve bağlantı noktası listesi, satış kuralı ve alım kuralı form kartları.
6. arama.html — arama sayfası: üstte büyük arama kutusu (pazar, kullanıcı, sertifika no, işlem kodu), filtre çipleri ve yan filtre paneli, sonuç sekmeleri (Pazarlar, Kullanıcılar, Sertifikalar, İşlemler), sonuç kartları/satırları, boş sonuç hâli (maskotla), sertifika doğrulama sonucu kartı.
7. Ortak: her sayfanın header'ı birbirine bağlansın; uygulama sayfaları aynı sidebar'ı paylaşsın (kopya HTML kabul).

Kapsam dışı: design/mockups/ortak/, bilesenler.html, tasarim-dili.html, index.html (GPZ2'nin); hero sahne görselinin kendisi; DESIGN.md/design/assets değişikliği; apps/web.
İzinli yollar: design/mockups/sayfalar/ (alt klasörler dahil), orchestration/runs/GPZ3.md, orchestration/testler/.
Yasak yollar: design/mockups/ortak/, design/mockups/*.html (kök), design/DESIGN.md, design/assets/, design/referanslar/, .worktrees/lane-gpz2 (yalnız okunur), apps/, contracts/, packages/, scripts/, decisions/, plans/, PROJECT.md, STATUS.md, RULES.md, BACKLOG.md.

Davranış sözleşmesi: Saf HTML+CSS, küçük satır içi JS yalnız sekme/menü/modal için; harici kütüphane yok (Google Fonts hariç). Grafikler elle SVG. Gerçekçi Türkçe örnek veri, "temsili" notuyla. Erişilebilirlik: başlık sırası, label'lı alanlar, görünür odak, 44 px dokunma hedefi, prefers-reduced-motion. 1440 ve 390 px'de yatay kaydırma yok.
Testler (blitz): satır içi python ile HTML'lerin ayrıştığını ve sayfalar.css'te DESIGN.md dışı hex olmadığını kontrol eden kısa komut, test_kaydi.py ile lane ağacından. Gerçek tarayıcıda (Chrome headless/Playwright) her sayfanın 1440 ve 390 px ekran görüntüsünü al, kendin bak; görüntüler /private/tmp/claude-501/s/167331107059/scratchpad/gpz3/ altına.

Kabul ölçütleri:
- Altı sayfanın hepsi, listedeki bölümlerle.
- Sidebar + mobil alt sekme kararına uygun.
- Renkler yalnız DESIGN.md belirteçleri; metin kontrastı AA.
- 1440/390 px'de kırılma yok; ekran görüntüleri raporda.

İzleme: worker adı `gpz3-sayfalar`. Teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz3-sayfalar --task GPZ3 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.

Teslim: tek commit, "GPZ3: mockup sayfaları (landing, giriş, kayıt, dashboard, pazar, arama)" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ3.md ≤ 25 satır.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve yöneticiye bildir. Başkalarının değişiklikleri korunur.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ3.md)
