# Tek yönetici ve lane sahipliği

[İş akışındaki](workflow.md) tek yönetici, tek lane ve en çok iki worker sınırı uygulanır. `coordinate.py` lane sahipliğini ve kapsam kilidini kaydeder ve sınırdan fazla açık lane'i reddeder (varsayılan iki; proje ayarı `maxActiveLanes`, en çok 4); biten lane bırakılmadan üçüncüsü açılmaz.

`localProjectId` bütün worktree'lerde korunur. SQLite varsayılan konumu `~/.local/state/roku-project/<localProjectId>/coordination.sqlite3`; worktree içinde çoğaltılmaz. `ROKU_PROJECT_STATE_DIR` aynı makinedeki ortak konumu değiştirebilir. Dağıtık koordinasyon yoktur; SQLite dosyasını senkron klasörle makineler arasında paylaşma.

```sh
python3 scripts/coordination/coordinate.py manager --id manager --model <yönetici-modeli>
python3 scripts/coordination/coordinate.py claim --lane lane-<kod> --manager manager --task <KOD> --workspace .worktrees/lane-<kod> --scope <yol> [--plan <plan-kodu>]
python3 scripts/coordination/coordinate.py status
```

## Kapsam dışına çıkış

Sahiplik worker'ı engellemez: gerekli bir indeks satırına, ortak bir tipe ya da test dosyasına dokunabilir. Ama sapma görünür olur. `python3 scripts/core/roku_project.py boyut --lane <ağaç>` çıktısındaki `outOfScope` alanı, lane'in sahiplendiği yolların dışında değişen dosyaları listeler. Küçük işte bu, işi incelemeye yükseltir. Normal işte yönetici listeyi inceleme istemine ekler; worker her kapsam dışı dosyayı raporunda gerekçelendirir ya da geri alır.

## Eski çalışma ağaçlarının temizliği

Lane ağaçları yer kaplar; işi biten ağaç diskte bırakılmaz. Temizlik üç yerden tetiklenir ve hepsi aynı kuralı uygular: pano açılışta ve altı saatte bir; `coordinate.py claim` ve `release` her çağrıda (yönetici lane açıp kapatırken, çıktıdaki `worktreesRemoved` alanı silinenleri verir); yönetici oturum başında, her birleşimden sonra ve proje sahibi istediği an `temizle` ile.

```sh
python3 scripts/coordination/worktrees.py liste          # ağaçlar, boyut, karar; hiçbir şey silinmez
python3 scripts/coordination/worktrees.py temizle        # kayıpsız silinebilenleri siler
python3 scripts/coordination/worktrees.py temizle --dene # yalnız ne silineceğini gösterir
```

Yalnız ana ağacın `.worktrees/` klasörünün doğrudan altındaki ağaçlara bakılır. Bir ağaç ancak aşağıdaki iki durumdan birinde silinir; ikisinde de commit kaybı olmaz:

| Ağaç | Koşul | Ne silinir |
|---|---|---|
| Bir planın lane'i, ana dala girmiş, temiz | Planı `tamamlandi` ya da `iptal` olunca, beklemeden | Ağaç ve dalı |
| Plansız lane, ana dala girmiş, temiz | 24 saat boşta | Ağaç ve dalı |
| Ana dala girmemiş, temiz | 7 gün boşta (`.roku/project.json` içindeki `worktreeIdleDays`; `0` kendiliğinden silmeyi kapatır) | Yalnız ağaç; dalı ve commit'leri kalır, `git worktree add` ile geri açılır |

**Plan sürerken ağaç durur.** Lane `claim --plan <plan-kodu>` ile bir plana bağlanır; plan panodan, şu anki içeriğiyle onaylanmamışsa `claim` reddedilir. `--size buyuk` açılmış görev plansız `claim` edilemez. lane kapanıp birleşse bile ağacı plan kapanana kadar silinmez, böylece revize ve karşılaştırma için aynı ağaca dönülür ve bağımlılıklar yeniden kurulmaz. Plan kapatıldığında (`izleme.py plan durum <kod> tamamlandi`) o planın temiz ağaçları hemen silinir. Terk edilmiş bir plan diski tutamaz: ağaç 7 gün boşta kalırsa plan açık olsa da genel kurala düşer.

Şunlar **hiçbir koşulda** kendiliğinden silinmez: kaydedilmemiş değişiklik ya da izlenmeyen dosya taşıyan ağaç, lane sahipliği açık ağaç, içinde çalışılan ağaç, `git worktree lock` ile kilitlenmiş ağaç, içinde özel RokuOS eşlemesi olan ağaç, sahiplik kaydı okunamayan proje. Uzun süredir dokunulmamış kirli ağaç panonun Ekip sayfasında "karar bekliyor" görünür; ne yapılacağını proje sahibi söyler. `--force` kullanılmaz. Ağaçla birlikte yok sayılan dosyalar (`node_modules`, derleme çıktıları, yerel `.env` kopyaları) da gider; saklanması gereken bir şey ağaçta yok sayılan dosyada tutulmaz.

Her silme panonun olay günlüğüne ağacın adı ve boşalan yerle yazılır.

`claim` için lane, manager, gerçek görev kodu, workspace ve bir veya daha fazla `--scope` verilir. Kapsam açık göreli dosya/dizin yoludur; keyfi glob kabul edilmez. Aynı fiziksel workspace'te üst/alt kapsam çakışmaları atomik reddedilir. Çalışmaya başlamadan yönetici kaydı, brief ve atomik kapsam sahipliği tamamlanır. Bir lane'in uygulama ve inceleme kayıtları aynı göreve bağlanır. Aynı anda en çok iki lane açık olabilir (proje ayarı `maxActiveLanes`); fazlası, biri bırakılana kadar reddedilir. Yönetici kimliği, lane, çalışma alanı ve kapsam bu araçta kayıtlıdır; dal ve taban SHA brief'te yazar. Ayrı bir Markdown kaydı tutulmaz.

Brief port, geçici test veritabanı ve build kaynaklarını/sorumlularını belirtir. Ortak workspace'te dosyanın tek yazarı ve Git işlemlerinin tek sorumlusu vardır. Diğer çalışanların değişiklikleri geri alınmaz. `release` yalnız sahibi tarafından, çalışanların durduğu ve çıktıların korunduğu doğrulanınca yapılır. Zaman aşımı otomatik devir değildir; devam eden yönetici `status` ile gerçek süreç/çıktıları güvenli biçimde uzlaştırır. Bu işbirliği kilididir, OS sandbox değildir.

[Brief şablonu](../../templates/LANE.md) · [Araçlar](../../scripts/README.md) · [Protokoller](README.md)
