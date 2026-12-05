# Ortak proje kimliği

[project.json](project.json) v2 ortak repo UUID'sini ve şablon revizyonunu taşır. Canlı RokuOS kullanıcı/workspace/proje bağı taşımaz. Farklı contributor'lar aynı repoyu kendi erişebildikleri aynı veya farklı canlı projelere bağlayabilir.

Özel bağlar Git'e girmeyen `.roku-local/` içinde tutulur. Yeni clone, eski contributor'ın bağını devralmaz. [Senkron](../orchestration/protocols/rokuos-sync.md) · [Katılım](../CONTRIBUTING.md) · [Üst dizin](../README.md)

`modules`: projede açık olan isteğe bağlı modüller (`marketing`, `research`, `assets`, `meetings`). Kurulumda seçilir; kapalı modülün dosyaları ve rolleri projede bulunmaz. Sonradan açmak ya da kapatmak şablon deposundaki güncelleme aracının işidir (`update.py <proje> --modules … --apply`).

`validateIgnore`: doğrulamanın ve bağlantı grafiğinin taramayacağı proje içi dizin desenleri (ör. `apps/*/dist`, `library/*`). Desen dizinlerle eşleşir; dizinin kendi README'si taranmaya devam eder. Betik değiştirmek gerekmez.

`cekirdek.json` init ve güncelleme tarafından yazılır: şablondan gelen, projede düzenlenmeyen çekirdek dosyaların adını ve özetini tutar. `validate --rapor` bu listeye göre değiştirilmiş çekirdek dosyaları bildirir; elle düzenlenmez.

[Graf istisnaları](graf-istisnalari.json): validate yalnız gerekçeli yol desenlerini erişim/yetim kabulünden hariç tutar; kırık link ve paket hash denetimleri sürer.
