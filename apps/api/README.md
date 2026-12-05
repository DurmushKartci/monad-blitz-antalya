# Güneş Payı API

NestJS 10, PostgreSQL + TypeORM, viem. Geliştirme portu **4100**, geliştirme DB `gunes_payi_dev`; Jest yalnız **yerel `gunes_payi_test`** kullanır. `synchronize: true` hackathon içindir.

[Uygulamalar](../README.md) · [Ortak sözleşme](../../packages/shared/README.md)

## Mimari (S-14)

`presentation → application → domain`. Domain ve application içinde Nest, TypeORM veya viem bağımlılığı yoktur. Saf domain varlıkları/kural fonksiyonları, repository ve dış servis portları içeridedir; infrastructure portları uygular. Controller yalnız doğrulanmış DTO'yu kullanım durumuna verir; cevaplar `packages/shared` tipleriyle derlenir.

```text
src/main.ts, app.module.ts
src/shared/{kernel,config,persistence,chain,http}
src/modules/{identity,wallet,market,asset,trading,certificate,account,indexer,simulator,automation,realtime}
  domain/          modeller, kurallar, repository portları
  application/     tek işlemli use case'ler, dışa açılan *.port.ts
  infrastructure/  ORM ve dış servis adaptörleri
  presentation/    controller'lar
  <ad>.module.ts   Symbol port → adaptör bağları
src/cli/{seed,verify-testnet}.ts
test/unit, test/e2e
```

Identity kayıt/giriş/JWT; [onboarding](src/modules/onboarding/README.md) kayıt sonrasında demo varlıkları ve geçmiş; wallet AES-GCM/gaz/imza; market fiyat/pazar; asset panel/bağlantı/kurallar; trading alım/satım/bütçe/gelir/yakma; certificate doğrulama; account kullanıcı okuma modeli; indexer atomik projeksiyon/cursor; simulator sayaç; automation zincir kurallarına uygun ön kontrol; realtime kalıcı SSE tekrar oynatmasıdır.

Modüller dışa açılan application yüzeylerini ve shared/kernel içindeki ortak port sözleşmelerini kullanır; repository'leri dışarı açılmaz. Composition için Nest modülleri `@Global` ve dar `exports` kullanır: modüller arası import döngüsü oluşmaz, use case'ler somut sınıfa bağlanmaz. Aynı tabloyu farklı modüllerin okuması gereken projeksiyon adaptörleri `shared/persistence` kayıt haritasını kullanır. `shared/kernel/projections.ts` bu okuma modelinin saf tip sözleşmesidir. Aynı bağlamın küçük repository işlemleri tek portta tutulur (ör. pazar + fiyat geçmişi); ortak HTTP DTO'ları `shared/http/dto.ts` içindedir.

Yeni modül: saf domain + Symbol repository portunu oluştur; application'da yalnız port arayüzleri alan bir use case yaz; infrastructure adaptörünü ekle; ince controller/DTO'yu bağla; `<ad>.module.ts` factory provider'larında Symbol → adaptör bağını kur ve yalnız gereken application portlarını export et; `AppModule` imports'a ekle. Ağsız bir port sahtesi testi yaz. `test/unit/architecture.spec.ts` çerçeve ve katman ihlalini denetler.

## Çalıştırma

```sh
npm --prefix apps/api ci
createdb gunes_payi_dev   # yalnız veritabanı mevcut değilse
createdb gunes_payi_test  # yalnız veritabanı mevcut değilse
cp apps/api/.env.example apps/api/.env
# .env alanlarını yerel olarak doldur; anahtarları terminale veya Git'e yazdırma.
npm --prefix apps/api run seed
npm --prefix apps/api run start:dev
```

`JWT_SECRET` en az 32 karakter; `WALLET_ENC_KEY` tam 32 bayt hex olmalı. Anahtar üretimi için işletim sisteminin güvenli rastgele kaynağını kullan ve çıktıyı doğrudan ortam dosyasına aktar. Her kullanıcı için viem cüzdanı, bcrypt şifre özeti ve rastgele IV kullanan AES-256-GCM şifreli özel anahtar saklanır. Özel alanlar varsayılan DB seçimlerine ve hiçbir HTTP cevabına girmez. Şifreler bcrypt'in 72 bayt sınırını aşamaz.

