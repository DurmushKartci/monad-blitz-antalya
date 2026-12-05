<!-- roku-record type=brief id=GPZ8 -->
# Lane brief

Görev: GPZ8 — apps/web yoğunluk ve vitrin revizyonu: galeri bileşenlerini birebir kullan, galerideki header'ı uygula, ölçeği küçült, ilgili bilgileri tek ekranda topla, landing ilk ekranını referans görsel düzeninde yeniden kur.
İş türü / rol: arayüz / arayüz yazarı (ui-implementer).
Lane / Task / contributor / yönetici: lane-gpz8 / GPZ8 / zeynep / manager. Plan P-01 L4; P-03.
Workspace / branch / base: .worktrees/lane-gpz8 / lane/gpz8 / b7b91ea (main: GPZ5+GPZ6).
Model / effort / rapor: claude-sonnet-5-5 / high / manager.
Port: 4620 kullanımda (önizleme); sen 4625 kullan (`npm --prefix apps/web install` gerekirse; build+start ya da dev -p 4625). İş bitince kapat.

Proje sahibinin sözü aynen (5 Aralık 2026, Zeynep): "Her şey çok büyük, componentler çok fazla alan kaplıyor. ilgili alanları tek bir sayfada görebilmem lazım. İlk giriş de çok kötü ve sade, … header olarak bunu neden kullanmıyosun. Component galerisinde oluşturduğumuz componentleri kullan, siteyi tasarlarken ise örnek olarak attığım fotoğraftan yola çıkabilirsin."
- Gösterdiği header: design/mockups/bilesenler.html "Header" bölümü — "Landing: cam efektli hap çubuk, gökyüzü üstünde. Uygulama: beyaz, alt çizgili, canlı göstergesi, bildirim ve kullanıcı avatarı." Ekran görüntüsü: /private/tmp/claude-501/s/167331107059/scratchpad/header-istek.png (logo + "Güneş Payı", ortada hap menü: Ana sayfa / Nasıl çalışır / Pazarlar / SSS, sağda "Giriş yap" çerçeveli + "Payımı gör" sarı).
- Referans fotoğraf: design/referanslar/solar-landing-referans.jpeg (yalnız ilham, kopyalanmaz). Düzen dersleri: hero'da büyük sıkı başlık + tek satır CTA + ortada sahne + iki yanda YÜZEN küçük veri kartları (üretim çubuk mini grafik, aylık fatura kartı); hemen altında 4'lü istatistik şeridi; sonra 2 sütunlu "hesap makinesi/kaydırıcı kartı + lacivert canlı grafik kartı"; sonra 3'lü özellik kartları (ikon + kısa başlık + mini görsel/ilerleme); "nasıl çalışır" lacivert büyük bölüm (sol metin + sağ uygulama ekranı kartı + altta 3 adım kartı). Kartlar kompakt, iç boşluk küçük, sayılar büyük ama kartlar küçük, bilgi yoğun.

