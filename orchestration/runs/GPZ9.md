<!-- roku-record type=run id=GPZ9 -->
# Worker raporu — GPZ9 landing

Görev / lane / brief: GPZ9 / lane-gpz9 / orchestration/briefs/GPZ9.md
İstenen model ve effort / gerçekte bildirilen model / bilgi kaynağı / UNKNOWN: claude-sonnet-5-5 high / claude-sonnet-5-5 (çağrı bağlamı) / UNKNOWN effort doğrulanamaz
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Ne değişti ve neden:
- Hero tam ekran: app/page.tsx container sarmalayıcı kalktı; yogunluk.css sonu: min-height 100svh, radius 0, içerik ortalı, kartlar 1180 ızgarasında.
- Header.tsx: yalnız landing'de `header--fixed` (kenarlardan 12 px boşluklu geniş cam hap). Scroll dinleyicisi: yön başına birikim >8 px aşağı gizler, <-8 px yukarı gösterir; scrollY<=8, menü açık ya da odak içerideyken hep görünür. translateY + 240 ms; reduced-motion'da geçiş kapanır, gizle/göster çalışır. Diğer sayfaların pub-top header'ı aynı.
- LandingCanli.tsx: Pazar canlı variant="data" yerine beyaz kart; çizgi --gok-koyu, arz alanı --gok-2, bağlantı --gok-koyu.
- components/Reveal.tsx (yeni): IntersectionObserver, bir kez, opacity+translateY 20 px, 500 ms; `delay` prop ile 80 ms kademe. Gizlilik yalnız mount sonrası, ilk ekranın altındaki öğelere sınıf (rv--wait) eklenerek uygulanır; SSR/JS kapalı/reduced-motion'da görünür. Bitince sınıflar silinir.
Test kayıtları: orchestration/testler/20261205-134045-debb.json (build GEÇTİ). Görüntüler: scratchpad/gpz9/{d,m}-*.png (1440x900 ve 390x844 headless Chrome CDP).
Doğrulanmayan katmanlar: reduced-motion gerçek tarayıcıda denenmedi (kod yolu + global kural); animasyon ortası kare sayısal örneklendi (opacity 0.86-1, kademeli), görsel ortası kare yakalanamadı; mobil menü açıkken header tarama yapılmadı; /pazarlar kartlarına Reveal eklenmedi.

[Kalite kapıları](../protocols/quality-gates.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ9.md)
