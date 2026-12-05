<!-- roku-record type=run id=GPZ10 -->
# Worker raporu — 12 satır

Görev / lane / brief: GPZ10 / lane-gpz10 / orchestration/briefs/GPZ10.md (gpz10-hero)
İstenen model ve effort / gerçekte bildirilen model / bilgi kaynağı / UNKNOWN: claude-sonnet-5-5 high / claude-sonnet-5-5 / çağrı mesajı
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Ne değişti ve neden: app/page.tsx: metin bloğu + HeroKartlari artık `.hero__sol` içinde (kartlar metnin altında), sahne sağda. styles/yogunluk.css (GPZ10 bloğu): ≥1024 iki sütun; <1024 sıra metin, bina, kartlar (≤599 kartlar alt alta); `--gunes-pastel: #FFE7A3` ile Pazar canlı arz alanı ve lejant noktası (fiyat çizgisi --gok-koyu kaldı).
Mobil menü: Header.tsx menü açıkken kaydırma kilidi, Escape ve karartma katmanı (`.header__scrim`); panel opak, tam genişlik, header altında; ilk harf kırpılması nav overflow/padding düzeltmesiyle giderildi (390 px karede doğrulandı).
DESIGN.md'ye eklenecek ton: pastel güneş #FFE7A3, yalnız grafik/dolgu, metin rengi değil (design/ yasak, yönetici ekler).
Test kayıtları: orchestration/testler/20261205-140800-d90a.json (build GEÇTİ). Görüntüler: scratchpad/gpz10/ (1440x900, 1024x768, 440x956, 390x844, 390x844-menu, 700x900, pazar-canli). Yatay taşma yok (scrollWidth = clientWidth hepsinde).
Doğrulanmayan katmanlar / açık problemler / devam adımı: gerçek telefonda dokunma, Safari/Firefox ve backend (API_URL dolu) modu doğrulanmadı; yalnız mock + headless Chrome. Mobilde iki kart ilk ekranın altında kalır (brief sırası).

[Kalite kapıları](../protocols/quality-gates.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ10.md)
