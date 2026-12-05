# Claude profilleri

Her rolün Claude tarafındaki başlatıcısı. Profil adı, `--agent` ile verilen addır.

| Rol | Profil |
|---|---|
| Yazar | [implementer](implementer.md) |
| Arayüz yazarı | [ui-implementer](ui-implementer.md) |
| Tasarımcı | [designer](designer.md) |
| İçerik yazarı | [content-writer](content-writer.md) |
| İnceleyici | [verifier](verifier.md) |
| Tasarım hakemi | [design-referee](design-referee.md) |
| Görsel yönetmeni | [asset-director](asset-director.md) |

Hangi rolün hangi sağlayıcı ve modelle çalıştığı [models.json](../../orchestration/policies/models.json) içindedir; profilde `model` alanı varsa yalnız varsayılandır. Çağrı biçimi [model politikasındadır](../../orchestration/policies/MODELS.md#çağrı); rolün ne yaptığı [rol sayfalarındadır](../../orchestration/roles/README.md).

[Üst dizin](../README.md)
