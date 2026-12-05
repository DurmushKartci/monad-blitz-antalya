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

Identity kayıt/giriş/JWT; wallet AES-GCM/gaz/imza; market fiyat/pazar; asset panel/bağlantı/kurallar; trading alım/satım/bütçe/gelir/yakma; certificate doğrulama; account kullanıcı okuma modeli; indexer atomik projeksiyon/cursor; simulator sayaç; automation zincir kurallarına uygun ön kontrol; realtime kalıcı SSE tekrar oynatmasıdır.

Modüller yalnız dışa açılan application portlarını kullanır; repository'leri dışarı açılmaz. Composition için Nest modülleri `@Global` ve dar `exports` kullanır: modüller arası import döngüsü oluşmaz, use case'ler somut sınıfa bağlanmaz. Aynı tabloyu farklı modüllerin okuması gereken projeksiyon adaptörleri `shared/persistence` kayıt haritasını kullanır. `shared/kernel/projections.ts` bu okuma modelinin saf tip sözleşmesidir. Aynı bağlamın küçük repository işlemleri tek portta tutulur (ör. pazar + fiyat geçmişi); ortak HTTP DTO'ları `shared/http/dto.ts` içindedir.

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
| FUNDER_PRIVATE_KEY / GAS_TOPUP_MON | Yeni cüzdana fon gönderici / varsayılan 0.05 MON |
| METER_PRIVATE_KEY / AUTOMATION_PRIVATE_KEY | Yetkili sayaç ve otomasyon imzacıları |
| SLOT_SECONDS / DEMO_DAY_MINUTES | Varsayılan 10 saniye/dilim ve 16 dakika/demo günü; testnet demosu için 15 önerilir (64 dilim) |
| INDEXER_ENABLED / SIMULATOR_ENABLED / AUTOMATION_ENABLED | Yalnız `true` açar; varsayılan kapalı |
| CORS_ORIGIN | İzinli web origin; virgülle birden fazla origin, varsayılan localhost:3000 |
| SEED_PASSWORD | Dört demo kullanıcısının şifresi; yalnız seed için, en az 8 karakter |
| PORT | Varsayılan 4100 |
| MON_SPEND_LIMIT | Süreçteki bütün imzacılar için transfer + gaz üst sınırı; varsayılan 1 MON, işlem öncesi ayrılır |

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
| GET /markets/:id/price-history?range=24h | Son 24 saat; yalnız 24h desteklenir |
| GET /users/:id | JWT; yalnız kendi hesabı, zincir bakiyeleri/payları ve DB geçmişi |
| GET /certificates/:no | Açık sertifika sorgusu |
| GET /events?marketId=… | SSE; `Last-Event-ID` veya `lastEventId` ile kalıcı tekrar |
| POST /panels, /connections | JWT; kontrata kayıt + kural, tx + oluşan varlık |
| PUT /panels/:id/rule, /connections/:id/rule | JWT + sahiplik; tx + varlık |
| POST /buy, /sell, /claim, /deposit, /withdraw, /retire | JWT; tx + sözleşmedeki ilgili sonuç |

İşlem tamamlanması beklenir, sonra ilgili bloğa kadar indekslenip cevap verilir. Panel/bağlantı eklemek iki zincir işlemidir (kayıt + kural); dönen tx kural işlemidir. İkinci işlem başarısızsa ilk kayıt zincirde kalır; Hesabım'dan kural tekrar verilebilir. İşlem hash'i alındıktan sonra yanıt gecikirse aynı isteği körlemesine yinelemek yerine hesap/geçmiş kontrol edilir.

## İndeksleme ve demo

İndeksleyici saniyede bir 100 blokluk parçalar okur; RPC aralığı reddederse tek bloğa kadar küçültür. Her parça, projeksiyonlar + SSE arşivi + son blok olarak tek DB transaction'ında yazılır. Yeniden başlatma son bloktan devam eder; `block:logIndex` kalıcı SSE kimliğidir. Aynı süreçte sorgu sonrası canlı akışa geçişte olay kaybı/tekrarı engellenir. SSE geçmişi 500 olaylık sayfalarla akışa aktarılır. Yeniden zincirden kurmada kullanıcı/cüzdan kayıtlarını ve panel/bağlantı görünen adlarını korumak gerekir; adlar kontratta bulunmaz. Zincir reorg geri alma bugün yoktur.

