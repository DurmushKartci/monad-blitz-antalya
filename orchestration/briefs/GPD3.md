# Lane brief

Görev: GPD3 — Güneş Payı'nın tek akıllı kontratı `GunesPayi`'yi Solidity + Foundry ile yazmak, kısa testlerle kanıtlamak, Monad testnet'e deploy edip doğrulatmak ve ABI'yi backend'e vermek.
İş türü / rol: yazılım / yazar (implementer).
Lane / Task / yönetici: lane-gpd3 / GPD3 / manager (Claude Opus 5.5) / plan P-02 (onaylı).
Workspace / branch: .worktrees/lane-gpd3 / lane/gpd3.
Model / effort: codex gpt-6.1-sol, high.
Port / DB: uygulanmaz. Ağ: Monad testnet (chainId 10143, RPC https://testnet-rpc.monad.xyz, gezgin https://testnet.monadvision.com).

Bağlam: Otorite plans/P-02-gunes-payi-urun-ve-sistem-tasarimi.html ("Zincir yapısı" tablosu, "Çalışma zamanı", "Başarı ölçütleri"), decisions/S-12, S-13, packages/shared (src/types.ts, src/price.ts — fiyat formülü aynı olmalı). Blitz modu (RULES): kısa, hedefli testler. Repo herkese açık: anahtar ve sunucu IP'si commit edilmez.
Anahtarlar: deploy cüzdanı `~/.config/gunes-payi/deployer.env` içinde (`DEPLOYER_ADDRESS`, `DEPLOYER_PRIVATE_KEY`). Dosyayı `source` ile ortam değişkeni olarak kullan; içeriğini okuma, yazdırma, kopyalama, commit'leme. Bakiye ~3 MON.

Tasarım (P-02 ile aynı; sapma gerekiyorsa raporda gerekçeyle yaz):
- ERC-1155 (OpenZeppelin; `forge install OpenZeppelin/openzeppelin-contracts` serbest). Token kimliği = pazar no; 1 birim = 1 Wh. Kullanıcılar arası devir serbest.
- Roller: `admin` (deployer), `meters[address]` (sayaç; admin atar), `automation` (otomasyon adresi; admin atar).
- `createMarket(name, kind, refPricePerKwh, refSupplyWh, floorPerKwh, capPerKwh)`: kind enum site/apartman/fabrika/osb; fiyatlar wei/kWh; floor ≤ ref ≤ cap; çağıran yönetici olur.
- `registerPanel(marketId, capacityW)` ve `registerConnection(marketId, kind)` — çağıran sahip olur; onay yok (S-12 madde 5). Kayıt numaraları artan.
- `setSellRule(panelId, auto, sellBps, minPricePerKwh)`; `setBuyRule(connId, mode{off,consumption,daily_target}, maxPricePerKwh, dailyBudgetWei, dailyTargetWh)`; yalnız sahibi.
- `deposit()` payable / `withdraw(amount)`: kullanıcının otomasyon bütçesi (kontratta tutulan MON).
- `recordProduction(panelId, slot, wh)` yalnız meter: aynı (panel, slot) ikinci kez → revert. Wh kadar mint; satış kuralı auto ve anlık fiyat ≥ minPrice ise `wh*sellBps/10000` havuza (kontrat adresine) gider ve sahibine havuz payı yazılır, kalan sahibin cüzdanına; değilse tamamı cüzdana.
- `recordConsumption(connId, slot, wh)` yalnız meter: aynı (conn, slot) ikinci kez → revert. Sahibin o pazardaki biriminden min(bakiye, wh) yakılır, sertifika yazılır (artan no), eksik `Shortfall` olayıyla bildirilir.
- `price(marketId)` view: supply 0 → cap; aksi hâlde refPrice*refSupply/supply, [floor, cap] aralığına kısılır.
- `buy(marketId, wh, maxPricePerKwh)` payable: birim fiyat işlem başındaki fiyat; fiyat > max → revert; maliyet = fiyat*wh/1000; eksik ödeme revert, fazlası iade; havuz arzı yeterli değilse revert; birim alıcıya; gelir havuz paylarına dağıtılır.
- `autoBuy(user, connId, wh)` yalnız automation: bağlantının alım kuralı off ise revert; fiyat > maxPrice revert; günlük harcama (block.timestamp/1 days) + maliyet > dailyBudget revert; kullanıcının deposit'i yetersizse revert; maliyet deposit'ten düşülür; aksi buy ile aynı. Kural dışı her durum revert (başarı ölçütü).
- `sellFromWallet(marketId, wh)`: cüzdandaki birimi havuza koyar, pay verir. `claim(marketId)`: biriken geliri öder. `retire(marketId, wh)`: elle yakma + sertifika.
- Havuz muhasebesi O(1): pay başına birikmiş gelir (MasterChef tipi rewardDebt). Satışlar havuz Wh'sini orantılı azaltır (pay başına Wh = supply/totalShares). Arz 0'a düştüğünde eski paylar yeni yatıranların gelirini paylaşmamalı (epoch sıfırlama ya da eşdeğeri; test et).
- Olaylar (backend indeksleyici bunları okuyacak; adları sabit): MarketCreated, PanelRegistered, ConnectionRegistered, SellRuleSet, BuyRuleSet, Deposited, Withdrawn, Produced(panelId, marketId, owner, slot, wh, toPoolWh), Consumed(connId, marketId, owner, slot, wh, burnedWh, shortfallWh), CertificateIssued(no, owner, marketId, connId, wh), PoolDeposit(marketId, user, wh, shares), Bought(marketId, buyer, connId, wh, unitPrice, cost, isAuto), PriceChanged(marketId, supplyWh, pricePerKwh), Claimed(marketId, user, amount). connId elle alımda 0.
- `contracts/script/Deploy.s.sol`: deploy + iki pazar ("Güneşli Konut Sitesi" site; "Antalya OSB" osb; ref 1e15 wei/kWh = 0.001 MON, refSupply 20_000 Wh, floor 4e14, cap 3e15 — demo bütçesine uygun küçük değerler) + meter ve automation adreslerini ortamdan (`METER_ADDRESS`, `AUTOMATION_ADDRESS`) atar; yoksa deployer'ı kullanır.

Testler (blitz, kısa; `forge test` birkaç saniye): (1) aynı panel+slot ikinci üretim revert; (2) arz artınca fiyat düşer, alım sonrası yükselir, floor/cap; (3) autoBuy tavan fiyat ve günlük bütçe aşımında revert, uygun durumda başarılı ve deposit düşer; (4) yakılan birim tekrar yakılamaz/satılamaz (bakiye); (5) iki satıcı havuz payıyla orantılı gelir çeker; (6) arz 0 sonrası epoch: eski pay yeni geliri almaz. Komut: `python3 scripts/core/test_kaydi.py --amac "GunesPayi kontrat başarı ölçütleri" -- forge test --root contracts` (forge: `~/.foundry/bin/forge`; PATH'e ekle).

Deploy (testler geçtikten sonra, bir kez): `source ~/.config/gunes-payi/deployer.env` ile `forge script ... --rpc-url https://testnet-rpc.monad.xyz --broadcast --private-key $DEPLOYER_PRIVATE_KEY` (anahtarı komut çıktısına basma; `--private-key` yerine `--private-keys` ortamdan okunuyorsa o). Doğrulama: `POST https://agents.devnads.com/v1/verify` (chainId 10143, contractAddress, contractName `src/GunesPayi.sol:GunesPayi`, compilerVersion, standardJsonInput — `forge verify-contract --show-standard-json-input` ile üret). Gaz yetmezse dur ve raporla (faucet: `curl -X POST https://agents.devnads.com/v1/faucet -H 'Content-Type: application/json' -d '{"chainId":10143,"address":"<DEPLOYER_ADDRESS>"}'`, adres başına günde 10).
Çıktılar: `packages/shared/abi/GunesPayi.json` (yalnız ABI) ve `packages/shared/abi/deployment.json` (`{chainId, address, deployBlock, markets:[{id,name}], txHash}` — anahtar yok). `contracts/README.md`: komutlar, adres, gezgin bağlantısı.

İzinli yollar: contracts/, packages/shared/abi/ (kayıt araçlarının yazdığı indeks satırları ve test kayıtları ayrıca izinlidir; `.gitignore`'a contracts/out, contracts/cache, contracts/broadcast içindeki anahtarsız dosyalar hariç gerekli satırlar eklenebilir).
Yasak yollar: apps/, design/, packages/shared/src ve mocks, scripts/, RULES.md, PROJECT.md, STATUS.md, BACKLOG.md, decisions/, plans/, tasks/. `broadcast/` altındaki çalıştırma kayıtlarını commit'leme (gitignore).
Kabul ölçütleri: altı test geçer; kontrat testnet'te deploy edilmiş, iki pazar oluşturulmuş, doğrulama isteği gönderilmiş (sonucu raporda); ABI ve deployment.json yerinde; hiçbir anahtar commit'te yok.
İzleme: worker adı `gpd3-kontrat`. Teslimde: `python3 scripts/izleme/izleme.py calisan --worker gpd3-kontrat --task GPD3 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek ya da iki commit (kod+test, sonra deploy çıktıları), mesaj "GPD3: ..." + Co-Authored-By; rapor orchestration/runs/GPD3.md (≤ 25 satır: adres, gezgin bağlantısı, test sayısı, sapmalar). Push yapma.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve bildir.
