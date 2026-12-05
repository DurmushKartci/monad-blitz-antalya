<!-- roku-record type=brief id=GPZ10 -->
# Lane brief

Görev: GPZ10 — Landing hero'yu iki sütuna çevir (solda metin bloğu ve altında iki veri kartı, sağda büyük bina sahnesi), "Pazar canlı" kartında arz pastel sarı, mobilde hero ve açılır menüdeki gizlenen/üst üste binen kısımları düzelt.
İş türü / rol: arayüz / ui-implementer. Boyut: küçük.
Lane: lane-gpz10 / lane/gpz10 / base main (GPZ9 + GPD6 sonrası). Port 4628 (4620 önizleme, dokunma). Model claude-sonnet-5-5 / high.

Proje sahibinin sözü aynen (5 Aralık 2026, Zeynep):
"[hero ekranı] bina büyüyüp sağa gelsin. sağda sadece bina olsun. [rozet, başlık, alt cümle, iki CTA ve üç küçük not] bu kısım sola gelsin, sağ ve soldaki iki component bu kısımın altında olsun. pazar canlı componentinde havuzdaki arz parametresi pastel sarı olsun. [mobil ekran] mobilde bu kısımda gözükmeyen ve üst üste gelen kısımları düzelt."
Ekran görüntüleri: /private/tmp/claude-501/s/167331107059/scratchpad/gpz10-hero.png, gpz10-metin.png, gpz10-mobil.png.

Kapsam:
1. Hero (masaüstü ≥1024): iki sütunlu ızgara. SOL (~%50): "ORTAK ÇATI GÜNEŞ SANTRALİ" rozeti, başlık "Çatının güneşi, herkesin payı.", alt cümle, iki CTA (Payımı gör, Pazarı gör), üç küçük not — hepsi SOLA hizalı; hemen altında iki veri kartı YAN YANA ("Bugün üretilen" mini çubuk grafikli beyaz kart + "Anlık fiyat" lacivert kart), sol sütun genişliğinde. SAĞ (~%50): yalnız bina sahnesi (hero-binalar.png) BÜYÜTÜLMÜŞ (sütunu dolduracak, dikeyde ortalı); sahnenin SVG güneş maskotu ve ışık topları binayla birlikte kalabilir (hibrit hero kararı, GPZ-Q12) ama sağda başka kart/öğe olmasın. Tam ekran gök degradesi ve min-height ~100svh korunur; header ile çakışmaz.
2. Tablet/mobil (<1024): tek sütun sırası: metin bloğu (ortalı ya da sola — okunurluğu seç) → bina → iki kart alt alta (390 px'te tam genişlik, üst üste binme yok; 600–1023 px'te yan yana olabilir). Hiçbir öğe yatay taşmasın.
3. Mobil açılır menü (gpz10-mobil.png): menü öğelerinin ilk harfleri kırpılıyor ("Ana sayfa" → ".na sayfa", "SSS" → "`SS") — iç boşluk/overflow düzelt; menü paneli hero metninin üstüne binip altını kesiyor — panel tam genişlikte, header'ın altında, arkası opak ya da sayfa içeriğini iterek açılsın; kapatma düğmesi ve Hesabım hizalı. Menü açıkken arka plan kaydırma kilitli olabilir.
4. "Pazar canlı" kartı: grafikteki havuz arzı (alan ve lejant noktası) pastel sarı — DESIGN.md paletinde pastel sarı yoksa --gunes'in açık tonu (ör. #FFE7A3 ya da #FFF1C7; tek yeni ton, yalnız dolgu/grafik alanı için, metin rengi değil) kullan ve raporda DESIGN.md'ye eklenecek ton olarak yaz. Fiyat çizgisi --gok-koyu kalır.
Kapsam dışı / YASAK: apps/web/lib/, auth, .env.example, testler (S-17 sonrası da lib Durmuş'un sözleşme alanı — dokunma), packages/, design/.
İzinli: apps/web/app/page.tsx, apps/web/components/ (Header, vitrin/*), apps/web/styles/, orchestration/runs/GPZ10.md + runs/README.md, orchestration/testler/.
Test: `python3 scripts/core/test_kaydi.py --amac "GPZ10 build geçiyor" -- npm --prefix apps/web run build` (gerekirse önce `npm --prefix apps/web install`). Gerçek tarayıcıda 1440×900, 1024×768, 440×956 ve 390×844 ilk ekran + mobil menü açık kareleri; görüntüler scratchpad/gpz10/ altına; kendin bak.
Kabul: masaüstünde sol metin + altında iki kart, sağda büyük bina; mobilde kırpılma ve binme yok; arz pastel sarı; build geçer.
İzleme: worker `gpz10-hero`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpz10-hero --task GPZ10 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ10: iki sütunlu hero, pastel arz, mobil hero ve menü" + Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>; rapor orchestration/runs/GPZ10.md ≤ 15 satır. ~20 dk.

[İlgili görev](../../tasks/GPZ10.md)
