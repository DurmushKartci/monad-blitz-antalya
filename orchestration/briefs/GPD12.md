<!-- roku-record type=brief id=GPD12 -->
# Lane brief

Görev: GPD12 — Fiyat grafiği düzeltmeleri (apps/web/components/PriceChart.tsx): Durmuş'un gördüğü hatalar.
Rol: yazar (ui-implementer işi). Model: codex gpt-6.1-sol, medium. Workspace: .worktrees/lane-gpd12 (lane/gpd12, main'den).
İzinli yollar: apps/web/components/PriceChart.tsx, apps/web/tests/, test kayıtları. Yasak: diğer her şey (GPD8 apps/web/app ve lib'de çalışıyor; görsel dil Zeynep'in — renk, tipografi, düzen aynı kalır).
Hatalar (ekran: "Pazar canlı" kartı, Güneşli Konut Sitesi):
1. Y ekseni etiketleri hep "0,00": fiyatlar 0,0003–0,003 MON/kWh. Anlamlı basamakla biçimle (ör. 0,0003 / 0,0015 / 0,003); tüm etiketler aynı ondalık sayısıyla, Türkçe ondalık virgülü.
2. Arz alanında ve fiyat çizgisinde ani sivri düşüş/yükselişler: aynı mutabakat içindeki ara durumlar (önce alım arzı düşürür, sonra üretim ekler) ayrı nokta olarak çiziliyor. Bileşende: aynı zaman damgalı ya da aynı blok/pencereye ait ardışık noktaları birleştir (son değeri al); 1 saniyeden yakın noktaları tekilleştir. Veri kaynağını değiştirme (backend tarafı ayrı işte).
3. X ekseni aynı saati tekrar ediyor (14:07, 14:07…): noktalarda `demoTime` varsa ekseni demo saatiyle çiz (06:00, 09:00, 12:00, 15:00, 18:00…); yoksa gerçek saatte eşit aralıklı, tekrar etmeyen etiketler.
4. Zincir fiyatı ve öngörülen fiyat (noktada `projected` alanı ya da ayrı seri) ayrı stil: zincir fiyatı basamak (step) çizgi, öngörülen ince/kesikli çizgi; lejantta iki satır. Veri yoksa mevcut davranış.
Test (blitz): bileşenin saf biçimleme ve tekilleştirme fonksiyonları için kısa test (node test ya da mevcut test düzeni); `npm --prefix apps/web run typecheck`; `python3 scripts/core/test_kaydi.py --amac "PriceChart düzeltmeleri" -- npm --prefix apps/web run typecheck`.
Teslim: commit "GPD12: ..." + Co-Authored-By; rapor orchestration/runs/GPD12.md (≤ 10 satır). Push yok. Süre hedefi 15 dk.
İzleme: worker `gpd12-grafik`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd12-grafik --task GPD12 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`.
