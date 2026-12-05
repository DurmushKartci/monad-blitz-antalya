---
name: roku-project
description: Yeni yazılım, araştırma, marketing veya karma projeyi RokuDigital/roku-project-temp şablonundan bağımsız Git geçmişiyle başlat; mevcut Roku Project alanında bağlı görev ve küçük orkestrasyon (tek yönetici, tek iş kolu) düzenini uygula. "Roku Project" çağrısında kullan; isim veya açıklama sorusu proje oluşturmaz.
---

# Roku Project

Yeni projeyi bağımsız Git geçmişi ve boş canlı kimlikle kur; mevcut projede ortak sözleşmeyi uygula. İsim/açıklama sorusu proje oluşturmaz.

## Yeni proje

Hedef klasör, ad ve kısa amacı kullan; hedef yoksa yalnız eksik bilgiyi sor. İsteğe bağlı modülleri de sor: marketing, araştırma, görsel hattı ve toplantılar (`--modules marketing,research,assets,meetings`, `hepsi` ya da `yok`; verilmezse proje türünün varsayılanı: yazılım projesinde yalnız araştırma). Toplantılar hiçbir türde varsayılan değildir: toplantı videosu, ses kaydı ya da WhatsApp yazışmasından rapor ve görev çıkarılacaksa açılır. RokuOS kipini her yeni projede sor: ekip tek ortak projeye mi yazacak (`shared`), herkes kendi RokuOS'una mı yansıtacak (`per-contributor`), yoksa RokuOS kullanılmayacak mı (`off`). Mevcut klasörün üzerine yazma. Gerçek skill konumundan çalıştır:

```sh
python3 <skill-directory>/scripts/new_project.py init <hedef> --name "Proje adı" --kind mixed --brief "Kısa amaç" --sync-mode per-contributor
```

Başlatıcı şablon deposundaki `iskelet/` klasörünü kopyalar, yeni main oluşturur; yalnız şablon deposundan çalışır; geçmiş/remote, görev ve kişisel bağlar devralınmaz. Kurulum bitince **bu oturumla devam etme**: proje sahibine yeni projenin klasöründe yeni bir oturum açmasını söyle ve dur. Hook'lar oturum açılırken bulunulan klasörden yüklenir; kurulumu yapan oturum yönetici olarak sürerse güvenlik engeli çalışmaz, yaptıkları panoda görünmez ve panodan yazılan mesaj ona ulaşmaz. Yeni oturumda AGENTS.md ve CONTRIBUTING.md okunur. Yeni repo/push ancak ilgili projede açık yetkiyle.

## Mevcut projede

Önce [ortak sözleşmeyi](../../AGENTS.md) ve [proje kurallarını](../../RULES.md) oku; sözleşme rolüne göre tek bir sayfaya yönlendirir: [yönetici](../../orchestration/roles/manager.md), [worker](../../orchestration/roles/worker.md) veya [inceleyici](../../orchestration/roles/reviewer.md). Ayrıntıları burada tekrar etme; kurallar [protokollerde](../../orchestration/protocols/README.md), her şeyin yeri [ne nereye gider](../../orchestration/protocols/filing.md) sayfasında, model seçimi [models.json](../../orchestration/policies/models.json) içindedir.

Kontrol: `python3 scripts/core/roku_project.py validate --rapor`; `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- python3 -m unittest discover -s tests`. Yerel keşif `python3 scripts/izleme/izleme.py graf`.
