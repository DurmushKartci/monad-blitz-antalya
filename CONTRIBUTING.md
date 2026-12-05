# Projeye katılım

Yeni contributor, hoş geldin. Bu repo ortak proje beynidir: amaç [PROJECT](PROJECT.md), güncel durum [STATUS](STATUS.md), işler [görev tablosu](tasks/README.md), gerekçeler [kararlar](decisions/README.md) içinde. [AGENTS](AGENTS.md) Codex ve Claude için aynı sözleşmedir.

## İlk oturum

Agent önce bu dört belgeyi okuyup sana amaç, mevcut aşama, çalışma/test komutları, model kuralları ve sana atanmış görevleri kısa biçimde tanıtır. Proje sahibinin adını senin adın olarak varsaymaz. Yeni contributor kimliği ve görünen ad için GitHub adını önerir; Git config/email'den kişilik veya RokuOS hesabı çıkarmaz.

```sh
python3 scripts/core/contributions.py onboard --contributor ayse --name "Ayşe" --github ayse
python3 scripts/core/contributions.py intro
```

Bu işlem kamuya açık contributor profilini ve yalnız bu clone'a ait özel bağ alanını kurar. Var olan kişinin profilini devralma. Mevcut contributor kendi kimliğiyle aynı komutu tekrar çalıştırabilir; farklı profil üzerine yazılmaz. RokuOS'u olmayan kişi de görev alır, açar ve PR ile katkı verir; hesap açması gerekmez. Sonradan bağlanırsa bekleyen görevleri o zaman aktarılır.

## RokuOS varsa

Agent canlı `rokuos` bağlantısından kişinin kendisini ve erişilebilir workspace'lerini doğrular. Dar, workspace kapsamlı aramada repo işaretiyle eşleşen proje bulunursa onu kullanır; aynı ad tek başına kimlik değildir. Eşleşme yoksa **“Bu projeyi hangi RokuOS workspace'inde oluşturalım?”** diye sorar ve yanıt gelmeden proje oluşturmaz. Proje ortak kipteyse ve ekip projeyi zaten açtıysa kişisel kopya açılmaz; erişim beklenir. Birden fazla eşleşmede projeyi seçtirir. Görünmeyen şirket workspace'ini veya proje erişimini varsaymaz. Kullanıcının kendi yetkisi geçerlidir.

[Canlı senkron protokolü](orchestration/protocols/rokuos-sync.md) adımlarıyla projeyi bağla. Varsayılan yalnız `managedBy` içinde bu contributor bulunan görevlerdir. Başkasının görevi kullanıcının açık tekil isteğiyle dahil edilir; bu izin başka contributor'a yayılmaz. Projede herkesin görevi görünür, fakat hepsi kişinin RokuOS'una eklenmez.

## Görev ve katkı akışı

Her görev ortak kod, UUID, revizyon ve `managedBy` taşır. Kişisel RokuOS kodu farklı olabilir. `create-task` yeni dosya açar; `revise-task --base-revision` görev sahipliği ve alanlarını kontrol ederek günceller. Görevi `contributions.py claim --task <kod>` ile al, `release` ile bırak, `handoff --to <kişi>` ile devret; başkasındaki görev alınamaz, devri sahibi yapar. Kimin neyi tuttuğu panonun Ekip sayfasında görünür. Yalnız reviewer olmak yöneten olmak değildir.

Bağımsız branch/worktree üzerinde çalış, PR'da ortak görev kodunu yaz; gerçek test komutları, kanıt ve açık problemleri belirt. [Entegrasyon](orchestration/protocols/integration.md) ve [koordinasyon](orchestration/protocols/coordination.md) kurallarını uygula. Aynı makinedeki SQLite kaydı makineler arası kilit değildir: GitHub PR/review ve güncel hedef branch ekip entegrasyonunun ortak yüzeyidir. Push öncesi güncel branch'i al, görev revizyonu veya sahiplik çakışmasını inceleyerek çöz; kişiye özel eşleme dosyalarını paylaşma.

```sh
python3 scripts/core/roku_project.py validate
python3 scripts/core/test_kaydi.py --amac "Proje araçlarının testleri geçiyor" -- python3 -m unittest discover -s tests
```

RokuOS'a erişim yokken ya da başka bir hesap açıkken çalışmaya devam et: görevler repoda bekler, `contributions.py sync-status` kaçının beklediğini söyler ve doğru hesap bağlanınca aktarılır.

`.roku-local/` Git dışında kalır; özel kimlik ve eşlemeler buradadır, token/parola burada da tutulmaz. Eski Git commit'leri değişmez; v1 geçişi geçmişi yeniden yazmaz. [Katkı alanı](contributions/README.md) · [Proje](README.md)
