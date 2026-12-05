<!-- roku-record type=decision id=S-16-hibrit-demo-saati -->
# S-16-hibrit-demo-saati — Global demo saati ve zincire toplu yazma

Tarih: 5 Aralık 2026 · Kaynak: sohbet ve sorular panosu Q24 (Durmuş)
Durum: kabul edildi · Görev: GPD5

Proje sahibinin sözü aynen: “biz sonuçta blitzde gerçekten insanların güneş panellerini kullandırtamicaz değil mi? yenin panel ekleyince o panel otomatik olarak üretebilsin ve sunucuda globla bir saat olsun ve hızlı bir şkielde aksın her 1 saniye sunucudaki 15 dakika olsun” · Q24 seçimi: Hibrit.
Bağlam / seçenekler / öneri: Monad testnet taban gaz 100 gwei; bir üretim/tüketim kaydı ~0,018 MON. Her saniye zincire yazmak ~11 MON/dakika. Faucet adres başına günde 10 MON.
Sonuç / gerekçe / etkilenen kayıtlar:
- Paneller ve tüketim simüledir. Sunucuda tek global demo saati: 1 gerçek saniye = 15 dakika (bir gün 96 sn). Yeni eklenen her panel ve bağlantı noktası saate kendiliğinden katılır.
- Üretim, tüketim, öngörülen havuz arzı ve fiyat her saniye veritabanında akar ve canlı akışla ekrana yansır.
- Zincire her 30 saniyede bir, panel ve bağlantı başına o aralığın toplamı tek işlemle yazılır (mevcut kontrat; slot = pencere numarası). Zincirdeki fiyat bu kayıtlarla güncellenir ve gerçeğin kaynağıdır; ekran zincir fiyatını ve öngörülen fiyatı ayrı gösterir.
- Kullanıcı işlemleri (alım, satım, gelir çekme, bütçe, yakma) anında zincirde.
- Simülatör yalnız demo modu açıkken çalışır; kalıcı harcama sınırı ve kayıt gaz yüklemesi bayrağı (GPD4 inceleme notları) bu işle gelir.
Yerine geçtiği karar: S-12 madde 1'in "her panel her 15 dakikalık dilimde tek işlem" kısmı (dilim zincir dışında akar, zincire toplu yazılır)
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
