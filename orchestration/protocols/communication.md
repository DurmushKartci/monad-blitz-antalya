# İletişim ve kayıt

Proje sahibinin dilinde konuş; önce sonuç, sonra gerekçe. Teknik adı gerektiğinde kısaca açıkla. Kanıtsız "bitti" yoktur; doğrulanmayan şey "doğrulanmadı"dır. Kendi hatanı da açıkça söyle. Uzun sessizlik bırakma; bırakacaksan nedenini söyle.

## Hangi söz nereye yazılır

Proje sahibinin sohbette söylediği de kayda geçer. Her söz tek bir yere yazılır:

| Söz | Örnek | Yer |
|---|---|---|
| Ne yapılacağına dair seçim | "PostgreSQL kullanıyoruz", "kayıt akışı kapsam dışı" | Karar: `new-record --type decision --id S-<nn>-<ad>` |
| Nasıl çalışılacağına dair talimat | "commit mesajları İngilizce", "Codex kullanmayacağız" | [Proje kuralları](../../RULES.md), tek satır |
| Erteleme | "bildirimlere sonra bakarız" | Takip: `new-record --type followup --id F<n>` |
| Vazgeçme veya durdurma | "bu fikirden vazgeçtim" | Arşiv notu ve [durdurma sırası](safety.md#durdurma-ve-rafa-kaldırma) |

Aynı söz iki yere yazılmaz. Kural, kendisi bir seçimden doğuyorsa (ör. model sapması) yalnız kural satırı yazılır ve satır tarih ile sözün sahibini taşır.

Karar kaydı tarih, kaynak, proje sahibinin sözü aynen, sonuç ve varsa yerine geçtiği kararı taşır. Kararlar projede `S-01`'den başlar ve sırayla artar. Önceki karar silinmez; yerine geçen karar ona bağlanır. İncelemenin P3 bulguları takip maddesi olur. Bu kayıtları yönetici yazar ([sınır](../roles/manager.md#ne-yazarsın-ne-yazmazsın)).

Repo görevi ile canlı RokuOS görevi birebirdir; erişilemiyorsa bu açıkça söylenir ve yerel kayıt canlı senkron sayılmaz.

## Proje sahibine soru

**Proje sahibinden beklenen her karar ve cevap sorular panosundan sorulur; istisnası yoktur.** Sohbete yazılmış soru sorulmuş sayılmaz: proje sahibi açık işleri ve senden bekleneni panodan takip eder. Sohbette yalnız panoya soru eklendiği ve adresi söylenir.

```sh
python3 scripts/izleme/izleme.py soru ekle --id Q1 --baslik "…" --baglam "…" --secenek "A" --secenek "B" --oneri "B"
python3 scripts/izleme/izleme.py cevaplar --bekle
```

1. **Sor.** Onaylar da sorudur: plan onayı `plan onaya-sun <kod>` ile açılır ve proje sahibi onu **Beni bekleyenler** sayfasında düğmeyle cevaplar. Birleşim onay beklemez; proje bunu açtıysa (`mergeApproval`) `soru ekle --tur birlesim --bag <KOD>` ile sorulur. `soru ekle` soruyu kaydeder, pano kapalıysa kendisi açar ve adresini yazar. **Her soru şıklı sorulur:** en az iki somut seçenek ve önerin; araç şıksız soruyu kabul etmez. Proje sahibi yazarak değil seçerek cevaplar; açık uçlu bir şey öğrenmen gerekiyorsa (ör. bir ad) en olası iki üç cevabı şık olarak öner. Seçeneklerin hiçbiri uymazsa proje sahibi kendi cevabını sayfadaki not alanına yazar. Öneri seçeneklerden biriyse onun metniyle aynı yazılır.
2. **Bekle.** Hemen ardından `cevaplar --bekle` komutunu **arka planda** başlat. Komut cevap gelene kadar bekler; proje sahibi "Gönder"e bastığı anda cevabı yazıp çıkar ve oturumun seni kendiliğinden uyandırır. Bekleme sürerken pano "Agent cevabını bekliyor" der; komut çalışmıyorsa "Agent şu an dinlemiyor" yazar. Arka plan görevi çalıştıramayan oturumda aynı komut `--sure` ile kısa süreli çağrılır. Masadaki yönetici bunun yerine `dinle` komutunu kullanabilir: cevap gelince de, panodan mesaj gelince de çıkar ([panodan gelen mesaj](remote.md#panodan-gelen-mesaj)).
3. **Kaydet.** Gelen her cevabı [yukarıdaki tabloya](#hangi-söz-nereye-yazılır) göre kaydet.
4. **Onayla.** Bekleme komutunun çıktısındaki `yeni` kaç cevabın ilk kez geldiğini söyler; onaylanmamış eski cevap yeniden beklemeyi bitirmez ama çıktıda durur. `python3 scripts/izleme/izleme.py cevaplar --onayla <next>` ile işlendi say; pano o cevabı "Agent'a ulaştı" diye gösterir. Kaydedilmeyen cevap onaylanmaz.
5. **Sürdür.** Açık soru kaldıysa `cevaplar --bekle` komutunu yeniden başlat.

Cevap beklerken yalnız ilgili adım bekler. Cevap sohbetten geldiyse soru `soru kapat --id Q1 --not "…"` ile kapatılır ve aynı şekilde kaydedilir. Soru kimliği (`Q1`) karar numarası değildir. Pano yalnız bu makinede çalışır; `izleme.py ac` adresini verir, `izleme.py dur` kapatır. Ayrıntısı [izleme aracındadır](../../scripts/izleme/README.md).

## Mesaj sonu

Durum panodadır. Yönetici mesajına worker tablosu, ilerleme çubuğu ya da saat yazmaz. Proje sahibinden bir şey bekleniyorsa mesaj tek satırla biter: `Senden beklenen: N → <pano adresi>`. Uydurma yüzde ve tahmini süre yazılmaz.

Panodaki worker satırını [hook](hooks.md) başlangıçta ve duruşta kendiliğinden günceller; worker yalnız adımını ve olayını yazar. İlerleme tahmin değildir, altı adımdan tamamlananların sayısıdır: 1 brief, 2 çalışma, 3 teslim, 4 inceleme, 5 kapı, 6 birleşme. Düzeltme turunda adım 2'ye döner.

## Nabız

Sürekli nabız kurulmaz. Yönetici worker'ı arka planda başlatır; worker bittiğinde oturum yöneticiyi kendiliğinden uyandırır, proje sahibi cevap verdiğinde `cevaplar --bekle` uyandırır.

Yalnız 30 dakikadan uzun sürmesi beklenen işte yönetici, oturumunun zamanlayıcısıyla 30 dakikalık bir **takılma yoklaması** kurar. Yoklama kendisi iş yapmaz; yönetici yalnız şunlara bakar:

- Worker sürecinin yaşadığına, güvenli sayımla (`pgrep -f '<desen>' | wc -l`; gerekirse bilinen PID için `ps -o pid,etime -p <pid>`). Başka oturumların süreçlerine dokunmaz.
- Lane'deki son commit'e ve worker çıktısının son satırlarına.

İlerleme yoksa "takılma şüphesi" bildirir; worker'ı kendi başına öldürmez veya yeniden başlatmaz, seçenek ve öneri sunar. Yoklama yeni iş veya lane açmaz, düzeltme başlatmaz, birleştirmez, ağır test koşmaz, push yapmaz. Worker bitince veya proje sahibi "dur" deyince kaldırılır.

## Teslim raporu

Proje sahibine rapor dört şey söyler: ne değişti, kullanıcı ne görecek, ne doğrulanmadı, açık kalanlar. Ham log yerine karar ve kanıt bağlantısı verilir. Kaynak ve test, tarayıcı, cihaz, kullanıcı ve üretim kabulü ayrı bildirilir.

[Protokoller](README.md) · [Yönetici](../roles/manager.md)
