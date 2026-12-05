<!-- roku-record type=run id=GPZ5 -->
# Worker raporu — aşama 1

Görev / lane / brief: GPZ5 / lane-gpz5 / orchestration/briefs/GPZ5.md (yalnız aşama 1).
İstenen model ve effort / gerçekte bildirilen model / bilgi kaynağı / UNKNOWN: claude-sonnet-5-5, high / claude-sonnet-5-5 / oturum bilgisi / effort doğrulanamaz.
Sonuç: READY_FOR_REVIEW (aşama 1); yönetici kabulü ayrı.
Ne değişti ve neden: apps/web Next.js 15 iskeleti (alias @gunes-payi/shared, externalDir), lib/{api,session,events,format}.ts, 20+ ortak bileşen (components/index.ts), GPZ2 CSS kopyası (styles/), public/ asset kopyaları, 11 rota yer tutucusu, apps/README.md satırı. Aşama 2 (landing, giriş, kayıt, pazarlar, pazar) bekliyor.
Test kayıtları: orchestration/testler/ altında `npm --prefix apps/web run build` kaydı (geçti). Elle: next start 4620'de /, /pazar/gunesli, /giris, /sertifika/x 200; sunucu kapatıldı.
Doğrulanmayan katmanlar / açık problemler / devam adımı: tarayıcıda görsel kontrol yapılmadı (aşama 2); gerçek backend yolu (fetch, SSE stream) çalıştırılmadı; User'da MON bakiyesi alanı sözleşmede yok (Header `monBalance` gelirse gösterir).

# Aşama 2

Sonuç: READY_FOR_REVIEW (aşama 2); yönetici kabulü ayrı.
Ne değişti: /pazar/[id], /giris, /kayit, / (hibrit hero), /pazarlar (+ "Bende ara", header araması; components/vitrin, lib/search.ts, styles/vitrin.css). Ortak dosya: Header (arama formu + vitrin.css importu), PriceChart (eksen biçimi, okuma satırı; props aynı). Props kaldırılmadı.
GPZ4 notları: 401'de yalnız genel banner; kayıt "Hesabıma git" adımlar bitene dek pasif; boş Banner yer tutmaz; tablo başlığı nowrap.
Test: orchestration/testler/20261205-125903-2394.json (build geçti). Gerçek Chrome (CDP, 1440 ve 390 px viewport emülasyonu, iframe değil): beş sayfa, giriş 401, kayıt 409 ve adımlar, Hemen al + toast elle denendi; 390'da yatay kaydırma yok. Görüntüler: scratchpad/gpz5/.
Doğrulanmayan: gerçek backend yolu (fetch/SSE stream) çalıştırılmadı; mock verideki currentPrice (1,00) ile fiyat geçmişinin son noktası (0,40) uyuşmuyor.

[Kalite kapıları](../protocols/quality-gates.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ5.md)