Kapsam:
1. Header: components/Header.tsx'i galerideki iki hâle çevir — landing (/, /pazarlar girişsiz) için gökyüzü üstünde cam hap çubuk (logo, hap menü aktif öğe beyaz, sağda Giriş yap + sarı birincil CTA: girişsizken "Payımı gör" → /kayit, girişliyken "Hesabım"); uygulama sayfaları için beyaz alt çizgili header (logo, menü, canlı göstergesi, bildirim ikonu, kullanıcı avatarı + ad + kısa cüzdan menüsü; arama kutusu kompakt). Mock "örnek hesap" seçicisi header'ı şişirmesin: kullanıcı avatar menüsünün içine ya da sayfanın sağ altına küçük yüzen bir "Örnek hesap" hapına taşı (yalnız mock modunda). Mobilde header tek satır (hamburger/menü), en çok ~64 px.
2. Ölçek/yoğunluk: styles'ta uygulama bağlamı için kompakt yoğunluk: gövde 14–15 px, kart iç boşluğu 16–20 px, kart arası 16 px, başlık ölçeği bir kademe küçük (DESIGN.md tipografi ölçeğinin "uygulama" kademesi; landing display ölçeği kalabilir), düğmeler 40 px (dokunma hedefi mobilde 44 px kalır). Galeri bileşenlerinin sınıflarını birebir kullan; yeniden icat edilmiş büyük varyantları kaldır. DESIGN.md'yi değiştirme; yeni yoğunluk kararını raporda yaz (yönetici DESIGN.md'ye işler).
3. Tek ekranda ilgili bilgiler (1440×900, kaydırmadan ana bilgiler):
   - /hesabim: üstte 4'lü KPI şeridi (bakiye kWh, bugünkü üretim/tüketim, çekilebilir gelir, sertifika sayısı), altında 2–3 sütunlu ızgara: sol geniş = üretim/tüketim grafiği + panel ve bağlantı kartları (kompakt satır/kart), sağ dar = cüzdan/gelir kartı (lacivert), otomasyon bütçesi, son işlemler (5 satır), sertifikalar (mini). Dört durum mantığı korunur; sekmeler yerine görünür bölümler (gerekirse "tümünü gör" bağlantıları).
   - /pazar/[id]: üstte pazar başlığı satırı + 3 küçük stat (anlık fiyat, havuz arzı, 24 s değişim); altında grafik (geniş) + "Hemen al" (dar, yanında); altında canlı akış + havuz payım yan yana. Mobilde fiyat → Hemen al → grafik sırası (P-03 ölçütü: fiyat, grafik ve Hemen al ilk ekranda; en azından fiyat ve Hemen al).
   - /panel/[id], /baglanti/[id]: grafik + kural formu yan yana (masaüstü), kompakt form.
4. Landing ilk ekran ("ilk giriş çok kötü ve sade"): referans düzeninde — hero (büyük sıkı başlık, alt cümle, CTA'lar, hibrit sahne ortada, iki yanda yüzen kompakt veri kartları: "Bugün üretilen" mini çubuk grafikli ve "Anlık fiyat" lacivert), hemen altında 4'lü istatistik şeridi, ardından 2 sütun: "Payını hesapla" kaydırıcı kartı (panel kWp / tüketim → tahmini kazanç/tasarruf, mock hesap, "temsili") + lacivert "Pazar canlı" grafik kartı; 3'lü özellik kartları (Çift sayım yok / Kural kontratta / Yeşil sertifika) ikon + mini görselle; lacivert "Nasıl çalışır" bölümü (sol metin + sağda uygulama ekranı kartı + 3 adım kartı); SSS + CTA + footer. Bütün metin Türkçe, birimler P-03'teki gibi.
5. /giris ve /kayit: kompakt, iki sütunlu (sol form kartı, sağ gökyüzü panelinde kısa değer önerisi + maskot + 3 madde); ilk ekrana sığsın.
6. Takipler (önceki incelemelerden): ortak Modal portal ile (lacivert kart içinden açılınca renk kalıtımı yok) ve components/hesap'taki yerel modal taşıma geçici çözümü buna göre sadeleştirilebilir; lib/format.ts parseKwhToWh yalnız `/^\d+([.,]\d+)?$/`, boş/aşırı büyük null; global `.mono` adresleri büyük harfe çevirmesin (text-transform yalnız etiket sınıfında); toast lacivert kart üstünde ayırt edilsin (kenarlık/gölge).

Kapsam dışı: packages/, design/ (değiştirme; galeri ve mockup'lar referans), DESIGN.md (öneriyi raporda yaz).
İzinli yollar: apps/web/ (tümü), orchestration/runs/GPZ8.md + runs/README.md indeks satırı, orchestration/testler/.
Davranış sözleşmesi: P-03 bölümleri ve durumları korunur (dört durum, girişsiz yönlendirme, runTx toast, herkese açık pazar/sertifika, Bende ara); Türkçe; AA kontrast; 390 px'te yatay kaydırma yok; reduced-motion.
Testler (blitz): `python3 scripts/core/test_kaydi.py --amac "GPZ8 build geçiyor" -- npm --prefix apps/web run build` lane ağacından. Gerçek tarayıcıda 1440×900 ve 390×844'te /, /giris, /hesabim (Elif ve Ayşe), /pazar/gunesli, /panel/[id] ekran görüntüsü al (yalnız ilk ekran, tam sayfa değil) ve kendin bak: ana bilgiler ilk ekranda mı? Görüntüler /private/tmp/claude-501/s/167331107059/scratchpad/gpz8/ altına.
Kabul ölçütleri: header galeridekiyle aynı (iki hâl); 1440×900'de Hesabım ve Pazar'ın ana bilgileri kaydırmadan görünüyor; landing ilk ekranı referans düzeninde yoğun ve canlı; bileşenler galeri sınıflarıyla; build geçer.
İzleme: worker adı `gpz8-yogunluk`. Teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz8-yogunluk --task GPZ8 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ8: yoğunluk ve vitrin revizyonu" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ8.md ≤ 30 satır. Zaman sınırı ~45 dk; önce header + ölçek + Hesabım, sonra landing, sonra pazar/panel/giriş.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve yöneticiye bildir.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ8.md)
