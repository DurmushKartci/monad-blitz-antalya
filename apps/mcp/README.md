# Güneş Payı MCP

Claude Code / Claude Desktop için TypeScript, resmi `@modelcontextprotocol/sdk` v1 ve **stdio** sunucusu. [Uygulamalar](../README.md) · [API sözleşmesi](../../packages/shared/src/api.ts) · [SDK](https://ts.sdk.modelcontextprotocol.io/server)

## Kurulum ve kontrol

Node.js 20 veya üstü; depo kökünde:

```sh
npm --prefix apps/mcp ci
npm --prefix apps/mcp run build
npm --prefix apps/mcp start
```

Sunucu stdin/stdout ile konuşur; stdout'a log basmaz. HTTP portu veya veritabanı açmaz. API varsayılanı **http://localhost:4102** (API README'sindeki genel geliştirme portu 4100 ise adresi değiştirin).

```sh
python3 scripts/core/test_kaydi.py --amac "MCP araçları" -- npm --prefix apps/mcp test
python3 scripts/core/test_kaydi.py --amac "MCP canlı backend 4102" -- npm --prefix apps/mcp run test:live
```

İlk komut build + loopback üzerinde Node HTTP sahtesi + SDK istemcisi ile bütün araçları ve stdio sürecini sınar; dış ağa ve gerçek DB'ye erişmez. İkinci komut mevcut 4102 backend'inde iki açık aracı çalıştırır; sunucu kapalıysa test **düşer**, atlanmaz. Test süreçleri ve geçici dinleyiciler finally içinde kapatılır.

## Claude Code

Depo kökünden:

```sh
claude mcp add gunes-payi -- node apps/mcp/dist/index.js
```

Kök `.mcp.json` da aynı yerel sunucuyu tanımlar; iki kez eklemeyin. Başka dizinden başlatırken `dist/index.js` için tam yol kullanın. Sır içermeyen farklı backend adresi:

```sh
claude mcp add --env GUNES_PAYI_API_URL=http://localhost:4102 gunes-payi -- node apps/mcp/dist/index.js
```

`GUNES_PAYI_EMAIL` ve `GUNES_PAYI_PASSWORD` ikisini de Claude'u başlatan sürecin ortamında sağlayın. Şifreyi komut argümanına, sohbete veya repoya yazmayın. Yoksa açık araçlar çalışır, `hesabim` ve `kurallari_acikla` açık giriş hatası verir. İlk özel sorguda `/auth/login` ile JWT alınır; yalnız bellekte tutulur, süresi dolunca yenilenir. HTTP 401 oturumu temizler; sonraki çağrı yeniden giriş yapar. Şifre/JWT araç çıktısına veya log'a yazılmaz; backend hata gövdeleri yansıtılmaz. Yönlendirme takip edilmez, HTTP istekleri 5 saniyede zaman aşımına uğrar.

## Claude Desktop

Desktop'ın yerel MCP yapılandırmasında (repoya koymayın), `args` içindeki yolu bu makinenin mutlak depo yoluyla değiştirin:

```json
{
  "mcpServers": {
    "gunes-payi": {
      "command": "node",
      "args": ["/MUTLAK/DEPO/YOLU/apps/mcp/dist/index.js"],
      "env": { "GUNES_PAYI_API_URL": "http://localhost:4102" }
    }
  }
}
```

Özel araçlar için kimlik değişkenlerini Desktop'ın sunucu sürecine kendi makinenizde güvenli biçimde sağlayın; paylaşılan proje yapılandırmasına eklemeyin. Desktop ortamı değişince sunucuyu yeniden başlatın.

## Araçlar

Bütün girdiler JSON nesnesidir; numaralar/kimlikler string olarak verilir (ör. `"3"`, örnek sözleşmede `"gunesli"`). Sonuçlar sade Türkçe metin ve `structuredContent` taşır.

| Araç | Girdi | Sonuç |
|---|---|---|
| `pazarlari_listele` | `{}` | Tür, ayrı zincir/öngörü fiyatı (MON/kWh), havuz (kWh) |
| `pazar_ozeti` | `{"pazar_no":"3"}` | Fiyat, arz, mevcut zincir geçmişinin min/max'ı, en fazla 10 işlem ve gezgin bağlantısı |
| `demo_saati` | `{}` | Demo zamanı (UTC), 0'dan başlayan gün indeksi, çalışıyor mu, sonraki kayda kalan gerçek saniye |
| `hesabim` | `{}` · giriş | Paneller, bağlantılar, pazar bakiyeleri, pending üretim/tüketim, çekilebilir gelir ve kurallar |
| `sertifika_dogrula` | `{"no":"3"}` | API sertifika kaydı, köken pazar, kWh ve yakma bağlantısı; 404'te bulunamadı |
| `kurallari_acikla` | `{"tur":"panel","no":"1"}` veya `{"tur":"baglanti","no":"2"}` · giriş | Kendi varlığının satış/alım sınırları ve kontrat garantisi |
| `ne_zaman_alayim` | `{"pazar_no":"3"}` | Öngörü örneklerinin minimumu ve veri sınırlaması; testnet notu |

Bilinçli olarak **yazma aracı yoktur**: MCP'den alım/satım, kural değişikliği veya zincir işlemi yapılmaz. İşlem kararı uygulamada kullanıcıya aittir. HTTP istemcisi ayrı `client.ts` dosyasındadır; `tools.ts` okuma ve sunum yapar. Ortak tipler ve API_ROUTES yalnız `packages/shared` kaynağından alınır.

### Mevcut backend sınırı (teslim engeli)

`PoolSnapshot.at` gerçek UTC kayıt zamanıdır; demo zamanı/slotu taşımaz. `/price-history?range=24h` son 24 **gerçek** saati döndürür; gelecekteki öngörü eğrisi yoktur. Saat duraklatılabildiği için gerçek zamanı demo saatine varsayımla dönüştürmüyoruz. `pazar_ozeti` bu nedenle `son24DemoSaat: null`, `ne_zaman_alayim` ise `onerilenDemoSaati: null` döndürür ve eksikliği açıklar. Son 24 demo saatinin extrema'sı ve bugünün en ucuz demo saati önerisi **tamamlanamadı**; backend/shared sözleşmesine demo zamanlı geçmiş/öngörü eğrisi gereklidir. Bu lane bu alanlara yazamaz. Eksik pending alanları da sıfır yerine `null` gösterilir.

Sertifika sorgusu API kaydını doğrular; bağımsız RPC doğrulaması yapmaz. `originReadings` boşsa fiziksel kaynak uydurulmaz. Fiyatlar testnet MON cinsindendir; gerçek para veya yatırım tavsiyesi değildir. Bağlantılardaki deposit ortak kullanıcı otomasyon bakiyesidir, bağlantılar arasında toplanmaz.

Örnek sorular:

- “Güneşli Konut pazarında şu an fiyat ne?”
- “Sertifika 3 gerçek mi?”
- “Demo saati çalışıyor mu, sonraki zincir kaydı ne zaman?”
- “Hesabımdaki panelleri ve çekilebilir geliri açıkla.”
- “Panel 1'in satış kuralını sunucu aşabilir mi?”
- “Pazar 3'te ne zaman alayım; demo saati eğrisi mevcut mu?”
