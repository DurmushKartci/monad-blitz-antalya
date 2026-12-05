# Sistem kaydı

Yönetici kapsam açarken, worker entegrasyon yaparken bu envanteri kullanır. Durumlar: `çekirdek` her projede işletilen düzen; `koşullu` tetikleyicisi gelince kullanılan ve pilotla doğrulanacak yetenek; `kaldırılmaya aday` gerekçeli karar bekleyen sistemdir. Kullanılmayan sistem sessizce bırakılmaz: akışa bağlanır, birleştirilir veya gerekçeli kararla kaldırılmaya aday gösterilir.

| Sistem / durum | Giriş komutu veya tetik | Klasör | Akış adımı / son kullanım kanıtı |
|---|---|---|---|
| Mesaj tüneli · koşullu | `python3 scripts/tunel/tunel.py dinle` / `push origin main` | [tunel](scripts/tunel/README.md) | İki makinede Claude oturumları; sahibi Durmuş; localhost sözleşme testleri `tests/tunel/` (GPD1), canlı yayın yöneticiye ait |
| Proje çekirdeği · çekirdek | `python3 scripts/core/roku_project.py --help` | [core](scripts/core/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Contributor · çekirdek | `python3 scripts/core/contributions.py onboard --help` | [contributions](contributions/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Kişi rehberi · çekirdek | `python3 scripts/core/kisiler.py liste` | [people](people/README.md) | Ekip, müşteri ve dış kişiler; Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Koordinasyon · çekirdek | `python3 scripts/coordination/coordinate.py status` | [coordination](scripts/coordination/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Asset hattı · koşullu | `python3 scripts/assets/asset_worker.py --help` | [assets](scripts/assets/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Toplantı kayıtları · koşullu | `python3 scripts/meetings/toplanti.py durum` | meetings | Proje sahibi toplantı kaydı verince; Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Pano · çekirdek | `python3 scripts/izleme/izleme.py ac` | [izleme](scripts/izleme/README.md) | Canlı durum, sorular, ekip, Git ağacı, proje beyni; Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Planlar · çekirdek | `python3 scripts/izleme/izleme.py plan yeni` | [plans](plans/README.md) | Büyük işin ilk adımı; Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Test kayıtları · çekirdek | `python3 scripts/core/test_kaydi.py --amac … -- <komut>` | [testler](orchestration/testler/README.md) | Her test koşusu; Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| İş boyutu ölçümü · çekirdek | `python3 scripts/core/roku_project.py boyut --lane <ağaç>` | [core](scripts/core/README.md) | Küçük işin kabulü; Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Hook'lar · çekirdek | Aracın olayları (oturum başı, sıkıştırma, araç öncesi) | [hook protokolü](orchestration/protocols/hooks.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Çalışma ağacı temizliği · çekirdek | `python3 scripts/coordination/worktrees.py temizle` | [coordination](scripts/coordination/README.md) | Plan kapanışı ve lane açılışı; Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Markdown grafı · çekirdek | `python3 scripts/izleme/izleme.py graf` | [graf](scripts/izleme/bilgi_grafi.py) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Skill kurulum · koşullu | `python3 scripts/core/install_skill.py` | [proje skill'i](skills/roku-project/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| CI · koşullu | GitHub pull_request | [workflows](.github/workflows/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Ajan profilleri · koşullu | Rolün başlatılması | [Codex](.codex/agents/README.md), [Claude](.claude/agents/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| GitHub şablonları · koşullu | Issue / PR açılışı | [GitHub](.github/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |
| Araştırma/tasarım merkezleri · koşullu | Araştırma veya UI kapsamı | [research](research/README.md), [design](design/README.md) | Henüz proje kullanım kanıtı yok; ilgili adımda pilotla doğrulanacak |

Bu tabloda aday sistem yok. Projeye yeni bir araç veya betik sistemi ekleyen, sahibi, tetikleyicisi, tüketicisi ve kanıtıyla buraya satır ekler. Ürün uygulamaları burada değil [uygulamalar indeksindedir](apps/README.md).

[Dosyalama sözleşmesi](orchestration/protocols/filing.md) · [İş akışı](orchestration/protocols/workflow.md) · [Proje haritası](README.md)
