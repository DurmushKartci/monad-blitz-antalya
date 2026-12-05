<!-- roku-record type=run id=GPZ3 -->
# Worker raporu: GPZ3

Görev / lane / brief: GPZ3 / lane-gpz3 / orchestration/briefs/GPZ3.md
İstenen model ve effort / bildirilen: claude-sonnet-5-5 high / claude-sonnet-5-5 (oturum bilgisi).
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Ne değişti: design/mockups/sayfalar/{landing,giris,kayit,dashboard,pazar,arama}.html, sayfalar.css, README.md. Saf HTML+CSS, satır içi küçük JS (sekme, modal, çip), elle SVG grafikler.
GPZ2 sınıfları: ../ortak/gunes-payi.css (lane-gpz2 ağacından okundu, kopyalanmadı) card/card--data/btn/badge/live/kpi/balance/panel-card/point-card/market-card/buy-card/cert/tx/table/tabs/chart/sidebar/tabbar/header--landing/hero/how/stats-strip/faq/cta/footer/banner/field/input-group/radio-card/switch/range/steps/empty/modal/sum/demo-user. bilesenler.html henüz yoktu; işaretleme CSS'ten çıkarıldı, birleşimde sınıf/yapı uyumu bakılmalı.
sayfalar.css'e eklenenler: sayfa grid'leri, uygulama düzeni (sidebar+topbar+alt sekme), .chip, .role-grid, .chart__label, giriş/kayıt yerleşimi, .hero__scene yuvası geçersiz kılma, :root yedek belirteçleri (yalnız DESIGN.md hex'leri).
Test: orchestration/testler/20261205-122123-3acb.json GEÇTİ (ayrışma, id çakışması, yetim etiket, DESIGN.md dışı hex yok). İlk koşu (…122114-b421) yorumdaki hero.svg yolunu eksik saydığı için düştü; denetim yorumu dışlayacak şekilde düzeltildi.
Tarayıcı: Chrome headless, 1440 px tam sayfa; 390 px gerçek dar iframe içinde (scrollWidth=390, taşan öğe yok). Görüntüler: /private/tmp/claude-501/s/167331107059/scratchpad/gpz3/shots/.
Doğrulanmayanlar: gerçek sahne görseli yok (yuva maskotlu); landing 390 px tam sayfası ve kayit/arama 390 px ekranı gözle yalnız kısmen bakıldı; Google Fonts çevrimiçi yüklenip yüklenmediği headless'ta ayrıca doğrulanmadı; kontrast hesapla değil DESIGN.md eşleşmesiyle uyduruldu (hero alt metni 20 px kalın); mobilde Bağlantılarım/Ayarlar alt sekmede yok (yan sidebar yalnız masaüstünde); Ayarlar bağlantısı sayfa içi çapa; fiyat eğrisi P-02'deki min(3, 100/arz) formülüne göre çizildi, SVG yazıları mobilde küçülüyor; sayfalar/README.md üst dizin indeksine (design/mockups/README.md, GPZ2) bağlanmadı.
Yeni karar adayları: demo kullanıcı adları (Ayşe/Mert/Deniz/Selin), 1 MON = 2,5 TL temsili, mobil alt sekme 5 öğe, gezgin adresi testnet.monadexplorer.com.

## Düzeltme turu 1 (GPZ-Q13 ve inceleme notları)
- Tek demo veri seti: Ayşe/Mert/Deniz/Selin; pazarlar Güneşli Konut Sitesi ve Akdeniz OSB; ₺ karşılıkları "temsili" (1 MON ≈ ₺2,50). Mavi Apartman, Çiğli OSB, Güneşli Sokak Apartmanı kaldırıldı; apartman ve fabrika yalnız landing pazar türleri kartlarında genel örnek.
- Landing: `hero__sahne` yuvası (img hero.svg, onerror gizler, dosya yokken CSS maskot, yazı yok); istatistikler kart içinde, temsili notu bağlı, 4. etiket hizalı; nav ortalandı.
- Giriş: başlık, ayırıcı ve uyarı kart ızgarasıyla aynı genişlikte; sayfa dikey ortalı.
- Dashboard dar ekranda lejant başlık altında. Arama `verify__grid` (sertifika + doğrulama sonucu yan yana); kullanılmayan sınıflar kaldırıldı; prefers-reduced-motion bloğu eklendi.
- Test: ilk koşu (c7f8) hero.svg bilinçli eksik olduğu için düştü; denetim bu yolu hariç tutacak şekilde düzeltilip yeniden koşuldu (GEÇTİ). 390 px iframe: SW=390 (landing, dashboard, arama). Doğrulanmayan: hero.svg henüz yok (yönetici ekleyecek), sahne dosyası gelince kompozisyon yeniden bakılmalı.

## Düzeltme turu 2 (GPZ-Q12 hibrit hero)
- sahne/hero-binalar.png (outputs/GPZ2-hero/hero-raster-2.png, olduğu gibi, 1536x1024 alfa, 1,3 MB) + sahne/README.md. hero.svg img'i ve onerror yer tutucusu kaldırıldı.
- Hero: kırpılmış binalar ortada, sağ üstte gunes.svg (112 px, scale 1→1.04 nefes, 5 sn), 4 sarı ışık topu güneşten çatılara (6 sn, ease-in, kademeli); prefers-reduced-motion'da durur. Veri kartları binaların kenarına hafif biner (>1024 px), dar ekranda sahnenin altında yan yana.
- Görüntüler: scratchpad/gpz3/shots/landing-1440.png, landing-390.png (iframe, SW=390). Doğrulanmayan: animasyonun akışı hareketli olarak izlenmedi (tek kare); ışık topu konumları 1440'ta tek karede gözle doğrulandı.

[Kalite kapıları](../protocols/quality-gates.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ3.md)