Simülatör her dilimde 06–20 güneş eğrisi + bulut katsayısı, sabah/akşam tüketim tepesi kullanır. Simülasyon dilimi DB'de korunur; varsayılan her dilim 15 sanal dakikadır. Tek imzacı işlemleri adres bazında sıraya alınır ve receipt beklenir. Bu nonce garantisi tek API süreci içindir; aynı anahtarla ikinci bir süreç başlatılmaz. Otomasyon eksik tüketim veya günlük hedef için arz/fiyat/bütçe kontrolünden sonra gönderir; son otorite kontrat kurallarıdır. Reddedilen işlem sır açığa çıkarmadan loglanır.

Seed zincir olaylarından iki pazarı yükler; Ayşe (2 panel), Mehmet (tüketici), Elif (panel + bağlantı), Can (iki pazarda bağlantı), satış kuralı (otomatik %80, taban fiyat), alım kuralı (consumption, tavan fiyat, günlük 0,002 MON) ve cüzdan başına 0,005 MON deposit oluşturur. Kullanıcı başına gereken gaz (işlem × 150k gas × gaz fiyatı × 1,2) funder'dan tamamlanır. Tekrar çalıştırmada mevcut kullanıcı, panel, bağlantı, kural ve deposit atlanır; hiç işlem gönderilmez. Simülatör yalnız bu dört tohum kullanıcısının panel/bağlantılarını ölçer (gaz sınırı); otomasyon kuralı açık tüm bağlantılara uygulanır.

### Gerçek testnet çalıştırma sırası

```sh
npm --prefix apps/api run build
npm --prefix apps/api run seed      # bir kez; tekrar güvenli
SIMULATOR_ENABLED=true AUTOMATION_ENABLED=true INDEXER_ENABLED=true SLOT_SECONDS=15 npm --prefix apps/api start
```

Komut satırı değişkenleri `.env` değerlerinin önüne geçer. Demo için **SLOT_SECONDS=15** önerilir: bir dilimde 7 sayaç işlemi + 0–3 otomatik alım sıralı gönderilir (~8–12 sn); 10 sn dilim taşar ve atlanır. İlk dilim yeni bir demo gününün 07:00'sinden başlar.

Gaz (Monad gaz limitini ücretlendirir, ~102 gwei ile ölçüldü): sayaç/otomasyon işlemi başına ~0,01 MON, dilim başına ~0,07–0,1 MON, yani dakikada ~0,3–0,4 MON (SLOT_SECONDS=15). Seed bir kez ~0,33 MON (4 kullanıcı gazı + 0,015 MON deposit). Funder = meter = automation (deployer) olduğu için demo süresini bakiyeye göre sınırlayın; simülatörü demo dışında kapalı tutun. Her dilimden sonra log toplam işlem ve gaz harcamasını yazar.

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

## Sınırlı canlı doğrulama

`npm --prefix apps/api run verify:testnet` gerçek API'yi açar, `SLOT_SECONDS=15` ile üç tamamlanmış dilimi bekler, `/markets/1` fiyat/arz örneklerini ve altı olay türünün yeni projeksiyonlarını doğrular; en az bir otomatik alım ve sertifika arar. Sistem gönderim sınırı 0,5 MON'dur; en fazla 105 saniye bekler ve kendi sunucusunu kapatır. 4100 kullanımdaysa `PORT=4101` gibi boş, kaydedilmiş bir port seçilir. Başka API sürecinin aynı imzacıyla sayaç/otomasyon göndermediğinden emin olun.

`evidence/seed.json` ve `evidence/testnet.json` yalnız açık zincir verisini, işlem hash'lerini, gazı ve HTTP örneklerini saklar; sır veya ortam çıktısı içermez. Seed tekrarında işlem sayısı sıfır olmalıdır. Harcama muhasebesi transferleri ve alıcı cüzdandaki sonraki gazı birlikte saydığı için muhafazakârdır. Monad'da ücretlendirilen gönderim gaz limiti kullanılır.