Tüm bayraklar kapalıyken kontrat, RPC veya fonlayıcı gerekmeksizin `GET http://localhost:4100/markets` veritabanından `{ "markets": [] }` döner. Gerçek zincir akışı GPD3 ABI/deployment dosyalarını doğrudan kullanır; imzacıları yerel ortamda tanımla. Uygulama herkese açık demo sunucusuna bu lane'den yayınlanmaz.

```sh
npm --prefix apps/api run build
npm --prefix apps/api start
python3 scripts/core/test_kaydi.py --amac "Backend: auth, şifreleme, fiyat" -- npm --prefix apps/api test -- --runInBand
npm --prefix apps/api run seed
```

## Ortam

| Değişken | Kullanım |
|---|---|
| DATABASE_URL | PostgreSQL URL; varsayılan `postgresql://localhost:5432/gunes_payi_dev` |
| JWT_SECRET / WALLET_ENC_KEY | JWT imzası / emanetli anahtar şifrelemesi; boş bırakılamaz |
| RPC_URL / CHAIN_ID | Monad testnet RPC / varsayılan 10143 |
| CONTRACT_ADDRESS / DEPLOY_BLOCK | İndekslenecek kontrat / ilk blok; boşsa `packages/shared/abi/deployment.json` |
| FUNDER_PRIVATE_KEY / GAS_TOPUP_MON | Yeni cüzdana fon gönderici / varsayılan 0.08 MON (demo onboarding dahil) |
| METER_PRIVATE_KEY / AUTOMATION_PRIVATE_KEY | Yetkili sayaç ve otomasyon imzacıları |
| SECONDS_PER_SLOT / SETTLE_SECONDS | Varsayılan 1 saniye/sanal 15 dakika ve 30 saniye/zincir mutabakatı |
| INDEXER_ENABLED / DEMO_AUTOSTART / ADMIN_TOKEN | İndeksleyici / demo otomatik başlatma varsayılan kapalı; yönetici uçları için token |
| CORS_ORIGIN | İzinli web origin; virgülle birden fazla origin, varsayılan localhost:3000 |
| SEED_PASSWORD | Dört demo kullanıcısının şifresi; yalnız seed için, en az 8 karakter |
| PORT | Varsayılan 4100 |
| MON_SPEND_LIMIT_PER_HOUR / MON_SPEND_LIMIT | Kalıcı saatlik gaz + transfer üst sınırı varsayılan 3 MON; eski limit tanımlıysa daha küçük olan uygulanır |

`.env` yoksa süreç ortamı kullanılabilir. Testler `.env` yüklemez; `NODE_ENV=test` altında uzak sunucu veya `gunes_payi_dev` URL'si reddedilir. Şifreli anahtarların çözülmesi için aynı WALLET_ENC_KEY korunmalıdır.

## HTTP ve SSE

Girdi ve çıktılar [`packages/shared/src/api.ts`](../../packages/shared/src/api.ts) ile tip denetiminden geçer. JWT: `Authorization: Bearer <accessToken>`. Hatalar `{error:{code,message}}`; RPC veya imzacı ayrıntısı gösterilmez.

| Uç | Yetki / sonuç |
|---|---|
| POST /auth/register | email, password ≥ 8, name; JWT + kullanıcı + gaz fonlama sonucu |
| POST /auth/login | email, password; JWT + kullanıcı |
| GET /me | JWT; yalnız kullanıcının açık profil alanları |
| GET /markets | Veritabanından pazar listesi |
| GET /markets/:id | Pazar, paneller, bağlantılar, fiyat geçmişi, son alımlar |
| GET /markets/:id/price-history?range=24h | Son 24 saat; 24h veya demoDay (demo takvim günü) |
| GET /users/:id | JWT; yalnız kendi hesabı, zincir bakiyeleri/payları ve DB geçmişi |
| GET /certificates/:no | Açık sertifika sorgusu |
| GET /events?marketId=… | SSE; `Last-Event-ID` veya `lastEventId` ile kalıcı tekrar |
| POST /panels, /connections | JWT; kontrata kayıt + kural, tx + oluşan varlık |
| PUT /panels/:id/rule, /connections/:id/rule | JWT + sahiplik; tx + varlık |
| POST /buy, /sell, /claim, /deposit, /withdraw, /retire | JWT; tx + sözleşmedeki ilgili sonuç |

