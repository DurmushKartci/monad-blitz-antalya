# GPD10 düzeltme turu
Workspace: .worktrees/lane-gpd10 (son commit dc1dfeb). Model codex gpt-6.1-sol, high. İzinli yollar ana brief'le aynı (apps/api, packages/shared/src ve mocks ekleme). Bütçe: bu turda ≤ 0,5 MON.
Önemli bağlam: Yönetici 14:38'de pazar 3 ve 5 havuz birikimini kasadan satın aldı (410 kWh + 113 kWh); iki havuzda 2 kWh kaldı, fiyat tavanda (0,003). Artık iki yönlü fiyat hareketi mümkün.
Düzelt:
1. P2 döngü: kayıt ucu (POST /auth/register) onboarding modülünün presentation katmanına taşınsın; identity onboarding'i import etmesin (S-14). Mimari testine "modüller arası döngü yok" kontrolü ekle.
2. P2 cevap boyutu: GET /users/:id simüle geçmişin tamamını dönmesin: son 96 dilim (bugün) okumaları + son 30 günün günlük özetleri (gün başına üretim, tüketim, alım kWh, ortalama fiyat, sertifika sayısı) + son 50 işlem + sertifikalar (son 30). Gerekirse ayrı uç: GET /users/:id/history?range=30d (günlük özet). packages/shared'e opsiyonel tipler.
3. P2 tip uyumu: `tx`/`blockNumber` nullable değişikliğini geriye uyumlu yap: eski alan tipi korunsun, simüle kayıtlarda `tx` yerine `simulated: true` ve `tx` alanı hiç olmasın (opsiyonel `tx?: TxRef`); web ve MCP derlemesi kırılmasın (`npm --prefix apps/web run typecheck` ve `npm --prefix apps/mcp run build` geçmeli; bu klasörlere yazma).
4. P1 canlı kabul: demo modunu admin ucuyla aç, SETTLE_SECONDS=60 ile en az 4 mutabakat (≈4 dk = 2,5 demo günü) çalıştır, sonra kapat. Kanıt: pazar 3'te PriceChanged ile fiyatın en az bir kez düştüğü ve en az bir kez yükseldiği, en az bir otomatik alım. Olmazsa nedenini ölçüp ayarla (satış yüzdesi, tüketim katsayısı) ve tekrar dene (bütçe içinde).
Test: `python3 scripts/core/test_kaydi.py --amac "GPD10 düzeltme" -- npm --prefix apps/api test -- --runInBand`; build. Temizlik: süreçleri kapat, demo modunu kapalı bırak, 4104 boş.
Teslim: commit "GPD10: inceleme düzeltmeleri ve canlı fiyat kabulü" + Co-Authored-By; orchestration/runs/GPD10.md'ye düzeltme bölümü. Push yok. 25 dk.
İzleme: worker `gpd10-demo`; teslimde calisan --step 3 --olay "düzeltme teslim edildi".
