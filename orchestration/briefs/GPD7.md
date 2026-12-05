<!-- roku-record type=brief id=GPD7 -->
# Lane brief

Görev: GPD7 — Demoda fiyatın gün içinde hareket etmesini sağlamak (S-18): otomatik alımı canlıda çalışır hâle getirmek, demo ölçeğinde iki yeni pazar açmak, tohumu bu pazarlara taşımak, simülatörde tüketimi üretimle dengelemek.
Rol: yazar (implementer). Model: codex gpt-6.1-sol, high. Workspace: .worktrees/lane-gpd7 (lane/gpd7, main'den; GPD4 onion + GPD5 demo saati birleşik).
Port / DB: API 4100 (panoda kayıtlı); `gunes_payi_dev`. `apps/api/.env` yönetici tarafından hazırlandı (Git dışında, 0600; okuma/yazdırma/değiştirme): deployer = funder/meter/automation; DEMO_AUTOSTART=false; ADMIN_TOKEN tanımlı; harcama sınırı saatte 1,2 MON. Deploy cüzdanında ~2,8 MON var. Bu işte toplam harcama ≤ 0,8 MON.
İzinli yollar: apps/api/, packages/shared/abi/deployment.json (yalnız yeni pazarları ekle; adres değişmez), test kayıtları. Yasak: contracts/ (kontrat değişmez), apps/web, packages/shared/src ve mocks, design/, scripts/, kayıt dosyaları.
Otorite: decisions/S-18-fiyat-dinamigi-hizli-yol.md, S-16, S-14 (katman kuralı), orchestration/integration/GPD3.md (kontrat kuralları: autoBuy yalnız automation; mod consumption'da birikmiş shortfall'ı aşamaz → ModeLimit; günlük bütçe bağlantı başına UTC gün; deposit yeterli olmalı; fiyat ≤ maxPrice), orchestration/integration/GPD5.md (canlı autoBuy "RPC/gönderim reddi" ile doğrulanmadı), orchestration/runs/GPD5.md, apps/api/evidence/testnet.json.

Yapılacaklar:
1. autoBuy teşhisi: neden reddedildiğini zincirden bul (eth_call ile simüle et, revert nedeni: ModeLimit, BudgetExceeded, InsufficientDeposit, PriceAboveMax, arz yetersiz, gaz tahmini vb.) ve backend tarafında düzelt (doğru miktar = min(birikmiş shortfall, havuz arzı, bütçe/fiyat), doğru bağlantı/kullanıcı, kontrattan okunan güncel fiyat ve kural). Teşhisi raporda tek paragrafla yaz.
2. Demo pazarları: deployer ile iki yeni pazar oluştur — "Güneşli Konut Sitesi" (site) ve "Antalya OSB" (osb) — adları aynı, fiyat parametreleri demo ölçeğinde: bir 30 sn'lik pencerede tipik havuza giriş ≈ referans arz olacak şekilde (simülatör üretimine göre hesapla ve gerekçesini yaz); ref 0,001 MON/kWh, floor 0,0003, cap 0,003 (wei/kWh). deployment.json'a `demoMarkets` olarak ekle; backend yalnız DEMO_MARKET_IDS (env, varsayılan deployment.json'daki demoMarkets) pazarlarını listeler, eski 1 ve 2 gizlenir.
3. Tohum: `npm run seed` dört demo kullanıcının panel/bağlantılarını yeni pazarlarda açar (eskiler kalır, kullanılmaz), kuralları ve deposit'leri ayarlar (consumption modu, maxPrice = cap, makul günlük bütçe); idempotent.
4. Simülatör dengesi: günlük toplam tüketim ≈ 1,2 × günlük üretim; tüketim sabah ve akşam tepe, gece taban; üretim öğlen tepe. Kullanıcıların kendi bakiyesi önce yakılır, eksik shortfall otomasyonla havuzdan alınır → gece havuz boşalır, fiyat yükselir; öğlen dolar, fiyat düşer. Saf fonksiyon olarak (simulator domain), birim testiyle.
5. Canlı kabul (kısa): demo modunu admin ucuyla aç, en az 4 mutabakat penceresi (≈2 dk = 1 demo günü üstü), sonra kapat. Kanıt: yeni pazarda zincir fiyatının en az bir kez yükselip en az bir kez düştüğü (PriceChanged olayları), en az iki başarılı autoBuy (Bought isAuto=true), sertifika. Harcamayı /admin/spend ile raporla.
6. ZORUNLU temizlik: başlattığın her süreci kapat; `lsof -nP -iTCP:4100 -sTCP:LISTEN` boş; raporda yaz.
Testler (blitz): autoBuy miktar hesabı, tüketim/üretim dengesi, DEMO_MARKET_IDS filtresi; `python3 scripts/core/test_kaydi.py --amac "GPD7 fiyat dinamiği" -- npm --prefix apps/api test -- --runInBand`; build geçer; mimari testi geçer.
Teslim: commit'ler "GPD7: ..." + Co-Authored-By; rapor orchestration/runs/GPD7.md (≤ 20 satır: teşhis, yeni pazar no'ları, fiyat hareketi kanıtı, autoBuy hash'leri, harcama). Push yapma. Süre hedefi 30 dk.
İzleme: worker `gpd7-fiyat`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd7-fiyat --task GPD7 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md)
