<!-- roku-record type=brief id=GPZ13 -->
# Lane brief

Görev: GPZ13 — Landing hero giriş animasyonu: öğeler sırasız ve aniden değil, eşgüdümlü ve kademeli animasyonla gelsin.
İş türü / rol: arayüz / ui-implementer. Lane: lane-gpz13 / base main (GPZ10 sonrası). Port 4630 (4620 önizleme, dokunma). Model claude-sonnet-5-5 / high.
Proje sahibinin sözü aynen (5 Aralık 2026, Zeynep): "Landing page e giriş animasyonunu kontrol et, biri önce biri sonra geliyor. animasyonlu gelsinler"
Yöneticinin teşhisi (doğrula): app/page.tsx hero metni ve bina SSR'da hemen çiziliyor; components/vitrin/LandingCanli.tsx içindeki HeroKartlari veri gelene kadar `return null` (satır ~40/64) → "Bugün üretilen" ve "Anlık fiyat" kartları sonradan aniden beliriyor ve düzen kayıyor; hero-binalar.png yüklenince ayrıca beliriyor; güneş/ışık animasyonu bağımsız başlıyor.
Kapsam:
1. Hero için tek bir giriş koreografisi (sayfa ilk yüklendiğinde bir kez): rozet → başlık → alt cümle → CTA'lar → notlar → iki kart (soldan sağa) → bina sahnesi (hafif yukarı kayıp/ölçeklenerek) → güneş ve ışık topları. Her öğe opacity 0→1 + translateY 12–20 px → 0, 450–600 ms, cubic-bezier(.4,0,.2,1), 70–100 ms kademe; toplam ~1,2 sn.
2. Kartlar yer tutsun: veri gelene kadar aynı boyutta iskelet/kart çerçevesi çizilsin (null dönme yok) → düzen kaymaz; veri gelince içerik kart içinde yumuşakça belirsin. Veri çok hızlı gelirse koreografi sırası bozulmasın (kart giriş anı koreografideki sırasıyla; içerik hazır değilse iskeletle girer).
3. Bina görseli: yüklenene kadar yer tutsun (width/height zaten var); koreografideki anında görünür olsun — görsel henüz yüklenmediyse onload'da aynı geçişle gelsin, öncesinde boş alan kayması olmasın.
4. SSR/JS güvenliği: animasyon başlangıç gizliliği yalnız JS hazır olduğunda (ör. html/hero'ya `js-ready` sınıfı) uygulanır; JS kapalıyken ve `prefers-reduced-motion`'da her şey doğrudan görünür. Header gizle/göster ve GPZ9 Reveal mantığı bozulmasın; hero öğelerine Reveal'ı ikinci kez uygulama.
Yasak: apps/web/lib/, auth, .env.example, testler, packages/, design/. İzinli: apps/web/app/page.tsx, apps/web/components/ (vitrin/*, yeni küçük bileşen), apps/web/styles/, orchestration/runs/GPZ13.md + runs/README.md, orchestration/testler/.
Test: `python3 scripts/core/test_kaydi.py --amac "GPZ13 build geçiyor" -- npm --prefix apps/web run build` (gerekirse önce `npm --prefix apps/web install`). Gerçek tarayıcıda 1440×900 ve 390×844: sayfa yüklemesinden 0, 200, 500, 900, 1400 ms sonra kare al (koreografi sırası görünsün), ayrıca CPU yavaşlatma/ağ gecikmesiyle (ya da mock gecikmesini simüle ederek) kartların düzen kaydırmadığını doğrula; reduced-motion açıkken tek kare. Görüntüler scratchpad/gpz13/ altına; kendin bak.
Kabul: hero öğeleri tanımlı sırayla, kademeli animasyonla gelir; kartlar sonradan "pat" diye belirmez, düzen kayması yok; reduced-motion/JS kapalıda içerik doğrudan görünür; build geçer.
İzleme: worker `gpz13-giris`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpz13-giris --task GPZ13 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ13: landing hero giriş koreografisi" + Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>; rapor orchestration/runs/GPZ13.md ≤ 15 satır. ~20 dk.

[İlgili görev](../../tasks/GPZ13.md)
