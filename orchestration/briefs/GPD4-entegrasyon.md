# Lane brief — entegrasyon turu

Görev: GPD4 — Backend'i deploy edilmiş gerçek kontrata bağlamak ve Monad testnet'te uçtan uca çalıştırmak.
Rol: yazar (implementer). Model: Claude Opus 5.5 (claude-opus-5-5), high. Workspace: .worktrees/lane-gpd4 (lane/gpd4, main'in üzerine alındı; son commit f058e9f).
Ana brief: orchestration/briefs/GPD4.md (izinli ve yasak yollar aynı: yalnız apps/api/, apps/README.md).

Durum: Kontrat GPD3 main'de ve testnet'te: packages/shared/abi/GunesPayi.json (ABI), packages/shared/abi/deployment.json (adres 0x3a36…d0fB, deployBlock, pazar 1 ve 2). Kabul notları (orchestration/integration/GPD3.md): setSellRule/SellRuleSet alanı `automatic`; ConnectionKind sırası home/shop/facility; consumption modunda autoBuy birikmiş shortfall'ı aşamaz (ModeLimit); günlük bütçe/hedef bağlantı başına, UTC gün; ek olaylar MeterSet, AutomationSet, Shortfall; meter ve automation adresi = deployer.
`apps/api/.env` yönetici tarafından hazırlandı (Git dışında, 0600; FUNDER/METER/AUTOMATION anahtarı deployer, DB gunes_payi_dev, INDEXER açık, SIMULATOR ve AUTOMATION kapalı). İçeriğini okuma, yazdırma, değiştirme; uygulama dotenv ile okusun. Değişken eklemen gerekirse README ve .env.example'a yaz, raporda söyle.

Yapılacaklar:
1. abi.fallback.ts yerine packages/shared/abi/GunesPayi.json'u kullan (fallback'i kaldır); adres ve deployBlock env'den (yoksa deployment.json). İşlev ve olay imzalarını gerçek ABI ile karşılaştır, uyumsuzlukları düzelt (automatic, enum sıraları, Shortfall olayı, ModeLimit hata adı ve Türkçe mesajı).
2. Kontrat hata seçicilerini (custom error) Türkçe `{error:{code,message}}`'a çevir.
3. `npm run seed` gerçek testnet'te: dört demo kullanıcı kayıt akışıyla (gaz MON'u funder'dan), panel/bağlantı kayıtları, satış ve alım kuralları, tüketicilere küçük deposit (toplam MON harcaması ≤ 1 MON; funder bakiyesi ~6,4 MON). Tekrar çalıştırılınca var olanı atlasın (idempotent).
4. Uçtan uca kısa deneme (gerçek testnet, birkaç dilim): SIMULATOR_ENABLED=true ve AUTOMATION_ENABLED=true ile API'yi başlat, ~3–4 dilim (SLOT_SECONDS'ı komut satırı env ile 15 yap) bekle; indeksleyicinin Produced/PoolDeposit/PriceChanged/Consumed/Bought/CertificateIssued olaylarını yazdığını, GET /markets/1 fiyat ve arzın değiştiğini, GET /users/:id bakiyelerini, en az bir otomatik alım ve bir sertifika oluştuğunu doğrula; sonra simülatörü ve sunucuyu kapat. Gaz için simülatör yalnız tohum kullanıcılarının panel/bağlantılarını işler; işlem başına harcamayı raporda yaz.
5. README: gerçek çalıştırma sırası (seed → start), demo için önerilen SLOT_SECONDS ve gaz tahmini.
Testler (blitz): mevcut Jest testleri geçmeye devam etsin; komut `python3 scripts/core/test_kaydi.py --amac "Backend testleri (entegrasyon)" -- npm --prefix apps/api test -- --runInBand`. Uçtan uca denemenin çıktısını (işlem hash'leri, sayılar) raporda yaz; ayrı uzun test yazma.
Teslim: commit "GPD4: gerçek kontrata bağlama ve testnet uçtan uca" + Co-Authored-By; orchestration/runs/GPD4.md'ye "Entegrasyon" bölümü (≤ 20 satır). Push yapma. Süre hedefi: 25 dakika.
İzleme: worker `gpd4-backend`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd4-backend --task GPD4 --model "claude-opus-5-5" --effort high --step 3 --durum bekliyor --olay "entegrasyon teslim edildi"`.
