# Kalite kapıları

## Test politikası

Hiçbir test atlanmaz veya zayıflatılmaz: `skip`, `only`, beklentiyi gevşetme, zaman aşımını veya performans bütçesini yükseltme yasaktır. Worker yalnız dar testleri çalıştırır; yönetici rebase edilmiş son kodda kapıyı bir kez çalıştırır. Aynı koşu tekrarlanmaz; kod değişirse yalnız etkilenen kontroller yenilenir. Koşulamayan test "doğrulanmadı"dır, geçmiş sayılmaz.

Ortam kaynaklı şüpheli kırmızılar makine sakinken tek tek yeniden koşulur; tek başına da kırmızıysa gerçek hatadır. Yerel ve CI ortamı arasında fark kanıtlanırsa ölçüm ortamı eşitlenir ve takip maddesi açılır.

### Test kayıtları

Worker ve yönetici her testi kayıt komutuyla çalıştırır (inceleyici ve tasarım hakemi salt okunurdur; testi doğrudan koşar ve sonucu raporuna yazar, kanıt sayılan kayıt yöneticinin kapısında alınır):

```sh
python3 scripts/core/test_kaydi.py --amac "Bu testin neyi kanıtladığı" -- <test komutu>
```

Komutun çıktısı olduğu gibi akar ve çıkış kodu aynen döner; ek olarak [`orchestration/testler/`](../testler/README.md) altında tek bir JSON kaydı oluşur. Pano bu kayıtları **Testler** sayfasında kendiliğinden gösterir: proje sahibine test sonucu ayrıca anlatılmaz, rapora yalnız kayıt kodu yazılır. Amaç tek cümledir ve neyin kanıtlandığını söyler ("giriş formu boş e-postayı reddediyor"), komutu tekrar etmez.

Koşu sürerken pano onu **Canlı durum** ve **Testler** sayfalarında "Şu an koşan testler" altında gösterir: amaç, kapı mı test mi, görev ve commit, geçen süre ve çıktının son satırları. Aynı komutun son geçen koşusu varsa süresi tahmini çubuk olarak çizilir; bu gerçek ilerleme değildir. İz `.roku-local/izleme/kosan-testler/` içindedir, koşu bitince silinir; kanıt yine kayıttır.

| Alan | Anlamı |
|---|---|
| `purpose`, `command`, `cwd` | Amaç, çalıştırılan komut, çalıştığı klasör |
| `result`, `exitCode` | `passed` ya da `failed`; karar çıkış kodundan verilir |
| `counts`, `failures` | Toplam, geçen, düşen, hata, atlanan; düşen testlerin adları. Çıktı tanınmazsa `counts` boştur |
| `runner`, `durationSec`, `startedAt` | Koşucu, süre, İstanbul saatiyle başlangıç |
| `role`, `contributor`, `lane`, `task` | Kim, hangi lane ve görev için |
| `branch`, `commit`, `dirty` | Hangi kod üzerinde; `dirty` kaydedilmemiş değişiklik olduğunu söyler |
| `tail` | Çıktının son 40 satırı |

Kayıt düzenlenmez ve silinmez; düşen koşunun kaydı da kalır. Düşmesi **beklenen** koşu (test önce yazıldı, kod henüz yok) ve yalnız **teşhis** için yapılan koşu `--teshis` ile çalıştırılır: kaydedilir, Testler sayfasında görünür, ama proje sahibinin gelen kutusuna "düşen test" olarak düşmez. Kapı koşusu `--teshis` ile çalıştırılmaz. Worker kayıtlarını teslim commit'ine ekler. Tanınan test komutları (`unittest`, `pytest`, `jest`, `vitest`, `npm test`, `go test`, `cargo test`) kayıtsız çalıştırılırsa [hook](hooks.md) komutu durdurur ve doğru biçimi söyler. Çıktı biçimi tanınmayan bir koşucuda sonuç yine kaydedilir, yalnız sayılar boş kalır.

## Bağımsız inceleme

