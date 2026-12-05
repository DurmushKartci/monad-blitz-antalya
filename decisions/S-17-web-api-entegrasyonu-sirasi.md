<!-- roku-record type=decision id=S-17-web-api-entegrasyonu-sirasi -->
# S-17-web-api-entegrasyonu-sirasi — Next.js'e API ve giriş bağlantısını Durmuş tarafı kurar

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş)
Durum: kabul edildi · Görev: GPD6 (açılacak)

Proje sahibinin sözü aynen: “backendin ilk versiyonları bittiği zaman zeynepten nextjs projesini isteyelim api kısımlarını giriş kısımlarını kuralım endpointleri bağlayalım testlerini yapalım sonra arayüzleri bağlarız”
Bağlam / seçenekler / öneri: apps/web Zeynep'in (RULES). Veri katmanı dosyaları: apps/web/lib/api.ts, events.ts, session.ts (mock/gerçek anahtarı NEXT_PUBLIC_API_URL).
Sonuç / gerekçe / etkilenen kayıtlar:
- Sıra: (1) GPD5 (backend demo saati) biter; (2) Zeynep apps/web'in son hâlini push eder ve aşağıdaki dosyalara yazmayı bırakır; (3) Durmuş tarafı GPD6 lane'inde API istemcisi, giriş/kayıt/oturum (JWT), SSE ve uç bağlantılarını kurar, gerçek backend'e karşı kısa testlerle doğrular ve birleştirir; (4) arayüzler (sayfa bileşenleri) gerçek veriye bağlanır.
- GPD6 süresince Durmuş tarafının yazdığı yollar: apps/web/lib/ (api.ts, events.ts, session.ts ve yeni istemci dosyaları), apps/web/middleware veya auth koruması, apps/web/.env.example, apps/web için test dosyaları. Zeynep bu sürede sayfa bileşenlerine ve görsel dosyalara yazmaya devam eder; lib/ ve auth dosyalarına yazmaz.
- GPD6 birleşince apps/web/lib yeniden ortak kullanıma açılır; sözleşme değişiklikleri yine Durmuş'ta.
- Güncelleme (13:40): Durmuş'un sözü aynen: “nextjsi bana da aç backendle bağladıkça bana haber ver direkt arayüzle bağlantılarını gerçekleştirebilirsin!” GPD6 kapsamı sayfaların gerçek veriye bağlanmasını da içerir (apps/web/app sayfalarındaki veri çağrıları ve durumları); görsel tasarım ve bileşenlerin görünümü Zeynep'te kalır. Zeynep'e yüz yüze bildirilir.
- Güncelleme (14:15): Durmuş'un sözü aynen: “bağlantı ve paneller arasındaki fark ne? iyi açıklanması lazım ki ayrıca arayüzü istediğimiz gibi değiştirebiliriz tasarımalrı değiştirmediğimiz sürece zeynep sadece tasraımları yaptı”. Durmuş tarafı sayfaların yapısını, akışını ve metinlerini değiştirebilir; tasarım dili (renk, tipografi, bileşen görünümü, design/DESIGN.md) değişmez. Ekranda 'Bağlantı noktası' yerine 'Tüketim noktası (sayacın)' ve panel/tüketim farkını anlatan açıklama önerildi; kodda `connection` adı kalır.
Yerine geçtiği karar: RULES'taki "Zeynep yalnız design/ ve apps/web/" kuralına GPD6 süresince istisna
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
