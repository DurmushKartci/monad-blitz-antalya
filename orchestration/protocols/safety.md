# Güvenlik ve bağlam koruma

## Sırlar ve korunan alanlar

`.env*`, anahtar klasörleri ve belirteçler okunmaz, basılmaz; log, belge veya brief'e yazılmaz. Ortam dosyası yalnız argümanla kullanılır: `node --env-file=<yol> ...`. Güvenlik testlerinde yalnız sentetik değer kullan. Her brief kişinin günlük geliştirme ortamını, paylaşılan kapı ortamını ve “dokunma” modüllerini açıkça listeler.

Argüman/ortam gösteren süreç listesi yasaktır: `ps aux`, `ps -ef`, `ps eww`, `pgrep -a/-l`, `lsof` komut sütunu, `/proc/*/environ`, `/proc/*/cmdline`. Bir süreç listesinden GitHub belirteci sızması bu kuralın gerekçesidir. Serbest kontroller: `pgrep -f <desen> | wc -l`, `lsof -t -iTCP:<port> -sTCP:LISTEN`, `ps -o pid,etime -p <pid>`. Her brief bu yasağı içerir.

Canlı yazım sırası: hesap/erişim kontrolü → güncel sürümü oku → yaz → geri oku → değişiklik günlüğü. Push proje sahibinin bu projede verdiği açık yetkiyle yapılır; verilmiş kalıcı yetkinin kapsamı içinde yeniden sorulmaz. Deploy, canlıya alma, dış mesaj ve yeni repo açma ayrı açık söz ister. Panoyu internete açmak (tünel, alan adı, uzaktan mesaj) yalnız proje sahibinin açık isteğiyle ve [uzaktan erişim protokolüyle](remote.md) yapılır; agent pano şifresini belirlemez, görmez, sormaz. Worker push yapmaz; `reset --hard` yasaktır. Ana çalışma ağacında checkout/switch/reset/stash yoktur. Geçici test veritabanını yalnız tam adıyla sil; desenle toplu silme yoktur.

## Durdurma ve rafa kaldırma

Silme/temizlik öncesi `git tag archive/<ad>-<tarih> <dal>` ile bağlamı koru; özet, brief ve kanıt depoda, yarım iş belgede kalır. [Arşiv notu](../../templates/ARCHIVE.md) kullan.

“Her şeyi durdur” sırası: (1) yalnız göreve ait worker süreçlerini `pkill -TERM -f '<desen>'` ile durdur, güvenli sayımla doğrula; (2) yarım değişikliği kendi worktree'sinde `wip(<ID>): stopped mid-run — unreviewed, do not merge` commit'iyle koru; (3) görevin test/sunucu/konteynerlerini kapat, geçici DB/derleme klasörlerini tam adla temizle; (4) nerede kaldığını ve devam adımını tek mesajda bildir. Temizlikten önce archive etiketi ve kanıt korunur; durdurma yeni iş başlatma izni değildir.

“Bu fikirden vazgeçtim” sırası: `shelf/<ad>` dalı + `archive/<ad>-shelf-<tarih>` etiketi; karar/gerekçe, commit'ler, kararlar, açık kalanlar ve yeniden açma yolu içeren arşiv notu; karar günlüğü. Kod ana daldan silinmez. Ürün yüzünden kaldırma ayrı karardır; tercihen özellik bayrağı kullanılır.

İş açan veya gözetimsiz çalışan zamanlayıcı yoktur; uzun işte kurulan [takılma yoklaması](communication.md#nabız) yalnız yöneticiyi dürter.

## Makine ve bütçe

Ağır test ya da kapı koşarken makine uyanık tutulur (macOS: `caffeinate -i -s -w <pid>`); uykuda geçen kapı geçersizdir ve yeniden koşulur. Aynı anda tek ağır koşu çalışır.

Ek bütçe 0. Ücret/kota gerektiren işi fiyatıyla proje sahibine sor. Kota dolunca durumu bildir; yalnız proje sahibinin onayladığı ücretsiz yedeğe açıkça geçilir, sessiz model değişimi veya aşım yoktur.

[Protokoller](README.md) · [Orkestrasyon](../README.md)
