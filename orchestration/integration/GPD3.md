<!-- roku-record type=integration id=GPD3 -->
# GPD3 — inceleme ve kabul

Görev: GPD3 · Lane: lane-gpd3 · Yazar: Codex gpt-6.1-sol (high) · Yönetici: Claude Opus 5.5
Kontrat: 0x3a36892Fa4C8814294E4b4A7D3d00785639ed0fB (Monad testnet, chainId 10143, deployBlock 85487787); Monadscan ve MonadVision kaynak doğrulaması başarılı. Pazarlar: 1 Güneşli Konut Sitesi (site), 2 Antalya OSB (osb).
İnceleme: bağımsız Claude verifier (claude-opus-5-5, tek tur). P1/P2 yok. Yetki, tekrar slot, autoBuy kuralları, reentrancy (nonReentrant, önce durum sonra ödeme), havuza doğrudan devir engeli, epoch'lu havuz muhasebesi, fiyat formülü doğru. Sır yok (anahtar yalnız ortamdan). 6/6 test. MERGE-OK
Backend (GPD4) için notlar: setSellRule/SellRuleSet alanı `automatic` (auto ayrılmış sözcük); ConnectionKind sırası home/shop/facility; consumption modunda autoBuy birikmiş shortfall'ı aşamaz (ModeLimit); günlük bütçe ve hedef bağlantı başına, UTC gün; ek olaylar MeterSet, AutomationSet, Shortfall. Meter ve automation adresi şu an deployer.
P3: gelir dağıtımında yuvarlama tozu; validate raporundaki ignore edilmiş klasör uyarıları.
Karar: kabul, birleştir.
