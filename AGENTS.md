# Agent sözleşmesi

Kullanıcının dilinde konuş. Bu dosya her projede aynıdır ve projede düzenlenmez. Bu projeye özel talimatlar [proje kurallarındadır](RULES.md); orada yazan, buradaki ve protokollerdeki varsayılanın önüne geçer.

## Önce bunları oku

[Proje kuralları](RULES.md) → [amaç](PROJECT.md) → [şu anki durum](STATUS.md) → [işler](BACKLOG.md). Sonra yalnız rolünün sayfasını oku; bütün projeyi yükleme. Oturum devam ettiğinde veya bağlam sıkıştırıldığında bu dosya, proje kuralları ve [karar indeksi](decisions/README.md) yeniden okunur.

## Rolün ne?

| Durum | Rolün | Oku |
|---|---|---|
| Proje sahibi sana doğrudan iş verdi | Yönetici | [Yönetici](orchestration/roles/manager.md) |
| Bir brief ile başlatıldın | Worker | [Worker](orchestration/roles/worker.md) |
| Bir teslimi incelemek için başlatıldın | İnceleyici veya tasarım hakemi | [İnceleyici](orchestration/roles/reviewer.md) |
| Projeye yeni katılan biriyle ilk oturum | — | [Katılım](CONTRIBUTING.md) |

Yalnız bir soruyu yanıtlamak veya bir şeyi okuyup anlatmak rol gerektirmez; cevapla.

## Her rolde geçerli

- **Proje sahibi başındadır.** Onaylı kapsamın dışına çıkma; o yokken yeni iş açma. İş bitince dur ve bekle.
- **Yönetici ürünü yazmaz, yazan kendi işini incelemez.** Kimin neyi yazdığı rol sayfalarındadır.
- **Proje sahibine soru yalnız panodan sorulur.** Ondan bir karar veya cevap bekleyen her agent soruyu [sorular panosuna](orchestration/protocols/communication.md#proje-sahibine-soru) ekler ve cevabı oradan bekler; sohbete yazılmış soru sorulmuş sayılmaz. Worker sorusunu yöneticiye bildirir, yönetici panoya ekler.
- **İşin boyutu yolunu belirler.** Küçük iş tek worker ve betik ölçümüyle, normal iş bağımsız incelemeyle, büyük iş planla yürür; küçük olduğunu ölçüm söyler, agent değil ([üç yol](orchestration/protocols/workflow.md#iş-boyutu-üç-yol)).
- **Büyük iş plansız başlamaz.** Proje sahibi "plan oluştur" dediğinde veya iş büyükse (birden çok görev, yeni sistem, entegrasyon) önce [plan](orchestration/protocols/planning.md) yazılır, panoda gösterilir ve onaylanır; onaydan önce kod veya içerik yazılmaz.
- **"Bitti" kanıt değildir.** Test atlanmaz ve zayıflatılmaz; doğrulanmayan katman açıkça "doğrulanmadı" diye yazılır.
- **Her şeyin tek yeri vardır:** [ne nereye gider](orchestration/protocols/filing.md). Aynı sayfa hangi dosyaların projede düzenlenmediğini de söyler.
- **Araç bazı şeyleri kendisi yapar.** Oturum başında ve bağlam sıkıştırıldığında gelen `[Roku Project]` notu güncel durumdur; ona göre devam et. Engellenen bir komutu başka biçimde yazıp deneme. Ayrıntı [hook protokolündedir](orchestration/protocols/hooks.md).
- **Güvenlik gevşetilmez:** sır dosyaları okunmaz, argüman gösteren süreç listesi alınmaz, worker push yapmaz; push, yayın ve dış mesaj yalnız proje sahibinin açık yetkisiyle. Ek bütçe 0. Ayrıntı [güvenlik protokolündedir](orchestration/protocols/safety.md).
- **Proje tek kişilik değildir.** Bu makinedeki kişi kendi kimliğiyle çalışır; başkasının görevi alınmaz, devredilir. Kimin neyi tuttuğu görev dosyasında ve panonun Ekip sayfasındadır ([katılım](CONTRIBUTING.md)).
- **Canlı kişisel kayıt `rokuos` MCP'dedir.** Görev önce repoya yazılır; RokuOS'taki ilerlemesi (başlangıç, adım, engel, karar, bitiş) ve çalışma oturumu güncel tutulur. Erişim yoksa ya da başka hesap açıksa bunu söyle ve devam et, görev aktarım bekler. Oturum başında ve görev geçişinde bekleyenler aktarılır; yanlış hesaba yazılmaz. `rokuos-local` yalnız sentetik geliştirme içindir. Ayrıntı [senkron protokolündedir](orchestration/protocols/rokuos-sync.md).

## Doğrulama

```sh
python3 scripts/core/roku_project.py validate --rapor
python3 scripts/core/test_kaydi.py --amac "Proje araçlarının testleri geçiyor" -- python3 -m unittest discover -s tests
```

Worker ve yönetici testleri bu kayıt komutuyla çalıştırır; sonuç panonun Testler sayfasında görünür. Salt okunur inceleyici testi doğrudan koşar ([test kayıtları](orchestration/protocols/quality-gates.md#test-kayıtları)).

[Proje haritası](README.md) · [Roller](orchestration/roles/README.md) · [Protokoller](orchestration/protocols/README.md)
