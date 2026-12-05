# Kişi rehberi

Projede adı geçen kişilerin tek kaydı: ekip üyeleri, müşteri tarafındaki kişiler ve dışarıdan katılanlar (tedarikçi, danışman). Yönetici yürütür; rehber yönetim kaydıdır, lane gerektirmez. Araç: `python3 scripts/core/kisiler.py`. Toplantılar işlendikçe her kişinin sayfasında o toplantıda ne dediği, ne istediği ve neyi üstlendiği birikir (toplantı protokolü); proje sahibi bunu panonun Kişiler sayfasından okur.

## Ne tutulur, ne tutulmaz

| Tutulur | Tutulmaz |
|---|---|
| Ad, tür (ekip, müşteri, dış), kurum, rol | E-posta, telefon, adres, kimlik bilgisi |
| Adın dökümde ve ekranda görülen yazılışları | Kişi hakkında değerlendirme: kişilik, ruh hâli, sağlık |
| Doğrulandı ya da doğrulanmadı işareti | Ses izi ve RokuOS bağı (yalnız makinede, Git dışında; ses izinin kuralları) |

Rehber ekipçe görülür ve Git geçmişi kalıcıdır; bu yüzden en az bilgi tutulur. Araç iletişim bilgisine benzeyen bir değeri reddeder; başka bir alana sığdırmaya çalışma.

## Kişi nasıl girer

- **Ekip üyesi kendiliğinden görünür.** [Ekip sicilindeki](../../contributions/README.md) herkes rehberde vardır. Kurum, rol ya da yazılış eklemek gerekince `kisiler.py duzenle <kimlik> …` kaydını açar.
- **Proje sahibi söylerse eklenir.** "Sevva, Aida satış ekibinden" gibi bir söz kayıt için yeterlidir: `kisiler.py ekle --ad "Sevva Öztapacı" --tur musteri --kurum "Aida Tours" --rol "Satış"`.
- **Yeni görülen kişi sorulur.** Bir toplantıda ya da belgede rehberde olmayan biri çıkarsa önce `kisiler.py bul "<ad>"` ile benzer kayıt aranır. Tam eşleşme varsa o kişidir. Benzer ya da hiç kayıt yoksa [panodan şıklı sorulur](communication.md#proje-sahibine-soru): kim, hangi kurumdan, var olan biriyle aynı kişi mi. Cevap gelmeden kişi rehbere girmez; iş bunu beklemez, kişi o kayıtta adıyla ya da "bilinmiyor" diye geçer.
- **Yazılış kaydedilir.** Aynı kişinin adı farklı yazılmış ya da dökümde bozuk çıkmışsa yeni kayıt açılmaz; `--yazilis` ile eklenir. Yazılışlar sonraki dökümlerin sözlüğüne girer.

## Düzeltme ve silme

- **Aynı kişi iki kayıt olmuşsa** `kisiler.py birlestir <kişi> <hedef>`: adı ve yazılışları hedefe geçer.
- **Kişi rehberden çıkarılacaksa** (kendi isteği, proje sahibinin kararı) `kisiler.py unut <kişi>`: kaydı, sayfası ve bu makinedeki ses izi silinir. Daha önce commit edilmiş hâli Git geçmişinde durur; bunu proje sahibine açıkça söyle. Silmeye proje sahibi karar verir.
- **Doğrulanmadı işareti** proje sahibi kişiyi teyit edince `duzenle <kişi> --dogrulandi` ile kalkar.

## RokuOS bağı

Proje RokuOS'a bağlıysa rehberdeki her kişinin ve kurumun orada bir karşılığı olur: kişi kişi kaydına, kurum kurum kartına bağlanır. Kayıt yoksa **açılır**; proje sahibi rehbere girmesine zaten karar vermiştir, ayrıca sorulmaz. Bağlar yalnız bu makinede durur (`.roku-local/`), rehbere yazılmaz. Sıra bir kişi rehbere girdiğinde ve her toplantı aktarımından önce uygulanır; eksikleri `kisiler.py liste` çıktısındaki `rokuosEksik` gösterir.

1. **Kurum.** Kişinin kurumu varsa projenin bağlı olduğu workspace'teki kurum kartlarında adını ara. Tek kart varsa o kullanılır. Yoksa kart açılır: ad rehberdeki kurum adıdır, tür kişinin türünden gelir (müşteri → Müşteri; dış kişide yalnız proje sahibi söylediyse Tedarikçi ya da İş ortağı). Kart projeye bağlanır (önce projenin mevcut kurumları okunur, yenisi eklenir) ve kaydedilir: `kisiler.py kurum-bagla --kurum "…" --workspace-id … --rokuos-id …`. Ekip üyesinin kurumu için kart açılmaz.
2. **Kişi.** Aynı workspace'teki kişilerde adı ve yazılışlarını dar bir sorguyla ara; başka workspace'e bakma. Tek kayıt varsa o kullanılır; ekip üyesi kendi hesabına bağlı kişi kaydıyla eşleşir. Yoksa kişi kaydı açılır: ad, projenin kategorisi, kısa özet (kurum ve rol) ve tür (ekip → Ekip, müşteri → Müşteri; dış kişide tür yalnız proje sahibi söylediyse). Kişi kurum kartına rolüyle bağlanır. Sonra `kisiler.py bagla <kişi> --workspace-id … --rokuos-id …`.
3. **Birden çok aday varsa** hangisi olduğu [panodan şıklı sorulur](communication.md#proje-sahibine-soru): adaylar ve "yeni kayıt aç". Tahminle bağlanmaz, benzer ada bakıp ikinci kayıt da açılmaz.
4. **Geri oku.** Açılan kişi, kurum ve bağları RokuOS'tan geri okunur; doğrulanmayan bağ kaydedilmez.
5. RokuOS'a erişim yoksa bunu söyle ve geç; rehber bağ olmadan da çalışır, eksik `rokuosEksik` içinde bekler.

RokuOS'a yalnız rehberde tutulan bilgi gider: ad, tür, kurum, rol. Doğrulanmamış kişi (`verified: false`) proje sahibi teyit edene kadar RokuOS'a açılmaz. RokuOS'taki kişinin iletişim bilgisi rehbere kopyalanmaz. Kişi `unut` ile rehberden çıkarılınca bağ da silinir; RokuOS'taki kayda dokunulmaz.

## Kişiye atıf

Görevde, kararda ve toplantı raporunda kişi rehberdeki adıyla yazılır. Bir söz ya da iş kişiye ancak dayanağıyla bağlanır; tahminse "(tahmin)" yazılır. Yanlış kişiye yazılmış bir söz, kimin söylediği bilinmeyen bir sözden daha zararlıdır.

[Kişiler](../../people/README.md) · [Araç](../../scripts/core/README.md) · [Protokoller](README.md)
