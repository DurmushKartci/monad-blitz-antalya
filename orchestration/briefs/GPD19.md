<!-- roku-record type=brief id=GPD19 -->
# Lane brief
Görev: GPD19 (küçük) — Landing'deki "Pazar canlı" grafiği (apps/web/components/vitrin/LandingCanli.tsx ve kullandığı grafik) çok köşeli: fiyat çizgisi tabana çakılıp dik sıçrıyor, arz alanı basamaklı. Proje sahibi: "çok kötü … sahte bir veri de olabilir, daha smooth olsun".
Model codex gpt-6.1-sol, medium. Workspace .worktrees/lane-gpd19. İzinli: apps/web/components/vitrin, apps/web/components/PriceChart.tsx (yalnız landing için opsiyonel prop; pazar sayfası görünümü değişmez), test kayıtları. Renk/tipografi/düzen aynı (Zeynep'in tasarım dili).
Yap: (a) çizgi ve alan monotone cubic eğri; (b) gerçek veri hareketli ortalamayla yumuşatılıp ~24–48 noktaya örneklenir; (c) gerçek veri azsa (< 12 nokta) ya da fiyat neredeyse sabitse tipik güneş günü eğrisi: öğlen arz tepe → fiyat dip, sabah/akşam fiyat yüksek, gece arz düşük; bu durumda başlık altında küçük "Temsili gün eğrisi" etiketi (gerçek veride etiket yok). Büyük fiyat rakamı ve arz satırı gerçek veriden kalır. Dikey kesik çizgi ve uç noktası korunur. Animasyon varsa prefers-reduced-motion.
Test (kısa): typecheck + build; yumuşatma/örnekleme fonksiyonu için kısa birim testi; web tip denetimini test_kaydi.py ile koş (amaç: "Landing grafiği yumuşatma").
Teslim: commit "GPD19: landing grafiği yumuşak" + Co-Authored-By. Push yok. 10 dk. İzleme worker gpd19-grafik.
