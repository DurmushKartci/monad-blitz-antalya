<!-- roku-record type=run id=GPZ14 -->
# Worker raporu — GPZ14 maskotlu sohbet balonu

Görev / lane / brief: GPZ14 / lane-gpz14 / orchestration/briefs/GPZ14.md (GPZ-Q23 kararı: canlı Claude, sunucuyu Durmuş yazar).
İstenen model ve effort / gerçekte bildirilen / kaynak: claude-sonnet-5-5 high / claude-sonnet-5-5 / oturum bilgisi.
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Ne değişti: components/sohbet/ (MaskotSohbet.tsx, sohbet.module.css, cevap.ts); app/layout.tsx maskotu her sayfaya ekler; styles/yogunluk.css: örnek hesap hapı sola, toast'lar maskotun üstüne; README notu.
Davranış: gözler pointermove+rAF ile ≤3 birim kayar (dokunmatik ve reduced-motion'da sabit); hover/odak/açıkken nese yüzü + zıplama; nefes, göz kırpma, ışın dönüşü yalnız hareket serbestken; tıkla-aç paneli (≤560 px alt sayfa; ≤860 px sekme çubuğunun üstünde), Esc kapatır ve odağı maskota verir, role=log aria-live.
Durmuş'a önerilen uç: NEXT_PUBLIC_CHAT_URL; POST gövde {soru, gecmis:[{rol:'kullanici'|'asistan', metin}]} → {metin}; 15 sn zaman aşımı, hata kutuda "Tekrar dene". URL boşken 5 örnek cevap (yalnız önizleme), serbest soruda "yakında canlı" metni.
Test kayıtları: 20261205-144430-2bb9 (build), 20261205-144332-950d (cevap.ts eşleşme; betik scratchpad'de, repoda değil).
Doğrulanmayanlar: canlı uç (yok); dokunmatik göz sabitliği gerçek cihazda; ekran okuyucu; Safari/Firefox; `body:has()` eski tarayıcılarda sekme üstü konum çalışmaz.

[Kalite kapıları](../protocols/quality-gates.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ14.md)
