# Marketing

- [Strateji](STRATEGY.md): hedef kitle, teklif, mesaj, kanal ve ölçüm. İçerik işi başlamadan dolu olmalıdır; boşsa ilk görev budur.
- Her kampanya veya içerik serisi kendi klasöründedir: `marketing/<kampanya>/` (küçük harf ve tire, ör. `lansman-instagram`).
- Paylaşılacak son hâl `outputs/<görev-kodu>/` altına dışa aktarılır. Yeniden kullanılacak marka görselleri [design/assets](../design/assets/README.md) altındadır.

## Kampanya klasörü

| Dosya | İçerik | Yazan |
|---|---|---|
| `README.md` | Amaç, kanal, durum, dosya listesi ve kanalın biçim kuralları (boyut, oran, metin sınırı) kaynağıyla | İçerik yazarı |
| `metin.md` | Bütün gönderi metinleri, gönderi başına bir başlık | İçerik yazarı |
| `01-….png`, `02-….png` | O kampanyaya özel görseller, sıra numarasıyla | [Görsel hattı](../orchestration/protocols/assets.md) |
| Düzen ve kaynak dosyaları | Gönderi düzeni, düzenlenebilir kaynak | Tasarımcı |

Dosyalar klasörün kökünde durur; alt klasör açılırsa ona da `README.md` gerekir. Klasörün `README.md` dosyası aşağıdaki tabloya bağlanır.

Dil ve görsel kimlik [tasarım sözleşmesine](../design/DESIGN.md) uyar. İddia, rakam ve müşteri adı kanıt ister; kanalın biçim kuralı bilinmiyorsa araştırılır, uydurulmaz. Bir [skill paketi](../skills/README.md) ancak proje sahibi adını andığında veya brief'te seçildiğinde kullanılır. Yayın proje sahibinin açık yetkisiyle yapılır.

| Kampanya | Kanal | Durum |
|---|---|---|

Henüz kampanya yok.

Film: [marketing/film](film/README.md) (90 sn tanıtım filmi kurgusu, maskot sahneleri ve ekran kareleri).

[Proje haritası](../README.md) · [İş akışı: içerik ve marketing](../orchestration/protocols/workflow.md#iş-türüne-göre)
