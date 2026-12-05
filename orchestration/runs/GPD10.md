<!-- roku-record type=run id=GPD10 -->
# GPD10 — teslim
Görev / lane / brief: GPD10 / lane-gpd10 / orchestration/briefs/GPD10.md.
Model: istenen gpt-6.1-sol/high; oturum Codex/GPT-6 ailesi, kesin alt model UNKNOWN (runtime kimliği sunulmadı).
Sonuç: BLOCKED — kod incelemeye hazır; canlı iki yönlü fiyat kabulü geçmedi.
Onboarding: bağımsız onion modülü; gerçek panel, Ev, %70 satış, 0.05 MON/gün alım, 0.02 MON deposit; hata hesabı bozmaz.
Geçmiş: tek transaction, 30 tamamlanmış UTC gün; simulated_history/simulated, null tx/block; idempotent salt DB CLI.
Dinamik: kapasiteyle %115 talep; pazar bitince otomasyon, sonra sonraki pazar; seed bütçe/deposit 0.05 ve satış %40 (canlı seed tekrar koşulmadı).
Fiyat geçmişi: demoTime ve demoDay (canlı 57 nokta); eski bilinmeyen saat null; ileri fiyat öngörüsü yok.
Sözleşme riski: simüle kayıtlarda null şartı için Reading/Trade/Certificate.tx ve Reading.blockNumber nullable genişletildi; web/MCP null koruması entegrasyonda doğrulanmalı.
Testler: son Jest/build/shared/CLI kayıtları orchestration/testler altında; atomiklik, rollback, idempotency, gece üretimi, günlük sertifika, ölçekleme ve mimari geçiyor.
Canlı: [ilk kabul](../../apps/api/evidence/gpd10-testnet.json) — 1 panel, 1 bağlantı, 5760 okuma, 1641 alım, 30 sertifika; 120 saniye demo, fiyat sabit taban, ilk tur autoBuy yok.
Ek canlı: [tek sınırlı otomasyon](../../apps/api/evidence/gpd10-autobuy.json) — 66666 Wh gerçek autoBuy, receipt Bought.isAuto=true; ilk kabul BLOCKED kalır.
Toplam 0.3758289 MON; ek alımı SPEND_LIMIT durdurdu. 0.08 topup yeterliydi (kullanıcı gazı 0.0437741 + deposit 0.02 MON).
Devam: başlangıç havuzu 251713 Wh, alımdan sonra bile 412299 Wh/taban; yeni pazar bazlı mutabakatın iki yönlü fiyatı yeni canlı kabulde doğrulanmalı, bütçe aşılmadı.
Temizlik: demo kapalı; API/context/scheduler süreçleri kapalı; 4104 boş. Push yok; tek teslim commit'i.
Repo validate: önceden mevcut 12 yetim/ulaşılamayan Markdown nedeniyle geçmiyor; yeni kırık link ve coreDrift yok.
[Görev](../../tasks/GPD10.md) · [Kalite](../protocols/quality-gates.md)
