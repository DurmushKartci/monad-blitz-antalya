<!-- roku-record type=run id=GPD10 -->
# GPD10 — teslim ve düzeltme
Görev/lane/brief: GPD10 / lane-gpd10 / orchestration/briefs/GPD10.md; düzeltme tabanı 0726871.
Model: istenen gpt-6.1-sol/high; runtime yalnız Codex/GPT-6 ailesini bildiriyor, kesin alt model UNKNOWN.
İlk teslim: gerçek onboarding + 30 günlük DB geçmişi; ilk kabulde fiyat sabitti, önceki harcama 0.3758289 MON.
## Düzeltme
P2 döngü: POST /auth/register onboarding/presentation'a taşındı; identity onboarding import etmez. Ortak market/wallet/indexer/system-writer portları shared/kernel'da; tüm modül grafiği döngü testi geçer.
P2 boyut: son 96 ayrı dilim, 50 alım, 30 sertifika; DB'de gruplanmış 30 günlük üretim/tüketim/alım kWh, hacim ağırlıklı fiyat ve sertifika sayısı. İki varlıklı simüle hesap cevabı <100 KB testi geçer.
P2 uyum: eski zincir TxRef/blockNumber tipleri korundu; opsiyonel simulatedHistory alanında tx/blockNumber gönderilmez, simulated=true; dailySummaries opsiyoneldir. Eski diziler yalnız zincir kaydıdır.
Test: `python3 scripts/core/test_kaydi.py --amac "GPD10 düzeltme" -- npm --prefix apps/api test -- --runInBand`: 10 suite / 45 test PASS; API build PASS; diff --check temiz.
Web typecheck ve MCP build PASS: lane bağımlılıkları eksik olduğundan aynı kaynakların /tmp/gpd10-compat.yo33uJ kopyasında; gerçek apps/web ve apps/mcp'ye yazılmadı. Kayıtlar orchestration/testler altında.
P1 zincir kanıtı: [gpd10-revision.json](../../apps/api/evidence/gpd10-revision.json); admin start/stop, SETTLE_SECONDS=60, 167 demo slotu.
Pazar 3 PriceChanged: 0.003 → 0.000302839116719242 (düşüş) → 0.000604814866957623 (yükseliş); üç gerçek autoBuy, toplam 56.662 kWh; işlem hashleri kanıtta.
P1 durum BLOCKED: dört tamamlanmış pencere sağlanmadı; bir pencere tamamlandı (14 kayıt), ikincisi 6/14. SPEND_LIMIT durdurdu.
Bu tur 0.4706948 MON; kalan 0.0293052 MON yeni dört pencereye yetmez, tekrar harcama yapılmadı. Başlangıçta kalan 531.865 kWh pending/batch sayaç yükü havuzu tekrar doldurdu ve mutabakat maliyetini artırdı.
Kanıt çıktısındaki ilk cwd yolu hatasından sonra ledger/receiptler salt okunur geri toplandı; durum PASS'e çevrilmedi. Araçta yol düzeltildi, önce kanıt/baseline yazımı ve tekrar koşma koruması eklendi.
Temizlik: demo durdu; açılan API/scheduler/context süreçleri kapandı; 4104 boş. Push yok; tek düzeltme commit'i.
Repo validate: mevcut 18 yetim/ulaşılamayan Markdown nedeniyle FAIL; kırık bağlantı 0, coreDrift yok.
Düzeltme 2 (istenen gpt-6.1-sol/medium): PENDING_MAX_WINDOWS=2; eski pending/batch expired, StartDemo önce temizler; fiyat marketId=3 mevcut collect filtresinden. 49/49 test ve API build PASS (kayıtlı); canlı zincir işlemi ve push yok.
[Görev](../../tasks/GPD10.md) · [API ayrıntısı](../../apps/api/README.md)
