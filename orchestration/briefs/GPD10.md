<!-- roku-record type=brief id=GPD10 -->
# Lane brief

Görev: GPD10 — (A) Yeni hesapları demo varlıkları ve simüle 30 günlük geçmişle zenginleştirmek (S-21); (B) demoda fiyatın gün içinde gerçekten inip çıkması için tüketimi ve otomatik alımı pazar ölçeğine göre ayarlamak (S-18 devamı); (C) fiyat geçmişini demo saatiyle de sunmak (GPD9 P2).
Rol: yazar (implementer). Model: codex gpt-6.1-sol, high. Workspace: .worktrees/lane-gpd10 (lane/gpd10, main'den).
Port / DB: API 4104, DB `gunes_payi_gpd10`. `apps/api/.env` hazır (Git dışında, 0600; okuma/yazdırma/değiştirme): Ankr RPC, deployer = funder/meter/automation, GAS_TOPUP_MON=0.08, DEMO_MARKET_IDS=3,5, SETTLE_SECONDS=60, harcama sınırı saatte 0,4 MON. Bu işte toplam harcama ≤ 0,4 MON. Deploy cüzdanında ~1,9 MON var; dikkatli ol.
İzinli yollar: apps/api/, packages/shared/src ve packages/shared/mocks (yalnız geriye uyumlu ekleme), test kayıtları. Yasak: apps/web (GPD8 çalışıyor), apps/mcp, contracts/, design/, scripts/, kayıt dosyaları.
Otorite: decisions/S-21-demo-hesap-zenginlestirme.md, S-18, S-16, S-14 (katman kuralı), orchestration/integration/GPD7.md ve GPD9.md (P2), apps/api/README.md.

Gözlem (14:10 canlı, 3 dk demo): pazar 3 havuzunda 251 kWh (referans 34 kWh) → fiyat tabanda; pazar 5 76 kWh → tabanda. Neden: üretim tüketimi çok aşıyor (kullanıcının eklediği 20 kWp panel dahil); tüketicilerin günlük bütçesi 0,02 MON; otomatik alım havuzu boşaltmıyor.

A) Demo hesap zenginleştirme (register use case'inin ardından, identity'den bağımsız bir `onboarding` modülü/uygulama servisi; S-14):
- Kayıt tamamlanınca (gaz yüklemesi başarılıysa) kullanıcının cüzdanıyla zincirde: 1 panel (demo pazarı — kullanıcı seçmediyse 3; kapasite 3–8 kWp arası, kullanıcıya göre deterministik rastgele), satış kuralı (otomatik %70, taban), 1 tüketim noktası (aynı pazar, "Ev", tür home), alım kuralı (consumption, tavan = pazar tavanı, günlük bütçe 0,05 MON), küçük deposit (0,02 MON). GAS_TOPUP_MON bunları karşılamalı (gerekirse 0,08 yeterli mi ölç, gerekirse ayarı README'de güncelle). Zincir işlemi başarısız olursa kayıt yine tamamlanır, cevapta `onboarding.status`.
- Veritabanında simüle 30 günlük geçmiş: her gün 96 dilim; üretim = kapasite × güneş eğrisi × gün katsayısı (bulutlu günler %20–60, deterministik tohumlu rastgele, kullanıcıya özgü); tüketim profili (sabah/akşam tepe); kendi üretiminden öz tüketim, eksik kısmı alım (o günün fiyat eğrisine göre birim fiyat), her gün 1 sertifika (o günün tüketilen yeşil enerjisi). Kayıtlarda `simulated_history = true`; tx hash YOK (null), gezgin bağlantısı yok. Toplu ekleme tek transaksiyonla, hızlı (< 2 sn).
- API: /users/:id ve ilgili listeler simüle geçmişi döner ve her kayıtta `simulated: true` alanı (packages/shared tiplerine opsiyonel ekleme). Kullanıcı yeni panel/tüketim noktası açmaya devam edebilir.
- Mevcut kullanıcılar için CLI: `npm run backfill-demo -- --email <e>` (yalnız simüle geçmiş; zincir işlemi yapmaz).
B) Fiyat dinamiği:
- Simülatör pazar başına tüketimi, o pazardaki toplam panel kapasitesine göre ölçeklesin: günlük toplam tüketim ≈ 1,15 × günlük toplam üretim, gece tüketim > 0, öğlen üretim > tüketim. Yeni panel eklenince tüketim otomatik büyür.
- Otomatik alım, eksik kalan tüketimi havuzdan gerçekten çeker: bütçe ve deposit yetersizse tohum ve onboarding kullanıcılarına makul değer (0,05 MON/gün); otomasyon her pencerede eksik shortfall için alım yapar (kontrat kurallarına uygun).
- Referans arzı ve fiyatın davranışı: bir demo gününde (96 sn) pazar 3'te zincir fiyatının en az bir kez tabandan yukarı çıkıp tekrar düştüğünü hedefle. Gerekirse simülatör tarafında havuza giden payı (satış yüzdesi) tohum kullanıcılarında düşür. Kontrat değişmez.
C) Fiyat geçmişi: price-history her noktada `demoTime` (demo saati) de döndürsün; "bugünün en ucuz demo saati" için GET /markets/:id/price-history?range=demoDay desteği (MCP ne_zaman_alayim için).
Canlı kabul (kısa, ≤ 0,4 MON): yeni bir kullanıcı kaydı → /users/:id'de 1 panel, 1 tüketim noktası, 30 günlük simüle geçmiş, sertifikalar; demo modunu admin ucuyla 2 dakika aç → pazar 3'te PriceChanged olaylarında en az bir yükseliş ve bir düşüş, en az bir otomatik alım; sonra demo modunu kapat. Kanıtları raporda yaz.
Testler (blitz): onboarding (sahte zincir, simüle geçmiş tutarlılığı: üretim gece 0, sertifika günlük), tüketim ölçekleme, price-history demoTime; mimari testi; `python3 scripts/core/test_kaydi.py --amac "GPD10 onboarding ve fiyat dinamiği" -- npm --prefix apps/api test -- --runInBand`; build geçer.
ZORUNLU temizlik: süreçleri kapat; 4104 boş; raporda yaz. Demo modunu açık bırakma.
Teslim: commit'ler "GPD10: ..." + Co-Authored-By; rapor orchestration/runs/GPD10.md (≤ 20 satır). Push yok. Süre hedefi 35 dk.
İzleme: worker `gpd10-demo`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd10-demo --task GPD10 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md)
