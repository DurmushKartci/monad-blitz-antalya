<!-- roku-record type=brief id=GPD17-ek2 -->
# GPD17 ek 2 (ACİL — yayında hesap sayfası açılmıyor)
Workspace .worktrees/lane-gpd17 (aynı lane). Model codex gpt-6.1-sol, medium. İzinli: apps/api.
Sorun (yayında ölçüldü): GET /users/:id 60 sn'den uzun sürüyor (web 20 sn'de vazgeçip "Veriler yüklenemedi" gösteriyor); /me ve /clock anında. DB küçük (readings 23k, trades 6.6k). Şüpheli: apps/api/src/modules/account/application/get-user-account.usecase.ts satır 29–30 — her pazar için zincirden bakiye (GetBalance) ve havuz payı (shares) okuması; demo açıkken RPC (Ankr) yoğun ve yavaş/kısıtlı; ayrıca gaz aktarımı WaitForTransactionReceiptTimeoutError veriyor.
Yap:
1) /users/:id hiçbir zaman zincir okumasını beklerken takılmasın: balances ve poolShares için kısa ömürlü bellek önbelleği (kullanıcı+pazar başına 15 sn) ve her zincir okumasına 2,5 sn zaman aşımı; zaman aşımında son önbellek değeri ya da null/boş döner (alan opsiyonel değilse güvenli varsayılan + `stale: true` gibi işaret yalnız API cevabında). Okumaları yalnız kullanıcının paneli/tüketim noktası olan pazarlar + demo pazarları (DEMO_MARKET_IDS) için yap, tüm pazarlar için değil.
2) Diğer DB sorgularını ölç; readings sorgusundaki alt sorgu ve dailySummaries için gerekiyorsa indeks (readings(kind, source_id, slot), trades((buyer->>'id')), certificates((owner->>'id'))) — TypeORM senkronizasyonu/migration düzenine uygun.
3) Hedef: /users/:id < 1,5 sn (önbellek soğukken < 3 sn).
Test (kısa): zincir okuyucusu 10 sn gecikmeli sahte → use case < 3,5 sn döner birim testi. API testlerini test_kaydi.py ile koş (amaç: "Hesap ucu zincir beklemez"). Canlı zincir işlemi yok.
Teslim: commit "GPD17: hesap ucu zincir okumasını beklemez" + Co-Authored-By. Push yok. 8 dk. İzleme worker gpd17-kayit.
