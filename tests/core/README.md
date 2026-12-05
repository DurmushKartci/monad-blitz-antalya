# core testleri

Worker değişikliğin dar regresyonlarını, yönetici son aday kapısını buradan çalıştırır. `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests/core`; tam keşif `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests`.

- [test_calisma.py](test_calisma.py): çalışma oturumu planı: açma, görev güncelleme, iş bitince ve uzaklaşınca kapanma, sahibin oturumuna dokunmama, erteleme ve hook satırı.
- [test_hook.py](test_hook.py): hook betiğinin durum kartları, plan tetikleyicisi, güvenlik engeli ve pano satırı.
- [test_kapi.py](test_kapi.py): birleşim kapısı gerçek Git deposunda: her birleştirme biçimi, uydurma kanıt, eski onay, adı değişen dal; engelin serbest/durdur tablosu.
- [test_test_kaydi.py](test_test_kaydi.py): test kayıt komutu, çıktı ayrıştırma ve kayıtsız test engeli.
- [test_kisiler.py](test_kisiler.py): kişi rehberi: ekleme, benzer ad arama, birleştirme, unutma, iletişim bilgisinin reddi, dizin ve sayfa üretimi, RokuOS bağının yalnız makinede durması.
- [test_records.py](test_records.py): kayıt şablonlarının hedef konumda bağlantı ve üstüne yazma sözleşmesi.

Canlı veri kullanılmaz. [Kalite kapıları](../../orchestration/protocols/quality-gates.md) · [Test dizini](../README.md)
