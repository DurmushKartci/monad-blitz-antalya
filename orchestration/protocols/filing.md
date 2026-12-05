# Ne nereye gider

Her kaydın ve her ürünün tek yeri vardır. Yer bulunamıyorsa tahmin edilmez; yönetici proje sahibine sorar ve sonucu [proje kurallarına](../../RULES.md) yazar.

## Ürün

| Ne | Yer | Not |
|---|---|---|
| Uygulama kodu (web, API, mobil, arka plan işi) | `apps/<ad>/` | Kendi çerçevesinin düzenini kullanır; testleri kendi içindedir. Kökünde çalıştırma, test ve kontrol komutlarını veren bir `README.md` bulunur ve [uygulamalar indeksine](../../apps/README.md) bağlanır |
| Kod ayrı bir depodaysa | [apps/README.md](../../apps/README.md) içinde bir satır | Deponun yolu, dalı ve komutları |
| Proje aracı veya betiği | `scripts/<sistem>/`, testleri `tests/<sistem>/` | Ekibin projeyi işletmek için elle çalıştırdığı araçtır. Ürünün çalışırken kullandığı veya müşteriye dokunan kod (ör. e-posta gönderimi) üründür ve `apps/` altındadır. Bağımlılığı varsa kendi klasöründe bildirilir. [Sistem kaydına](../../SYSTEMS.md) satır eklenir |
| Tasarım yönü ve kimlik | [design/DESIGN.md](../../design/DESIGN.md) | Projenin kimliğinin tek otoritesi |
| Proje sahibinin verdiği hazır tasarım dili paketi | Depo dışında; yolu [proje kurallarında](../../RULES.md) | Depoya girmez; kuralları [sözleşmeye çevrilir](workflow.md#iş-türüne-göre) |
| Yeniden kullanılacak görsel | `design/assets/` ve [envanteri](../../design/assets/README.md) | Logo, ikon, marka görseli |
| Hedef kitle, mesaj, kanal | [marketing/STRATEGY.md](../../marketing/STRATEGY.md) | |
| Kampanya veya içerik serisi | `marketing/<kampanya>/` | Metinler, o kampanyaya özel görseller ve düzenlenebilir kaynak dosyalar; düzeni [marketing indeksindedir](../../marketing/README.md) |
| Araştırma | `research/<konu>/` | Notlar ve indirilen kaynaklar; özet [bulgulara](../../research/FINDINGS.md), okunan kaynaklar [kaynak listesine](../../research/SOURCES.md) |
| Toplantı raporu ve dökümü | `meetings/<kimlik>/` | `toplanti.py hazirla` açar, `bitir` kapatır; asıl video ve ses depoya girmez. Düzeni toplantı protokolündedir, indeksi toplantılar |
| Paylaşılacak nihai teslim | `outputs/<görev-kodu>/` | Dışa aktarılmış son hâl; kaynak dosya değil. Kökünde `README.md`, [çıktı indeksine](../../outputs/README.md) bağlı |

## Yönetim kayıtları

| Ne | Yer | Nasıl açılır |
|---|---|---|
| Görev | `tasks/<kod>.md` | `roku_project.py create-task`; [BACKLOG](../../BACKLOG.md) ve görev indeksi kendiliğinden üretilir, elle yazılmaz |
| Kişi (ekip, müşteri, dış) | `people/registry.json` ve `people/<kimlik>.md` | `kisiler.py ekle`; kurallar [kişi rehberindedir](people.md). İletişim bilgisi yazılmaz |
| Karar | `decisions/S-<nn>-<ad>.md` | `new-record --type decision` |
| Plan | `plans/P-<nn>-<ad>.html` | `izleme.py plan yeni` |
| Test kaydı | `orchestration/testler/<tarih>-<kod>.json` | `test_kaydi.py --amac … -- <komut>` |
| Proje kuralı | [RULES.md](../../RULES.md) | Elle, tek satır |
| Ertelenen iş veya borç | `followups/F<n>.md` | `new-record --type followup` |
| Brief | `orchestration/briefs/<kimlik>.md` | `new-record --type brief` |
| Worker raporu | `orchestration/runs/<kimlik>.md` | `new-record --type run` |
| İnceleme, kabul, SHA | `orchestration/integration/<görev>.md` | `new-record --type integration`; görev başına tek dosya |
| Durdurma, rafa kaldırma, devir | `archive/<kimlik>.md` | `new-record --type archive` |

Tam komut: `python3 scripts/core/roku_project.py new-record --type <tür> --id <kimlik> [--task <kod>]`. Araç şablonu doğru bağlantılarla kopyalar, indekse satır ekler ve var olan kaydın üzerine yazmaz. Şablon dosyası elle kopyalanmaz. Hangi sözün karar, hangisinin kural veya takip olduğu [iletişim protokolündedir](communication.md#hangi-söz-nereye-yazılır).

## Git dışında kalanlar

| Ne | Yer |
|---|---|
| Kişiye özel RokuOS bağları | `.roku-local/<contributor>.json` |
| Araçların çalışma verisi | `.roku-local/<sistem>/` |
| Koordinasyon kilidi | `~/.local/state/roku-project/<proje-kimliği>/` |
| Lane çalışma ağaçları | `.worktrees/` |
| Geçici çalışma | Repo dışı geçici alan; kanıtın kalıcı yeri değildir |

Bağımlılık ve derleme klasörleri ([.gitignore](../../.gitignore) içinde olmayan her yeni tür) oraya eklenir. Sır dosyaları hiçbir yere yazılmaz.

## Doğrulamanın şart koştuğu

`python3 scripts/core/roku_project.py validate` şunları hata sayar (`--rapor` aynı denetimi yapar, ayrıca uyarıları ve değiştirilmiş çekirdek dosyaları listeler; bunlar hata değildir):

- **README'siz dizin.** Her dizinde ne olduğunu ve kimin kullandığını söyleyen bir `README.md` bulunur.
- **Ulaşılamayan Markdown.** Her `.md` dosyası kök [README](../../README.md)'den bağlantı zinciriyle ulaşılabilir olmalı ve en az bir gelen bağlantı taşımalıdır. Yeni dosyayı açan (ürün ve içerikte worker, yönetim kaydında araç) onu üst dizinin README'sine bağlar; kök README'ye yalnız yeni bir üst düzey klasör açıldığında dokunulur. İndekse ilk satır eklenirken "Henüz … yok" satırı silinir.
- **Kırık bağlantı** ve proje dışına çıkan bağlantı.

Taranmayanlar: `apps/<ad>/` içindeki her şey (yalnız uygulamanın kök `README.md` dosyası taranır), `node_modules`, `.next`, `.venv`, `__pycache__`, `.worktrees`, `.roku-local`, `.playwright-mcp`. Başka bir klasörün taranmaması gerekiyorsa (yerel veri, derleme çıktısı) betik değiştirilmez; desen [proje kimliğindeki](../../.roku/README.md) `validateIgnore` listesine eklenir.

## Adlandırma

Klasörler küçük harf ve tire kullanır. İstisna: `tests/<sistem>/` ve `scripts/<sistem>/` Python paketidir; tek kelime veya alt çizgi kullanır ve test klasörü boş bir `__init__.py` taşır. Görev kodu, `S-<nn>-<ad>` ve `F<n>` kimlikleri şemadır.

## Projede düzenlenmeyen dosyalar

Şablondan gelen ve her projede aynı kalan çekirdek dosyalar düzenlenmez: [AGENTS.md](../../AGENTS.md), [CLAUDE.md](../../CLAUDE.md), `orchestration/protocols/`, `orchestration/roles/`, [model politikası](../policies/MODELS.md), şablonla gelen betikler (`scripts/core`, `scripts/coordination`, `scripts/assets`, `scripts/izleme`) ve testleri, `templates/`, şablonla gelen `skills/<paket>/` klasörleri ve agent profilleri. Projenin kendi eklediği `scripts/<sistem>/` ve `tests/<sistem>/` projenindir. Projeye özel ihtiyaç [proje kurallarına](../../RULES.md) yazılır. `validate --rapor` değiştirilmiş çekirdek dosyaları listeler; şablon güncellemesi onları ezmez ama yenileyemez de.

Projenindir ve serbestçe düzenlenir: yukarıdaki tablolardaki her yer, kök `README.md`, `PROJECT.md`, `STATUS.md`, `SYSTEMS.md`, `RULES.md`, [models.json](../policies/models.json), `.gitignore` ve dizin indeksleri (`scripts/README.md`, `tests/README.md`, `skills/README.md`, `design/README.md`).

[Protokoller](README.md) · [İş akışı](workflow.md)
