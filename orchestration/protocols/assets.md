# Görsel hattı

Yönetici → görsel yönetmeni → görsel üretici → görsel yönetmeninin kontrolü → yönetici kabulü. Yönetici onayı zorunludur; her görsel isteği için tek seferlik, sınırlı bir üretim çağrısı verilir. İki oturum da aynı anda çalışan worker sınırına (varsayılan iki, `maxActiveLanes`) sayılır. Üst ve alt çalışmanın ilişkisi raporda kaydedilir.

**Görsel yönetmeni** [tasarım sözleşmesini](../../design/DESIGN.md), gerçek referansları ve [görsel envanterini](../../design/assets/README.md) okur; amaç, kompozisyon, renk, üslup, metin alanı, boyut, format ve saydamlığı [istek şablonuna](../../templates/ASSET-REQUEST.json) yazar. Tasarım kararı ve istem ondadır. Tasarım sözleşmesi boşsa istek yazılmaz; önce tasarım yönü alınır.

**Görsel üretici** yalnız o isteği üretir. [asset_worker.py](../../scripts/assets/asset_worker.py) sınırlı köprüdür: varsayılan yalnız plan gösterir, `--execute` gerçek çağrıyı yapar. Üretim aracı yoksa `BLOCKED` raporlanır; başka araç veya çizim kütüphanesiyle sessiz ikame yapılmaz. Hangi sağlayıcı ve aracın kullanılacağı [models.json](../policies/models.json) içindeki `image-generator` rolündedir.

**Çıktı nereye:** istekteki `output` yolu belirler. Yeniden kullanılacak görsel `design/assets/` altına gider ve envantere yazılır; tek bir kampanyaya ait görsel `marketing/<kampanya>/` altına gider. `outputs/<görev>/` yalnız paylaşılacak son kopyadır. İstekteki `taskCode` repo görev kodudur.

Üretimden sonra görsel yönetmeni gerçek görseli açarak tasarım ve kırpma değerlendirmesi yapar; yönetici yerleşimi doğrular.

Bir sağlayıcının oturumu diğer sağlayıcının modelini kendi model alanında çalıştıramaz; geçiş ayrı komut satırı çağrısıdır ([çağrı](../policies/MODELS.md#çağrı)). Bu hat, worker'ın alt oturum başlatma yasağının tek istisnasıdır. Ek ücretli API veya kredi varsayılmaz.

[Görsel envanteri](../../design/assets/README.md) · [Modeller](../policies/MODELS.md) · [Protokoller](README.md)
