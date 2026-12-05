# Güneş Payı API

NestJS 10, PostgreSQL + TypeORM, viem. Geliştirme portu **4100**, geliştirme DB `gunes_payi_dev`; Jest yalnız **yerel `gunes_payi_test`** kullanır. `synchronize: true` hackathon içindir.

[Uygulamalar](../README.md) · [Ortak sözleşme](../../packages/shared/README.md)

## Çalıştırma

```sh
npm --prefix apps/api ci
createdb gunes_payi_dev   # yalnız veritabanı mevcut değilse
createdb gunes_payi_test  # yalnız veritabanı mevcut değilse
cp apps/api/.env.example apps/api/.env
# .env alanlarını yerel olarak doldur; anahtarları terminale veya Git'e yazdırma.
npm --prefix apps/api run start:dev
```

`JWT_SECRET` en az 32 karakter; `WALLET_ENC_KEY` tam 32 bayt hex olmalı. Anahtar üretimi için işletim sisteminin güvenli rastgele kaynağını kullan ve çıktıyı doğrudan ortam dosyasına aktar. Her kullanıcı için viem cüzdanı, bcrypt şifre özeti ve rastgele IV kullanan AES-256-GCM şifreli özel anahtar saklanır. Özel alanlar varsayılan DB seçimlerine ve hiçbir HTTP cevabına girmez. Şifreler bcrypt'in 72 bayt sınırını aşamaz.

Tüm bayraklar kapalıyken kontrat, RPC veya fonlayıcı gerekmeksizin `GET http://localhost:4100/markets` veritabanından `{ "markets": [] }` döner. Gerçek zincir akışı için GPD3 ABI/deployment dosyalarını yerleştir, adres ve anahtarları ortamda tanımla. Uygulama herkese açık demo sunucusuna bu lane'den yayınlanmaz.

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
| CONTRACT_ADDRESS / DEPLOY_BLOCK | İndekslenecek kontrat / ilk blok; deployment.json varsa oradan da alınır |
| FUNDER_PRIVATE_KEY / GAS_TOPUP_MON | Yeni cüzdana fon gönderici / varsayılan 0.05 MON |
| METER_PRIVATE_KEY / AUTOMATION_PRIVATE_KEY | Yetkili sayaç ve otomasyon imzacıları |
| SLOT_SECONDS / DEMO_DAY_MINUTES | Varsayılan 10 saniye/dilim ve 16 dakika/demo günü (96 dilim) |
| INDEXER_ENABLED / SIMULATOR_ENABLED / AUTOMATION_ENABLED | Yalnız `true` açar; varsayılan kapalı |
| CORS_ORIGIN | İzinli web origin; virgülle birden fazla origin, varsayılan localhost:3000 |
| SEED_PASSWORD | Dört demo kullanıcısının şifresi; yalnız seed için, en az 8 karakter |
| PORT | Varsayılan 4100 |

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

Seed zincir olaylarından iki pazarı yükler; Ayşe (2 panel), Mehmet (tüketici), Elif (panel + bağlantı), Can (iki pazarda bağlantı), kurallar ve küçük deposit oluşturur. Tekrar çalıştırmada mevcut email ve varlıklar korunur. Gaz aktarımı başarısızsa seed durur; auth kaydı korunur.

## Entegrasyon notları

- Resmî `packages/shared/abi/GunesPayi.json` varsa kullanılır; yoksa [`abi.fallback.ts`](src/chain/abi.fallback.ts) GPD3 brief imzalarını sağlar. Gerçek ABI/getter alanları GPD3 teslimiyle birlikte doğrulanmalıdır.
- Shared RegisterResponse başarılı fonlamayı varsayar: başarısız topup'ta `tx.hash`/`explorerUrl` boş, `gasFunding` sıfırdır; ek `gasTopup.status=failed` alanı nedeni belirtir. Başarılı işlem uydurulmaz. Shared sözleşmesinde bu durumun açık tipi eksiktir.
- Kontrat deposit'i bağlantı başına değil kullanıcı başına tutar. Her bağlantıda aynı ortak bakiye gösterilir; kural gövdesindeki deposit bir yatırma talimatı değildir. Yatırma/çekme ayrı uçlardandır.
- Elle retire kontratı connectionId almaz; verilen bağlantı sahiplik/pazar için doğrulanır, zincirin döndürdüğü sertifika bağlantısı null korunur.
- ERC-1155 değiştirilebilir birimlerinin belirli üretim okumasına köken bağı kontratta yoktur; `originReadings` boş kalır. Sahte köken eklenmez.
- Varlıkların para ve kural alanları JSONB'de ortak tiplerin kesin wei değerleriyle saklanır; okuma/trade iç alanları HTTP'ye çıkarılmaz. Ek `server_events` tablosu SSE tekrarını, `wallet_budgets` tablosu ortak otomasyon bakiyesini sağlar.
