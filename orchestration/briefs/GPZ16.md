<!-- roku-record type=brief id=GPZ16 -->
# Lane brief

Görev: GPZ16 — Film cila turu: GPZ15 hakem ZAYIF ve inceleyici P3 notlarını kapat. Süre (88 sn), sahne yapısı ve seslendirme metinleri DEĞİŞMEZ (proje sahibi onayına sunuldu).
Rol: designer. Lane: lane-gpz16 / base main (GPZ15 birleşmiş). Model claude-sonnet-5-5 / high. Önizleme 4614 (yalnız kendi PID'in; 4611/4620'ye dokunma).
Kanıt kareleri: /private/tmp/claude-501/s/167331107059/scratchpad/hakem-gpz15/f00.jpg … f61.jpg (kare no × 1,5 sn).
Yapılacaklar (marketing/film/maskot-sahneleri.html, kurgu.html):
1. ~45 sn (f30): "Fiyatı kimse belirlemez…" alt yazısı telefonun "Zincire yazıldı" bildiriminin üstüne biniyor → alt yazıyı ya da bildirimi kaydır; çakışma olmasın.
2. Bölüm 7 (f49–f53): alt yazı kart etiketlerini (SİTE/OSB) örtüyor; Ken Burns yakınlaşması "PAZAR"ı "AZAR"a, sağda "Ara" ve "2 paz"ı kırpıyor → yakınlaşmayı azalt/merkezle, kırpma olmasın; sohbet kutusunun boş alt yarısını doldur (karşılama + çipler + kullanıcı sorusu + yazılan cevap kutuyu doldursun) ya da kutuyu kısalt. Bölüm 7 örnek cevabı Bölüm 6'yı yinelemesin: "Neden Monad?" yerine farklı bir örnek soru ("Sertifika nedir?" ya da "Fiyat nasıl oluşur?") ve kısa cevap; "ideal" gibi iddialı kelime yok.
3. Durağan anlar: Bölüm 3 ikinci yarısı (~20–29 sn), Bölüm 6 sonu (~66–71 sn), kapanış son ~4 sn — küçük hareketler ekle (pay çubukları dolarken sayaçlar, Monad kartlarında sıralı vurgu/sayaç artışı, kapanışta maskot-logo hafif nefes ve ışık topları), abartma.
4. Reduced-motion: sohbet panelinin scale geçişi ve imleç kaydırması (satır ~342, 350, 412) AZALT bayrağı ve @media bloğuyla kapansın.
5. kurgu.html: Monad "hedef" dili film metniyle uyumlu olsun (filmde "hedef" demiyorsa kurguda da öyle; kaynak dipnotu kalsın).
Yasak: apps/, packages/, design/ ve diğerleri. İzinli: marketing/film/, orchestration/runs/GPZ16.md + runs/README.md, orchestration/testler/.
Test: test_kaydi.py ile SATIR İÇİ python (repoda/scratchpad'de betik dosyası KULLANMA): HTML ayrışma, yollar (`${` hariç), künye, sahne süre toplamı = 88. 1× oynatmada 45, 79, 80, 82 sn ve 24, 68, 86 sn karelerini al ve bak (scratchpad/gpz16/).
İzleme: worker `gpz16-film`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpz16-film --task GPZ16 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ16: film cila" + Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>; rapor orchestration/runs/GPZ16.md ≤ 15 satır. ~20 dk.

[İlgili görev](../../tasks/GPZ16.md)
