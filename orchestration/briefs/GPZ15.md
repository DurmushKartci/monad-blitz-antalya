<!-- roku-record type=brief id=GPZ15 -->
# Lane brief

Görev: GPZ15 — Tanıtım filmini tekrarsız yeni yapıya çevir ve sohbet balonu (asistan) bölümü ekle; toplam en çok 88–89 sn.
İş türü / rol: arayüz (hareket) / designer. Lane: lane-gpz15 / base main. Model claude-sonnet-5-5 / high. Önizleme portu 4613 (python3 -m http.server; iş bitince yalnız kendi PID'ini kapat; 4611/4620'ye dokunma).
Proje sahibinin kararı (GPZ-Q24, 5 Aralık 2026, Zeynep): "Önerilen yapıyı uygula" + notu aynen: "ayrıca biz, tanıtım videosuna azönce bahsettiğim chatbot için de bir part ekleyeceğiz. katılımcıları yönlendirebileceğimiz ve kendi sorularını sorabileceği chatbot. ayrıca total süre, chatbot partıyla beraber, 88-89 maks olsun."
Hakem raporu (tekrarlar ve öneriler) — uygulanacak yapı:
- Tekrarlar: Bölüm 3 ve 4 aynı foton→panel→zincir akışı; Bölüm 4 sonu ve Bölüm 5 aynı havuz→Elif; "Zincire yazıldı" iki kez ve "Monad'a yazıldı · Zincire yazıldı" alt yazısı; Bölüm 1 "kimin?" ve 2a "kim ne kadar?" aynı soru; "bir kez sayılır" üç kez (2c, 7a, kapanış); kapanışta slogan aynı karede iki kez; Bölüm 1'de kartlar 4,5 sn kıpırdamıyor; Bölüm 6/7a sabit kareler; aynı "ok gösteren" maskot pozu 3, 4, 7b'de.
Yeni sahne listesi (toplam 88 sn; süreleri ±1 sn ayarlayabilirsin ama toplam ≤ 89):
1. Kanca + "kimin?" (2a sayacı burada) — 6 sn
2. Sorun: yalnız kesik yol + çift sayım — 8 sn
3. Güneş Payı + Nasıl çalışır (tek explainer: güneş → foton → Ayşe paneli → telefonda "Zincire yazıldı" → zincirden üç binaya %40/%35/%25 paylar; sol üst logo) — 15 sn
4. Canlı pazar demo: havuz → Elif (Hemen al, onay) → zincir → Gezgin'de işlem (Ayşe yalnız tek "satışa koydu" vuruşu ~2 sn; "Zincire yazıldı" bildirimi YALNIZ burada) — 18 sn
5. Mehmet: alım kuralı (tavan 2,00, bütçe 10) + tüketim yakılır → sertifika, tek sahne — 11 sn
6. Neden Monad (resmî rakamlar: 10.000 işlem/sn, 400 ms blok, 800 ms kesinlik, EVM uyumlu; sınır dipnotu kalsın) — 14 sn
7. YENİ: Asistan / sohbet balonu — 8 sn: sitenin sağ altında maskot (gözler imleci izliyor), imleç yaklaşınca gülümser, tıklanınca küçük sohbet kutusu açılır; katılımcı yönlendirme: "Sorun mu var? Maskota sor." — örnek soru çipi "Neden Monad?" ve kısa cevap yazılıyor animasyonu. Görsel: GPZ14'ün arayüz dili (salt okunur referans: /Users/zeynepsalan/Desktop/monad-blitz/.worktrees/lane-gpz14/apps/web/components/sohbet/ — varsa; yoksa design/DESIGN.md ve mimikler/nese.svg ile vektörel temsil). Gerçek ekran değil, vektörel temsil (köşede "örnek" etiketi). Seslendirme önerisi (~16 kelime): "Aklına takılan bir şey mi var? Maskotumuza sor; Güneş Payı hakkındaki her soruyu yanıtlıyor."
8. Kapanış: slogan TEK (büyük başlık kalır, alt yazı çubuğu kapalı), maskot ortalı logoya dönüşür, QR yeri, künye — 8 sn
Diğer kurallar:
- "Bir kez sayılır" fikri yalnız Bölüm 2 (sorun) ve Bölüm 5 (sertifika, yalnız alt yazıda; kart üstündeki aynı cümle kalkar) — kapanışta yok.
- Maskot pozlarını çeşitlendir (aynı "ok" pozu art arda kullanılmasın); bölüm 7'de nese + göz takibi.
- Künye (sol alt "Durmuş KARTCI & Zeynep SALAN") ve "örnek veri" etiketleri korunur; sahne geçişleri yumuşak.
- Seslendirme: kurgu.html'deki metinleri yeni yapıya göre birleştir ve kısalt (toplam ~170 kelime, ≤ 2,3 kelime/sn her sahnede); her sahnenin metnini, süresini ve kelime sayısını kurgu.html tablosunda güncelle. Değişen metinleri raporda tablo olarak ver (proje sahibi onaylayacak).
İzinli: marketing/film/ (maskot-sahneleri.html, kurgu.html, kareler/), design/assets/maskot/ (yeni dosya gerekirse), design/assets/assets.json (yeni kayıt), orchestration/runs/GPZ15.md + runs/README.md, orchestration/testler/. Yasak: apps/, packages/, DESIGN.md ve diğerleri.
Test: test_kaydi.py ile satır içi python: HTML ayrışma, göreli yollar (`${` hariç), toplam süre ≤ 89 (sahne tablosundan hesapla), künye metni var. Gerçek tarayıcıda 1× baştan sona oynat; her sahnenin ortasından ve her geçişten kare al; kendin bak (scratchpad/gpz15/).
İzleme: worker `gpz15-film`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpz15-film --task GPZ15 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ15: film tekrarsız yeni yapı ve asistan bölümü" + Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>; rapor orchestration/runs/GPZ15.md ≤ 25 satır. ~40 dk.

[İlgili görev](../../tasks/GPZ15.md)
