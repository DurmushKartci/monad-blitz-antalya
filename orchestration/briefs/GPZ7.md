<!-- roku-record type=brief id=GPZ7 -->
# Lane brief

Görev: GPZ7 — Tanıtım filmi için sade güneş maskotunun mimik seti, animasyonları ve kurgudaki her bölümde konumu/işlevi.
İş türü / rol: arayüz (marka + hareket) / tasarımcı (designer).
Lane / Task / contributor / yönetici: lane-gpz7 / GPZ7 / zeynep / manager. Plan P-01 L5 (film, ortak iş; bu dosyaların yazarı Zeynep tarafı).
Workspace / branch / base: .worktrees/lane-gpz7 / lane/gpz7 / main.
Model / effort / rapor: claude-sonnet-5-5 / high / manager.
Port: önizleme gerekirse `python3 -m http.server 4604` (iş bitince kapat).

Proje sahibinin isteği (5 Aralık 2026, Zeynep, aynen): "maskotun animasyonlarını da hazırla, videoda maskotu kullanacağız. videonun görseline uygun şekilde maskot yer ve mimik değiştirecek, buna uygun mimiklerle maskotu hazırla. neyin nerede olduğuna göre maskotu da konumlandır ve işlevlendir."

Bağlam (oku):
- Film kurgusu taslağı (proje sahibinin onayı bekleniyor, temel al): /private/tmp/claude-501/s/167331107059/scratchpad/gpz7/kurgu-taslak.html — 8 bölüm, 0–90 sn, her bölümün görseli ve seslendirmesi.
- design/DESIGN.md (maskot kuralları), design/assets/maskot/{gunes,gunes-isik-topu,gunes-yaprak}.svg, design/assets/logo/*.svg; hibrit hero: design/mockups/sayfalar/sahne/hero-binalar.png ve landing.html.
- RULES: SVG ve animasyonları Claude elle yazar; raster yok bu işte.

Proje sahibinin ek isteği (5 Aralık 2026, Zeynep, aynen): "Fotoğraflarda sadece başlık veya logo kullanımı değil de websitemizden de görüntülerek koyarak animasyonlu ve dinamik sahneler elde edelim."
→ Sahne önizlemesinde her bölümün arka planı mümkün olduğunca GERÇEK SİTE GÖRÜNTÜSÜ olsun: apps/web uygulamasını lane ağacında mock modunda çalıştır (`npm --prefix apps/web install` gerekirse, `npm --prefix apps/web run build && npm --prefix apps/web run start -- -p 4604`; iş bitince kapat) ve gerçek tarayıcıyla ekran görüntüleri al: landing hero ve "Nasıl çalışır" (1440), /pazar/gunesli (390 telefon çerçevesi; Elif olarak örnek hesap menüsünden; Hemen al onay modali ve "Zincire yazıldı" toast'u), /baglanti/[id] alım kuralı (Mehmet), /sertifika/[no], /hesabim (Elif, ikisi birden), /pazarlar. Görüntüleri marketing/film/kareler/ altına PNG olarak koy (küçük tut: en çok ~400 KB her biri; gerekirse sips ile ölçekle). Sahnelerde bu kareleri dinamik kullan: yavaş kaydırma/zoom (Ken Burns), telefon çerçevesi içinde kaydırma, dokunma halkası ve vurgu kutusu, toast'un kayarak gelmesi, sayıların sayarak artması, ışık topu akışı; maskot bu öğelerin yanında konumlanır ve işaret eder. Kinetik metin bölümü (Bölüm 2) bile arka planda site kesitleri (ör. bulanık pazar grafiği) içerebilir. Kareler mock veriyle alınmıştır: her karenin köşesine küçük "örnek veri" etiketi koy; nihai filmde gerçek backend ekranlarıyla değişecek (S-03: çalışmayan özellik çalışıyor gibi gösterilmez). İzinli yollara marketing/film/kareler/ dahildir; apps/web'i DEĞİŞTİRME (yalnız çalıştır).

Tasarım kararı (proje sahibinin isteğinden): DESIGN.md "yüzü gülümsemeden başka ifadeye çevirme" kuralı FİLM ve PAZARLAMA için gevşer: aşağıdaki mimik seti yalnız film/pazarlama yüzeylerinde kullanılır; ürün arayüzünde maskot gülümseyen hâliyle kalır. Diğer kurallar (degrade yok, gölge yok, yanak yok, dış çizgi yok, 8 ışın, tek sarı #FFC23D, germe/döndürme yok — gövde döndürülmez ama ışın halkası kendi ekseninde dönebilir) geçerli. Bunu DESIGN.md'nin maskot bölümüne "Film mimikleri" alt başlığıyla yaz.

Mimik seti (her biri ayrı SVG, aynı geometri: 120×120 viewBox, daire r=32 merkez 60,60, 8 kısa yuvarlak ışın; yalnız göz/ağız/ışın ve küçük aksesuar değişir; renkler yalnız palet):
1. `uyanik` — merak: gözler açık, hafif yukarı bakış, küçük "o" ağız. (Bölüm 1 kanca)
2. `endiseli` — endişe: kaşlar içe eğik (iki kısa çizgi), düz/dalgalı ağız, ışınlar kısa. Maskot gülümsemez. (Bölüm 2 sorun) — hata/para kaybı anı değil, sorunu dinleyen tanık.
3. `nese` — neşe: kapalı mutlu gözler (yay), geniş gülümseme. (Bölüm 3 logo açılışı)
4. `anlatici` — anlatıcı: gülümseme, bir ışın ok gibi uzar (işaret eder; ayrı `isaret-isini` grubu, yönü CSS değişkeniyle). (Bölüm 4 nasıl çalışır)
5. `heyecan` — heyecan: açık gözler, açık gülümseme (D şekli). (Bölüm 5 canlı demo)
6. `kararli` — güven: yarı kapalı emin gözler, kısa düz gülümseme + küçük kilit simgesi (gece #0E1B4D) yanında. (Bölüm 6 kural)
7. `gurur` — sertifika: mevcut gunes-yaprak.svg'nin yaprağı + mutlu kapalı gözler. (Bölüm 7)
8. `veda` — el sallama: göz kırpma (bir göz yay), gülümseme; bir ışın sallanır (ayrı grup). (Bölüm 8 kapanış)
Ayrıca ortak animasyon parçaları: göz kırpma (blink), nefes (scale 1→1.04), ışın halkası yavaş dönüş, ışık topu düşüşü, zıplama, logoya dönüşüm (maskot → gunes-payi-isaret ölçeklenme + yüz solması).

Teslimler:
- design/assets/maskot/mimikler/<ad>.svg (8 dosya, role="img", Türkçe <title>, viewBox, kök width/height yok, yalnız palet hex'leri) + README.md.
- design/assets/maskot/animasyon/gunes-animasyon.css: yeniden kullanılabilir keyframe'ler ve sınıflar (`.gm-nefes`, `.gm-kirp`, `.gm-isin-don`, `.gm-zipla`, `.gm-isaret`, `.gm-salla`, `.gm-top-dus`, `.gm-logoya`), süreler CSS değişkeniyle; `prefers-reduced-motion` altında durur. README.md.
- marketing/film/maskot-sahneleri.html: 16:9 sahne önizlemesi — kurgunun 8 bölümünün her biri için bir çerçeve (1280×720 ölçekli), arka planı bölümün görseline uygun basit temsil (gök degradesi, lacivert kinetik metin zemini, logo, uygulama ekranı yer tutucusu vb.), maskot o bölümdeki mimikle DOĞRU KONUMDA (ör. Bölüm 1 sağ üst gökte ışık topu bırakır; Bölüm 2 sol alt köşede küçük, metne bakar; Bölüm 3 ortada büyür ve logoya dönüşür; Bölüm 4 akış adımları boyunca soldan sağa süzülür ve işaret eder; Bölüm 5 telefon çerçevesinin sağ üst köşesinde, toast çıkınca zıplar; Bölüm 6 kural kartının yanında kilitle; Bölüm 7 sertifika kartının üstünde yaprak takar, ardından Monad sayaç animasyonuna bakar; Bölüm 8 logonun solunda el sallar). Her çerçevenin altında: zaman aralığı, mimik adı, konum (ekranın yüzdesi olarak x/y, boyut), hareket (giriş/çıkış, süre), işlev (neden orada). Üstte "oynat" düğmesi: 90 sn'lik zaman çizelgesini sırayla oynatır (JS ile çerçeveleri sırayla göster), her çerçeve kendi süresince. Alttan kurgu sayfasına benzer zaman şeridi.
- marketing/film/README.md (yoksa) ve marketing/README.md'ye bağlantı satırı.
- design/assets/assets.json'a yeni SVG kayıtları (kaynak: Claude elle SVG, görev GPZ7). design/assets/maskot/README.md'ye mimikler/animasyon bağlantısı. DESIGN.md maskot bölümüne "Film mimikleri" alt başlığı.

İzinli yollar: design/assets/maskot/ (alt klasörler), design/assets/assets.json, design/DESIGN.md (yalnız maskot bölümü), marketing/film/, marketing/README.md (bağlantı satırı), orchestration/runs/GPZ7.md + runs/README.md indeks satırı, orchestration/testler/.
Yasak yollar: apps/, packages/, design/mockups/, contracts/, scripts/, decisions/, plans/, PROJECT.md, STATUS.md, RULES.md, BACKLOG.md; mevcut gunes.svg / gunes-isik-topu.svg / gunes-yaprak.svg dosyalarını değiştirme (yeni dosya üret).
Testler (blitz): satır içi python ile test_kaydi.py: SVG'ler XML olarak ayrışıyor, viewBox/role/title var, yalnız DESIGN.md hex'leri; CSS'te reduced-motion bloğu var; HTML ayrışıyor ve yolları var. Gerçek tarayıcıda maskot-sahneleri.html'i 1440 px'te aç, 8 çerçevenin ve oynat akışının görüntüsünü al, kendin bak; görüntüler /private/tmp/claude-501/s/167331107059/scratchpad/gpz7/ altına.
Kabul ölçütleri: 8 mimik aynı aileden ve ayırt edilebilir; her bölümde maskot konum, mimik, hareket ve işlev tanımlı ve önizlemede görünüyor; animasyonlar sade ve reduced-motion'da duruyor; DESIGN.md güncel.
İzleme: worker adı `gpz7-maskot`. Teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz7-maskot --task GPZ7 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ7: film maskotu mimik seti, animasyonlar ve sahne konumları" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ7.md ≤ 25 satır. Zaman sınırı ~35 dk.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve yöneticiye bildir.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ7.md)
