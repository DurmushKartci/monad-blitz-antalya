# Uygulamalar

Projenin ürün kodu burada yaşar: her uygulama kendi klasöründe (`apps/web/`, `apps/api/`). Uygulama kendi çerçevesinin düzenini kullanır; proje beyninin "her dizinde README" ve bağlantı kuralları uygulamanın içinde geçerli değildir.

Her uygulamanın kökünde şunları söyleyen bir `README.md` bulunur ve aşağıdaki tabloya bağlanır: ne olduğu, nasıl çalıştırıldığı, **kontrol komutu** (test, tip, lint, build) ve lane'de kullanılacak port ile test veritabanı adı. Yönetici kapıda bu kontrol komutunu çalıştırır ([kalite kapıları](../orchestration/protocols/quality-gates.md#kapı)).

Kod ayrı bir depodaysa klasör açılmaz; tabloya deponun yolu, dalı ve komutları yazılır.

| Uygulama | Yer | Çalıştırma | Kontrol komutu |
|---|---|---|---|

| Güneş Payı API (modüler onion) | [api](api/README.md) | `npm --prefix apps/api run start:dev` (4100) | `npm --prefix apps/api run build` · `npm --prefix apps/api test -- --runInBand` (`gunes_payi_test`) |
| [Güneş Payı web](web/README.md) | `apps/web/` | `cd apps/web && npm install && npm run dev` (port 4620) | `npm --prefix apps/web run build` |
| Güneş Payı MCP | [mcp](mcp/README.md) | `npm --prefix apps/mcp start` (stdio; API 4102) | `npm --prefix apps/mcp run build` · `npm --prefix apps/mcp test` · `npm --prefix apps/mcp run test:live` |

[Proje haritası](../README.md) · [Ne nereye gider](../orchestration/protocols/filing.md)
