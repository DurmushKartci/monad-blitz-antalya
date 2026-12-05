# Güneş Payı veri sözleşmesi

Bağımlılıksız `@gunes-payi/shared`: [tipler ve API](src/README.md), [örnek cevaplar](mocks/README.md), [kısa kontrol](test/README.md). Otorite P-02 ve S-11–S-13. Sözleşmeyi yalnız Durmuş değiştirir; her değişiklik Zeynep'e tünelden duyurulur.

## Zeynep için 3 dakika

Paketi uygulamanın workspace bağımlılığı olarak bağla (veya bu ağaçtaki kaynakları göreli import et). TypeScript kaynakları dışa verilir; Next.js gerekiyorsa `transpilePackages: ['@gunes-payi/shared']` kullanır. JSON importları uygulamanın bundler'ı tarafından işlenir.

```ts
import { API_ROUTES, formatKwh, priceAt } from '@gunes-payi/shared';
import type { MarketsResponse, UserResponse } from '@gunes-payi/shared';
import marketMock from '@gunes-payi/shared/mocks/markets.json';
import ayseMock from '@gunes-payi/shared/mocks/user.ayse.json';

const markets: MarketsResponse = marketMock;
const account: UserResponse = ayseMock;
const label = formatKwh(account.balances[0].wh);
const currentPrice = priceAt(markets.markets[0].supplyWh, markets.markets[0]);
const path = API_ROUTES.markets.path; // /markets
```

Ekran yalnız bu cevap şekillerini kullansın. Mock servisinde `GET /markets` → `markets.json`, `GET /users/ayse` → `user.ayse.json` döndür. Aynı yolları sunan mock servisiyle başlanırsa gerçek API geldiğinde servis taban adresini değiştir; JWT oturumunu da gerçek login cevabından al. Burada mock servis veya ağ istemcisi bulunmaz. Diğer uçların dosya eşlemesi [mock indeksinde](mocks/README.md).

- Alan adları İngilizce camelCase, metinler Türkçe. `_ornek: true` yalnız fixture işaretidir; gerçek cevaplarda gerekmez. Fixture'lar canlı veri/işlem değildir; adres, JWT ve hash'ler geçersiz örnektir.
- `Wh` sıfır veya pozitif güvenli tam sayıdır; işlem miktarı pozitif olmalıdır. Ekranda `kwh`/`formatKwh` kullan. Dilimler 15 dakika; zamanlar ISO-8601 UTC, ekranda Europe/Istanbul.
- `UnitPrice` MON/kWh, `refSupplyWh` Wh; `priceAt` MON/kWh sayı döndürür: `refPrice.mon × refSupplyWh / supplyWh`, floor..cap sınırı, sıfır arzda cap. Bu anlık fiyattır; toplam `unitPrice × wh / 1000`. Zincir işlemlerinde kesin `wei` ve tamsayı aritmetiği kullanılır; `mon` yuvarlanabilir gösterimdir. `formatTl(mon, rate)` yalnız verilen temsili TL/MON oranını kullanır.
- `sellPercent` 0–100; `dailyTargetWh` günlük hedef, diğer modlarda 0 olabilir. `deposit` yatırılmış mevcut bütçedir; para ekleme/çekme ayrı uçlardadır. Havuz payları büyük tamsayı string'dir.
- Auth isteklerinde body JSON; başarılı register 201, login 200. JWT `Authorization: Bearer …`; `/me`, `/users/:id` ve işlemler oturum ister. `/users/:id` yalnız kendi hesabı (diğeri 403). Pazarlar ve sertifika doğrulama herkese açık. Kaynak oluşturma 201, diğer işlemler 200. Hata: `{ error: { code, message } }`; 400 geçersiz parametre/kontrat reddi, 401 oturum, 403 yetki, 404 bulunamadı, 409 kayıtlı e-posta. Mesaj Türkçe.
- `API_ROUTES` yollarındaki `:id`/`:no` encode edilerek değiştirilir. PUT request'indeki `id` path'e gider, `rule` body olur. `range=24h` sabittir. Diğer POST request'leri doğrudan body'dir. Login zincir işlemi yapmaz; diğer yazma cevaplarında `tx` vardır (register: ilk gaz aktarımı). Şifre/özel anahtar cevaplarda yoktur.
- SSE: `event: <type>`, `id: <id>`, `data: <ServerEvent JSON>`, boş satırla ayrılır; tekrar bağlantıda `Last-Event-ID` başlığı, isteğe bağlı `marketId` query. Tarayıcının yerleşik EventSource'u Bearer başlığı koyamadığından kimlik isteyen istemciler fetch stream kullanmalıdır. Örnek dizi HTTP cevabı değil, ayrı çerçevelerdir.

Kontrol (Node 24+, kurulum/ağ yok): `node packages/shared/test/check.mjs` (repo kökünde). Geliştirme tip kontrolü için kurulu TypeScript varsa `tsc -p packages/shared/tsconfig.json`; bu paket bağımlılık kurmaz.

## Demo saati

`GET /clock` → `ClockResponse`: `demoTime` ISO (UTC), `slot`, `dayIndex`, `secondsPerSlot`, `running`, `nextSettlementInSec`. Bir gerçek saniye 15 sanal dakikadır. Başlangıç 07:00 UTC; gün gece yarısında değişir. Saat demo kapalıyken donar.

Zeynep: ekranda demo saatini, `projectedPrice` **öngörülen fiyat** ve `chainPrice` **zincir fiyatı** etiketleriyle ayrı göster. `currentPrice` zincir fiyatını korur. `projectedSupplyWh` bekleyen otomatik satışı da içerir. “Sonraki zincir kaydı: 12 sn” için `nextSettlementInSec` kullan. Yeni Market alanları ve kullanıcı cevabındaki `pendingProductionWh` / `pendingConsumptionWh` opsiyoneldir. Fiyat geçmişindeki `projected?: true` noktalarını ayrı seri olarak çiz.

SSE `tick` verisi `{clock, markets:[{id, chainPrice, projectedPrice, chainSupplyWh, projectedSupplyWh}]}`; zarfın `marketId` alanı global olaylarda boş olur. `demoStopped` verisi `{reason:"SPEND_LIMIT"}` harcama sınırında saatin durduğunu bildirir. Bu iki canlı olay replay arşivinde tutulmaz; yeniden bağlantıda `/clock` ve `/markets` ile güncel durumu al. Zincir olaylarının Last-Event-ID tekrar oynatması korunur.
