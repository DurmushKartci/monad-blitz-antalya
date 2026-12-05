<!-- roku-record type=brief id=GPD14 -->
# Lane brief

Görev: GPD14 — Durmuş'un tarayıcıda gördüğü arayüz sorunlarını düzeltmek (S-17 güncellemesi: sayfa yapısı ve metinler değişebilir, tasarım dili değişmez).
Rol: arayüz yazarı (ui-implementer). Model: codex gpt-6.1-sol, medium. Workspace: .worktrees/lane-gpd14 (lane/gpd14, main'den: GPD8 SSR + GPD12 grafik dahil).
İzinli yollar: apps/web/app, apps/web/lib, apps/web/middleware.ts (yeni), apps/web/components (YALNIZ metin/etiket ve küçük prop; renk, tipografi, boşluk, düzen değişmez), apps/web/tests, test kayıtları. Yasak: apps/api, packages, design, contracts, kayıt dosyaları.

Düzeltmeler:
1. Adlandırma: ekranda "Bağlantı noktası/Bağlantılarım/Bağlantı ekle" → "Tüketim noktası / Tüketim noktalarım / Tüketim noktası ekle". Ekleme sayfasının açıklaması: "Elektrik kullandığın yer: ev, dükkân, tesis — yani sayacın." Kodda ve URL'de `connection`/`baglanti` kalabilir (yalnız görünen metin).
2. Fark açıklaması: Panellerim ve Tüketim noktalarım sayfalarının üstüne tek cümle: "Panelin üretir ve satar; tüketim noktan kullanır ve alır." Hesabım genel bakışında küçük metinsel akış: Panel → Havuz → Tüketim noktası (mevcut bileşenlerle, yeni görsel stil yok).
3. Havuz payı: "0 / 135.024.884.325.396.820.000.000" gibi ham pay sayıları hiçbir yerde görünmesin. Göster: "Havuz payın: %12,4 · ≈ 7,8 kWh" (pay / toplam pay × 100; kWh = pay oranı × havuz arzı), payın yoksa "Bu pazarda havuz payın yok". Çekilebilir gelir MON olarak.
4. middleware.ts: `export { middleware, config } from './lib/route-guard';` (lib/route-guard config dışa vermiyorsa ekle) — korumalı sayfalar /hesabim, /panel, /baglanti oturumsuz /giris?next=.
5. Grafik lejantı: öngörü çizgisinin lejant rengi çizgiyle aynı olsun (card--data içinde --gunes); öngörü yokken değer satırındaki fazladan boşluk.
6. Gördüğün başka "mockup kalıntısı" metin, sabit örnek sayı ya da "Temsili" etiketi gerçek modda görünüyorsa kaldır (mock modunda kalabilir); "Ayarlar YAKINDA" kalabilir.
Test (blitz): typecheck ve build; havuz payı biçimleme fonksiyonu için kısa test; `python3 scripts/core/test_kaydi.py --amac "GPD14 arayüz düzeltmeleri" -- npm --prefix apps/web run typecheck`. Sunucu başlatırsan kapat.
Teslim: commit "GPD14: ..." + Co-Authored-By; rapor orchestration/runs/GPD14.md (≤ 10 satır). Push yok. Süre hedefi 15 dk.
İzleme: worker `gpd14-arayuz`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd14-arayuz --task GPD14 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`.
