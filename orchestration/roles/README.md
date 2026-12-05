# Roller

Her agent tek bir rolle çalışır ve yalnız kendi sayfasını okur.

| Rol | Ne yapar | Sayfa |
|---|---|---|
| Yönetici | Kapsamı netleştirir, işi ayırır, worker başlatır, kanıtı değerlendirir, proje sahibine raporlar | [Yönetici](manager.md) |
| Worker | Tek bir brief'i uygular: yazar, arayüz yazarı, içerik yazarı, tasarımcı veya görsel hattı | [Worker](worker.md) |
| İnceleyici, tasarım hakemi | Teslimi yazandan bağımsız, salt okunur değerlendirir | [İnceleyici](reviewer.md) |

Rolün hangi modelle çalıştığı [models.json](../policies/models.json) içindedir; çağrı biçimi [model politikasındadır](../policies/MODELS.md).

[Orkestrasyon](../README.md) · [Proje haritası](../../README.md)
