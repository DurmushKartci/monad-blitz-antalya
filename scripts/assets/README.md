# Asset köprüsü

Yönetici onaylı istek başına asset-director kullanır; sınırlı Codex görüntü çağrısıdır.

- [asset_worker.py](asset_worker.py): varsayılan plan ve açık --execute.

Giriş: `python3 scripts/assets/asset_worker.py --help`. Alt komutların `--help` çıktısı argümanları açıklar; `--root` alt komuttan önce gelir.

Veri: İstek templates/ASSET-REQUEST.json şemasında; paylaşılabilir teslim outputs/<görev>/, runtime ortak yerel state içindedir.

Bağımlılık: Python 3.11+ standart kütüphane; core/coordination Git, asset köprüsü yalnız yürütmede mevcut yetkili Codex erişimi ister. Ek bütçe 0. Test: `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests/core`.

Durdurma: kısa CLI kendi biter; sunucu/uzun çağrıda yalnız bu işe ait kaydedilmiş PID’ye SIGTERM veya ön planda Ctrl-C; başka oturum sürecine dokunma. Bakım sahibi görevdeki `managedBy` contributor ve kapsamı veren yönetici; bu sistemde tek yazar.

[İlgili protokol](../../orchestration/protocols/assets.md) · [Dosyalama](../../orchestration/protocols/filing.md) · [Araçlar](../README.md)
