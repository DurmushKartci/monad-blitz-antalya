<!-- roku-record type=run id=GPZ4 -->
# Worker raporu — GPZ4

Görev / lane / brief: GPZ4 / lane-gpz4 / orchestration/briefs/GPZ4.md (arayüz yazarı, gpz4-hizalama).
İstenen model ve effort / bildirilen model / kaynak: claude-sonnet-5-5 high / claude-sonnet-5-5 (çağrı bildirimi) / UNKNOWN effort doğrulanamadı.
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Ne değişti ve neden: design/mockups altında giris.html (e-posta+şifre, 401 ve boş alan hâlleri, "Kaydol"), kayit.html (ad soyad/e-posta/şifre; 409; "Cüzdanın açılıyor…" adımları, 0,05 MON gaz, emanetli demo sınırı; rozet kalktı), dashboard (Elif Kaya), pazar (Güneşli, 1,00 MON/kWh, 100 kWh arz), arama (GP-2026-0001, 4 kullanıcı), landing, bilesenler, tasarim-dili, index ve README'ler mocks'a göre hizalandı. Demo kullanıcı kartı "kullanıcı özeti kartı" oldu (CSS demo-user→user-card), galeriye giriş/kayıt formu eklendi. Hâl önizlemesi: düğmeler veya ?durum=401|409|alan|basari. design/ belgeleri: ikon/logo/maskot README, bağlantılar, assets.json hero-binalar kaydı.
Sözleşmede olmayıp ekranda gerekenler (Durmuş'a): 1) şifre kuralı (min uzunluk/güç); 2) pazar istatistikleri (işlem sayısı/hacim, üye sayısı; üye 4 türetildi), kapasite tavanı; 3) kişi başı günlük üretim/tüketim serisi ve bugünkü üretim (readings Elif için boş); 4) Elif'in işlem ve sertifika geçmişi (boş, boş hâl gösterildi); 5) satıcı teklif listesi (galeride "teklif" bileşeni, sözleşmede tek havuz fiyatı var); 6) cüzdan MON bakiyesi (yalnız kWh bakiye var); 7) TL oranı; 8) bildirim listesi; 9) devir (transfer) işlemi, galeride kalan örnek; 10) tesis (facility) bağlantı örneği ve 15 dk üretim fiyat/arz grafikleri için galeri şekil verisi.
Test kayıtları: 20261205-123730-839c (ayrışma, yol, id, hex, eski veri; GEÇTİ). validate'te design/ hatası yok; kalanlar orchestration/briefs/GPD1-duzeltme.md ve packages/README.md (kapsam dışı).
Doğrulanmayan katmanlar / açık problemler: gerçek cihaz, klavye ve ekran okuyucu; reduced-motion tarayıcıda denenmedi; 390 px'te giriş boş alan ve kayıt 409 görüntüleri incelenmedi (yalnız kayıt başarı, dashboard 390; giriş 401, dashboard, pazar, landing 1440). Galerideki grafik eksenleri/eğrileri şekil gösterimi olup mocks sayılarıyla birebir değil; pazar tablo başlığı "Satış kuralı" dar ekranda taşabiliyor (eski).

[Kalite kapıları](../protocols/quality-gates.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ4.md)