İşlem tamamlanması beklenir, sonra ilgili bloğa kadar indekslenip cevap verilir. Panel/bağlantı eklemek iki zincir işlemidir (kayıt + kural); dönen tx kural işlemidir. İkinci işlem başarısızsa ilk kayıt zincirde kalır; Hesabım'dan kural tekrar verilebilir. İşlem hash'i alındıktan sonra yanıt gecikirse aynı isteği körlemesine yinelemek yerine hesap/geçmiş kontrol edilir.

## İndeksleme ve demo

İndeksleyici saniyede bir, en çok 1.000 blokluk parçalar okur; RPC reddederse desteklenen küçük aralığı aynı tarama boyunca korur; RPC aralığı reddederse tek bloğa kadar küçültür. Her parça, projeksiyonlar + SSE arşivi + son blok olarak tek DB transaction'ında yazılır. Yeniden başlatma son bloktan devam eder; `block:logIndex` kalıcı SSE kimliğidir. Aynı süreçte sorgu sonrası canlı akışa geçişte olay kaybı/tekrarı engellenir. SSE geçmişi 500 olaylık sayfalarla akışa aktarılır. Yeniden zincirden kurmada kullanıcı/cüzdan kayıtlarını ve panel/bağlantı görünen adlarını korumak gerekir; adlar kontratta bulunmaz. Zincir reorg geri alma bugün yoktur.

Simülatör tüm onaylı panel ve bağlantıları global demo saatinde zincir dışında ölçer. Saat 07:00 UTC'den başlar; 96 gerçek saniyede bir sanal gün geçer. Pending Wh her gerçek saniyede büyür; her 30 saniyede panel/bağlantı başına değişmez toplam zincire yazılır. Fiyat tahmini satış yüzdesi ve minimum fiyat kurallarını dikkate alır; zincir fiyatı ve öngörü ayrı alanlardır. Başarısız mutabakat payloadları DB'de kalır; yeniden başlatma bunları aynı slot ile tekrar dener.

Seed iki pazarı ve Ayşe, Mehmet, Elif, Can demo kullanıcılarını kurar. Yeni kullanıcıların onaylı varlıkları da otomatik katılır. Seed bir kurulum işlemidir; demo saati kapalıyken otomatik simülasyon ve alım gönderilmez. Kullanıcının elle yaptığı işlemler anında zincirde çalışır.

### Gerçek testnet denemesi

`npm --prefix apps/api run verify:testnet` derlenmiş uygulamayı 4100'de açar; yalnız bu süreç için 0,5 MON üst sınırı ve geçici admin token kullanır, iki mutabakat penceresini ölçer, HTTP /clock ve /markets/1 örneklerini, /admin/spend çıktısını ve zincir olaylarını `apps/api/evidence/testnet.json` içine yazar; finally bloğunda saati durdurup bütün kaynaklarını kapatır. Token/anahtar yazdırılmaz. Fiyat tabandaysa arz artarken değişmeden kalması beklenir; sayısal fiyat hareketi bu durumda ileri sürülmez. Kanıtı yeniden zincir harcaması yapmadan denetlemek için build sonrası `node apps/api/dist/apps/api/src/cli/verify-testnet.js --evidence apps/api/evidence/testnet.json`.

## Entegrasyon notları

