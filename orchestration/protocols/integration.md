# Kabul ve birleşim

[Küçük işin](workflow.md#iş-boyutu-üç-yol) kabulü ölçüm, yöneticinin diff okuması ve kapıdır; aşağıdaki inceleme kararı normal iş içindir. Birleşim proje sahibinin onayını beklemez; onun onayı plan ve kapsam kararlarındadır (proje `.roku/project.json` içinde `"mergeApproval": true` yazarak birleşim onayını açabilir). Worker'ın `READY_FOR_REVIEW` raporu kabul değildir. Yönetici gerçek değişikliği, kapsamı ve [kalite kanıtını](quality-gates.md) inceler. Bağımsız inceleme kararı `MERGE-OK` veya koşulları belgelenmiş `MERGE-OK-KOŞULLU` olmalıdır; `CHANGES REQUESTED` ile birleşim yapılmaz. Arayüz işinde tasarım hakeminin PASS'i, dış bağımlılıkta smoke ön koşuldur.

1. Lane çalışma alanının temiz olduğunu, `main` ve worker commit'lerini doğrula; ilişkisiz değişiklikleri koru. `git rebase main` uygula. Kayıt çakışmasında iki taraf korunur; kod çakışmasını worker çözer ve çözüm fark incelemesinden geçer.
2. [Kapıyı](quality-gates.md#kapı) rebase edilmiş son kodda bir kez, `--kapi` ile çalıştır. Test edilen SHA ve sonuçlar kabul kaydına yazılır (küçük işte görev dosyasındaki kabul satırı ve test kaydı yeter). `main` ilerler veya kod değişirse adayı yenile ve yalnız etkilenen kontrolleri tekrar çalıştır.
3. `python3 scripts/core/kapi.py denetle lane/<kod>` ile kanıtın tam olduğuna bak. İncelemeden sonra kod değiştiyse fark incelemesi yenilenir. Birleşim onayı açık projede onay burada panodan istenir ve beklenir.
4. `git tag archive/<kod>-<tarih> lane/<kod>` ile bağlamı koru. Ana çalışma ağacında yalnız yönetici `git merge --no-ff lane/<kod>` yapar. Birleşen ağacın test edilen adayla aynı olduğunu doğrula; farklıysa etkilenen kontroller yenilenir.
5. Sahipliği bırak (`release`); çalışma ağacını elle silme, [temizlik kuralı](coordination.md#eski-çalışma-ağaçlarının-temizliği) plan kapanınca ya da ağaç boşta kalınca siler. Görev durumu, karar ve takip kayıtları ile canlı RokuOS kaydı güncel sürümle uzlaştırılır ve geri okunur.
6. Proje sahibine sade raporu yaz (ne değişti, ne doğrulanmadı, açık kalanlar), dur ve sonraki talimatı bekle.

**Push** proje sahibinin bu projede verdiği açık yetkiyle yapılır; verilmiş kalıcı yetkinin kapsamı içinde yeniden sorulmaz. Deploy, canlıya alma, dış mesaj ve yeni depo açma ayrı açık söz ister. Worker push yapmaz.

Başarısız veya atlanmış kontroller kayıttan silinmez. Sorun, kanıtıyla worker'a düzeltme olarak verilir; `reset` veya zorla yazma ile ilgisiz değişiklik geri alınmaz.

[Kabul kayıtları](../integration/README.md) · [Koordinasyon](coordination.md) · [Protokoller](README.md)
