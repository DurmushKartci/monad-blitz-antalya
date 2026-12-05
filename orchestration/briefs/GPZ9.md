<!-- roku-record type=brief id=GPZ9 -->
# Lane brief

Görev: GPZ9 — Landing: tam ekran hero, kenarlara uzanan ve kaydırmada gizlenen header, açık temalı "Pazar canlı" kartı, kaydırmayla gelen bileşen animasyonları.
İş türü / rol: arayüz / arayüz yazarı (ui-implementer). Boyut: küçük-normal.
Lane / Task / contributor / yönetici: lane-gpz9 / GPZ9 / zeynep / manager. Base: 6dae84a (main, GPZ8 sonrası).
Model / effort / rapor: claude-sonnet-5-5 / high / manager. Port: 4626 (4620 önizleme, dokunma). İş bitince kapat.

Proje sahibinin sözü aynen (5 Aralık 2026, Zeynep):
"burası ayrı bi box şeklinde değil tamamen ekranı kaplasın, headerı da ona göre kenarlara uzatabilirsin. gradient aynı kalsın. Header aşağı inerken gitsin. yukarı gelirken geri gelsin."
"Burada sağda canlı pazarda light tema kullanalım."
"Sayfayı aşağı kaydırdıkça componentler animasyon şeklinde gelsin."
Ekran görüntüleri: /private/tmp/claude-501/s/167331107059/scratchpad/gpz9-hero.png (landing hero şu an yuvarlak köşeli kutu içinde, iki yanda boşluk), gpz9-pazar-canli.png ("Payını hesapla" yanında lacivert "Pazar canlı" kartı).

Kapsam:
1. Hero tam ekran (full-bleed): yuvarlak köşeli kutu kalkar; gök degradesi (aynı renkler: --gok → --gok-2 → --gok-3) sayfanın tam genişliğini kaplar, üstten kenara dayanır; hero yüksekliği ilk ekranı doldurur (min ~100svh, içerik ortalı, istatistik şeridi hero'nun altında ya da alt kenarında). İçerik genişliği (başlık, kartlar) mevcut ızgarada kalır.
2. Header: cam hap çubuk kenarlara uzar (tam genişlik, iç boşluk ~24–32 px; hap görünümü yerine tam genişlik cam şerit ya da kenarlardan küçük boşluklu geniş hap — galerideki cam efekt ve öğeler aynı). `position: fixed/sticky`; aşağı kaydırınca yukarı kayarak gizlenir, yukarı kaydırınca geri gelir (eşik ~8 px, transform translateY + 200–250 ms geçiş; en üstteyken her zaman görünür; mobil menü açıkken gizlenmez; reduced-motion'da geçiş yok ama gizle/göster çalışır). Hero arka planı header'ın altından görünür (header saydam cam).
3. "Pazar canlı" kartı açık tema: lacivert zemin yerine beyaz kart (galerideki açık grafik kartı dili): başlık --gece, büyük fiyat --gece (ya da --gok-koyu), alt bilgi --soluk, grafik çizgisi --gok-koyu/--gece, arz alanı --gok-2/--gok-3, ızgara --gok-2, "Canlı" göstergesi, "Pazarı gör →" bağlantısı --gok-koyu. AA kontrast.
4. Kaydırma animasyonları: landing'deki bölümler ve kartlar görünür alana girince yumuşakça gelir (opacity 0→1 + translateY 16–24 px → 0, 400–600 ms, cubic-bezier(.4,0,.2,1), kart gruplarında 60–90 ms kademeli). IntersectionObserver ile küçük bir istemci bileşeni/hook (components altında, ör. components/Reveal.tsx); bir kez oynar. JS kapalıyken ve reduced-motion'da içerik doğrudan görünür (başlangıç gizliliği yalnız JS hazır olduğunda uygulanır; SSR'da gizli başlama yok). İsteğe bağlı: uygulama (dashboard) sayfalarında KULLANMA; yalnız landing (ve istersen /pazarlar kartları).

Kapsam dışı ve YASAK (S-17, GPD6 süresince Durmuş'un): apps/web/lib/ (api.ts, events.ts, session.ts, format.ts dahil), middleware/auth, apps/web/.env.example, web testleri; packages/, design/. Gerekirse veri formatlamayı bileşen içinde yap.
İzinli yollar: apps/web/app/page.tsx, apps/web/components/ (Header, vitrin/*, yeni Reveal), apps/web/styles/, orchestration/runs/GPZ9.md + runs/README.md indeks satırı, orchestration/testler/.
Testler (blitz): `python3 scripts/core/test_kaydi.py --amac "GPZ9 build geçiyor" -- npm --prefix apps/web run build` lane ağacından (gerekirse önce `npm --prefix apps/web install`). Gerçek tarayıcıda 1440×900 ve 390×844: landing ilk ekran (hero tam genişlik), aşağı kaydırınca header gizli, yukarı kaydırınca görünür (iki kare), "Pazar canlı" kartı, bir bölümün animasyon ortası karesi. Görüntüler /private/tmp/claude-501/s/167331107059/scratchpad/gpz9/ altına.
Kabul: hero kenardan kenara; header kenarlara uzanır ve kaydırmaya göre gizlenip gelir; Pazar canlı açık tema; landing bileşenleri kaydırmada animasyonla gelir; reduced-motion; build geçer; lib'e dokunulmamış.
İzleme: worker adı `gpz9-landing`. Teslimde: `python3 scripts/izleme/izleme.py calisan --worker gpz9-landing --task GPZ9 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ9: tam ekran hero, kaydırmada gizlenen header, açık Pazar canlı, kaydırma animasyonları" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ9.md ≤ 20 satır. ~25 dk.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ9.md)
