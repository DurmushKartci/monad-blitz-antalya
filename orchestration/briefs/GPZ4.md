<!-- roku-record type=brief id=GPZ4 -->
# Lane brief

Görev: GPZ4 — Mockup'ları Durmuş'un veri sözleşmesi (GPD2) ve S-13 giriş kararıyla hizala; tasarım dizini belge ve bağlantı eksiklerini kapat.
İş türü / rol: arayüz / arayüz yazarı (ui-implementer).
Lane / Task / contributor / yönetici: lane-gpz4 / GPZ4 / zeynep / manager. Plan P-01 L4 (P-02 onaylı).
Workspace / branch / base: .worktrees/lane-gpz4 / lane/gpz4 / 61191eb (main).
Model / effort / rapor: claude-sonnet-5-5 / high / manager.
Port: önizleme gerekirse `python3 -m http.server 4603` (iş bitince kapat).

Bağlam (oku): decisions/S-12-urun-tasarim-kararlari.md, decisions/S-13-kendi-giris-sistemi.md, packages/shared/README.md, packages/shared/mocks/ (README ve JSON'lar), packages/shared/src/types.ts, design/DESIGN.md, design/mockups/ (GPZ2+GPZ3 çıktısı), orchestration/integration/GPZ2.md ve GPZ3.md (açık takipler).
- Veri sözleşmesi otoritedir (RULES: packages/shared Durmuş'un; YALNIZ OKU). Proje sahibinin GPZ-Q13'te seçtiği geçici veri seti "gerçek tohum veriyi Durmuş belirler" koşuluyla seçildi; şimdi mocks geçerli.
- Mocks'taki kişiler: Ayşe Yılmaz (yalnız üretici; paneller "Güney çatı", "Garaj çatısı"), Can Akın (bağlantılar "Can'ın evi", "Can'ın atölyesi"), Elif Kaya (ikisi birden; "Teras paneli", "Elif'in evi"), Mehmet Demir (yalnız tüketici; "Mehmet'in evi"). Pazarlar: Güneşli Konut Sitesi ve Antalya OSB. Fiyat, arz, bakiye, sertifika no, tarih ve diğer sayıları mocks JSON'larından al (market.gunesli.json, markets.json, user.*.json, certificate.json, price-history.*.json, events.sample.json). TL oranı mocks'ta yoksa ekranda "temsili" etiketiyle 1 MON ≈ ₺2,50 kalsın.
- S-13: giriş ve kayıt e-posta + şifre (JWT); kayıtta backend kullanıcıya otomatik testnet cüzdanı açar ve gaz için küçük MON gönderir (emanetli cüzdan, demo/testnet sınırı açıkça yazılır). Demo kullanıcı seçimi ("… olarak gir") ve MetaMask/cüzdan bağla KALDIRILIR. S-12 madde 5: herkes kendi kaydını açar, onay yok.
- Mocks'ta olmayan ama ekranda gereken alanlar için uydurma yapma; ya sözleşmedeki alanlarla ifade et ya da raporda "sözleşmede yok" diye listele.

Kapsam:
1. design/mockups/sayfalar/: giris.html → e-posta + şifre formu (hata hâlleri: 401 yanlış şifre, boş alan), "Hesabın yok mu? Kaydol"; kayit.html → "sonraki sürüm" rozetini kaldır; alanlar sözleşmedeki register isteğine göre (packages/shared/src/api.ts / types.ts), 409 kayıtlı e-posta hatası hâli, başarıda "Cüzdanın açılıyor…" adımları ve sınır notu. Bütün sayfalarda kişi/pazar/panel/bağlantı adları ve sayıları mocks'a göre. Dashboard Elif Kaya (ikisi birden) olarak; pazar sayfası Güneşli Konut Sitesi; arama örnekleri mocks'taki sertifika no ve kişiler.
2. design/mockups/bilesenler.html, tasarim-dili.html, index.html, README'ler: aynı hizalama; demo kullanıcı kartı bileşenini "kullanıcı özeti kartı"na çevir ya da kaldır (S-13), auth form bileşenlerini (giriş, kayıt) galeriye ekle.
3. Belge ve bağlantı (validate hataları): design/assets/ikon, logo, maskot klasörlerine kısa README.md; design/README.md'den design/mockups/README.md'ye ve design/referanslar/README.md'ye bağlantı; design/mockups/README.md'den ortak/README.md, sayfalar/README.md'ye; sayfalar/README.md'den sahne/README.md'ye bağlantı. design/assets/assets.json'a sayfalar/sahne/hero-binalar.png kaydı (kaynak: Codex image_gen, asset-director, 5 Aralık 2026, GPZ-Q12 hibrit, görev GPZ3; mevcut kayıtların şemasına uy). Kontrol: `python3 scripts/core/roku_project.py validate` çıktısında design/ ile ilgili hata kalmasın (başka yollardaki hatalar kapsam dışı).

Kapsam dışı: packages/, apps/, contracts/, scripts/, decisions/, plans/, PROJECT.md, STATUS.md, RULES.md, BACKLOG.md; DESIGN.md'deki palet/tipografi kararları (yalnız örnek metin hizalaması gerekirse DESIGN.md'de kişi adı geçen örnekleri güncelleyebilirsin).
İzinli yollar: design/ (alt klasörler), orchestration/runs/GPZ4.md + runs/README.md indeks satırı, orchestration/testler/.
Davranış sözleşmesi: GPZ2/GPZ3 kurallarıyla aynı (saf HTML+CSS, ortak css, DESIGN.md renkleri, AA, 1440/390 px kırılmasız, prefers-reduced-motion).
Testler (blitz): satır içi python ile test_kaydi.py: HTML ayrışma, DESIGN.md dışı hex yok, görsel/bağlantı yolları var, eski veri kalıntısı yok (Ayşe Kaya, Mert Aksoy, Deniz Yıldız, Selin Arslan, Akdeniz OSB, "olarak gir", MetaMask, "sonraki sürüm"). Gerçek tarayıcıda giriş, kayıt ve dashboard'u 1440 ve 390 px (iframe) görüp kendin bak; görüntüler scratchpad/gpz4/ altına.

Kabul ölçütleri:
- Bütün mockup'larda kişi, pazar, panel, bağlantı ve sayılar mocks ile tutarlı.
- Giriş/kayıt S-13'e uygun; demo seçimi ve MetaMask yok.
- validate'te design/ hatası yok.

İzleme: worker adı `gpz4-hizalama`. Teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz4-hizalama --task GPZ4 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit "GPZ4: mockup'lar veri sözleşmesi ve S-13 girişle hizalandı; tasarım dizini belgeleri" + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ4.md ≤ 25 satır (sözleşmede olmayan alanlar listesi dahil).
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve yöneticiye bildir.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ4.md)
