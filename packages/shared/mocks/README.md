# Örnek cevaplar

[Üst dizin](../README.md). Her JSON kökünde `_ornek: true`; yalnız ekran geliştirme içindir. UTC 4 Aralık 09:00–5 Aralık 08:45, her pazarda 96 adet 15 dakika fiyat noktası. Son snapshot 09:00'dadır. Sabah/akşam pahalı, öğlen ucuz; fiyat her noktada aynı formülden hesaplanır.

| Uç / route anahtarı | JSON cevabı |
|---|---|
| POST /auth/register | [register.json](register.json) |
| POST /auth/login | [login.json](login.json) |
| GET /me | [me.json](me.json) (Ayşe) |
| GET /markets | [markets.json](markets.json) |
| GET /markets/:id | [market.gunesli.json](market.gunesli.json), [market.antalya-osb.json](market.antalya-osb.json) |
| GET /markets/:id/price-history?range=24h | [price-history.gunesli.json](price-history.gunesli.json), [price-history.antalya-osb.json](price-history.antalya-osb.json) |
| GET /users/:id | [user.ayse.json](user.ayse.json) (2 panel), [user.mehmet.json](user.mehmet.json) (tüketici), [user.elif.json](user.elif.json) (ikisi), [user.can.json](user.can.json) (2 pazar) |
| POST /panels | [createPanel.json](createPanel.json) |
| POST /connections | [createConnection.json](createConnection.json) |
| PUT /panels/:id/rule | [panelRule.json](panelRule.json) |
| PUT /connections/:id/rule | [connectionRule.json](connectionRule.json) |
| POST /buy | [buy.json](buy.json) |
| POST /sell | [sell.json](sell.json) |
| POST /claim | [claim.json](claim.json) |
| POST /deposit | [deposit.json](deposit.json) |
| POST /withdraw | [withdraw.json](withdraw.json) |
| POST /retire | [retire.json](retire.json) |
| GET /certificates/:no | [certificate.json](certificate.json) |
| GET /events | [events.sample.json](events.sample.json), her `events[]` elemanı ayrı SSE çerçevesi |
| Hata (400 örneği) | [error.json](error.json) |

POST/PUT örnekleri bağımsız başarılı cevap senaryolarıdır, sırayla oynatılan bir muhasebe geçmişi değildir. Kullanıcı örnekleri ayrı JWT oturumlarını temsil eder; kullanıcı listesini sunan bir uç yoktur. POST body şekilleri ve PUT path/body ayrımı [API tiplerinde](../src/api.ts).

[Demo saati ve opsiyonel alan örnekleri](demo.ts): ClockResponse, Market ekleri, kullanıcı bekleyen Wh ve tick olayı. Mevcut JSON fixture dosyaları eski istemciler için korunur.
