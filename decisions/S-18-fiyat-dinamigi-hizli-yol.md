<!-- roku-record type=decision id=S-18-fiyat-dinamigi-hizli-yol -->
# S-18-fiyat-dinamigi-hizli-yol — Demoda fiyatın hareket etmesi: hızlı yol

Tarih: 5 Aralık 2026 · Kaynak: sorular panosu Q25 (Durmuş)
Durum: kabul edildi · Görev: GPD7

Proje sahibinin sözü aynen: Q25 seçimi “Hızlı (kontrat aynı)…”; not “oradakilerin hepsi mockup zaten hepsini biz düzelteceğiz!”
Bağlam / seçenekler / öneri: Pazar 1 havuzunda 147,8 kWh (referans 20 kWh) → fiyat tabanda; pazar 2 boş → tavanda; canlı autoBuy çalışmadı.
Sonuç / gerekçe / etkilenen kayıtlar:
- Kontrat değişmez. Otomatik alım düzeltilir. Demo ölçeğinde iki yeni pazar açılır (createMarket), referans arz pencere üretimine göre ayarlanır; tohum kullanıcıların panel/bağlantıları yeni pazarlara taşınır; eski pazar 1 ve 2 ekranda gösterilmez (backend ayarıyla).
- Simülatörde günlük tüketim üretimle dengelenir (gece tüketim > üretim) ki havuz gündüz dolup gece boşalsın ve fiyat gün içinde ucuzlayıp pahalansın.
- Not: arayüzdeki sayfaların tamamı şu an mockup; gerçek veriye bağlama Durmuş tarafında yapılır (S-17 güncellemesi).
Yerine geçtiği karar: yok
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