[Küçük işte](workflow.md#iş-boyutu-üç-yol) ayrı inceleyici çalışmaz; yerini `roku_project.py boyut` ölçümü ve yöneticinin diff okuması alır. Ölçüm "normal" derse bu bölüm aynen uygulanır.

Yazandan ayrı, yeni ve salt okunur oturum `git show <commit>` ile gerçek değişikliği inceler; neye bakacağı [inceleyici sayfasındadır](../roles/reviewer.md). İnceleme istemi bağlam, kontrol listesi, çıktı biçimi ve satır sınırı taşır; güvenlik istemi savunma ve doğruluk diliyle yazılır.

Karar `MERGE-OK`, `MERGE-OK-KOŞULLU` veya `CHANGES REQUESTED` olur. Her bulgu dosya:satır ve yeniden üretim adımı taşır:

- **P1** kalamaz.
- **P2** kapatılır; yalnız kapalı veya geliştirmeye özel bir bölümdeyse takip maddesi ve proje sahibine bildirimle kalabilir.
- **P3** takip maddesine yazılır.

Görünüşe dair bulgu [tasarım hakeminin](#tasarım-hakemi) iki sınıfıyla ölçülür: "bozuk" karşılığı P1 veya P2'dir, "not" karşılığı P3'tür. Kabul ölçütlerinde geçmeyen bir koşulda (ör. ölçütlerde olmayan ekran genişliği) görülen kusur en çok P3'tür ve revizyon turu açmaz; yönetici onu takip maddesine yazar. Ölçütün kendisi eksikse bu, inceleme bulgusu değil proje sahibine sorulacak kapsam sorusudur.

Düzeltmeyi aynı inceleyici fark olarak inceler; en çok üç tur ([iş akışı](workflow.md#tur-ve-kapasite-sınırı)).

**Tur açan bulgu dardır.** Yeni bir düzeltme turunu yalnız **ürünü** etkileyen P1 ve P2 açar: davranış, sözleşmeye aykırılık, yanlış ya da kaynaksız iddia, eksik test. Şunlar tur açmaz, P3'tür:

- Teslim raporunun, kabul kaydının ya da brief'in **ifadesi**, uzunluğu, biçimi.
- Belgede anlamı değiştirmeyen yazım, sözcük seçimi, başlık ve sıra.
- Kabul ölçütlerinde olmayan bir koşulda görülen kusur.

Tur açmayan bulguyu worker aynı düzeltmenin içinde, yeniden inceleme istemeden kapatır; kapatamadığı takip maddesi olur. **İkinci ve üçüncü bakışta inceleyici yalnız önceki bulgularının kapanıp kapanmadığına ve düzeltmenin bir şeyi bozup bozmadığına bakar**; teslimi baştan taramaz, yeni P3 aramaz. Baştan tarama birinci turun işidir.

## Tasarım hakemi

Arayüzü yazan oturumdan ayrı, yeni bir oturum; yeni veya görünür biçimde değişen bileşen, sayfa ve akışa gerçek tarayıcıda, sentetik kullanıcıyla **bir kez** bakar. 1440 ve 390 genişlik kontrol edilir; koyu tema yalnız proje destekliyorsa, azaltılmış hareket yalnız değişiklik hareket içeriyorsa açılır. Puanlama yoktur. Hakem iki şey arar ve bulguları iki ayrı listede verir:

| Sınıf | Ne demek | Örnek | Sonuç |
|---|---|---|---|
| **Bozuk** | Kullanıcı okuyamıyor, göremiyor veya işini yapamıyor | Okunmayan yazı (kontrast, boyut, kesilen metin); üst üste binen veya taşan öğeler; yatay kaydırma; bir genişlikte dağılan düzen; görünmeyen veya ulaşılamayan ana eylem; çalışmayan etkileşim; boş kalan ya da yanlış durumu gösteren ekran | Revizyona girer |
| **Not** | Çalışıyor ve okunuyor, ama daha iyi olabilir | Birkaç piksellik hizalama veya aralık farkı, ton, ritim, küçük tutarsızlık, tercih | Yazılır, revizyona **girmez** |

Emin olunamayan bulgu nottur. Karar `PASS` (bozuk yok) veya `BOZUK` olur; not sayısı kararı değiştirmez. Her bozuk bulgu ekran, genişlik ve yeniden üretim adımı taşır. Gerçek tarayıcı kanıtı olmadan `PASS` verilmez. Hakem ve arayüz yazarı açtığı tarayıcıyı ve sunucuyu işi bitince kapatır; açık kalan süreç raporda yazılır.

**Hakem bir kez çağrılır.** `PASS` verdiyse, sonraki kod incelemesi düzeltmelerinde yeniden çağrılmaz; düzeltme görünen bir şeyi değiştirdiyse yönetici hakeme yalnız o değişikliği sorar. Her inceleme turunda hakemi yeniden çalıştırmak hem kuralı hem bütçeyi bozar.

**Revizyon kısadır.** Worker yalnız bozuk bulguları tek seferde düzeltir; notlara dokunmaz, kapsamı genişletmez. Aynı hakem yalnız düzeltilen bulgulara yeniden bakar, ekranı baştan değerlendirmez ve yeni not aramaz; düzeltmenin bozduğu bir şey görürse onu yazar. En çok iki düzeltme turu; hâlâ bozuksa proje sahibine sorulur.

Notlar teslim raporuna liste olarak geçer. Proje sahibi isterse sonra tek bir toplu düzeltme işi açılır; istemezse kapanır. Tekrar eden bir not kalıcı kural gerektiriyorsa yönetici onu bir brief ile [tasarım sözleşmesine](../../design/DESIGN.md) yazdırır.

Tarayıcıda çalışmayan görsel işte (gönderi, afiş, belge) hakem gerçek çıktı dosyasını açar; genişlik, tema ve hareket koşulları uygulanmaz, aynı iki sınıf kullanılır.

## Kapı

Yönetici kapıyı rebase edilmiş son kodda bir kez çalıştırır ve dokunulan bütün modülleri kapsar. Kapı koşuları lane ağacının içinden `--kapi` ile çalıştırılır (`test_kaydi.py --kapi --amac "…" -- <komut>`): kayıt lane ağacına değil ana köke, test edilen commit kimliğiyle yazılır; ağaç temiz kalır. Yönetici bu kaydı birleşimden sonra `main` üzerinde commit'ler.

| İş türü | Kapı |
|---|---|
| Her iş (küçük iş dahil) | `python3 scripts/core/roku_project.py validate --rapor` ve dokunulan ürünün kendi testleri (`test_kaydi.py --kapi --amac "…" -- <ürünün test komutu>`). Kapı en az bir gerçek test koşusu ister |
| Ürünün kendi testi yoksa (belge, araştırma, içerik) ya da proje araçlarına dokunulduysa | Proje araçlarının testleri: `python3 scripts/core/test_kaydi.py --kapi --amac "Proje araçlarının testleri geçiyor" -- python3 -m unittest discover -s tests`. Ürün işinde her seferinde çalıştırılmaz: ürün hakkında bir şey söylemez |
| Yazılım, arayüz | Ayrıca dokunulan her uygulamanın kendi `README.md` dosyasındaki kontrol komutu (test, tip, lint, build) |
| Yetki, veri taşıma veya çalışma zamanı etkisi | Uygulamanın tam test takımı; küçük değişiklikte ilgili paketler, tip ve lint yeterlidir |
| İçerik, araştırma | Yalnız ilk satır; kalite, incelemede ölçülür |

### Kapının genişliği

Kapının genişliğini işin riski belirler: kapı kolu değişince bütün eve bakılmaz. Kademeyi agent'ın tahmini değil değişen dosyaların ölçümü verir: `python3 scripts/core/kapi.py kademe lane/<kod>` kademeyi, nedenini ve koşulacak komutları yazar; birleşim kapısı aynı ölçümle bu komutların kaydını arar. Bunun için proje `.roku/project.json` içinde kapı haritası (`gate`) tanımlar; tanımlamadıysa kapı yukarıdaki tabloyla, en az bir gerçek test isteyerek çalışır.

| Kademe | Ne zaman | Kapı |
|---|---|---|
| 1 — modül | Değişiklik bir ya da birkaç modülün içinde | O modüllerin `test` komutu (modülün kendi tip ve lint kontrolünü bu komut taşır) |
| 2 — ortak parça | Başka modüllerin bağlı olduğu (`dependsOn`) bir modül ya da `shared` yolu değişti | Değişen modül, ona bağlı bütün modüller ve tam tip kontrolü (`typecheck`) |
| 3 — tam tarama | Kimlik, yetki, oturum, ödeme, sır, veri taşıma (migration), bağımlılık dosyası, altyapı ya da yayın yolu; ya da haritada modülü olmayan ürün kodu | `fullTest` ve `typecheck` |

Production yayını her zaman tam taramadan geçer. Riskli yolların tabanı `kapi.py` içindedir; proje `gate.full` ile genişletir, daraltamaz. Haritayı yönetici tutar; yeni modül açıldığında haritaya eklenir, yoksa o kod tam taramayla geçer.

```json
"gate": {
  "modules": {
    "web": {"paths": ["apps/web"], "test": "cd apps/web && npm test"},
    "api": {"paths": ["apps/api"], "test": "cd apps/api && npm test", "dependsOn": ["ortak"]},
    "ortak": {"paths": ["packages/ortak"], "test": "cd packages/ortak && npm test"}
  },
  "shared": [],
  "full": ["apps/api/src/billing/*"],
  "fullTest": "npm test --workspaces",
  "typecheck": "npm run typecheck --workspaces"
}
```

**Aynı kod ikinci kez sınanmaz.** Kapı kaydı ürün kodunun içerik özetini (`productTree`) taşır. Aynı özetle geçmiş ve temiz bir kayıt varsa o komut yeniden koşulmaz: lane'e yalnız belge eklendiyse, ya da ana dalın ürün kodu son ölçümden beri değişmediyse önceki sonuç geçerlidir. Ürün kodu bir satır değişse özet değişir ve komut koşar.

Komutlar `set -o pipefail` ile ya da her komutun çıkış kodu ayrı kontrol edilerek çalıştırılır. `test | tail` tek başına başarı kanıtı değildir.

## Smoke ve bitti tanımı

Dış bağımlılığı olan işte tek küçük sentetik gerçek deneme yapılır: sentetik hesap, sınırlı kota. Betik hata hâlinde hangi aşamada ve neden düştüğünü yazar; sessiz takılma gizlenmez.

**Bitti** = teslim + dar kontroller + bağımsız inceleme + arayüzse tasarım hakemi + yönetici kapısı + gerekiyorsa smoke + kayıtlar (planlı işte proje sahibinin plan onayı). Biri eksikse "bitti" denmez; eksik katman açıkça söylenir.

[Protokoller](README.md) · [İş akışı](workflow.md)
