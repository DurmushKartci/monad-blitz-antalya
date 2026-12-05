# izleme testleri

Worker değişikliğin dar regresyonlarını, yönetici son aday kapısını buradan çalıştırır. `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests/izleme`; tam keşif `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests`.

- [test_bilgi_grafi.py](test_bilgi_grafi.py): sentetik geçici kök regresyonları.
- [test_izleme.py](test_izleme.py): sentetik geçici kök regresyonları.
- [test_push.py](test_push.py): telefon bildirimi: VAPID imzası (RFC 6979 vektörü), yalnız bilinen push servislerine abonelik, yeni işin bir kez bildirilmesi, silinen aboneliğin düşmesi, simge ve manifest.
- [test_lakap.py](test_lakap.py): worker lakaplarının kuralı (sağlayıcı, boyut, effort) ve yasak adlar.
- [test_rehber.py](test_rehber.py): panonun Kişiler sayfasının verisi.
- [test_toplantilar.py](test_toplantilar.py): panonun Toplantılar sayfasının verisi ve dosya sunumunun sınırları.
- [test_worktrees.py](test_worktrees.py): eski lane ağaçlarının temizliği; geçici bir Git deposunda çalışır.

Canlı veri kullanılmaz. [Kalite kapıları](../../orchestration/protocols/quality-gates.md) · [Test dizini](../README.md)
