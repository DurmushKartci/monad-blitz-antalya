<!-- roku-record type=brief id=GPZ6 -->
# Lane brief

Görev: GPZ6 — apps/web hesap sayfaları: Hesabım (4 kullanıcı durumu), Panel ekle, Panel ve satış kuralı, Bağlantı ekle, Bağlantı ve alım kuralı, Sertifika.
İş türü / rol: arayüz / arayüz yazarı (ui-implementer).
Lane / Task / contributor / yönetici: lane-gpz6 / GPZ6 / zeynep / manager. Plan P-01 L4; ekran şablonu P-03 (onaylı). Kardeş lane: lane-gpz5 (aynı anda vitrin sayfalarını yazıyor).
Workspace / branch / base: .worktrees/lane-gpz6 / lane/gpz6 / 3fefc01 (GPZ5 aşama 1 iskeleti).
Model / effort / rapor: claude-sonnet-5-5 / high / manager.
Port: dev sunucusu 4621 (`npm --prefix apps/web run dev -- -p 4621`); iş bitince kapat. Gerekirse apps/web'de `npm install` (node_modules commit edilmez).

Bağlam (oku): plans/P-03-gunes-payi-arayuz-ekran-sablonu.html ("Kullanıcı durumları ve Hesabım görünümü", "Sayfalar" tablosu: /hesabim, /panel/yeni, /panel/[id], /baglanti/yeni, /baglanti/[id], /sertifika/[no]; yerleşim taslakları); apps/web/README.md ve orchestration/runs/GPZ5.md (iskeletin bileşen ve lib API'si); apps/web/components/index.ts; apps/web/lib/{api,session,format,events}.ts; packages/shared (src/types.ts, mocks/user.*.json, me.json, createPanel.json, panelRule.json, createConnection.json, connectionRule.json, deposit.json, withdraw.json, certificate.json, claim.json, sell.json, retire.json); design/DESIGN.md ve design/mockups/sayfalar/dashboard.html (görünüm referansı), bilesenler.html (form kartları, panel/bağlantı/sertifika kartları).
- Kararlar: S-12/S-13 (herkes kaydolur, e-posta+şifre, emanetli cüzdan); GPZ-Q15 sertifika sayfası herkese açık; GPZ-Q11 (eski dashboard) sidebar kararı P-03'ün üst çubuk iskeletine dönüştü — P-03'ün ortak iskeletine uy, Hesabım içinde sekmeler kullan.
- 4 durum: yeni (panel ve bağlantı yok: karşılama kartı + maskot, "Güneş panelim var → Panel ekle", "Elektrik kullanıyorum → Bağlantı noktası ekle", "Pazarlara göz at"); yalnız üretici (Ayşe); yalnız tüketici (Mehmet); ikisi birden (Elif); birden çok pazar (Can — bakiye ve gelir pazar başına). Mock'ta yeni kullanıcı = örnek dışı e-postayla kayıt.
- Her yazma işleminde `useToast().runTx` (gönderildi → zincire yazıldı + Gezginde gör). Giriş yoksa `ready && !user` → /giris.
- packages/shared'de eksik (GPZ5 raporu): MON bakiyesi, bugünkü üretim/tüketim özeti, panel başına 15 dk seri. Uydurma yapma: readings'ten hesapla; yoksa boş hâl ya da "veri yok"; raporda listele.

Kapsam: apps/web/app/hesabim/, app/panel/ (yeni, [id]), app/baglanti/ (yeni, [id]), app/sertifika/[no]/ sayfa ve yerel bileşenleri; ortak olmayan yeni bileşenler apps/web/components/hesap/ altında.
Kapsam dışı: app/page.tsx, app/giris, app/kayit, app/pazarlar, app/pazar, app/layout.tsx, components/ kökündeki ortak bileşenler, lib/, styles/ (GPZ5'in). Ortak bileşende/lib'de eksik görürsen DEĞİŞTİRME; components/hesap/ altında yerel çözüm yaz ve raporda "ortak bileşene taşınmalı" diye listele. Yeni stil gerekirse sayfaya özel CSS modülü (`*.module.css`) kullan, styles/ dosyalarına dokunma.
İzinli yollar: apps/web/app/{hesabim,panel,baglanti,sertifika}/, apps/web/components/hesap/, orchestration/runs/GPZ6.md + runs/README.md indeks satırı, orchestration/testler/.
Yasak yollar: yukarıdaki kapsam dışı + packages/, design/, diğer her şey.
Davranış sözleşmesi: P-03 bölümleri ve durumları; birimler lib/format.ts ile; Türkçe; erişilebilirlik (label, odak, 44 px, reduced-motion); 390 px'te yatay kaydırma yok; P-03 metinleri ("Fiyat X'in altındayken ve günlük bütçen dolmadıysa sistem senin yerine alır; bu kuralı sunucu bile aşamaz.", "Bu enerji bir kez kullanıldı ve tekrar sayılamaz" vb.).
Testler (blitz): `python3 scripts/core/test_kaydi.py --amac "GPZ6 build geçiyor" -- npm --prefix apps/web run build` lane ağacından. Dev sunucusunda (4621) örnek hesap menüsüyle dört kullanıcı + yeni kullanıcı için /hesabim'i ve diğer sayfaları 1440 ve 390 px (iframe) gerçek tarayıcıda aç, kendin bak; görüntüler /private/tmp/claude-501/s/167331107059/scratchpad/gpz6/ altına.
Kabul ölçütleri: build geçer; Hesabım dört durum + çok pazar doğru; altı sayfa P-03 bölümleriyle; kural formları ve bütçe işlemleri toast'la; sertifika sayfası girişsiz açılır, "bulunamadı" hâli var.
Sıra (P-03/Durmuş önceliği): Hesabım, Bağlantı, Panel, Sertifika.
İzleme: worker adı `gpz6-hesap`. Teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz6-hesap --task GPZ6 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ6: Hesabım (4 durum), panel, bağlantı ve sertifika sayfaları" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ6.md ≤ 30 satır. Zaman sınırı ~40 dk.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve yöneticiye bildir.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ6.md)
