<!-- roku-record type=brief id=GPZ2 -->
# Lane brief

Görev: GPZ2 — Güneş Payı tasarım dili sayfası, paylaşılan mockup CSS'i ve kapsamlı bileşen galerisi (statik HTML).
İş türü / rol: arayüz / arayüz yazarı (ui-implementer).
Lane / Task / contributor / yönetici: lane-gpz2 / GPZ2 / zeynep / manager. Plan P-01 L4. Üst lane: lane/gpz1 (henüz main'e birleşmedi; DESIGN.md ve SVG'ler oradan geliyor).
Workspace / branch / base: .worktrees/lane-gpz2 / lane/gpz2 / 3fa6b3e (lane/gpz1).
Model / effort / rapor: claude-sonnet-5-5 / high / manager.
Port / veritabanı: uygulanmaz (statik dosya; önizleme için `python3 -m http.server 4601` lane ağacında kullanılabilir, iş bitince kapat).

Bağlam:
- Tasarım sözleşmesi: design/DESIGN.md (palet V2 Gökyüzü, türetilmiş AA tonları — proje sahibi GPZ-Q8'de kabul etti —, Bricolage Grotesque + Inter, boşluk/köşe/gölge, bileşen dili, maskot kuralları, ses tonu, CSS değişken bloğu). Bu dosya TEK otoritedir; belirteçleri oradan al, yeni renk uydurma.
- Maskot/logo: design/assets/ (gunes.svg, gunes-isik-topu.svg, gunes-yaprak.svg, logo, işaret, favicon).
- Tasarım dili referansı (yalnız ilham, kopyalanmaz): design/referanslar/solar-landing-referans.jpeg — gökyüzü degradeli hero, beyaz yuvarlak kartlar, lacivert veri kartı, sarı vurgu hapları, büyük sıkı başlıklar, mono küçük veri etiketleri, cömert boşluk, cam efektli kartlar.
- Ürün kavramları (plans/P-02-gunes-payi-urun-ve-sistem-tasarimi.html): Kullanıcı, Pazar (site/apartman/fabrika/OSB), Panel (kWp, üretim, satış kuralı: tam otomatik/elle, satış yüzdesi, en düşük fiyat), Bağlantı noktası (ev/dükkân/tesis), Üretim, Tüketim, Havuz (arz), anlık fiyat (arz artınca düşer; MON/kWh, yanında temsili TL), Satış kuralı, Alım kuralı (tüketimi karşıla/günlük hedef/kapalı, tavan fiyat, günlük bütçe), Alım, Sertifika (yakma, gezgin bağlantısı). Demo kullanıcıları: Ayşe, vb. Monad testnet. Bütün metin Türkçe.
- Hakem notları (GPZ1 takibi): ışık topu ana güneşle aynı aileden görünmüyor; galeride birim simgesi olarak kullanırken güneş yanında göster.

Amaç / kapsam:
1. design/mockups/ortak/gunes-payi.css: DESIGN.md'deki :root değişkenleri + yeniden kullanılabilir bileşen sınıfları (BEM benzeri, Türkçe ya da kısa İngilizce adlar; tutarlı ol). Google Fonts bağlantısı latin-ext ile. Sonraki lane (GPZ3: landing, dashboard, giriş/kayıt, pazar, arama sayfaları) bu dosyayı kullanacak; sınıfları açık ve belgeli yaz (dosya başında kısa içindekiler).
2. design/mockups/tasarim-dili.html: tasarım dilinin görsel özeti — ilkeler, renkler (swatch + kontrast + kullanım), tipografi ölçeği, boşluk/köşe/gölge, ikonografi ve maskot kullanımı (durumlar, yapılır/yapılmaz), ses tonu ve örnek mikro metinler, hareket ilkeleri (kısa, prefers-reduced-motion).
3. design/mockups/bilesenler.html: bileşen galerisi, solda sabit içindekiler sidebar'ı ile bölümler arasında gezinme. Her bileşenin hâlleri (varsayılan/hover/odak/devre dışı/yükleniyor/hata/boş) gösterilsin. En az şunlar:
   - Temel: düğmeler (birincil/ikincil/hayalet/tehlike/ikonlu/hap), bağlantılar, rozet/hap/etiket, canlı göstergesi, avatar, ikonlar (elle SVG, sade çizgi), tooltip, ayraç.
   - Gezinme: header (landing ve uygulama), sidebar (genişletilmiş/daraltılmış, aktif öğe), mobil alt sekme çubuğu, breadcrumb, sekmeler, segment kontrol, sayfalama, kullanıcı menüsü/açılır menü.
   - Formlar: metin girişi, arama kutusu (öneri listesiyle), sayı girişi + birim (kWh, MON), seçim, onay kutusu, radyo, anahtar (toggle), kaydırıcı (satış yüzdesi), tarih seçimi görünümü, form doğrulama hata/başarı, form grubu ve form kartı (ör. Satış kuralı, Alım kuralı).
   - Veri: istatistik kartı (KPI), bakiye kartı (lacivert veri kartı), fiyat/arz grafiği (elle SVG çizgi+alan, eksenler, tooltip görünümü), günlük üretim çubuk grafiği, halka/ilerleme göstergesi, mini sparkline, tablo (sıralanabilir başlık, satır hâlleri, boş hâl, sayfalama), işlem satırı (tür ikonu, miktar, karşı taraf, zaman, gezgin bağlantısı ↗), canlı işlem akışı listesi.
   - Alan kartları: güneş paneli kartı (ad, kWp, bugünkü üretim, satış yüzdesi, mod rozeti, durum), bağlantı noktası kartı (ev/dükkân/tesis), pazar kartı (tür, üye sayısı, anlık fiyat, arz), pazar teklifi satırı / hemen al kartı (fiyat, miktar, toplam, kayma), sertifika kartı (no, köken, Wh, yakma, doğrulama, QR yer tutucu), profil kartı (avatar, ad, cüzdan adresi kısaltılmış + kopyala, pazarlar, rozetler), demo kullanıcı seçim kartı ("Ayşe olarak gir").
   - Geri bildirim: banner (bilgi/başarı/uyarı/hata; tam genişlik ve kart içi), duyuru bandı, toast, modal/diyalog (işlem onayı: "Daire 7'ye 5 kWh devret?"), işlem durumu adımları (imzalanıyor → zincirde → onaylandı + gezgin), boş hâl (maskotla), yükleniyor iskeleti, hata sayfası parçası.
   - Pazarlama: hero bandı (gök degradesi; sahne yeri için boş SVG/yer tutucu, görsel stili henüz karar bekliyor), özellik kartı, "nasıl çalışır" adımları, istatistik şeridi, alıntı/yorum kartı, SSS akordeonu, CTA bandı, footer.
4. design/mockups/index.html: üç sayfaya (ve GPZ3'ün ekleyeceği sayfalara yer) bağlantı veren kısa giriş.

Kapsam dışı: landing, dashboard, giriş/kayıt, pazar ve arama sayfalarının kendisi (GPZ3); apps/web; raster görsel; DESIGN.md ve design/assets değişikliği (eksik görürsen raporda yaz, değiştirme).
İzinli yollar: design/mockups/ (alt klasörler dahil), orchestration/runs/ (rapor), orchestration/testler/ (test kaydı).
Yasak yollar: design/DESIGN.md, design/assets/, design/referanslar/, apps/, contracts/, packages/, scripts/, decisions/, plans/, PROJECT.md, STATUS.md, RULES.md, BACKLOG.md.
Korunan alanlar: ana çalışma ağacı; push yok.

Davranış sözleşmesi: Saf HTML+CSS (gerekirse küçük satır içi JS: sekme, akordeon, sidebar daraltma, modal aç/kapa). Harici JS kütüphanesi yok; yalnız Google Fonts. SVG'ler design/assets'ten göreli yolla (../assets/...) ya da satır içi. Erişilebilirlik: anlamlı başlık sırası, label'lı form alanları, görünür odak halkası, 44 px dokunma hedefi, prefers-reduced-motion. 390 px genişlikte yatay kaydırma yok.
Testler (blitz, kısa): HTML dosyalarının ayrıştığını ve CSS'te DESIGN.md dışı hex renk olmadığını kontrol eden kısa bir komutu proje içinde bir betik dosyası OLMADAN, satır içi python ile test_kaydi.py üzerinden lane ağacından çalıştır. Ayrıca gerçek tarayıcıda (Chrome headless ya da Playwright) 1440 ve 390 px ekran görüntüsü alıp kendin bak; görüntüleri /private/tmp/claude-501/s/167331107059/scratchpad/gpz2/ altına koy (repoya değil).

Kabul ölçütleri:
- Yukarıdaki bileşen listesinin tamamı galeride, hâlleriyle.
- Tek ortak CSS; sayfalarda satır içi stil yalnız istisna.
- Bütün renkler DESIGN.md belirteçlerinden; metin kontrastı AA.
- 1440 ve 390 px'de kırılma yok; ekran görüntüleri raporda listelenmiş.

İzleme: worker adı `gpz2-arayuz`. Teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz2-arayuz --task GPZ2 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.

Teslim: tek commit, mesaj "GPZ2: tasarım dili sayfası, ortak CSS ve bileşen galerisi" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ2.md ≤ 25 satır.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve yöneticiye bildir. Başkalarının değişiklikleri korunur.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ2.md)
