<!-- roku-record type=run id=GPZ8 -->
# Worker raporu GPZ8 (yoğunluk ve vitrin revizyonu)

Görev / lane / brief: GPZ8 / lane-gpz8 / orchestration/briefs/GPZ8.md (+ yöneticinin ek isteği: dashboard.html bileşenleri, sidebar öğeleri ayrı rota).
İstenen model ve effort / bildirilen model / kaynak: claude-sonnet-5-5, high / claude-sonnet-5-5 / oturum başlığı.
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.

Ne değişti ve neden:
- Header iki hâl (components/Header.tsx): landing cam hap (logo, hap menü, Giriş yap + "Payımı gör"/"Hesabım", mobilde hamburger) ve uygulama üst barı `AppTopbar` (arama, canlı, bildirim, avatar menüsü). Örnek hesap seçici sağ altta yüzen hap (ExampleAccountMenu).
- Dashboard kabuğu (DashboardShell + Frame): sol sidebar (logo, pazar seçici, 7 öğe, kullanıcı kartı), hap üst bar, mobilde 5'li alt sekme. Girişli /hesabim, /panel, /baglanti ve girişliyken /pazar, /pazarlar bu kabuğu paylaşır; hesap verisi HesapContext ile tek kez yüklenir.
- Rotalar: /hesabim (Genel bakış), /hesabim/paneller, /baglantilar, /pazar, /sertifikalar, /otomasyon, /ayarlar; /panel/[id] Panellerim, /baglanti/[id] Bağlantılarım, /pazar/[id] Pazar altında aktif. Dört durum her sayfada (boş hâller + ekle bağlantıları).
- Yoğunluk: styles/yogunluk.css (yalnız `.app`): gövde 14,5 px, h1 28, h3 16, KPI 30, kart iç boşluğu 16, aralık 16, düğme 40 (≤960 px 44). Galeri sınıfları aynen; DESIGN.md'ye işlenecek öneri budur (landing display ölçeği korunur).
- Landing: referans düzeni (hero + yüzen mini çubuk/fiyat kartları, 4'lü rakam şeridi, Payını hesapla + lacivert canlı grafik, 3 özellik kartı, lacivert Nasıl çalışır, SSS, CTA). Pazar sayfası: 3 stat + grafik + Hemen al + akış/pay. Giriş/kayıt: sol form, sağ gökyüzü paneli.
- Takipler: Modal portal, parseKwhToWh sıkılaştı, `.mono` büyük harf yapmaz, toast kenarlık/gölge.
Düzeltme turu 1: grafik kWh etiketi eksenin üstüne alındı (T=26); sidebar pazar seçici kullanıcının pazarıyla dolu; Genel bakış 900 px'e sığdı (işlem 4 satır, otomasyon 2 sütun kompakt); Örnek hesap girişliyken avatar menüsünde, girişsizken sol altta küçük hap; veri yoksa grafik yerine boş hâl; mobil arama yer tutucusu "Ara"; Modal mounted guard; parseKwhToWh ".5" ve "1." kabul; /pazar ve /pazarlar ready olana kadar nötr iskelet.
Test kayıtları: 20261205-132130-fa06, 20261205-132642-7a97, 20261205-132735-7dd4 (build GEÇTİ). Ekran görüntüleri: /private/tmp/claude-501/s/167331107059/scratchpad/gpz8/.
Doğrulanmayanlar: gerçek (API) mod; dokunmatik/klavye turu; Safari/Firefox; panel/bağlantı detay mobil görünümü yalnız kısa bakıldı; /pazarlar ve sertifika sayfası yoğunluğu bu turda sıkılaştırılmadı; Otomasyon özeti salt okunur (anahtar yok).
Açık: bildirim düğmesi şimdilik /hesabim'e gider.
