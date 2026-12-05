<!-- roku-record type=run id=GPD12 -->
# GPD12 worker teslimi
Görev / lane / brief: GPD12 / lane-gpd12 / orchestration/briefs/GPD12.md.
Model: istenen codex gpt-6.1-sol, medium; gerçek runtime model/effort UNKNOWN (bağımsız kimlik bilgisi yok).
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Değişiklik: PriceChart.tsx — ortak Türkçe fiyat hassasiyeti, seri bazlı son-değer tekilleştirme, demo/gerçek zaman ekseni; öngörü varsa zincir basamak ve ince kesikli öngörü, iki satır lejant. Arz zincir serisinden çizilir; yoksa öngörü kullanılır.
Test: kayıt aracıyla apps/web/node_modules/.bin/tsx --tsconfig apps/web/tsconfig.json apps/web/tests/price-chart.mjs ve npm --prefix apps/web run typecheck geçti.
Kayıtlar: orchestration/testler/20261205-143806-0a71.json, orchestration/testler/20261205-143814-bd24.json.
Doğrulanmadı: tarayıcı/görsel, canlı backend ve zincir; demoTime/blok/pencere alanları yalnız veride varsa kullanılır. Backend/veri sözleşmesi değişmedi. Push yok.
