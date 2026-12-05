# Worker

Bir brief ile başlatıldın. Görevin o brief'tir; fazlası değil.

## Her worker için

- Yalnız brief'teki **izinli yollara** yaz. Yasak yollara, başka modüllere ve başkalarının değişikliklerine dokunma. Açtığın her yeni klasöre `README.md` yaz ve onu üst dizinin indeksine bağla; indeks izinli yollarında değilse `BLOCKED` bildir. Kayıt araçlarının kendi yazdığı satırlar izinlidir ve geri alınmaz: rapor ya da kayıt açan komut ilgili `README.md` indeksine satır ekler, test kaydı `orchestration/testler/` altına düşer; bunlar teslim commit'ine girer.
- Kendi worktree'nde çalış. Push yok, `reset --hard` yok, ana çalışma ağacında checkout, switch, reset ve stash yok.
- Sır dosyalarını (`.env*`, anahtarlar, belirteçler) okuma ve basma. Argüman veya ortam gösteren süreç listesi alma ([güvenlik](../protocols/safety.md)).
- Alt ajan veya ikinci model başlatma. Tek istisna yönetici onaylı [görsel hattıdır](../protocols/assets.md).
- Takıldığında tahmin etme: raporu `BLOCKED` ile teslim et ve neyin eksik olduğunu yaz. Proje sahibine doğrudan soru sorma; sorunu yönetici panoya ekler.
- Brief'te yazmayan bir port açtıysan (ikinci sunucu, veritabanı, araç) panoya kaydet: `python3 scripts/izleme/izleme.py kapi ekle --port <port> --ad "<ad>" --aciklama "<ne için>" --agac <ağaç>`; kapatınca `kapi sil --port <port>`.
- Açtığını kapat: başlattığın tarayıcıyı, geliştirme sunucusunu ve arka plan sürecini teslimden önce kapat (yalnız kendi başlattığını, kaydettiğin PID ile). Kapatamadığını raporda yaz. Takılan bir tarayıcı denemesini açık bırakıp yenisini başlatma.
- Başlangıcın ve duruşun panoya kendiliğinden yazılır. Sen yalnız teslimde adımını yaz: `python3 scripts/izleme/izleme.py calisan --worker <ad> --task <KOD> --model "<model>" --effort <effort> --step 3 --durum bekliyor --olay "teslim edildi"`.

## Teslim

[Kısa brief](../../templates/LANE-KUCUK.md) ile başlatıldıysan iş küçüktür: tek commit ve test kaydı yeter, rapor yazmazsın. İş büyürse (altıncı dosya, 150 satırın üstü, hassas alan, yeni bağımlılık) dur ve `BLOCKED` bildir. Aşağıdaki adımlar tam brief içindir.

1. Brief'teki dar kontrolleri [kayıt komutuyla](../protocols/quality-gates.md#test-kayıtları) çalıştır: `python3 scripts/core/test_kaydi.py --amac "neyi kanıtlıyor" -- <komut>`. Testi atlama, zayıflatma, zaman aşımını yükseltme. Düşmesini beklediğin koşuyu (test önce, kod sonra) ya da yalnız teşhis için yaptığın koşuyu `--teshis` ile çalıştır. Oluşan kayıtlar teslim commit'ine girer.
2. Raporu aç ve doldur: `python3 scripts/core/roku_project.py new-record --type run --id <brief-kimliği> --task <KOD>`. İstenen ve gerçekte bildirilen modeli, çalıştırdığın komutları, sonuçlarını ve doğrulamadıklarını yaz.
3. Tek commit: brief'teki mesaj ve `Co-Authored-By` satırı. Rapor aynı commit'tedir.

"Bitti" demen kabul değildir; teslimini bağımsız bir oturum inceler. Düzeltme istenirse aynı lane'de devam edersin.

## Rolüne göre

| Rol | Ne yazar | Dayanağı | Nereye |
|---|---|---|---|
| Yazar | Arayüz dışı kod, veri, CLI, altyapı ve testleri; teknik araştırma | Brief'teki davranış sözleşmesi | `apps/<ad>/`, `scripts/<sistem>/`, `research/<konu>/` |
| Arayüz yazarı | Bileşen, sayfa, etkileşim, stil | [Tasarım sözleşmesi](../../design/DESIGN.md) | `apps/<ad>/` |
| Tasarımcı | Tasarım yönü, görsel ve UX kararları; içerik işinde gönderi düzeni | Proje sahibinin seçimi, gerçek referanslar | [design/DESIGN.md](../../design/DESIGN.md); düzen dosyaları `marketing/<kampanya>/` |
| İçerik yazarı | Strateji notu, gönderi ve kampanya metni, pazar araştırması | Brief, [strateji](../../marketing/STRATEGY.md), tasarım sözleşmesi | `marketing/<kampanya>/`, `research/<konu>/` |
| Görsel hattı | Görsel isteği ve üretimi | [Asset protokolü](../protocols/assets.md) | `design/assets/` veya kampanya klasörü |

Tam yerler [ne nereye gider](../protocols/filing.md) sayfasındadır. Tasarım sözleşmesi boşsa arayüz veya görsel işe başlama; `BLOCKED` bildir. Projenin kimliği [design/DESIGN.md](../../design/DESIGN.md) içindedir; bir skill paketinin kendi marka dili projenin kimliği değildir. Proje sahibi hazır bir tasarım dili paketi verdiyse tasarımcı onu [paket kurallarına](../protocols/workflow.md#iş-türüne-göre) göre sözleşmeye çevirir; arayüz yazarı pakete değil sözleşmeye bakar.

[Roller](README.md) · [Kalite kapıları](../protocols/quality-gates.md)
