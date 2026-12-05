# Hook'lar

Hook, belirli bir olayda Claude Code'un ya da Codex'in **kendiliğinden** çalıştırdığı betiktir. Model karar vermez; bu yüzden unutulmaz ve betik çalışırken token harcanmaz. Bağlama yalnız betiğin yazdığı kısa metin eklenir (en çok 2400 karakter).

Tek betik vardır: [`scripts/core/hook.py`](../../scripts/core/README.md). Ayar dosyaları onu her zaman **ana çalışma ağacındaki** kopyadan çağırır; lane ağacında çalışan worker kendi kopyasını değiştirerek engeli kapatamaz. Proje bir Git deposunun kökünde değilse (alt klasör, depo yok) kendi klasöründeki kopya çalışır; betik bulunamazsa oturum engellenmez. Birleşim kapısının Git hook'ları yalnız proje deponun kökündeyse kurulur. Claude için [`.claude/settings.json`](../../.claude/README.md), Codex için [`.codex/hooks.json`](../../.codex/README.md) aynı betiği çağırır. Codex proje hook'larını ilk kez çalıştırmadan önce onay ister (`/hooks`); betik değişirse onay yenilenir.

## Rol nasıl anlaşılır

Betik rolü oturumun **başladığı** (ya da `--resume` ile sürdürüldüğü) klasörden çıkarır: `.worktrees/<lane>` içinde başlayan oturum **worker**, ana klasörde başlayan oturum **yönetici** sayılır. Oturum sonradan başka klasörde komut çalıştırsa da rolü değişmez; hareketleri kendi satırına yazılır. Worker'ın lane'i ve görevi [koordinasyon kaydından](coordination.md), brief'i göreve bağlı `orchestration/briefs/` dosyasından bulunur. İnceleyici de lane ağacında çalıştığı için worker kartını görür; kendi brief'i geçerlidir. Günlükte rolü, çağrıdaki `ROKU_ROL` değişkeninden ya da Claude profilinden yazılır ([çağrı](../policies/MODELS.md#çağrı)).

## Hook'lar yüklü mü

Araç, hook'ları oturum açılırken bulunduğu klasörden yükler. Oturum **proje klasöründe açılmadıysa** (ör. proje başka bir klasördeki oturumdan kuruldu ve aynı oturumla devam edildi) hiçbir hook çalışmaz: oturum başı notu gelmez, güvenlik engeli çalışmaz, yöneticinin sözleri ve komutları panoda görünmez, panodan yazılan mesaj ona ulaşmaz. Belirtisi: oturumun başında `[Roku Project]` notu yoktur ve pano "Yönetici panoya bağlı değil" yazar (yönetici panoya komutla yazmış ama öncesinde hook izi bırakmamıştır). Çaresi oturumu kapatıp proje klasöründe yeniden açmaktır; yeni oturum durumu oturum başı notundan alır.

## Hangi olayda ne olur

| Olay | Ne yapar |
|---|---|
| Oturum başı ve devam (`SessionStart`) | Role göre durum kartı. Yönetici: açık planlar, açık lane'ler, cevap bekleyen ve okunmamış sorular, bekleyen RokuOS aktarımı ve çalışma oturumu adımı, zamanı geldiyse [RokuOS'tan çekme](rokuos-sync.md#rokuostan-çekme) hatırlatması, silinebilecek ya da karar bekleyen çalışma ağaçları. Worker: lane, sahiplenilen yollar, brief özeti (görev, kapsam, izinli ve yasak yollar, testler, kabul ölçütleri, teslim). |
| Sıkıştırma öncesi (`PreCompact`, yalnız Claude) | Özete talimat: rol, plan, lane, brief kapsamı, kararlar, açık sorular, kalan adımlar korunsun. Codex'te bu olayın metin ekleme yolu yoktur. |
| Sıkıştırma sonrası (`SessionStart`, `compact`) | Yöneticiye sözleşmeyi ve kuralları yeniden okuma hatırlatması ile açık işler; worker'a brief özeti. |
| Proje sahibi mesaj yazınca (`UserPromptSubmit`) | Mesajda "plan oluştur", "planı çıkar", "planlayalım" gibi bir istek varsa [planlama](planning.md) kuralını ve komutunu ekler. RokuOS çalışma oturumu açıksa proje sahibinin 30 dakikadan uzun uzak kaldığını, "bugünlük bu kadar" ya da "molaya çıkıyorum" dediğini kaydeder ve oturumun buna uymasını ister. Son RokuOS çekmesi yarım saatten eskiyse çekmeyi hatırlatır (yarım saatte bir). Yalnız yönetici oturumunda. |
| Araç öncesi (`PreToolUse`) | [Güvenlik](safety.md) engeli, aşağıda. Claude'da her araçta, Codex'te kabuk komutunda çalışır. Proje sahibi yönetici çalışırken [panodan mesaj](remote.md#panodan-gelen-mesaj) yazdıysa, mesaj bu olayda yöneticinin bağlamına eklenir; aynı ileti proje sahibinin bir sonraki mesajında ve tur biterken de yapılır. RokuOS çekmesinin teslim edilmemiş bulguları da aynı yoldan verilir. Yöneticinin turu sürerken hook bir iz bırakır; bekçi bu iz tazeyken mesajı almaz, böylece ikinci bir yönetici açılmaz. Yalnız Claude'da. |
| Mesaj, araç çağrısı, başlangıç ve duruş | Canlı hareketi yazar (`.roku-local/izleme/hareketler.json`): proje sahibinin isteği, agent'ın sözü, çağrılan araç ve hedefi. Panonun Yönetici sayfası bunu canlı gösterir. Her agent'ın gerçekte hangi model ve effort'la çalıştığı da yazılır (`.roku-local/izleme/kimlikler.json`): önce oturum dökümünden (Claude yanıt satırı, Codex `turn_context`), döküm yoksa olaydaki modelden, o da yoksa profilden ve `models.json`'dan (panoda "politika" diye işaretli). Diskte agent başına yalnız son 10 hareket kalır. Metin 400 karakterde kesilir, gizli görünen değerler örtülür; dosya içeriği, araç çıktısı ve düşünme blokları yazılmaz. Agent'ın sözü oturum dökümünün sonundan okunur, bu yüzden bir adım gecikebilir. |
| Agent durur (`Stop`) | Yarım iş varsa bir kez devam ettirir: yöneticide cevap bekleyen soru varken bekleme başlatılmamışsa, RokuOS [çalışma oturumu](rokuos-sync.md#çalışma-oturumu) görevlerin durumuna uymuyorsa (açılacak, güncellenecek ya da kapanacaksa), worker'da lane ağacında kaydedilmemiş değişiklik varsa. Pano açıkken (bekçi çalışıyor) masadaki Claude yöneticisi panoyu dinlemiyorsa durmadan önce `izleme.py dinle` komutunu arka planda başlatması istenir; panodan yazılan mesaj böylece ayrı oturuma değil ona gelir ([uzaktan erişim](remote.md#panodan-gelen-mesaj)). Bekçinin açtığı turda istenmez. Aynı durakta ikinci kez karışmaz; döngü olmaz. |
| Her oturum olayı | Git dışı oturum günlüğüne (`.roku-local/izleme/oturumlar.jsonl`) bir satır yazar: zaman, rol, lane, görev, model, alt agent çağrısının kimliği ve oturum dökümünden okunabildiyse token kullanımı. Mesaj içeriği yazılmaz. Panonun maliyet sayfası bunu okur. Alt agent'ın görevi pano satırından, o yoksa tek açık lane'den bulunur; bulunamazsa çağrı yönetici satırında kalır. |
| Her olay, araç çağrıları dahil | Oturumun izini yeniler (`.roku-local/izleme/nabiz/`). Pano, "çalışıyor" görünen bir satır 10 dakikadır iz bırakmadıysa yanına "sessiz" yazar; durumu değiştirmez. Uzun süren tek bir komut da sessiz görünür. |
| Worker ya da alt agent başlar ve durur (`SubagentStart`, `SubagentStop`, worker oturumunda `SessionStart` ve `Stop`) | Panodaki worker satırını günceller: başlarken `calisiyor`, dururken `bekliyor`. Alt agent, yöneticinin `calisan --ajan <profil>` ile açtığı satıra bağlanır; öyle bir satır yoksa profil adıyla kendi satırını açar, yönetici sonradan aynı profille satır açarsa ikisi birleşir. Alt agent'a kısa kural hatırlatması ekler. |

Worker brief'teki `calisan` komutuyla adımını ve olayını yazmaya devam eder; hook yalnız "çalışıyor mu, durdu mu" bilgisini agent'a bağlı olmaktan çıkarır.

## Güvenlik engeli

Yalnız kesin durumlar engellenir; ayrıştırılamayan ya da şüpheli komut serbest bırakılır. Engel, kuralın yerine geçmez: [güvenlik protokolü](safety.md) bütünüyle geçerlidir.

| Engellenen | Kimde |
|---|---|
| Sır dosyasını okumak, aramak ya da basmak (`.env*`, `*.pem`, `*.key`, `id_rsa`, `.netrc`, `.npmrc`, `credentials` ve `credentials.json` gibi veri dosyaları); yıldızlı ad (`.env*`), kabuk içinde kabuk (`bash -c`, `$(…)`), `git show HEAD:.env` ve `find … | xargs cat` da görülür. Serbest olanlar: `.env.example` gibi örnekler, örnekten kopyalamak (`cp .env.example .env`), yerinde düzenlemek (`sed -i`), `source .env`, arama deseni olarak geçen sözcük (`grep credentials src/`), `credentials.ts` gibi kaynak dosyaları | Herkes |
| Süreç listesi: yalnız zararsız sütunları açıkça seçen biçim serbesttir (`ps -o pid,etime,comm -p <pid>`, `ps -eo pid,comm`). Çıplak `ps`, `ps ax`, `ps aux`, `ps -ef`, `pgrep -fl` ve `/proc/<pid>/environ` komut satırını ya da ortamı basar; engellenir | Herkes |
| Pano şifresini koymak, kaldırmak, kilidi açmak (`izleme.py sifre`, `uzak sifre`, `uzak kapat`, `uzak kilit-ac`) | Herkes |
| Proje sahibinin kanalına dokunmak: panonun cevap, mesaj ve giriş adresine yazma isteği atmak, panoyu tarayıcı aracıyla açmak, `.roku-local/izleme/` altındaki pano kayıtlarına komutla ya da dosya aracıyla dokunmak, uzak erişim ayarını okumak | Herkes |
| Kendi çalışma ağacının dışına dosya aracıyla yazmak (ana ağaç, başka lane); alt agent için ana ağaca yazmak | Worker ve alt agent |
| Ürün klasörlerine (`apps/`, `design/`, `marketing/`, `research/`) dosya aracıyla yazmak; tek satırlık `Edit` serbesttir | Yönetici |
| Bir lane'in işinin `main`'e girmesi, [birleşim kapısının](#birleşim-kapısı) aradığı kanıt yoksa. Birleşim kapısının Git hook'larını kapatmak ya da değiştirmek (`core.hooksPath`) | Herkes |
| `git clean -x` | Herkes |
| Çekirdek dosyaları dosya aracıyla değiştirmek: `scripts/core/`, `scripts/izleme/`, `scripts/coordination/` (hook, kapı, pano ve koordinasyon betikleri), `.claude/settings.json`, `.codex/hooks.json`, `.git/` altı (Git hook'ları ve ayarı), `orchestration/testler/*.json` (test kaydını yalnız `test_kaydi.py` üretir); lane ağacındaki kopyaları dahil. Projeye özel hook `.claude/settings.local.json` içine yazılır | Herkes |
| Ortam değişkenlerinin tamamını basmak (çıplak `env`, `printenv`); tek değişken serbesttir (`printenv AD`) | Herkes |
| Depoyu değiştiren Git komutları (`commit`, `add`, `merge`, `rebase`, `reset`, `checkout`, `stash`…) | İnceleyici ve tasarım hakemi (Claude profili ya da `ROKU_ROL`) |
| `git push`, `git reset --hard` | Worker ve yöneticinin başlattığı alt agent |
| Ana çalışma ağacında `git stash`, `git switch`, `git reset --hard`, dal değiştiren `git checkout` (`git checkout -- <dosya>` serbest) | Yönetici |
| Tanınan bir test komutunu [kayıtsız](quality-gates.md#test-kayıtları) çalıştırmak; hook doğru biçimi söyler. Bilerek atlamak için komutun başına `ROKU_TEST_KAYDI=kapali` yazılır | Worker ve yönetici (salt okunur inceleyici ve hakem testi doğrudan koşar) |

Yöneticinin push'u engellenmez; o, proje sahibinin açık yetkisine bağlı bir karardır ve hook bunu bilemez.

Dosya kuralları Claude'un dosya araçlarında ve Codex'in dosya yamasında (`apply_patch`; yamadaki her yol ayrı denetlenir) çalışır; kabuk komutuyla yapılan yazım (`echo … > dosya`) bu denetimden geçmez. Codex'te tek satır istisnası yoktur. Hook'un kendi hatası sessiz kalmaz: `.roku-local/izleme/hook-hatalari.jsonl` dosyasına yazılır ve panonun Canlı durum sayfasında sayısı görünür. Engelin kendisi hata verirse sır dosyasına dokunan işlem ve worker push'u yine durdurulur.

## Birleşim kapısı

Kapı komutun nasıl yazıldığına değil sonuca bakar. [`scripts/core/kapi.py`](../../scripts/core/README.md) Git'in kendi hook'larına (`pre-merge-commit`, `reference-transaction`) kurulur ve `main` her değiştiğinde çalışır: `git merge`, hızlı ileri sarma, `cherry-pick`, `pull`, `rebase`, `update-ref` ve `merge --squash` aynı yerden geçer; Claude da Codex de, elle çalıştırılan komut da. Araç çağrısındaki engel yalnız erken uyarıdır. Hook'lar yönetici oturumu başlarken kendiliğinden kurulur (`kapi.py kur`); projenin aynı adlı kendi hook'u varsa üzerine yazılmaz ve kapı yalnız erken uyarıyla çalışır.

**Ürün `main`'e yalnız kanıtlı bir lane ile girer.** Kapı dalın adına ya da nerede açıldığına değil, `main`'e giren değişikliğin dokunduğu yola bakar: ürün klasörlerine (`apps/`, `design/`, `marketing/`, `research/`; proje `.roku/project.json` içinde `productPaths` ile ekler) dokunan ve içeri giren kanıtlı bir lane'e ait olmayan değişiklik reddedilir. `main`'e doğrudan ürün commit'i, `.worktrees/` dışında açılmış dal ve lane'in başka adla kopyası böyle durur. Serbest olanlar: yönetim kayıtları, tek dosyada en çok iki satırlık ürün düzeltmesi (yöneticinin istisnası) ve gerçekten uzak depodan çekilmiş `main`. Var olan kodu projeye almak gibi sahibin açıkça istediği toplu değişiklik `ROKU_BIRLESIM=sahip-istedi` ile yapılır.

`main`'e bir lane dalının işi giriyorsa şunlar aranır; eksik olan söylenir ve `main` değişmez:

| Kanıt | Küçük iş | Normal iş |
|---|---|---|
| İşin küçük olduğu | kapı lane'i kendisi ölçer (`boyut` ile aynı ölçüm); görev dosyasındaki boyut ve kabul satırı beyandır, tek başına yetmez | — |
| Yalnız birleşim onayını açmış projede (`.roku/project.json` içinde `"mergeApproval": true`; varsayılan kapalı): proje sahibinin panodaki "Birleştir" cevabı, tam bu koda verilmiş (soru sorulduğu andaki commit ya da aynı yama kimliği; sonradan kod değişirse yeniden sorulur, rebase bozmaz) ve (pano şifreliyse) panonun imzasını taşıyan | aranmaz | proje açtıysa aranır |
| Lane'in son commit'i için `--kapi` ile alınmış kayıtlar: her komutun son sonucu geçmiş, temiz ağaçta alınmış ve en az biri gerçek bir test koşusu (en az bir test koşmuş olmalı; `echo`, `true`, `-h`, `--collect-only`, sıfır test koşan komut sayılmaz) | aranır | aranır |
| Kabul kaydı (`orchestration/integration/<KOD>.md`): inceleyen yazılmış ve karar `MERGE-OK` | aranmaz | aranır |
| Oturum günlüğünde bu görev için ayrı bir inceleyici (ya da tasarım hakemi) oturumu: yazandan ayrı, dökümü olan gerçek bir araç oturumu ve lane'in son commit'inden sonra çalışmış (kod değişince inceleme yenilenir; rebase bozmaz) | aranmaz | aranır |

Birleşim başka yerde yapıldıysa (lane'in ucu uzak deponun `main`'inde zaten varsa, ör. PR) `git pull` durdurulmaz. Kapı her seferinde yalnız `main`'e yeni giren commit'lere bakar. Kapı dalın adına değil lane kaydına bakar: `.worktrees/` altındaki bir ağaçta açık olan ya da adı `lane/` ile başlayan her dal lane'dir; adı değiştirilmiş ya da koordinasyona kaydedilmemiş lane de durdurulur, lane'in yalnız bir kısmını taşımak (`cherry-pick`) da birleşim sayılır. Koordinasyon kaydının yeri kapı kurulurken depoya yazılır (`git config roku.stateDir`); sonradan verilen ortam değişkeni kapıyı başka bir kayda yönlendiremez. Sınır: `merge --squash` sonrası araya değişiklik eklenmiş bir commit lane'le eşleştirilemez.

Proje sahibi birleşimi sohbette açıkça istediyse komutun başına `ROKU_BIRLESIM=sahip-istedi` yazılır; kapı geçilir ve panoda olay olarak görünür. Kapının kendi hatası birleşimi durdurmaz; kaydedilir. `python3 scripts/core/kapi.py denetle lane/<kod>` eksikleri birleştirmeden söyler.

## Sınırlar

- **Codex'te proje güveni gerekir.** Codex bir projenin hook'larını ancak proje güvenilen olarak kayıtlıysa yükler. Worker ve inceleyici [çağrı komutundaki](../policies/MODELS.md#çağrı) `--trust --dangerously-bypass-hook-trust` çiftiyle başlatılır; bu çift olmadan Codex oturumunda hiçbir hook çalışmaz. Etkileşimli Codex oturumunda proje bir kez `/hooks` ile onaylanır.

- Betikteki hata işi durdurmaz: sessizce çıkar. Yalnız güvenlik engeli bilerek durdurur.
- Hook bir kimlik doğrulama ya da sandbox değildir; komutu başka biçimde yazan bir agent engeli aşabilir. Sır dosyası engeli yaygın adların listesidir: unutkanlığa karşı bir hatırlatmadır, sızıntı koruması değildir (`python3 -c "open('.env')"` ya da değişkenle yazılmış ad görülmez). Gerçek sır agent'ın çalıştığı makinede tutulmaz ya da ayrı bir kullanıcının dosyasıdır.
- Agent pano kayıtlarını (`.roku-local/izleme/`) dosya aracıyla ya da komutla okuyamaz ve yazamaz; durumu `izleme.py durum`, `cevaplar` ve `tani` verir (`tani`: panonun ve hook'un son hataları).
- Projenin kendi hook'u varsa `.claude/settings.local.json` ya da kullanıcı ayarına yazılır; `.claude/settings.json` ve `.codex/hooks.json` çekirdektir.
- Kapatmak için ilgili olayı ayar dosyasından çıkar ve nedenini [proje kurallarına](../../RULES.md) yaz.

[Protokoller](README.md) · [Güvenlik](safety.md) · [Planlama](planning.md)
