# Contributor bazlı canlı RokuOS senkronu

Git ortak proje/iş bağlamının, canlı `rokuos` ise kişinin yetkili görev kayıtlarının kaynağıdır. `rokuos-local` yalnız sentetik test içindir. Repo görevi herkesçe görülür; kişinin RokuOS'una tüm ekip görevlerini otomatik taşımak yasaktır. Senkron iki yönlüdür: repodaki değişiklik RokuOS'a aktarılır, RokuOS'ta açılan ya da değişen kayıt [çekilir](#rokuostan-çekme). İkisi de oturum ve görev geçişlerinde agent tarafından yapılır; sürekli arka plan watcher yoktur. Çalışılırken RokuOS'ta [çalışma oturumu](#çalışma-oturumu) da kendiliğinden açılıp kapanır.

## Kip: ortak, kişisel veya kapalı

Proje, RokuOS ile nasıl çalışacağını kendisi seçer; seçim `.roku/project.json` içindeki `syncMode` alanındadır ve `roku_project.py sync-mode <kip>` ile değişir. Kipi proje sahibi belirler.

| Kip | Değer | Ne olur |
|---|---|---|
| Ortak | `shared` | Ekip aynı workspace'teki tek PROJECT'e yazar; her görevin tek canlı kaydı olur. İlk aktaran oluşturur, diğerleri görev işaretiyle bulup aynı kayda bağlanır. Projeyi göremeyen kişi kişisel kopya açmaz; `contributions.py wait-access` ile erişim bekler. |
| Kişisel | `per-contributor` | Herkes yalnız yönettiği görevleri kendi RokuOS'undaki kendi projesine yansıtır. |
| Kapalı | `off` | RokuOS'a hiçbir şey gitmez; plan boş döner. |

Her kipte repo tek doğrudur; RokuOS onun kişiye göre yansımasıdır.

## Bağlantısız çalışma ve bekleyen aktarım

Görev her zaman önce repoya yazılır; RokuOS'a erişim olmaması görev açmayı, almayı veya güncellemeyi engellemez. Ayrı bir kuyruk tutulmaz: bekleyen iş, repodaki görev ile son aktarılan görüntünün farkıdır ve `contributions.py sync-status` ile bağlantı gerekmeden okunur. [Ekip sayfası](../../scripts/izleme/README.md) aynı durumu gösterir.

| Durum | Anlamı | Ne yapılır |
|---|---|---|
| `aktarildi` | Canlı kayıt repo ile aynı | — |
| `bekliyor` | Yeni görev ya da aktarılmamış değişiklik | Bağlantı varsa aktar |
| `catisma` | Aynı alan iki tarafta farklı değişmiş | Kişiye sor, uzlaştır |
| `baska-hesap` | Açık RokuOS hesabı bu kişinin bağlı hesabı değil | Yazma; doğru hesabı ya da `rebind` kararını bekle |
| `erisim-bekliyor` | Ortak projeyi bu kişi henüz göremiyor | Erişim gelince bağla |
| `bagsiz` | Kişi RokuOS'a hiç bağlanmamış | İsterse bağlar; bağlamadan da çalışır |
| `kapali` | Proje kipi kapalı | — |

**Oturum başında ve görev geçişinde** agent `sync-status` çalıştırır. Bekleyen varsa ve canlı `rokuos` erişilebiliyorsa taze `connection_status` ile `sync-plan` alır ve adımları uygular; erişim yoksa bunu söyler, işe devam eder. `sync-plan` yanlış hesapta, bağsız kişide ve kapalı kipte boş plan ve nedenini döndürür: bu durumlarda canlıya yazılmaz.

**Hesap değişimi.** Kişi RokuOS hesabını gerçekten değiştirdiyse bunu açıkça söyler; ancak o zaman `contributions.py rebind --connection <canli-sonuc.json> --user-request "Kullanıcının isteği"` çalıştırılır. Eski eşleme `.roku-local/` içinde arşivlenir, görevler yeniden `bagsiz` olur ve yeni hesaba `resolve` + `bind` ile bağlanılır. Eski hesaptaki canlı kayıtlar silinmez, taşınmaz.

## Yeni contributor ve proje seçimi

1. [CONTRIBUTING](../../CONTRIBUTING.md) ve proje/durum/karar/görev dizinini oku, kişiye kısa proje tanıtımı yap. `contributions.py onboard` ile seçtiği kimliği aç. Önceki kişinin adını veya hesabını varsayma.
2. RokuOS yoksa repo ile devam et, senkron `UNBOUND` kalır. Varsa başarılı SessionStart bağlamını kullan; bağlam yoksa canlı `connection_status` ve gerekli Sistem rehberini oku. Erişilebilir workspace listesi yetki sınırıdır.
3. Bu repo UUID'sinin `roku-project:<UUID>` işaretini taşıyan PROJECT'i erişilebilir workspace'lerde dar sorguyla ara. `search_records` veya `search_context_entities` kullan; yalnız ilgili ilk adayları `get_context_entity` ile aynı workspace kapsamında doğrula. Tüm görevleri veya kişisel veriyi çekme. Benzer ad tek başına eşleşme değildir.
4. Geri okunan adayları `[{"workspaceId":"...","project":{...}}]` biçiminde geçici dosyaya koy. `contributions.py resolve --connection <canli-sonuc.json> --projects <adaylar.json>` karar verir: `USE_EXISTING`, `ASK_PROJECT`, `ASK_WORKSPACE` veya ortak kipte `ASK_SHARED` (proje ekipte açıldıysa erişim beklenir, açılmadıysa ortak workspace seçilir). `ASK_*` çıktısını kullanıcıya sor; cevap gelmeden ilgili oluşturma/bağlama adımına geçme. Tek workspace varsa da eşleşmeyen projenin konumunu kendiliğinden seçme.
5. Kullanıcının seçtiği workspace'te mevcut uygun CATEGORY'yi doğrula. Yeni PROJECT gerekiyorsa `create_context_entity kind=PROJECT`, categoryIds ve summary içinde çıplak `roku-project:<UUID>` sözcüğü kullan. Mevcut projeyi kullanıcı teyit ettiyse işareti güncel sürümle summary'ye ekle. İlişkileri doğrula ve PROJECT'i geri oku. Araçta görünmeyen şirket paylaşımını varsayma.
6. `roku_project.py bind --connection <canli-sonuc.json> --project-input <kapsamli-proje.json> --workspace-id ... --project-id ... --category-id ...` yalnız aktif contributor'ın özel eşlemesini yazar. `--project-input` dosyası `{"workspaceId":"...","project":{...}}` biçimindedir; `project`, `get_context_entity` sonucunun kendisidir. Proje–kategori bağı bu sonuçta görünmez; `get_related_entities` ile doğrulanır. Her live işlemde doğru `workspaceId` gönder; MCP'nin default workspace'ine güvenme. Hesap/erişim değişmişse eski bağdan işlem yapma.

CLI JSON'u gerçek MCP çağrısı değildir; girdiler agentın taze araç sonuçları olmalıdır. UUID veya workspace adı uydurmak doğrulama sayılmaz. Token/parola dosyaya yazılmaz.

## Görev seçimi ve kimlik

`tasks/<ortak-kod>.md` kalıcı repo UUID'si, kodu, revizyonu, `managedBy` listesi ve paylaşılan kapsamı taşır. Canlı kod, UUID ve version yalnız `.roku-local/<contributor>.json` eşlemesindedir. Dosya adındaki kod repo kodudur; her kullanıcının canlı kodunun aynı olacağını varsayma. Kod verilmezse rastgele üretilir; paralel dallarda sayaç çakışması oluşturmaz.

`contributions.py sync-plan --connection ...` sadece aktif contributor'ın yönettiği görevleri planlar. Başkasının görevi ancak kullanıcının açık isteğiyle `include-task --task <kod> --user-request "Kullanıcının isteği"` kullanılarak tekil dahil edilir. `exclude-task` ek izni kaldırır. Görev `contributions.py claim | release | handoff --task <kod> [--to <kişi>]` ile alınır, bırakılır ve devredilir; her biri görev dosyasındaki sahiplik günlüğüne tarihli bir satır düşer ve başkasındaki görev sessizce alınamaz. Sahiplik devrinde eski contributor için sonraki plan görevü dışarıda bırakır; eski canlı kaydı otomatik silmez, arşivlemez veya başka hesaba devretmez.

Aynı şirket projesindeki her görev için tek canlı yazım/ilk oluşturma sahibi belirle; ekip bunu görev/PR üzerinde uzlaştırır. Marker araması sunucu taraflı unique constraint değildir. İki makinede aynı anda yeni kayıt oluşturma; belirsiz yazım sonucunda sabit mutation kimliğiyle retry yapıp geri oku. Yerel SQLite veya bu plan makineler arası kilit sağlamaz.

Yeni canlı görev için önce workspace + PROJECT kapsamında planın `marker` değerini summary'de arat. Tek ve tam eşleşmeyi geri oku; başka contributor aynı şirket projesinde görünür bir kayıt oluşturmuşsa onu yeniden kullan. Yoksa CATEGORY + PROJECT contextLinks, paylaşılan alanlar ve summary'de bu marker ile oluştur. Kod sunucudan gelir. Görünürlük/izin yoksa başka kişinin kaydını var sayma veya yerel planı şirket çapında senkron kanıtı sunma.

İlk bağlamada ortak alanlarla canlı alanlar eşit olmalı. Mevcut eski görevün marker'ı yoksa gerçek kimliğini kullanıcı bağlamıyla doğrula, gerekirse güncel sürümle summary'ye ekle; sadece başlık benzerliğiyle yeniden oluşturma. Başkasının kişisel detaylarını ortak task açıklamasına kopyalama.

## Güncelleme ve çatışma

Planın `REFRESH_THEN_RECONCILE` satırında canlı UUID ve son görülen sürüm vardır; bunlar doğrudan yazma izni değildir. Önce canlı görevi geri oku, seçili contributor'ın hâlâ görevü yönettiğini/tekil iznini ve mevcut PROJECT/CATEGORY bağlarını kontrol et. `mirror-task --task <ortak-kod> --connection ... --input <geri-okuma.json>` üç yönlü alan karşılaştırması yapar: son canlı snapshot, mevcut repo, taze canlı sonuç. İki tarafta aynı alan farklı değişmişse durur. `--input` dosyası canlı görevin geri okunmuş hâlidir ve `workspaceId`, `code`, `version`, `itemType`, `contextLinks` ile karşılaştırılan alanları taşır. Kimlik, durum ve bağlar `get_task_by_code` ile, açıklama metni `get_task` ile okunur. `get_task` görevin yanında ilişkili bağlamı da döndürür; bu RokuOS'un bilerek verdiği bağlamdır ve işe yarıyorsa kullanılır, ama repoya ya da ortak görev açıklamasına kopyalanmaz. Eski sürümü, farklı canlı kimliği ve aynı sürümde farklı alanları reddeder. Bağımsız alan değişikliklerini birleştirir, görevün çalışma notlarını korur.

Yalnız repoda değişmiş alanları canlıya güncel `baseVersion` + sabit idempotency ile gönder. İş başlarken görev repoda `IN_PROGRESS` yapılır ve aktarılır; canlı kayıt ara durumu da gösterir. Yeni görev oluşturulurken sunucu `workKind` ister; işin türüne uyan değer verilir. Lifecycle için `transition_task`, alanlar için `update_task`, çoklu alan güncellemelerinde uygun `batch_update_records` kullan; her sonucu denetle. Planın ilk oluşturma kimliği retry'da sabittir; sonraki farklı mutation'larda `repoTaskId:revision:operation` ile ayrı kimlik kullan. Sonucu geri okuyup tekrar mirror et. Stale revizyon/sahiplik durumunda yeniden planla. Ortak description bloğu doğrudan değiştirilmez; `revise-task` kullanılır, kanıt/notlar blok dışında düzenlenebilir.

Aynı şirket PROJECT/task'i gerçekten erişilebilir paylaşmak sunucu yetkisine bağlıdır. Bu şablon sunucuda workspace üyeliği veya cross-owner erişim yaratmaz. Ayrı kişisel projeler kullanıldığında aynı repo görevi farklı canlı kayıtlara eşlenebilir. Çok hesaplı canlı senkron gerçek hesaplarla ayrıca kabul edilmelidir.

## RokuOS'tan çekme

Proje RokuOS'ta da yönetilir: görev orada açılabilir, durumu orada değişebilir, projeye toplantı eklenebilir. Çekme bunları repoya getirir. Kararı `scripts/core/rokuos_cek.py` verir; agent yalnız sorguyu çalıştırıp sonucu ona taşır. Kapalı kipte, bağsız kişide ve yanlış hesapta çekilmez.

1. `python3 scripts/core/rokuos_cek.py plan` çalıştırılacak tek sorguyu verir: projeye bağlı, son çekmeden beri güncellenen görev ve etkinlikler (`search_tasks`, aynı workspace ve proje). Sorgu olduğu gibi çalıştırılır; birden çok sayfa varsa hepsi alınır.
2. Sonucun `data` dizisi geçici bir dosyaya `{"items": [...]}` olarak yazılır (repo dışı) ve `uygula --girdi <dosya>` çalıştırılır.
3. Açıklaması gereken görev varsa araç `detayGerekli` listesini verir: her biri `get_task` ile okunur, sonuçlar aynı dosyaya `"details": {"<id>": <sonuç>}` olarak eklenir ve `uygula` yeniden çalıştırılır.
4. Yeni görev repoya girdiyse `isaretYaz` her biri için RokuOS kaydına yazılacak görev işaretini verir: `update_task` güncel `baseVersion` ile çalıştırılır, dönen sürüm `isaretlendi --task <kod> --version <sürüm>` ile kaydedilir.
5. Araç `commit: true` derse repodaki görev değişiklikleri tek commit olur (`chore(rokuos): RokuOS'tan çekildi`).

Ne olur:

- **Bağlı görev RokuOS'ta değişmişse** üç yönlü birleştirilir (son görülen canlı hâl, repo, yeni canlı hâl). Durum ve öncelik iki tarafta farklı değişmişse **RokuOS esas alınır** ve bulguda yazılır. Başlık ya da açıklama iki tarafta farklı değişmişse çatışmadır: repo yazılmaz, proje sahibine sorulur.
- **RokuOS'ta açılmış, repoda olmayan görev kendiliğinden repo görevi olur;** kodu korunur, yöneteni çeken kişidir. Başlatmak proje sahibinin kararıdır; yönetici kendiliğinden işe girişmez. İlk çekmede RokuOS'ta önceden kapanmış eski işler taşınmaz.
- **Projeye bağlı yeni etkinlik** bulgu olarak verilir; toplantıysa toplantı protokolüne göre ele alınır. Toplantı aktarımında bizim açtığımız etkinlik ve ilk çekmede var olanlar yeni sayılmaz.
- **RokuOS'ta arşivlenen görev** repodan silinmez; bulgu verilir ve sorulur.
- **Bizim yazdığımız sürüm geri geldiğinde** hiçbir şey yapılmaz.
- Başkasının yönettiği ortak görev bu kişinin çekmesinde değişmez; o görevin yöneteni çeker.

**Ne zaman:** oturum başında ve proje sahibi yazdığında, son çekme yarım saatten eskiyse hook hatırlatır (yarım saatte bir kez). Görev geçişinde de çekilir. **Bulgular agent'a kendiliğinden verilir:** `uygula` çıktısında yazılır; ayrıca Git dışı gelen kutusuna (`.roku-local/rokuos-gelen.json`) düşer ve teslim edilmemiş bulgu yöneticinin bir sonraki araç çağrısında, proje sahibinin sözünde ya da tur biterken bağlamına eklenir. Böylece çekmeyi agent dışında bir süreç yaptığında da bilgi yöneticiye ulaşır.

Repoda tarih ve atanan kişi alanı yoktur; RokuOS'taki bu değerler şimdilik repoya yansımaz.

## Çalışma oturumu

Proje RokuOS'a bağlıysa, bu makinedeki kişinin görevi üzerinde çalışılırken RokuOS'ta bir **çalışma oturumu** açık olur. Oturum proje sahibinin gerçek mesaisidir: süresi onun çalıştığı saat sayılır, görev eforu oturumdan yazılır. Bu yüzden kendiliğinden açılır ve kapanır ama süre, ad, açıklama ve puan uydurulmaz.

[`calisma.py`](../../scripts/core/README.md) ne yapılacağını söyler; ağa çıkmaz. Hook üç anda bakar ve gerekiyorsa yöneticiye tek satır ekler: oturum başında, proje sahibi mesaj yazınca ve yöneticinin turu biterken (tur sonunda bir kez devam ettirir). Görevi `IN_PROGRESS` yaptığın anda da planı kendin çalıştır; hook yalnız unutulanı yakalar.

| Ne zaman | Plan | RokuOS'ta |
|---|---|---|
| Görev `IN_PROGRESS` ve açık oturum yok | `START` | `start_work_session` (`activateTaskIds`, planın `clientMutationId`'si). `WORK_SESSION_ALREADY_ACTIVE` dönerse ikincisi açılmaz: o oturumu `set_work_session_tasks` ile kullan |
| Görev başladı, bitti, ertelendi, iptal edildi ya da bekletildi | `UPDATE` | Başlayan `set_work_session_tasks activate`; biten, ertelenen, iptal edilen `set_work_session_task_status` (`COMPLETED`, `DEFERRED`, `CANCELLED`); `BACKLOG`/`PLANNED`/`PAUSED` olan `deactivate` |
| Projede sürmekte olan görev kalmadı | `FINISH` (iş bitti) | Kısa ajan özeti `write_work_session_summary` (`append`; yapılan iş ve görev kodları, Markdown), sonra `finish_work_session` |
| Proje sahibi 30 dakikadan uzun süre yazmadan döndü | `FINISH` (uzaklaştı) | Oturum kapatılır; kapanış saatine o aranın da girdiğini sahibine söyle. Arayı çıkarmak isterse onun sözleriyle `adjust_work_session_segments`. Çalışma sürüyorsa planın sonraki adımı yeni oturumu açar |
| Proje sahibi "bugünlük bu kadar", "çalışmayı bitir", "paydos" dedi | `FINISH` (sahip istedi) | Oturum kapatılır |
| "Molaya çıkıyorum", "ara veriyorum" dedi / sonra yeniden yazdı | `PAUSE` / `RESUME` | `pause_work_session` / `resume_work_session` |
| Oturum bu projenin değil (sahip açmış ya da başka proje görevi var) | `RELEASE` | Yalnız bu projenin görevleri çıkarılır; oturum açık kalır |

Her adımdan sonra canlı oturumu `get_current_work_session` ile geri oku, sonucu geçici dosyaya koy ve `calisma.py kaydet --input <dosya>` çalıştır; oturumu bu adımda sen açtıysan `--acti` ekle. Plan `taskUpdates` verdiyse aynı adımda görevlerin [İlerleme](#görev-ilerlemesi) notlarını yaz. Plan `NONE` dönene kadar tekrarla. Görevin durumunu oturumdaki görev için `set_work_session_task_status` değiştirir; ayrıca `transition_task` gönderme, görevi geri okuyup `mirror-task` ile eşle. Kapatırken görev durumu değişmez, efor kendiliğinden yazılır: `log_task_effort` kullanma.

- **Yalnız aktarılmış görev.** Görev canlıda yoksa plan onu `unsynced` diye yazar; önce senkron.
- **Uydurma yok.** Oturuma ad, açıklama ve moral/odak/enerji puanı yalnız proje sahibinin açık sözüyle yazılır. Günlüğe bir şey yazılmaz.
- **Erişim yoksa:** `calisma.py ertele --neden "…"`. Aynı plan bir daha hatırlatılmaz, iş durmaz; görevler değişince plan yeniden gelir.
- **Bağsız, başka hesapta ya da kipi kapalı projede** oturum açılmaz.

## Görev ilerlemesi

RokuOS görevinin **İlerleme** bölümü görevin canlı günlüğüdür ve güncel tutulur: proje sahibi görevi RokuOS'ta açtığında ne olduğunu, neye takıldığını ve nerede kaldığını oradan görür. Repo görev dosyası yine önce yazılır; İlerleme onun kısa, okunur yansımasıdır. Yazan yöneticidir (worker RokuOS'a yazmaz); araç `add_task_update`'tir.

| Ne zaman | Tür | İlerleme yüzdesi |
|---|---|---|
| Görev başladı | `PROGRESS`: ne yapılacak, hangi yol (küçük, normal, plan) | Boş ya da `0` |
| Bir adım geçti: plan onaylandı, lane açıldı, teslim geldi, inceleme geçti, birleşti | `PROGRESS`: ne oldu, sıradaki adım | Yalnız sayılabilen adımdan (ör. planın 5 adımından 3'ü bitti → `60`); tahmin yazılmaz |
| Proje sahibine soru açıldı, iş bir şeye takıldı | `BLOCKER`: neyi beklediği, kimden | Değişmez |
| Proje sahibi karar verdi, takılan çözüldü | `DECISION`: kararın kısa hâli ve kaynağı (soru kodu ya da karar kaydı) | Değişmez |
| Görev başka kişiye devredildi | `HANDOVER`: kime, nerede kaldı | Değişmez |
| Görev bitti | `PROGRESS`: ne teslim edildi, kanıtı (test kaydı, commit) | `100` |
| Ertelendi ya da iptal edildi | `NOTE`: neden | Değişmez |

- [Çalışma oturumu](#çalışma-oturumu) planı başlayan ve biten görevler için `taskUpdates` satırını da verir: oturum adımıyla birlikte yazılır. Ara adımlar (onay, teslim, engel, karar) için ayrıca yaz.
- Kısa Markdown: iki üç cümle ya da madde. Sır, kişisel veri, başkasının özel bilgisi ve ham log yazılmaz; repo notlarıyla çelişmez.
- `clientMutationId`: `<repoTaskId>:<revision>:update:<tür>:<adım>`; yeniden denemede aynı kalır.
- **Efor:** çalışma oturumu açıkken efor oturumdan kendiliğinden yazılır; `log_task_effort` ayrıca kullanılmaz. Oturum dışında yalnız proje sahibinin açıkça söylediği süre için yazılır.
- Erişim yoksa söyle ve devam et; bağlantı gelince kaçan adımları tek bir `PROGRESS` notunda özetle.

## v1 geçişi

Eski tek kullanıcı şablonunda yetkili mevcut kişi, canlı bağlantıyı ve eski bağın kendisine ait olduğunu doğrulayarak `contributions.py migrate-v1 --contributor <id> --name "Ad" --connection ...` çalıştırır. Kod/notlar korunur, ortak görev UUID'leri yenilenir, eski canlı eşlemeler özel alana taşınır. Yerel özel backup tutulur. Migration başkasının clone'unda otomatik çalıştırılmaz. Geçmiş Git commit'lerindeki UUID'ler yeniden yazılmaz.

[Katılım](../../CONTRIBUTING.md) · [Contributor'lar](../../contributions/README.md) · [Görevler](../../tasks/README.md) · [Kimlik](../../.roku/README.md) · [Protokoller](README.md)
