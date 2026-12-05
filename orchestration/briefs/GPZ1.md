<!-- roku-record type=brief id=GPZ1 -->
# Lane brief

Görev: GPZ1 — Güneş Payı marka temeli: tasarım sözleşmesi (DESIGN.md), sade güneş maskotu ve logo SVG'leri.
İş türü / rol: arayüz (marka) / tasarımcı (designer).
Lane / Task / contributor / yönetici: lane-gpz1 / GPZ1 / zeynep / manager (Zeynep'in makinesi). Plan P-01, lane L4.
Workspace / branch / base SHA: .worktrees/lane-gpz1 / lane/gpz1 / 234e530
Model / effort / rapor: claude-sonnet-5-5 / high / manager'a döner.
Port / veritabanı: uygulanmaz.

Bağlam: Proje sahibi Zeynep görsel kararları panodan verdi (GPZ-Q5, GPZ-Q6):
- Palet V2 "Gökyüzü" (açık tema, Öğle Güneşi'nin açık hâli): gök #3D7BFF, gök degradesi #3D7BFF → #A9CBFF → #EAF2FF, bulut #FFFFFF, gece #0E1B4D, güneş #FFC23D, yaprak #22A06B. Anlam: sarı = üretim/kWh, yeşil = yakılmış sertifika, lacivert = veri/güven. Uygulama içi ekranlarda zemin beyaz/çok açık; gök degradesi hero ve vitrinde.
- Tipografi: Bricolage Grotesque (başlık, 600/800) + Inter (metin, 400/600); rakamlar için Inter tabular-nums. Türkçe karakter (ğ ş ı İ ö ü ç) desteği doğrulanmalı.
- Maskot: sade güneş "S2 Kısa ışın": düz #FFC23D daire + sekiz kısa yuvarlak uçlu ışın, iki nokta göz (#0E1B4D), küçük gülümseme. Degrade, gölge, yanak YOK. İkon boyunda dört ışına iner. kWh birimleri güneşten çıkan düz sarı ışık toplarıdır; sertifika yakılınca güneş yeşil bir yaprak takar. Onaylanmış taslak SVG'ler: /private/tmp/claude-501/s/167331107059/scratchpad/gorsel-kararlar.html ("Sade güneş maskot" bölümü, S2 ve "Hikâyede nasıl görünür"). Bunları temel al, temizle ve tutarlı hale getir.
- Tasarım dili referansı (yalnız ilham, kopyalanmaz, repoya girmez): /Users/zeynepsalan/Desktop/monad-blitz/.roku-local/referanslar/solar-landing-referans.jpeg — gökyüzü degradeli hero, beyaz yuvarlak kartlar, veride lacivert kart, sarı vurgu hapları, büyük sıkı başlıklar, mono küçük veri etiketleri, cömert boşluk.
- Ürün: Güneş Payı — sitenin ortak çatı güneş santrali üretimi Monad testnet'te kWh birimi olarak basılır, dairelere paylarıyla dağıtılır, komşuya devredilir/satılır, yeşil sertifika olarak bir kez yakılır. Bütün içerik Türkçe. Ekranlar (GPZ2'de yapılacak): landing, site paneli, daire cüzdanı (mobil), pazar, sertifika doğrulama. Bkz. plans/P-01-gunes-payi-hackathon-plani.html "Ekran taslakları".
- Kurallar: RULES.md (SVG'leri Claude elle yazar; raster yok; blitz modu: kısa doğrulama).

Amaç / kapsam:
1. design/DESIGN.md'yi doldur: ilkeler (3–5 madde), renk belirteçleri (ad, hex, kullanım, metin rengi eşleşmesi ve kontrast oranı), tipografi ölçeği (display/h1/h2/h3/gövde/küçük/mono etiket; px ve satır yüksekliği), boşluk ölçeği, köşe yarıçapları, gölge, bileşen dili (düğme birincil/ikincil, kart beyaz/lacivert veri kartı, rozet/hap, canlı göstergesi, bakiye sayısı, işlem satırı + gezgin bağlantısı, boş/hata/yükleniyor hâlleri), maskot kullanım kuralları (boyutlar, durumlar, yapılmaz listesi), ses tonu ve örnek Türkçe mikro metinler (düğmeler, hata, boş hâl). Belirteçleri GPZ2'nin Tailwind/CSS değişkeni olarak doğrudan alabileceği bir blokla da ver.
2. design/assets/ altına elle yazılmış SVG'ler: maskot/gunes.svg (ana), maskot/gunes-isik-topu.svg (kWh birimi), maskot/gunes-yaprak.svg (sertifika durumu), logo/gunes-payi-logo.svg (işaret + "Güneş Payı" yazısı; yazıyı path'e çevirmek gerekmez ama font-family Bricolage Grotesque ve yedeği belirtilsin), logo/gunes-payi-isaret.svg, ikon/favicon.svg (16/32 px'de okunur, dört ışın).
3. design/assets/assets.json'a her dosya için kayıt (kaynak: Claude elle SVG, tarih, görev GPZ1). Önce design/assets/README.md ve orchestration/protocols/assets.md'yi oku, şemaya uy.
4. İsteğe bağlı: design/README.md'de yeni dosyalara bağlantı.

Kapsam dışı: apps/web kodu, raster görsel, film, Codex çağrısı.
İzinli yollar: design/DESIGN.md, design/README.md, design/assets/ (alt klasörler dahil), orchestration/runs/ (rapor), orchestration/testler/ (test kaydı).
Yasak yollar: apps/, contracts/, packages/, scripts/, decisions/, plans/, PROJECT.md, STATUS.md, RULES.md, BACKLOG.md, .roku-local/ (yalnız okunur).
Korunan alanlar: ana çalışma ağacı; push yok.

Davranış sözleşmesi: SVG'ler geçerli XML, viewBox'lı, sabit width/height'siz (ölçeklenir), role="img" ve <title> Türkçe; yalnız paletteki renkler.
Testler (blitz, birkaç saniye): SVG'lerin XML olarak ayrıştığını ve yalnız palet renklerini kullandığını kontrol eden kısa bir komut; ör.
`python3 scripts/core/test_kaydi.py --amac "GPZ1 SVG'leri geçerli ve palet içinde" -- python3 -c "<xml.etree ile parse + hex renk kontrolü>"`. Kontrast oranlarını DESIGN.md'ye hesaplayarak yaz.

Kabul ölçütleri:
- Bütün renk/tipografi/boşluk belirteçleri DESIGN.md'de tek yerde ve CSS değişkeni bloğu var.
- Gövde metni ve düğme metni WCAG AA (4.5:1) sağlıyor; sağlamayan eşleşme "yalnız büyük metin" ya da "kullanılmaz" diye işaretli (ör. beyaz üstünde #FFC23D metin kullanılmaz).
- Maskot S2 onaylı görünüme sadık, sade (degrade/gölge yok), 16/24/128 px'de okunur.
- assets.json kayıtları tam.

İzleme: worker adı `gpz1-tasarimci`. Teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz1-tasarimci --task GPZ1 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.

Teslim: tek commit, mesaj "GPZ1: tasarım sözleşmesi, sade güneş maskotu ve logo" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/ altında ≤ 25 satır (dosya listesi, test sonucu, doğrulanmayanlar).
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır (push, reset, sır dosyaları, süreç listesi, alt agent). Not gelmediyse dur ve yöneticiye bildir. Başkalarının değişiklikleri korunur.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ1.md)
