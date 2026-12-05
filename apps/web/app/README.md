# Uygulama rotaları

[Web](../README.md) · [Vekil API](api/README.md).

Hesap ve alt sayfalar (`AccountData`, `AccountLists`), panel/bağlantı detayları, sertifika ve pazar başlıkları sunucu bileşenidir. `lib/server-api.ts` ilk veriyi çerezle çeker. `AccountActions`, `AccountChart`, `MarketData`, `MarketsSearch` form ve canlı veri parçalarıdır. Sayfalar `components/` görünümünü korur; sunucu uyarlamaları bu dizinde tutulur. Ortak bileşenler değiştirilmez.

`DataFrame`, `DataShell`, `DataTopbar` sunucu verisiyle başlar; bağlantı durumu `lib/live.tsx` üzerinden gelir. `AccountSync` SSE sonrası sunucu gövdesini yeniler. Yeni ekleme sayfaları ve tüm hesap sayfaları sunucuda oturum doğrular.

`LandingLive.tsx`: canlı landing verileri; sabit örnek grafikler yalnız mock modunda gösterilir.
