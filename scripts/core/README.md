# Proje çekirdeği

Yönetici yeni proje/kayıt açarken, contributor kimlik kurarken ve worker validate çalıştırırken kullanır.

- [roku_project.py](roku_project.py): validate/new-record/görev CLI, `sync-mode` (RokuOS kipi) ve `boyut` (lane'deki işi ölçer: [küçük](../../orchestration/protocols/workflow.md#iş-boyutu-üç-yol) sayılır mı). Yeni proje başlatma şablon deposundadır.
- [contributions.py](contributions.py): onboard, seçici senkron, aktarım durumu (`sync-status`), hesap değişimi (`rebind`), ortak projeye erişim bekleme (`wait-access`) ve görev sahipliği (`claim`, `release`, `handoff`).
- [rokuos_cek.py](rokuos_cek.py): RokuOS'tan çekme (`plan`, `uygula`, `isaretlendi`, `durum`): projede RokuOS tarafında açılan ya da değişen görev ve etkinlikleri repoya getirir; agent'ın çalıştıracağı tek sorguyu verir, sonucu üç yönlü birleştirir, yeni görevi repoya açar, bulguları yöneticiye iletilmek üzere Git dışı gelen kutusuna yazar. Ağa çıkmaz; kurallar [senkron protokolündedir](../../orchestration/protocols/rokuos-sync.md#rokuostan-çekme).
- [calisma.py](calisma.py): RokuOS çalışma oturumu planı (`plan`, `kaydet`, `ertele`, `durum`): görev çalışılırken oturum açılır, görev durumları oturuma işlenir, iş bitince ya da proje sahibi uzaklaşınca oturum kapanır. Ağa çıkmaz; kurallar [senkron protokolündedir](../../orchestration/protocols/rokuos-sync.md#çalışma-oturumu).
- [kisiler.py](kisiler.py): kişi rehberi (`ekle`, `duzenle`, `birlestir`, `unut`, `bul`, `liste`, `bagla`, `kurum-bagla`). Ekip üyeleri kendiliğinden görünür; müşteri ve dış kişiler eklenir. Kurallar [kişi rehberi protokolündedir](../../orchestration/protocols/people.md).
- [konum.py](konum.py): koordinasyon kaydının bu makinedeki yeri; her araç buradan okur. Kapı kurulunca yer depoya sabitlenir ve ortam değişkeniyle değişmez
- [kapi.py](kapi.py): birleşim kapısı. Git'in `pre-merge-commit` ve `reference-transaction` hook'larına kurulur (`kur`) ve bir lane'in işi `main`'e girerken kanıtı arar: onay, kapı kayıtları, kabul kaydı. `denetle lane/<kod>` eksikleri birleştirmeden söyler; `kademe lane/<kod>` kapının genişliğini (modül, ortak parça, tam tarama) ve koşulacak komutları ölçer. Ayrıntı [hook protokolündedir](../../orchestration/protocols/hooks.md#birleşim-kapısı)
- [hook.py](hook.py): Claude Code ve Codex hook'larının tek giriş noktası; olay JSON'unu stdin'den alır. Davranışı [hook protokolündedir](../../orchestration/protocols/hooks.md).
- [test_kaydi.py](test_kaydi.py): testi çalıştırır ve sonucunu `orchestration/testler/` altına sabit biçimli bir kayıt olarak yazar; `--liste` kayıtları döker. Koşu sürerken panoya canlı iz yazar (`.roku-local/izleme/kosan-testler/`), bitince siler. Biçim [kalite kapılarındadır](../../orchestration/protocols/quality-gates.md#test-kayıtları).
- [install_skill.py](install_skill.py): sağlayıcı skill girişlerini kurar.

Giriş: `python3 scripts/core/roku_project.py --help`. Alt komutların `--help` çıktısı argümanları açıklar; `--root` alt komuttan önce gelir.

Veri: Ortak kimlik .roku/project.json, özel bağlar Git dışı .roku-local/; kilit ortak yerel state içinde.

Bağımlılık: Python 3.11+ standart kütüphane; core/coordination Git, asset köprüsü yalnız yürütmede mevcut yetkili Codex erişimi ister. Ek bütçe 0. Test: `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests/core`.

Durdurma: kısa CLI kendi biter; sunucu/uzun çağrıda yalnız bu işe ait kaydedilmiş PID’ye SIGTERM veya ön planda Ctrl-C; başka oturum sürecine dokunma. Bakım sahibi görevdeki `managedBy` contributor ve kapsamı veren yönetici; bu sistemde tek yazar.

[İlgili protokol](../../orchestration/protocols/workflow.md) · [Dosyalama](../../orchestration/protocols/filing.md) · [Araçlar](../README.md)
