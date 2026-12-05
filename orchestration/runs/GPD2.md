<!-- roku-record type=run id=GPD2 -->
# GPD2 — Veri sözleşmesi teslimi

Görev / lane / brief: GPD2 / lane-gpd2 / orchestration/briefs/GPD2.md.
İstenen model/effort: gpt-6.1-sol / medium (brief); gerçekte bildirilen: Codex, GPT-6 tabanlı (oturum talimatı); kesin sürüm/effort UNKNOWN.
Sonuç: READY_FOR_REVIEW; yönetici kabulü ve bağımsız inceleme bekleniyor.
packages/shared/src/types.ts:1 — Varlıklar, Wh, kesin wei ve MON gösterimi; özel anahtar/şifre cevaplarda yok.
packages/shared/src/api.ts:1 — Her ucun istek/cevap tipleri ve API_ROUTES; JWT ve işlem cevapları.
packages/shared/src/events.ts:1 — SSE olay birliği; packages/shared/src/price.ts:1 — ortak fiyat ve gösterim fonksiyonları.
packages/shared/mocks/README.md:1 — Her ucun örneği; dört kullanıcı, iki pazar, 15 dakikalık fiyatlar ve SSE.
packages/shared/README.md:1 — Zeynep için import, mock ve API geçiş rehberi; packages/README.md:1 — indeks.
Test: python3 scripts/core/test_kaydi.py --amac "Veri sözleşmesi: fiyat formülü ve örnek JSON geçerli" -- node packages/shared/test/check.mjs.
Test kaydı: orchestration/testler/20261205-121824-8647.json. git diff --check temiz.
Doğrulanmadı: statik tsc (kurulu değil; bağımlılık/ağ kullanılmadı), gerçek backend/zincir, arayüz entegrasyonu.
Açık sınır: priceAt gösterim sayısı döndürür; zincir işlem toplamı kesin wei tamsayı aritmetiğiyle hesaplanmalıdır.
Canlı RokuOS ilerleme aktarımı ve Zeynep'e tünel bildirimi yöneticiye bırakıldı; worker push/dış mesaj yapmadı.
İzleme: gpd2-sozlesme, adım 3, bekliyor, teslim edildi; devam: yönetici incelemesi ve kapısı.

[İlgili görev](../../tasks/GPD2.md) · [Kalite kapıları](../protocols/quality-gates.md)
