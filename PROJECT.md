# Monad Blitz Antalya

Tür: mixed

## Amaç

Monad Blitz Antalya hackathonu (5 Aralık 2026) için Durmuş ve Zeynep'in ortak projesi: Monad testnet üzerinde çalışan, salonda canlı gösterilebilen bir prototip ve onu anlatan 90 saniyelik tanıtım filmi. Konsept [sorular panosunda](orchestration/protocols/communication.md#proje-sahibine-soru) seçilir; seçildiğinde bu bölüme ve bir karar kaydına yazılır.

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

Kapsam dışı: mainnet, gerçek para, üretim güvenliği denetimi.

[Durum](STATUS.md) · [Backlog](BACKLOG.md) · [Proje haritası](README.md)
