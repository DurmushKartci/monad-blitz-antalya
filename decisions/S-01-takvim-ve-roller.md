<!-- roku-record type=decision id=S-01-takvim-ve-roller -->
# S-01-takvim-ve-roller — Takvim, iş bölümü ve haberleşme düzeni

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş)
Durum: kabul edildi · Görev: atanmadı

Proje sahibinin sözü aynen: “son teslim saatimiz 16.30 yani bizim 16.00'da tamamen bitirmiş olmamız lazım! … zeynep kendi bilgisayarından açacağımız git reposu üzerinden kendisi çalışmaya başlayacak onun yapacağı şey projenin brandingi maskot tasarımları renk paleti component tasarımları landing tasarım vs. vs. … ben de paralel olarak projenin detaylı teknik kararlarını verip backend-database-mcp kısımlarını tamamlayacağım; sonrasında ikimiz de bitirdikçe pushlayacak … roku-vds üzerinden haberleşebilecek … birisi pushladığında roku-vds üzerinden diğer tarafa mesaj gönderebilmeli pushladım diye”
Bağlam / seçenekler / öneri: Monad Blitz Antalya tek günlük hackathon. Ödül havuzu 2.000 $ (1.000 / 600 / 400). Etkinlik sayfası sunumları 17:30 diye gösteriyor; Durmuş'un sözüyle bu yanlış: “17.30 yanlış 16.30 olacak siteye yanlış girmişler”. Sunum ve demolar 16:30'da başlar.
Sonuç / gerekçe / etkilenen kayıtlar:
- Teslim ve sunum 16:30. İç hedef: ürün 16:00'da bitmiş ve push edilmiş olur. 90 saniyelik tanıtım filmi de 16:00'da hazırdır ([S-03](S-03-tanitim-filmi.md)). 16:00–16:30 yalnız demo provası ve teslim içindir.
- Konsept ve plan bu makinede Durmuş ve Zeynep birlikte belirler.
- Zeynep kendi makinesinde ortak Git reposu üzerinden çalışır. Sorumlu olduğu alanlar: branding, maskot, renk paleti, component tasarımları ve landing tasarımı.
- Durmuş teknik kararları verir ve backend, veritabanı, MCP ile Monad testnet entegrasyonunu tamamlar.
- İki taraf işini bitirdikçe push eder. Push edildiğinde roku-vds üzerindeki mesaj tüneli diğer makinedeki Claude oturumuna "pushladım" bildirimi gönderir.
- Dosya sahipliği tektir: tasarım ve landing dosyalarını Zeynep yazar; backend, kontrat ve MCP dosyalarını Durmuş yazar. Arayüzün veri sözleşmesi iki tarafın ortak tek kaynağıdır.
Yerine geçtiği karar: yok
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
