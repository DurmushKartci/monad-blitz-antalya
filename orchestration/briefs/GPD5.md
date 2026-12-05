<!-- roku-record type=brief id=GPD5 -->
# Lane brief

Görev: GPD5 — S-16 hibrit demo saatini backend'e eklemek: global hızlı saat (1 sn = 15 dk), zincir dışı canlı akış, 30 sn'de bir zincire toplu kayıt, demo modu, kalıcı harcama sınırı; GPD4 inceleme P2/P3'lerini kapatmak.
Rol: yazar (implementer). Model: codex gpt-6.1-sol, high. Workspace: .worktrees/lane-gpd5 (lane/gpd5, main'den; GPD4 birleşmiş onion backend).
Port / DB: API 4100; geliştirme `gunes_payi_dev`, testler `gunes_payi_test`. `apps/api/.env` yönetici tarafından hazırlandı (Git dışında, 0600): okuma, yazdırma, değiştirme. Yeni env değişkenlerini `.env.example` ve README'ye yaz; uygulamada güvenli varsayılan ver.
İzinli yollar: apps/api/, packages/shared/src, packages/shared/mocks, packages/shared/README.md (yalnız geriye uyumlu EKLEME: yeni alanlar opsiyonel), test kayıtları. Yasak: contracts/, apps/web, design/, scripts/, kayıt dosyaları.

Otorite: decisions/S-16-hibrit-demo-saati.md (ZORUNLU), S-14 (onion mimarisi — yeni kod da modül/katman kuralına uyar), orchestration/integration/GPD4.md (P2/P3 notları), orchestration/integration/GPD3.md (kontrat notları), packages/shared sözleşmesi.

Yapılacaklar:
1. `clock` modülü (domain: DemoClock — başlangıç anı, hız, demo zamanı, dilim no, gün; application: GetClock, StartDemo, StopDemo; presentation: GET /clock → {demoTime ISO, slot, dayIndex, secondsPerSlot, running, nextSettlementInSec}). Varsayılan: 1 gerçek sn = 1 dilim (15 dk). Env: SECONDS_PER_SLOT=1, SETTLE_SECONDS=30.
2. Demo modu: POST /admin/demo/start ve /admin/demo/stop — `x-admin-token` başlığı env ADMIN_TOKEN ile eşleşmeli (ADMIN_TOKEN yoksa uçlar kapalı). DEMO_AUTOSTART=false varsayılan; saat durur. Demo kapalıyken zincire hiçbir simülatör/otomasyon işlemi gitmez.
3. Tick (her SECONDS_PER_SLOT): kayıtlı BÜTÜN paneller (yalnız tohum değil) için güneş eğrisinden Wh, bütün bağlantılar için tüketim Wh (simulator domain saf fonksiyonları); zincir dışı birikim tablosuna yaz (pending_readings: kaynak türü, kaynak, pencere, Wh). Pazar başına öngörülen arz = zincirdeki havuz arzı + havuza gidecek bekleyen Wh (satış kuralına göre); öngörülen fiyat packages/shared price formülüyle. Fiyat noktasına (projected) yaz; SSE'ye `tick` olayı: {clock, markets:[{id, chainPrice, projectedPrice, chainSupplyWh, projectedSupplyWh}]}; GET /users/:id'ye kullanıcının bekleyen üretim/tüketimi.
4. Mutabakat (her SETTLE_SECONDS): pencere no = floor(unixSec / SETTLE_SECONDS); bekleyen Wh > 0 olan her panel için recordProduction(panelId, pencere, toplamWh), her bağlantı için recordConsumption(connId, pencere, toplamWh) — tek gönderici, sıralı nonce; ardından otomasyon: Shortfall olan ve kuralı açık bağlantılar için autoBuy (kontrat kuralları zaten zorlar). Başarılı kayıtlar bekleyenden düşülür; başarısız olan sonraki pencereye taşınır; DuplicateReading başarı sayılıp düşülür. Mutabakat sürerken yenisi başlamaz.
5. Kalıcı harcama sınırı: spend_ledger tablosu (zaman, kategori, wei); MON_SPEND_LIMIT_PER_HOUR (varsayılan 3) aşılınca demo modu kendiliğinden durur, SSE ve log uyarısı; GET /admin/spend (admin token) son 1 saat ve toplam. Bellekteki SpendGuard bu kalıcı kayda bağlanır.
6. Kayıt gazı: GAS_TOPUP_ENABLED (varsayılan true), GAS_TOPUP_MON; IP başına dakikada en çok 5 kayıt (bellek içi yeterli). Gaz yüklemesi harcama sınırına sayılır.
7. packages/shared: opsiyonel alanlar ekle (Market: chainPrice, projectedPrice, projectedSupplyWh; ClockResponse; SSE `tick` olayı; kullanıcı pendingProductionWh / pendingConsumptionWh) ve ilgili mock'lara örnek değer; README'ye "Demo saati" bölümü (Zeynep için: ekranda demo saati, öngörülen fiyat ve zincir fiyatı ayrı, "Sonraki zincir kaydı: 12 sn" göstergesi).
8. P3'ler: interval-scheduler somut use case yerine port; gas-funder portu tek yerde; me.controller importu.
9. Kısa canlı deneme (deploy cüzdanında ~3 MON; bu denemede en çok 0,5 MON harca): demo modu açık, 2 mutabakat penceresi (≈60 sn), sonra demo modunu kapat; /clock, /markets/1 (öngörülen fiyat akıyor, mutabakat sonrası zincir fiyatı/arzı değişiyor), en az bir Produced/PoolDeposit ve bir Consumed; harcamayı /admin/spend ile raporla.
10. ZORUNLU temizlik: başlattığın her sunucu/süreci teslimden önce kapat; teslimde `lsof -nP -iTCP:4100 -sTCP:LISTEN` boş olmalı ve raporda yaz. Arka planda bırakılan süreç kabul edilmez.
Testler (blitz, kısa): DemoClock (hız, dilim, gün); mutabakat pencere/idempotens (sahte ChainGateway: aynı pencere iki kez gönderilmez; DuplicateReading başarı sayılır); harcama sınırı aşınca demo durur; admin token. Komut: `python3 scripts/core/test_kaydi.py --amac "GPD5 demo saati ve mutabakat" -- npm --prefix apps/api test -- --runInBand`; build geçmeli.
Kabul: yukarıdakiler; S-14 katman kuralı korunur (mimari testi geçer); anahtar commit'te yok; süreç kalmadı.
Teslim: commit'ler "GPD5: ..." + Co-Authored-By; rapor orchestration/runs/GPD5.md (≤ 25 satır). Push yapma. Süre hedefi 35 dk.
İzleme: worker `gpd5-saat`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd5-saat --task GPD5 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md)
