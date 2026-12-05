# Mockup sayfaları (GPZ3)

Güneş Payı'nın altı statik sayfası; bileşen sınıfları `../ortak/gunes-payi.css` (GPZ2), yerleşim `sayfalar.css`.

| Sayfa | Dosya |
|---|---|
| Landing | [landing.html](landing.html) |
| Giriş (e-posta + şifre) | [giris.html](giris.html) |
| Kayıt (e-posta + şifre, cüzdan açılışı) | [kayit.html](kayit.html) |
| Hesabım (Elif Kaya) | [dashboard.html](dashboard.html) |
| Pazar (Güneşli Konut Sitesi) | [pazar.html](pazar.html) |
| Arama ve doğrulama | [arama.html](arama.html) |

Hero sahnesi: [sahne/](sahne/README.md).

Önizleme: `python3 -m http.server 4602` ile `design/mockups/` kökünden sun; sayfalar `../ortak/` ve `../../assets/` yollarını kullanır. Rakamlar `packages/shared/mocks` örnek cevaplarındandır; TL karşılığı temsilidir. Giriş ve kayıt sayfalarında "Hâl önizlemesi" düğmeleri (veya `?durum=401`, `?durum=409`, `?durum=alan`, `?durum=basari`) hata ve başarı hâllerini gösterir.

[Mockup dizini](../README.md)
