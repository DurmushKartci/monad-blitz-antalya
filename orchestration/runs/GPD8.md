<!-- roku-record type=run id=GPD8 -->
# GPD8 teslim raporu

Görev/lane: [GPD8](../../tasks/GPD8.md), lane-gpd8; [brief](../briefs/GPD8.md), WIP 5fc2757 üzerinden.
Model: istenen gpt-6.1-sol/high; gerçek runtime model kimliği bu oturumda doğrulanamadı (UNKNOWN).
Sonuç: READY_FOR_REVIEW; S-20 middleware kök bağlantısı BLOCKED (izinli yollar dışında).
SSR: Hesabım ve altı, panel/bağlantı detayları, pazar, pazarlar, sertifika; görünür ilk gövde backend verisinden.
İşlemler: panel/bağlantı ekle, kurallar, al/sat/claim/retire, deposit/withdraw aynı köken vekili üzerinden; günlük varsayılan 0,02 MON.
Oturum: gp_session httpOnly/Lax/Path=/, HTTPS'te Secure; JWT JSON/HTML/localStorage'a verilmez. Sayfalar sunucuda yetki doğrular.
Canlı: zincir/öngörü ayrımı, saat/sonraki kayıt, SSE tick/üretim/işlem akışı, gerçek pazar seçici ve bağlantıya bağlı Canlı; hesap yenilemesi 5 sn ile sınırlı.
Mock: clock ve tick/demoStopped tamamlandı; yalnız mock modunda fixture/örnek hesap. Ortak components görünümüne dokunulmadı.
Test: client 20261205-142051-c8f7; mock 142123-3f3e; final typecheck 143351-bbf2 ve teslim build 143428-9f0e geçti.
Gerçek backend: 143040-dbf6 geçti; iki sentetik hesapta kayıt/varlık/kural yazımları, tekrar kullanılan hesapta 9 SSR rota, JWT/CSRF kontrolleri.
Mock üretim SSR: 143207-3f39 geçti; dört örnek hesap + yeni hesap, pazarlar/pazar/sertifika. Kısa gerçek tarayıcı pazar kontrolünde hata yok.
Entegrasyon: apps/web/middleware.ts yönetici tarafından lib/route-guard.ts'e bağlanmalı; matcher ve yayın /api yönlendirme sırası web README'de.
Next 15 dev awaited cookies debug sızıntısı testte yakalandı; yalnız dev'de senkron uyumluluk API'si kullanıldı (geçiş uyarısı olabilir); üretim async. Başarısız teşhis kayıtları korundu.
Bütçe: iki gerçek kayıt, toplam 0,10 MON başlangıç fonlaması; al/sat/deposit çalıştırılmadı. Toplam zincir ücretinin ≤0,15 MON olması bağımsız ölçülmedi.
Tekrar: GPD8_REUSE=1 GPD8_TEST_EMAIL=gpd8-cookie-ssr-final@example.invalid; yeni gerçek kayıt açma. Göreli yayın/HTTPS ve gerçek al/sat/bütçe kabulü doğrulanmadı.
Temizlik: başlatılan backend/Next/tarayıcı kapatıldı; 4103 ve 4622 boş. Push yok; teslim tek yeni commit.
Repo validate: mevcut kapsam dışı 10 yetim belge nedeniyle başarısız; kırık bağlantı 0, coreDrift yok. RokuOS ilerlemesini yönetici aktarır.
