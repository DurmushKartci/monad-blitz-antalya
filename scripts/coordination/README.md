# Koordinasyon

Yönetici kapsam sahiplenirken kullanır.

- [coordinate.py](coordinate.py): manager/claim/release/status. Lane kaydı, alanı tutan contributor'ı da taşır. `claim` ve `release` eski ağaçları da temizler.
- [worktrees.py](worktrees.py): `liste` ve `temizle`. Eskiyen lane ağaçlarından yalnız kayıpsız silinebilenleri siler; kurallar [koordinasyon protokolündedir](../../orchestration/protocols/coordination.md#eski-çalışma-ağaçlarının-temizliği).

Giriş: `python3 scripts/coordination/coordinate.py status`. Alt komutların `--help` çıktısı argümanları açıklar; `--root` alt komuttan önce gelir.

Veri: SQLite ~/.local/state/roku-project/<localProjectId>/coordination.sqlite3; worktree içinde çoğaltılmaz.

Bağımlılık: Python 3.11+ standart kütüphane; core/coordination Git, asset köprüsü yalnız yürütmede mevcut yetkili Codex erişimi ister. Ek bütçe 0. Test: `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests/core`.

Durdurma: kısa CLI kendi biter; sunucu/uzun çağrıda yalnız bu işe ait kaydedilmiş PID’ye SIGTERM veya ön planda Ctrl-C; başka oturum sürecine dokunma. Bakım sahibi görevdeki `managedBy` contributor ve kapsamı veren yönetici; bu sistemde tek yazar.

[İlgili protokol](../../orchestration/protocols/coordination.md) · [Dosyalama](../../orchestration/protocols/filing.md) · [Araçlar](../README.md)
