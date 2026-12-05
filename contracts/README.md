# Güneş Payı — Solidity / Foundry

Tek [GunesPayi kontratı](src/README.md), [altı kısa test](test/README.md), [kurulum/deploy betikleri](script/README.md), [bağımlılık](lib/README.md), [backend ABI ve deployment](../packages/shared/abi/README.md).

Monad testnet (10143): **[0x3a36892Fa4C8814294E4b4A7D3d00785639ed0fB](https://testnet.monadvision.com/address/0x3a36892Fa4C8814294E4b4A7D3d00785639ed0fB)**.
Deploy bloğu `85487787`; işlem `0xba3be482473dd5bf32fae49925d55fb59a159bfab7a88a12eb87cdbf1b175725`.
Pazar 1: **Güneşli Konut Sitesi** (site); pazar 2: **Antalya OSB** (osb).
Monadscan ilk istekte “Pass - Verified”, MonadVision metadata eklenen ikinci istekte “Verified with perfect match” döndürdü. İkinci yanıttaki Monadscan “already verified” ilk başarıyı korur.
Kaynak doğrulama yanıtları: [verification.json](verification.json); [Monadscan kaynak sayfası](https://testnet.monadscan.com/address/0x3a36892Fa4C8814294E4b4A7D3d00785639ed0fB#code).

## Kurulum ve test

Repo kökünde, Foundry 1.10.1 ve Solidity 0.8.28; optimizer 200, EVM paris (geniş opcode uyumluluğu). OpenZeppelin Contracts **v5.4.0**, değişikliksiz MIT kaynak. Forge-std gerekmez.

```sh
export PATH="$HOME/.foundry/bin:$PATH"
# Git clone alternatifi: forge install OpenZeppelin/openzeppelin-contracts@v5.4.0 --root "$PWD/contracts" --no-git --shallow
bash contracts/script/install-deps.sh
python3 scripts/core/test_kaydi.py --amac "GunesPayi kontrat başarı ölçütleri" -- forge test --root contracts
# Ağdan salt okunur: receipt, iki pazar, roller ve ABI
python3 scripts/core/test_kaydi.py --amac "Monad testnet deploy, iki pazar, roller ve ABI zincirden doğrulanıyor" -- python3 contracts/script/check-deployment.py
```

Kurulum betiği sürüm arşivinin SHA-256'sını doğrular. Bağımlılıklar ve Foundry out/cache/broadcast Git dışında tutulur; signer cache'i paylaşılmaz.

## Yeniden deploy (yeni adres oluşturur)

Aşağıdaki komutlar yeni deploy içindir; mevcut demo adresi yukarıdadır. Anahtar yalnız yerel ortam dosyasında; içerik okunmaz/basılmaz, CLI anahtar argümanı kullanılmaz. Script ortamı doğrudan [Foundry startBroadcast](https://www.getfoundry.sh/reference/cheatcodes/start-broadcast) ile kullanır.

```sh
set +x
set -a
source ~/.config/gunes-payi/deployer.env
set +a
# İsteğe bağlı: METER_ADDRESS ve AUTOMATION_ADDRESS; yoksa deployer.
forge script --root "$PWD/contracts" "$PWD/contracts/script/Deploy.s.sol:Deploy" \
  --rpc-url https://testnet-rpc.monad.xyz --broadcast --slow
```

Script adres/anahtar eşleşmesini doğrular, iki pazar açar, meter ve automation atar. Her pazar ref fiyat `1e15`, ref arz `20_000 Wh`, floor `4e14`, cap `3e15 wei/kWh`. Deploy cüzdanı varsayılan admin/meter/automation'dır; admin `setMeter` ve `setAutomation` ile ayırabilir.

Doğrulama girdisi (kaynak ve compiler ayarları, sır içermez):

```sh
forge verify-contract --root "$PWD/contracts" \
  0x3a36892Fa4C8814294E4b4A7D3d00785639ed0fB src/GunesPayi.sol:GunesPayi \
  --chain 10143 --show-standard-json-input > contracts/out/verification-input.json
```

`POST https://agents.devnads.com/v1/verify`: chainId 10143, contractAddress, contractName `src/GunesPayi.sol:GunesPayi`, compilerVersion `v0.8.28+commit.7893614a`, standardJsonInput (üretilen JSON nesnesi), foundryMetadata (`out/GunesPayi.sol/GunesPayi.json` içindeki metadata nesnesi). MonadVision metadata'yı ayrıca istiyor. [Monad resmî doğrulama rehberi](https://docs.monad.xyz/guides/verify-smart-contract/foundry).

## Backend için davranış sözleşmesi

- Birimler ERC-1155: token id = marketId, 1 birim = 1 Wh. Kullanıcılar arası standart tekli/toplu devir ve operator onayı serbest. Doğrudan kontrata devir reddedilir; `sellFromWallet` pay yazar.
- Pazar, panel, bağlantı ve sertifika numaraları 1'den başlar; elle alım/yakmada connId 0. Herkes pazar/kendi panelini/bağlantısını açabilir; onay aşaması yok. Pazar yöneticisi kayıt açandır; admin global sayaç allowlist'ini yönetir.
- `price`: boş havuzda cap; diğer durumda `refPricePerKwh * refSupplyWh / pool.supplyWh`, floor..cap. İşlem başındaki fiyat bütün alıma uygulanır. Maliyet `price * wh / 1000` (aşağı yuvarlanır); sıfır maliyetli alım reddedilir, fazla MON iade edilir.
- Üretimde satış kuralı, üretim havuza girmeden önceki fiyatla sınanır. Yüzde `sellBps / 10_000`; kalan cüzdana mint edilir. İki sayaç aynı panel/bağlantı + slot'u tekrar yazamaz.
- Tüketim cüzdandan mümkün olan Wh'yi yakar; yalnız pozitif yakmaya sertifika çıkar. Eksik miktar `Shortfall` olayı ve `outstandingShortfall(connId)` ile bulunur. Otomasyon alımı cüzdana gelir; takip eden tüketim ayrı kayıttır.
- `autoBuy` yalnız automation ve bağlantının sahibi adına; off, fiyat, havuz arzı, deposit ve günlük bütçe sınırları kontratta zorlanır. Consumption modu kaydedilmiş toplam açığı, daily_target günlük otomatik alınan Wh'yi aşamaz. Sayaç ve otomasyon güvenilen demo servisleridir.
- Bütçe ve günlük hedef **bağlantı başına**; gün `block.timestamp / 1 days` (UTC). Deposit kullanıcı başına ortak MON bakiyesidir. Kural değişimi günlük sayaçları sıfırlamaz. Elle alımlar otomasyon bütçesine dahil değildir.
- Havuz payları O(1): ilk yatırma `Wh * 1e18` pay; sonraki yatırma `Wh * totalShares / supplyWh`. Satışta pay başına Wh düşer, gelir epoch'un birikmiş gelir/pay sayacına eklenir. Arz 0 olduğunda yeni epoch; eski gelir tek kullanıcı işlemiyle tembel tahakkuk eder, yeni gelirden pay alamaz. `claimable` eski epoch'u da kapsar. Ham pay için epoch kontrolü gerekir.
- Tamsayı yuvarlama tozu kontratta kalabilir; satıcılar arasında döngü yok. MON çekme/claim/iade ve token callback'li işlemler ReentrancyGuard altındadır. Foundry lint'in genel dış çağrı/timestamp uyarıları bu kısıtları modellemiyor; üretim güvenliği denetimi yapılmadı.

ABI tekrar üretimi: compiler artifact'ının yalnız `abi` alanını `packages/shared/abi/GunesPayi.json` olarak JSON dizisi halinde yaz. Deployment dosyasına CREATE receipt'inden adres, block ve hash; zincirden doğrulanan pazar kimlik/adları girilir. Backend enum ve getter ayrıntıları [ABI notlarında](../packages/shared/abi/README.md).
