# GunesPayi zincir sözleşmesi

- [GunesPayi.json](GunesPayi.json): yalnız ABI dizisi (Foundry compiler artifact'ının `abi` alanı).
- [deployment.json](deployment.json): chainId, kontrat adresi, deploy bloğu/hash ve iki pazar.
- [Kontrat ve komutlar](../../../contracts/README.md).

Enum sayıları: MarketKind site=0/apartman=1/fabrika=2/osb=3; ConnectionKind home=0/shop=1/facility=2; BuyMode off=0/consumption=1/daily_target=2. Fiyat ve bütçe wei; miktarlar Wh; slot uint256 (backend UTC Unix timestamp kullanabilir). Sayaç/otomasyon adresleri deploy sırasında atanır; admin daha sonra değiştirebilir.

`pools(id)` = (supplyWh, totalShares, epoch). `positions(id,user)` ham (epoch, shares, rewardDebt, credit) döndürür; epoch eskiyse aktif pay 0'dır. Çekilebilir gelir için `claimable(id,user)` kullan. Aktif Wh payı = shares × supplyWh / totalShares. Sayaçlar global allowlist'tedir. `dailySpent(connId, unixDay)` ve `dailyBoughtWh` bağlantı başınadır. Consumption otomasyonu yalnız `outstandingShortfall` kadar alır; daily_target o gün otomatik alınan Wh'yi sınırlar. Otomatik alım birimleri cüzdana koyar; yakma ayrı sayaç kaydıdır.
