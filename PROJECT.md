# Monad Blitz Antalya

Tür: mixed

## Amaç

Monad Blitz Antalya hackathonu (5 Aralık 2026) için Durmuş ve Zeynep'in ortak projesi: Monad testnet üzerinde çalışan, salonda canlı gösterilebilen bir prototip ve onu anlatan 90 saniyelik tanıtım filmi.

**Güneş Payı** ([S-07](decisions/S-07-konsept-gunes-payi.md), ad [S-09](decisions/S-09-isim-gunes-payi.md)); onaylı tasarım: [P-02 ürün ve sistem tasarımı](plans/P-02-gunes-payi-urun-ve-sistem-tasarimi.html), kararlar [S-12](decisions/S-12-urun-tasarim-kararlari.md) ve [S-13](decisions/S-13-kendi-giris-sistemi.md).

Ürün tek paragrafta: Aynı şebeke parçasını paylaşan bir topluluk (site, apartman, fabrika, organize sanayi bölgesi) kendi **enerji pazarını** kurar. Kullanıcılar e-posta ve şifreyle kayıt olur; her kullanıcıya otomatik bir testnet cüzdanı açılır. Bir kullanıcı **hem üretici hem tüketici** olabilir: birden çok **güneş paneli** ve birden çok **bağlantı noktası** (ev, dükkân, tesis) ekleyebilir; her biri tek bir pazara bağlıdır, bir kullanıcı farklı pazarlarda yer alabilir. Paneller her 15 dakikalık dilimde ürettiklerini zincire yazar (1 birim = 1 Wh, ekranda kWh). Üretimin kullanıcı kuralına göre bir kısmı pazarın **havuzuna** satışa düşer. **Fiyat anlık ve kendiliğinden** oluşur: havuzda satılık enerji azken pahalı, çokken ucuz (fiyat = referans fiyat × referans arz ÷ mevcut arz, taban ve tavan arasında). Tüketiciler elle ya da **alım kuralıyla otomatik** alır (tavan fiyat, günlük bütçe, "tüketimimi karşıla" ya da "günlük hedef" modu); kurallar kontratta durur, sunucu bile kuralın dışına çıkamaz. Satıcılar havuzdaki paylarıyla orantılı gelir alır ve istediğinde çeker. Tüketilen enerji yakılır ve **yeşil sertifika** olur; aynı enerji iki kez satılamaz, iki kez sayılamaz. Ödeme testnet MON (ekranda temsili TL).

Ekranlar (P-02 taslakları): Landing, Pazar (anlık fiyat ve arz grafiği, canlı işlem akışı, hemen al), Hesabım (paneller, bağlantı noktaları, bakiye, çekilebilir gelir, sertifikalar), Panel satış kuralı, Bağlantı noktası alım kuralı, Sertifika doğrulama, Giriş/Kayıt. Veri sözleşmesi ve örnek veriler: [packages/shared](packages/shared/README.md).

## Takvim

| Saat | Ne |
|---|---|
| 10:45 | Hacking başladı |
| ~11:15 | Konsept, plan ve repo hazır; Zeynep kendi makinesinde başlar |
| 12:00–13:00 | Öğle arası |
| 14:30 | Uçtan uca ilk çalışan akış (kontrat → backend → arayüz) |
| 15:00 | Filmin senaryosu ve sahne iskeleti hazır; ürün ekran görüntüleri alınmaya başlar |
| **16:00** | **Ürün ve film bitmiş ve push edilmiş** |
| 16:00–16:30 | Demo provası ve teslim |
| **16:30** | **Teslim ve sunum** (sitede 17:30 yazıyor, yanlış: [S-01](decisions/S-01-takvim-ve-roller.md)) |

## İş bölümü

| Kim | Alan |
|---|---|
| Durmuş | Teknik kararlar, akıllı kontrat ve Monad testnet entegrasyonu, backend, veritabanı, MCP sunucusu |
| Zeynep | Branding, maskot, renk paleti, component tasarımları, landing |
| Ortak | 90 saniyelik tanıtım filmi ([S-03](decisions/S-03-tanitim-filmi.md)), demo akışı ve sunum |

Görseller Claude SVG ve Codex image_gen ile, sesler Magnific ile üretilir ([S-02](decisions/S-02-gorsel-ve-ses-araclari.md)). İki makinedeki Claude oturumları roku-vds mesaj tüneliyle haberleşir: push eden taraf karşıya bildirim gönderir.

## Kapsam ve başarı ölçütleri

- Salonda Monad testnet üzerinde gerçek işlem yapan, uçtan uca çalışan bir demo. Gösterilen akışlarda sahte veri ve sahte işlem yoktur.
- Kontrat testnet'e deploy edilmiş ve explorer'da doğrulanabilir.
- Landing ve uygulama Zeynep'in branding'iyle tutarlı. Maskot ve palet bütün yüzeylerde aynıdır.
- 90 saniyelik film 16:00'da hazır ve oynatılmış.
- Repo push edilmiş. README ne yapıldığını, nasıl çalıştırıldığını ve neden Monad kullanıldığını anlatır.

Kapsam dışı: mainnet, gerçek para, üretim güvenliği denetimi, fiziksel elektrik ticareti (Türkiye'de komşuya doğrudan satış bugün serbest değil), gerçek sayaç donanımı (demoda sayaç simüle edilir).

[Durum](STATUS.md) · [Backlog](BACKLOG.md) · [Proje haritası](README.md)
