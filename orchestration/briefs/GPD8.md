<!-- roku-record type=brief id=GPD8 -->
# Lane brief

Görev: GPD8 — apps/web sayfalarını gerçek backend verisine bağlamak ve mockup kalıntılarını temizlemek (S-17 güncellemesi, S-18): Pazar, Hesabım (4 durum), Panel ve Bağlantı ekle/kural/bütçe, Sertifika, Pazarlar; demo saati göstergesi.
Rol: yazar (ui-implementer işi ama veri bağlama odaklı; implementer olarak çalış). Model: codex gpt-6.1-sol, high. Workspace: .worktrees/lane-gpd8 (lane/gpd8, main'den: GPD6 web bağlantısı, Zeynep'in GPZ9'u dahil).
Portlar: web 4622 (`npx next dev -p 4622` apps/web içinde), yerel backend 4103 (`npm --prefix apps/api run build && npm --prefix apps/api start`). DB `gunes_payi_gpd8`. `apps/api/.env` ve `apps/web/.env.local` yönetici tarafından hazırlandı (Git dışında, 0600; okuma/yazdırma/değiştirme). Bu backend: Ankr RPC, DEMO_MARKET_IDS=3,5, kayıtta 0,05 MON gaz, simülatör/otomasyon kapalı, harcama sınırı saatte 0,25 MON. NOT: main'deki apps/api dist eski olabilir; önce build. GPD7 main'e girdiyse lane'i `git rebase main` ile güncelle (yönetici gerekirse yapar).
İzinli yollar: apps/web/app/ (sayfaların veri çağrıları, durumları ve mockup verisinin kaldırılması), apps/web/lib/, apps/web/tests/, apps/web/README.md, test kayıtları. Bileşenlerin görünümüne (apps/web/components) dokunma; gerekirse yalnız prop geçir. Görsel düzen ve metin tonu Zeynep'in (design/DESIGN.md).
Yasak: apps/api/ (yalnız çalıştır), packages/, contracts/, design/, scripts/, kayıt dosyaları.

Otorite: plans/P-03-gunes-payi-arayuz-ekran-sablonu.html (sayfalar, durumlar, veri), packages/shared (tipler, API_ROUTES, events), orchestration/integration/GPD6.md (P2: lib/api.ts mockCall'da `clock` dalı yok → ekle; P3: mock SSE'de onTick/onDemoStopped), S-16 (demo saati: chainPrice ve projectedPrice ayrı, "Sonraki zincir kaydı" göstergesi), S-18 (yalnız demo pazarları API'den gelir).

Yapılacaklar (öncelik sırasıyla; her biri bitince commit):
1. Pazar /pazar/[id]: gerçek /markets/:id, price-history, SSE (tick → öngörülen fiyat ve arz canlı; trade/production olayları akışa), "Hemen al" (POST /buy, kayma = tavan), kullanıcı bu pazardaysa havuz payı, çekilebilir gelir ve "Gelirimi çek" (POST /claim), "Elden sat" (POST /sell); zincir fiyatı ve öngörülen fiyat ayrı etiketli; demo saati ve "Sonraki zincir kaydı: N sn" (GET /clock, tick).
2. Hesabım /hesabim ve alt sayfaları (paneller, bağlantılar, pazar, sertifikalar, otomasyon): GET /users/:id'den 4 durum (yeni / yalnız üretici / yalnız tüketici / ikisi); pazar başına bakiye, bekleyen üretim/tüketim, işlemler (gezgin bağlantılı). Mockup sabit verileri ve "örnek" metinleri gerçek modda görünmesin.
3. Panel ekle /panel/yeni ve /panel/[id]: POST /panels (yalnız demo pazarları), satış kuralı PUT /panels/:id/rule; Bağlantı ekle /baglanti/yeni ve /baglanti/[id]: POST /connections, alım kuralı PUT /connections/:id/rule, bütçe POST /deposit, /withdraw. Pazar tavanı ve tabanı gerçek pazardan; varsayılan günlük bütçe gerçekçi (ör. 0,02 MON — 10 MON değil).
4. Sertifika /sertifika/[no] ve Pazarlar /pazarlar: gerçek uçlar; Pazarlar arama ve tür filtresi gerçek liste üzerinde.
5. Header/DashboardShell'deki pazar seçici ve "CANLI" göstergesi gerçek veriden (SSE bağlıysa canlı).
6. GPD6 P2/P3: mockCall `clock`, mock SSE onTick/onDemoStopped.
Testler (blitz): `npm --prefix apps/web run typecheck` ve `build` geçer; gerçek backend'e karşı kısa betik (apps/web/tests/): kayıt → /me → panel ekle → bağlantı ekle → kural kaydet → /users/:id'de görünür (en çok 2 kayıt; harcama ≤ 0,15 MON); `python3 scripts/core/test_kaydi.py --amac "GPD8 sayfalar gerçek veride" -- node apps/web/tests/<betik>`. Mock modu da çalışmaya devam etmeli (typecheck + bir mock sayfa isteği).
ZORUNLU temizlik: başlattığın backend ve next süreçlerini kapat; 4103 ve 4622 boş; raporda yaz.
Teslim: commit'ler "GPD8: ..." + Co-Authored-By; rapor orchestration/runs/GPD8.md (≤ 20 satır, hangi sayfalar bağlandı, kalan mockup). Push yapma. Süre hedefi 40 dk.
İzleme: worker `gpd8-arayuz`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd8-arayuz --task GPD8 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md)
