# Contributions

[Katılım ve onboarding](../CONTRIBUTING.md) · [Contributor profilleri](people/README.md) · [Ortak sicil](registry.json) · [Görevler](../tasks/README.md)

`registry.json` yalnız repo kimliği, görünen ad ve isteğe bağlı GitHub kullanıcı adı içerir. `people/<id>.md` katkı profilidir. Gerçek sorumluluk görevlerin `managedBy` alanındadır; profil görevlerin ikinci kopyası değildir.

Kişisel RokuOS kullanıcı/workspace/proje/görev kimlikleri `.roku-local/<contributor>.json` içindedir; clone veya worktree bunları devralmaz. Her worktree'de gerekirse aynı contributor ile onboarding/bağlama yeniden yapılır. Bir görevin RokuOS'a aktarılıp aktarılmadığı da yalnız orada bilinir: `contributions.py sync-status` bu makinedeki kişinin durumunu verir, başkasınınki onun makinesindedir. Bu yerel dosya bir kimlik doğrulama sistemi değildir; canlı MCP izinleri ve Git erişimi yetki sınırıdır.

Yeni proje şablondaki contributor profillerini/sicilini sıfırlar. Normal `git clone` mevcut projeyi ve contributor'ları korur, özel bağları almaz. Yeni contributor önce tanıtım alır, sonra kendisi için senkron seçer.

[Üst dizin](../README.md)

Yönetici ve ilgili görev sahibi bu dizini kapsam açarken veya kaydını güncellerken kullanır; [dosyalama protokolü](../orchestration/protocols/filing.md) yer ve kayıt sınırını belirler.
