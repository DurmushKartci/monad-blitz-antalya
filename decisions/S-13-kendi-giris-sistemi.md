<!-- roku-record type=decision id=S-13-kendi-giris-sistemi -->
# S-13-kendi-giris-sistemi — Kendi basit giriş ve kayıt sistemimiz

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş)
Durum: kabul edildi · Görev: atanmadı

Proje sahibinin sözü aynen: “yok onu istemiom kendi sistemimiz içerisinde login register olsun basit bir şekilde”
Bağlam / seçenekler / öneri: S-12 madde 9'da Privy seçilmişti; Privy açıklandıktan sonra istenmedi.
Sonuç / gerekçe / etkilenen kayıtlar:
- Giriş ve kayıt NestJS backend'de: e-posta (ya da kullanıcı adı) ve şifre; şifre bcrypt ile özetlenir; oturum JWT ile.
- Kayıtta backend kullanıcıya yeni bir testnet cüzdanı üretir. Özel anahtar veritabanında, sunucunun ortam değişkenindeki gizli anahtarla şifrelenmiş (AES-256-GCM) durur; hiçbir API cevabında dönmez. Yeni cüzdana gaz için deploy cüzdanından küçük bir MON gönderilir.
- Kullanıcının alım, gelir çekme, bütçe yatırma, yakma, kural ve kayıt işlemlerini backend onun cüzdanıyla imzalar (emanetli cüzdan). Otomasyon ayrı bir adresle ve yalnız kontrattaki kurallar içinde çalışır (S-12 madde 6 değişmez).
- Sınır: emanetli cüzdan testnet ve demo içindir; gerçek kullanımda kullanıcının kendi cüzdanına geçiş yol haritasındadır. Sunumda açıkça söylenir.
- İsteyen kullanıcının MetaMask bağlaması kapsam dışı.
Yerine geçtiği karar: S-12 madde 9 (Privy)
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
