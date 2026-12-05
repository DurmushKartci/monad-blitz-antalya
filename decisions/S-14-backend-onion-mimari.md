<!-- roku-record type=decision id=S-14-backend-onion-mimari -->
# S-14-backend-onion-mimari — Backend modüler onion mimarisiyle yazılır

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş)
Durum: kabul edildi · Görev: GPD4

Proje sahibinin sözü aynen: “backend klasör yapısı çok kötü ve sürdürülebilir değil! daha module module ilerlememiz lazım onion yapısı gibi olsun intefraceler falna çok önemli backend rastgele ypaıalbilecek bir şey değil”
Bağlam / seçenekler / öneri: GPD4'ün ilk sürümü apps/api/src altında düz dosyalardı (api.service.ts, controller.ts, entities.ts, runtime.ts, projection.ts…).
Sonuç / gerekçe / etkilenen kayıtlar:
- Backend NestJS modülleriyle, her modül içinde onion (temiz mimari) katmanlarıyla yazılır. Bağımlılık yönü yalnız içeri doğrudur: presentation → application → domain; infrastructure domain'deki arayüzleri uygular. Domain hiçbir çerçeveye (Nest, TypeORM, viem) bağımlı değildir.
- Katmanlar her modülde aynı adlarla:
  - `domain/`: varlıklar ve değer nesneleri (saf TypeScript), domain hataları, **port arayüzleri** (repository ve dış servis arayüzleri, ör. `MarketRepository`, `ChainGateway`, `WalletVault`, `PasswordHasher`, `Clock`).
  - `application/`: kullanım durumları (use case sınıfları, tek iş: `RegisterUser`, `BuyEnergy`, `SetBuyRule`…), girdi/çıktı tipleri; yalnız domain portlarına bağımlı.
  - `infrastructure/`: portların gerçeklemeleri (TypeORM varlık şemaları ve repository'ler, viem zincir adaptörü, AES-GCM kasası, bcrypt), eşleyiciler (persistence ↔ domain).
  - `presentation/`: Nest controller'ları, DTO doğrulama, SSE; cevaplar packages/shared tiplerine eşlenir.
  - `<modul>.module.ts`: Nest DI; portlar `Symbol` token'larıyla bağlanır (`{ provide: MARKET_REPOSITORY, useClass: TypeOrmMarketRepository }`).
- Modüller (apps/api/src/modules/): `identity` (kayıt, giriş, JWT), `wallet` (emanetli cüzdan, şifreleme, gaz yükleme), `market` (pazar, fiyat, havuz okuma), `asset` (panel, bağlantı noktası, satış ve alım kuralları), `trading` (alım, satış, gelir çekme, bütçe yatırma/çekme, yakma), `certificate`, `indexer` (zincir olaylarını okuyup projeksiyon), `simulator` (sayaç), `automation` (otomatik alım), `realtime` (SSE olay yayını).
- Paylaşılan çekirdek (apps/api/src/shared/): `kernel/` (Result/hata tipleri, birimler Wh/wei, Clock), `chain/` (ChainGateway portu ve viem adaptörü, ABI packages/shared/abi'den, nonce yöneticisi), `persistence/` (TypeORM bağlantısı), `config/`. Modüller birbirinin iç katmanına doğrudan değil, yalnız dışa açılan application servis arayüzleri ya da olaylar üzerinden erişir.
- Testler katmana göre: domain ve application birim testleri port sahteleriyle (hızlı, ağsız); bir e2e (auth).
- Blitz modu geçerli; mimari kural, hız için delinmez.
Yerine geçtiği karar: yok (S-11 teknolojisini ayrıntılandırır)
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
