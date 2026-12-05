<!-- roku-record type=brief id=GPZ11 -->
# Lane brief

Görev: GPZ11 — Film: Bölüm 2'yi Bölüm 4 gibi 2D vektörel explainer sahnesine çevir; Bölüm 4'ün sonunda foton havuzdan bir kişiye değil Elif'in binasına gitsin.
İş türü / rol: arayüz (hareket) / designer. Boyut: küçük. Lane: lane-gpz11 / base main (GPZ7 birleşmiş). Model claude-sonnet-5-5 / high.
Proje sahibinin sözü aynen (GPZ-Q19 notu, 5 Aralık 2026, Zeynep): "Bölüm 2 bölüm 4 gibi olsun. 2d vektörel explainer animasyon video olsun. Bölüm 4ün sonundaki fotonun şahsa gitmesi, ayşenin binasından foton aldığımız gibi havuzdan da elifin binasına gitsin."
Kapsam (marketing/film/maskot-sahneleri.html, kurgu.html; gerekiyorsa design/assets/maskot/ altına yeni SVG parçası):
1. Bölüm 2 (Sorun, 10 sn): kinetik metin yerine 2D vektörel explainer — Bölüm 4'ün aynı vektör dünyası (gök, düz binalar: Ayşe'nin ve Elif'in binası etiketli, çatı panelleri). Üç vuruşu görselleştir: (a) "Kim ne kadar üretti? Belirsiz." — çatıdaki panellerden çıkan fotonlar tek bir gri kutuya (eski düzen: ortak sayaç) karışır, kimin olduğu belli değil, soru işaretleri; (b) "Fazlası komşuya satılamıyor." — Ayşe'nin binasından Elif'in binasına giden yol kesik/engelli (çarpı); (c) "Aynı kWh iki kez sayılıyor." — tek bir foton/belge iki kopyaya bölünür, iki ayrı "sertifika" kâğıdına gider, kırmızı uyarı. Endişeli maskot sol altta tanık; bakışı vuruşlara göre yönelir. Alt yazılar ve seslendirme metni değişmez (GPZ-Q20 onaylı).
2. Bölüm 4 sonu (köprü): foton havuza girdikten sonra havuzdan ELİF'İN BİNASINA (çatısı/kapısı, "Elif" etiketli bina) gitsin — Ayşe'nin binasından foton çıktığı gibi; avatar/kişi kartına değil. Elif'in binası Bölüm 4 sahnesinde görünür olsun (gerekirse binalardan biri "Elif" etiketi alsın), telefon ve öğeleri kapatmasın.
3. kurgu.html'deki Bölüm 2 ve 4 görsel açıklamalarını güncelle.
Yasak: apps/, packages/, design/DESIGN.md (yalnız maskot dosyaları), diğer her şey. İzinli: marketing/film/, design/assets/maskot/ (yeni dosya), design/assets/assets.json (yeni kayıt), orchestration/runs/GPZ11.md + runs/README.md, orchestration/testler/.
Test: satır içi python ile test_kaydi.py: HTML ayrışma + göreli yollar (JS şablon dizeleri `${` hariç) + SVG palet; 1× oynatmada Bölüm 2'den 3 kare (her vuruş) ve Bölüm 4 sonundan 1 kare (foton Elif'in binasına iniyor); görüntüler scratchpad/gpz11/ altına; kendin bak. Sahneler http://127.0.0.1:4611 üzerinden lane-gpz7'yi gösteriyor — sen kendi lane'ini 4612'de sun (python3 -m http.server 4612, iş bitince kapat).
İzleme: worker `gpz11-film`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpz11-film --task GPZ11 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ11: Bölüm 2 explainer, Bölüm 4 havuzdan Elif'in binasına" + Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>; rapor orchestration/runs/GPZ11.md ≤ 15 satır. ~25 dk.

[İlgili görev](../../tasks/GPZ11.md)
