<!-- roku-record type=run id=GPD14 -->
# GPD14 — arayüz düzeltmeleri
Görev / lane / brief: GPD14 / lane-gpd14 / orchestration/briefs/GPD14.md.
Model: istenen codex gpt-6.1-sol, medium; gerçek runtime model kimliği araçla bildirilmedi (UNKNOWN); kaynak: lane brief.
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Değişiklik: tüketim noktası adları/açıklamaları, Panel → Havuz → Tüketim noktası akışı, BigInt oranıyla yüzde/kWh havuz payı ve MON gelir.
Değişiklik: middleware giriş koruması, grafik öngörü lejantının mevcut çizgi rengi, canlı landing'de sabit örneklerin mock moduna alınması (app/LandingLive.tsx).
Testler: typecheck 20261205-144655-cad1; build 20261205-144657-f2b0; pay/rota 20261205-144529-1bb6; grafik 20261205-144626-7721; tümü orchestration/testler/ altında geçti.
Doğrulanmadı: tarayıcı/görsel kabul, canlı backend ve zincir işlemleri; canlı RokuOS senkronu. Sunucu başlatılmadı; push yok.
