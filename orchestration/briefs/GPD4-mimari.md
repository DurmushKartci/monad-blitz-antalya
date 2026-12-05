# Lane brief — onion mimarisine yeniden yapılandırma + entegrasyon

Görev: GPD4 — apps/api'yi S-14 kararındaki modüler onion mimarisine taşımak ve aynı turda gerçek kontrata bağlayıp testnet'te uçtan uca çalıştırmak.
Rol: yazar (implementer). Model: codex gpt-6.1-sol, effort high (mimari iş). Workspace: .worktrees/lane-gpd4 (lane/gpd4). Son commit'ler: f058e9f (ilk sürüm, düz yapı), cf697a9 (WIP: gerçek ABI entegrasyonu yarım; abi.fallback.ts silindi, chain.service, errors, projection, runtime, seed değişti, demo.ts eklendi).
İzinli yollar: apps/api/, apps/README.md (ve test kayıtları). Yasak: packages/ (yalnız oku), contracts/, apps/web, design/, scripts/, kayıt dosyaları. `apps/api/.env` yönetici tarafından hazır (Git dışında, 0600): içeriğini okuma, yazdırma, değiştirme.

Otorite: decisions/S-14-backend-onion-mimari.md (ZORUNLU), S-11, S-12, S-13; plans/P-02 (veri modeli, sözleşmeler), packages/shared (tipler, uçlar, mocks — API cevapları birebir), packages/shared/abi (GunesPayi.json, deployment.json), orchestration/integration/GPD3.md (kontrat notları: `automatic`, ConnectionKind home/shop/facility, ModeLimit, bağlantı başına günlük bütçe, Shortfall olayı, meter=automation=deployer).

Hedef yapı (bu ağaçtan sapma gerekiyorsa raporda gerekçeyle):
```
apps/api/src/
  main.ts
  app.module.ts
  shared/
    kernel/        result.ts, errors.ts (DomainError, kodlar), units.ts (Wh, Wei, kWh dönüşümleri), clock.ts (Clock portu)
    config/        config.module.ts, app-config.ts (doğrulamalı env okuma)
    persistence/   database.module.ts (TypeORM bağlantısı, synchronize)
    chain/         chain-gateway.port.ts (arayüz: okuma, yazma, olay okuma), viem-chain.gateway.ts, nonce-manager.ts, abi.ts (packages/shared/abi'den), contract-errors.ts (custom error → Türkçe), chain.module.ts
    http/          error.filter.ts (DomainError → {error:{code,message}}), jwt.guard.ts, current-user.decorator.ts
  modules/
    identity/      domain/ (user.ts, user.repository.port.ts, password-hasher.port.ts, token-issuer.port.ts)
                   application/ (register-user.usecase.ts, login-user.usecase.ts, get-me.usecase.ts)
                   infrastructure/ (user.orm-entity.ts, typeorm-user.repository.ts, bcrypt-password-hasher.ts, jwt-token-issuer.ts)
                   presentation/ (auth.controller.ts, me.controller.ts, dto/)
                   identity.module.ts
    wallet/        domain/ (custodial-wallet.ts, wallet-vault.port.ts, gas-funder.port.ts)
                   application/ (create-wallet.usecase.ts, sign-as-user.service.ts — diğer modüllere açılan arayüz)
                   infrastructure/ (aes-gcm-wallet-vault.ts, chain-gas-funder.ts)
                   wallet.module.ts
    market/        domain/ (market.ts, pricing.ts — packages/shared/price ile aynı formül, market.repository.port.ts, price-history.repository.port.ts)
                   application/ (list-markets, get-market, get-price-history usecase'leri)
                   infrastructure/ (orm entity'ler, typeorm repository'ler)
                   presentation/ (markets.controller.ts)
    asset/         domain/ (panel.ts, connection.ts, sell-rule.ts, buy-rule.ts, repository portları)
                   application/ (register-panel, register-connection, set-sell-rule, set-buy-rule)
                   infrastructure/ presentation/ (panels.controller.ts, connections.controller.ts)
    trading/       domain/ (trade.ts, pool-share.ts, portlar) application/ (buy-energy, sell-from-wallet, claim-income, deposit-budget, withdraw-budget, retire-energy) infrastructure/ presentation/ (trading.controller.ts)
    certificate/   domain/ application/ (get-certificate) infrastructure/ presentation/
    account/       application/ (get-user-account: paneller, bağlantılar, pazar başına bakiye, havuz payı, işlemler — okuma modeli) presentation/ (users.controller.ts)
    indexer/       application/ (project-chain-events.usecase.ts — olay → projeksiyon), infrastructure/ (chain-log-poller.ts, indexer-state repository), indexer.module.ts
    simulator/     domain/ (solar-curve.ts, consumption-profile.ts — saf fonksiyonlar), application/ (run-slot.usecase.ts), infrastructure/ (interval scheduler)
    automation/    domain/ (auto-buy-policy.ts — kontrat kuralının ön kontrolü), application/ (run-auto-buy.usecase.ts), infrastructure/
    realtime/      application/ (event-bus.port.ts), infrastructure/ (in-memory event bus), presentation/ (events.controller.ts — SSE)
  cli/
    seed.ts        (use case'leri kullanarak tohum; idempotent)
apps/api/test/
  unit/            domain ve application testleri, port sahteleriyle (ağsız)
  e2e/             auth e2e (gunes_payi_test)
```
Kurallar: domain klasörlerinde Nest, TypeORM, viem importu YOK (kısa bir lint ya da test bunu doğrulasın: domain dosyalarında yasak import yok). Use case'ler port arayüzlerine bağımlı, somut sınıflara değil; DI Symbol token'larıyla. Controller'lar ince: DTO → use case → shared tipine eşleme. Modüller arası erişim yalnız dışa açılan application servisleri/portları üzerinden. Dosya başına tek sorumluluk. Mevcut davranış ve API sözleşmesi korunur.

Entegrasyon (aynı tur, cf697a9'daki yarım işi tamamla): gerçek ABI ve adres; kontrat hatalarını Türkçe'ye çevir; `npm run seed` gerçek testnet'te dört demo kullanıcı (toplam harcama ≤ 1 MON; idempotent); kısa uçtan uca deneme: SIMULATOR ve AUTOMATION açık, SLOT_SECONDS=15, 3–4 dilim; Produced/PoolDeposit/PriceChanged/Consumed/Bought/CertificateIssued projeksiyona yazılıyor, /markets/1 fiyat ve arz değişiyor, en az bir otomatik alım ve bir sertifika; sonra sunucuyu kapat. İşlem hash'lerini ve gaz harcamasını raporda yaz.
Testler (blitz, kısa): `python3 scripts/core/test_kaydi.py --amac "Backend onion: birim + auth e2e" -- npm --prefix apps/api test -- --runInBand`; build: `npm --prefix apps/api run build`.
README: mimari özeti (katmanlar, bağımlılık kuralı, modül listesi, yeni modül nasıl eklenir), çalıştırma (seed → start), env.
Kabul: hedef yapıya uygun; domain çerçevesiz; build ve testler geçer; uçtan uca testnet denemesi raporda kanıtlı; anahtar commit'te yok.
Teslim: commit'ler "GPD4: ..." + Co-Authored-By; orchestration/runs/GPD4.md'ye "Mimari ve entegrasyon" bölümü (≤ 25 satır, klasör ağacı özeti dahil). Push yapma. Süre hedefi: 45 dakika.
İzleme: worker `gpd4-backend`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd4-backend --task GPD4 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "mimari ve entegrasyon teslim edildi"`.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.