- ABI yalnız `packages/shared/abi/GunesPayi.json` dosyasından okunur (elle yazılmış yedek ABI kaldırıldı). Adres `CONTRACT_ADDRESS`, ilk blok `DEPLOY_BLOCK` (boş veya 0 ise) yoksa `deployment.json`'dan gelir.
- Kontrat custom error'ları (`Unauthorized`, `PriceLimit`, `BudgetLimit`, `ModeLimit`, `InsufficientDeposit`, `InsufficientPool`, `DuplicateReading`, `NothingToClaim`, `ERC1155InsufficientBalance` …) [contract-errors.ts](src/shared/chain/contract-errors.ts) içinde Türkçe `{error:{code,message}}`'a çevrilir; gaz yetersizliği `INSUFFICIENT_GAS`.
- Otomasyon zincirdeki sınırları okur: consumption modunda `outstandingShortfall` (aşan istek `ModeLimit`), UTC gününe göre `dailySpent`/`dailyBoughtWh`, `deposits`, havuz arzı ve fiyat. Havuz payı `positions` + `pools` epoch'u ile hesaplanır; boşalmış epoch'taki pay 0 gösterilir.
- Aynı adresten gönderimler yerel nonce sayacıyla sıralanır (RPC'nin pending sayısı gecikebiliyor).
- Shared RegisterResponse başarılı fonlamayı varsayar: başarısız topup'ta `tx.hash`/`explorerUrl` boş, `gasFunding` sıfırdır; ek `gasTopup.status=failed` alanı nedeni belirtir. Başarılı işlem uydurulmaz. Shared sözleşmesinde bu durumun açık tipi eksiktir.
- Kontrat deposit'i bağlantı başına değil kullanıcı başına tutar. Her bağlantıda aynı ortak bakiye gösterilir; kural gövdesindeki deposit bir yatırma talimatı değildir. Yatırma/çekme ayrı uçlardandır.
- Elle retire kontratı connectionId almaz; verilen bağlantı sahiplik/pazar için doğrulanır, zincirin döndürdüğü sertifika bağlantısı null korunur.
- ERC-1155 değiştirilebilir birimlerinin belirli üretim okumasına köken bağı kontratta yoktur; `originReadings` boş kalır. Sahte köken eklenmez.
- Varlıkların para ve kural alanları JSONB'de ortak tiplerin kesin wei değerleriyle saklanır; okuma/trade iç alanları HTTP'ye çıkarılmaz. Ek `server_events` tablosu SSE tekrarını, `wallet_budgets` tablosu ortak otomasyon bakiyesini sağlar.

## S-16 hibrit demo saati

[Clock modülü](src/modules/clock/README.md). `GET /clock`; `POST /admin/demo/start`, `POST /admin/demo/stop` ve `GET /admin/spend` için `x-admin-token: ADMIN_TOKEN`. Token yoksa yönetici uçları kapalıdır. `DEMO_AUTOSTART=false` ile saat ve bütün otomatik zincir yazımları kapalı başlar. `SECONDS_PER_SLOT=1`, `SETTLE_SECONDS=30`, `MON_SPEND_LIMIT_PER_HOUR=3`, `GAS_TOPUP_ENABLED=true`, `GAS_TOPUP_MON=0.08` güvenli varsayılanlardır. Eski SLOT_SECONDS/SIMULATOR_ENABLED/AUTOMATION_ENABLED hibrit scheduler tarafından kullanılmaz. Kayıt IP başına 5/dakika ile sınırlıdır; proxy başlığına güvenilmez.

Tüm onaylı paneller/bağlantılar her 15 sanal dakikada pending_readings biriktirir. Değişmez mutabakat payloadları receipt belirsizliğinde aynı zincir slotuyla tekrar denenir; DuplicateReading başarıdır. Bir penceredeki hata sonraki mutabakata kalır. Tick zincir receiptlerini beklemez. `spend_ledger` gönderim öncesi üst sınır rezervasyonunu ve kesin gaz/değer ücretini tutar; belirsiz gönderimler ihtiyatla rezervde kalır. /admin/spend alanları kesin wei olarak lastHourWei ve totalWei döner. MON_SPEND_LIMIT varsa saatlik sınırın daha küçüğü uygulanır (canlı deneme: 0.5). Sınır aşılacaksa demo durur ve demoStopped SSE uyarısı yayınlanır. Aynı DB/imzacı için yalnız tek API süreci çalıştırılır.

[Canlı kanıtlar](evidence/README.md).

API ts-node çalıştırıcısı, shared kaynaklarını yerel moduleTypes ayarıyla CommonJS olarak yükler; shared paketinin ESM sözleşmesi değişmez. `node apps/api/test/module-load.cjs` seed/start:dev kaynak modül yüklemesini ağsız denetler.

## S-18 fiyat dinamiği

`DEMO_MARKET_IDS=3,5` yalnız seçili pazarları listeler ve simülatör/otomasyon o pazarlarda çalışır. Değişken yoksa `deployment.json.demoMarkets` kullanılır; eski varlıklar silinmez. `npm run demo:markets` iki yeni pazarı idempotent kurar; `npm run seed` dört kullanıcının yeni pazarlardaki eksik panel, bağlantı, kural ve ortak deposit'ini tamamlar. Elif'in paneli OSB'dedir; Ayşe'nin 6+4 kWp panelleri sitededir. Referans arz = günlük üretim × %80 satış × 30/56 gündüz dilimi: 34.368 ve 20.622 Wh. Tüketim pazar başına günlük üretimin %115'sidir; tür ağırlıkları home/shop/facility = 1/3/10 ve sabah/akşam tepeleri kullanılır. Kontrat önce kullanıcının kendi enerji bakiyesini yakar, sonra shortfall biriktirir; otomasyon shortfall, havuz, zincir kuralı, bütçe, deposit ve güncel fiyatı sınırlar. Gün UTC blok zamanından alınır.

RPC istekleri süreç başına 400 ms aralıklıdır. Birincil RPC hata verirse `RPC_FALLBACK_URL` (varsayılan [dRPC Monad testnet](https://blog.drpc.org/drpc-adds-support-for-monad-rpc/)) kullanılır. Gaz tahmininin tavanı bakiyenin maksimum ücretle karşılayabileceği gaz ve 1.000.000 ile sınırlanır; tahmin edilen gaz ve harcama koruması gönderimde korunur. `npm run verify:prices` 4100 üzerinde en az dört pencereyi, fiyatın iki yönde hareketini, iki otomatik alımı, sertifikayı ve `/admin/spend` çıktısını ölçer; bütün kaynakları finally içinde kapatır. Bu GPD7 kabul komutu önceden kayıtlı GPD5 toplamını taban alır; genel amaçlı harcama ölçümü değildir.

## S-21 demo onboarding ve GPD10

`POST /auth/register` opsiyonel `marketId` alır (varsayılan `3`). Başarılı gaz yüklemesinden sonra bağımsız onboarding servisi kullanıcı imzasıyla 3–8 kWp panel, %70 otomatik satış, Ev bağlantısı, 0.05 MON/gün consumption kuralı ve 0.02 MON ortak deposit kurar. Bunlar beş gerçek zincir işlemidir. `onboarding.status=success|failed|skipped`; bir zincir adımı başarısız olsa bile hesap/JWT döner, tamamlanmış zincir adımları kalır. Günlük bütçe kontrattaki gerçek UTC gününe aittir; demo gününde sıfırlanmaz.

Son 30 tamamlanmış UTC günü: 2.880 üretim + 2.880 tüketim dilimi, öz tüketim sonrası eksik enerji alımları ve günlük 30 sertifika. Kullanıcı/tarih tohumlu bulut ve sabah/akşam tüketim eğrileri kullanılır. Tek DB transaction'ında toplu eklenir. ORM `simulated` alanı DB'de `simulated_history` olarak tutulur. DB'de zincir referansları null'dır; API simüle kaydında `simulated: true` vardır ve `tx`/`blockNumber` alanları hiç gönderilmez. Bunlar zincir bakiyesini/arzı değiştirmez.

`GET /users/:id`: en son 96 ayrı dilim (bir panel + bir bağlantı için 192 okuma), son 50 alım ve son 30 sertifika; 30 günün `dailySummaries` günlük üretim/tüketim/alım kWh, hacim ağırlıklı ortalama MON/kWh fiyatı ve sertifika sayısı. Günlük özetin kaynaklarından biri simüle ise `simulated: true` ile işaretlenir. Günlük özetler DB'de gruplanır; 5.760 dilim HTTP cevabına taşınmaz. Eski zincir dizileri `readings`, `recentTrades`, `certificates` ve zorunlu TxRef tipleri korunur. Simüle kayıtlar opsiyonel `simulatedHistory.{readings,recentTrades,certificates}` içindedir; yeni arayüzler bu alanı açıkça simüle olarak gösterir. Limitler iki kayıt türünün birleşimine uygulanır. En yeni dilimler güncel ölçüm yoksa son tamamlanmış güne aittir; bugünün gerçek ölçümü diye sunulmaz. Simüle sertifikalar bu alan üzerinden okunur; zincir sertifikası doğrulama ucu bunları kabul etmez.

`npm run backfill-demo -- --email <e>` mevcut aynı pazardaki ilk panel/bağlantı için yalnız geçmiş ekler, zincire yazmaz. Aynı kullanıcıda tekrar çalıştırma ilk ayı korur; farklı tarihte de çoğaltmaz. Tohum kurulumu tüketici bütçe/deposit'ini 0.05 MON'a, tohum panel satışını %40'a getirir; yeni normal hesapların satış kuralı %70'tir. `npm run seed` mevcut kuralları da günceller; canlı kabul bu ek harcamayı otomatik yapmaz.

Yeni fiyat noktaları kaydedilmiş `demoTime` taşır. `/markets/:id/price-history?range=demoDay` global saatin bugünkü 00:00–şimdiki demo saati arasını seçer. `24h` gerçek zaman aralığıdır. Önceki zincir noktalarının demo saati bilinmiyorsa `null` döner; geçmişe demo saati uydurulmaz. İleriye fiyat tahmini bu uçta üretilmez.

`npm run verify:onboarding`: yalnız 4104'te kayıt → hesap geçmişi → 120 saniye demo; kalıcı 0.4 MON sınırı, `finally` ile demo/scheduler/API kapatma ve [canlı kanıt](evidence/gpd10-testnet.json). İlk indeksleme salt okunurdur. Bu koşuda 0.08 MON yükleme yeterliydi: beş kullanıcı işleminin gazı 0.0437741 MON ve deposit 0.02 MON, kalan 0.0162259 MON. Gerçek gaz fiyatı değişebilir. Aynı görev DB'sindeki önceki harcama varken komut yeni yazıma başlamaz.

Mutabakat bir pazardaki üretim/tüketim toplamlarını yazıp o pazarın otomatik alımını çalıştırır, sonra diğer pazara geçer; yavaş RPC tüm otomasyonu en sona itmez. `npm run verify:onboarding -- --auto-only` yalnız mevcut GPD10 görev harcamasının kalanıyla pazar 3'te tek ek otomasyon turu dener, sayaç/zamanlayıcı çalıştırmaz; ilk başarısız iki dakikalık kabulün durumunu değiştirmez. Ek kanıt `gpd10-autobuy.json` içindedir ve ikinci kez çalıştırılması engellenir.

### GPD10 düzeltme kabulü

`npx ts-node src/cli/verify-gpd10-revision.ts` (apps/api içinden): 4104, admin start/stop, SETTLE_SECONDS=60; önceki kalıcı harcamayı silmeden bu tur için rezervler dahil ayrı 0.5 MON sınırı. En az dört tamamlanmış mutabakat penceresi ve 240 slot bekler; bütçe dolarsa durur. Mevcut kanıt varken tekrar zincire yazmaz. `--collect` yalnız 5 Aralık düzeltme koşusunun kalıcı ledger ve receiptlerini geri okur.

[Düzeltme kanıtı](evidence/gpd10-revision.json): pazar 3'te fiyat düştü ve yükseldi, üç autoBuy (56.662 kWh); 167 slotta 0.4706948 MON ile harcama koruması durdurdu. Bir pencere tamamen, ikincisi kısmen yazıldı; dört pencere kabulü **BLOCKED**. Başlangıçtaki eski batch/pending sayaç yükü 531.865 kWh idi; bu yükü silmek yerine zincire mutabık kılmak maliyeti artırdı. Kalan 0.0293052 MON dört pencereye yetmez; yeniden koşulmadı. İlk koşunun cwd kaynaklı kanıt dosyası yazma hatasından sonra salt okunur receipt toplama yapıldı; demo/API zaten kapalıydı. Düzeltme aracı artık kanıt yolunu açıkça apps/api/evidence altında çözer.

`PENDING_MAX_WINDOWS` (varsayılan `2`, pozitif tam sayı): mutabakatta yalnız son N tamamlanmış pencere gönderilir; eski pending/batch kayıtlar silinmeden `expired` olur. Demo yeniden başlarken mevcut pencereden eski bekleyenler de `expired` olur.
