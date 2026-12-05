<!-- roku-record type=run id=GPZ6 -->
# GPZ6 — Worker teslimi

Görev/lane: GPZ6 / lane-gpz6; [brief](../briefs/GPZ6.md). Rapor aracı (`new-record`) "İlgili görev bulunamadı" verdi (tasks/GPZ6.md lane ağacında yok); rapor elle yazıldı.
Model: istenen claude-sonnet-5-5 / high; bildirilen claude-sonnet-5-5.
Sonuç: teslim hazır, bağımsız inceleme bekliyor.
- Sayfalar: /hesabim (yeni, üretici, tüketici, ikisi birden; çok pazar bakiye/gelir pazar başına), /panel/yeni, /panel/[id], /baglanti/yeni, /baglanti/[id], /sertifika/[no] (girişsiz, "bulunamadı" hâli).
- Yerel bileşenler `apps/web/components/hesap/` (README'sinde). Tüm yazmalar `useToast().runTx`; girişsiz `/giris`.
- Ortak bileşene taşınmalı: `PazarSec` (aranabilir pazar radyo listesi), `SatisKurali`/`AlimKurali` formları, `ButceKarti`, `useAccount`/`useMarkets` kancaları, `slotSeries` (readings'ten 15 dk seri), `toMon`/`parseDecimal`; Tabs'ın içerik yönetimi; `.mono` sınıfının büyük harfe çevirmesi adres/hash/URL için yanlış (modülde `plain` ile ezildi).
- packages/shared eksikleri: MON bakiyesi (üst çubukta yok), "havuza giden kWh" (satış kuralından tahmin edildi, "tahmin" etiketli), panel başına 15 dk seri (readings'ten hesaplandı; mock'ta tek dilim), sertifika köken türü (satın alma/öz tüketim) ve panel sahibi, kullanıcıya özel işlem listesi alanı (recentTrades olduğu gibi alındı), QR için veri yok.
- Mock sınırı: yazma cevapları sabit örnek (Ayşe/Mehmet); arayüz cevaptaki nesneyi yerel duruma uygular, yeni kullanıcıda kaydedilen panel/bağlantı oturum önbelleğiyle detay sayfasında bulunur.
Komutlar:
- `python3 scripts/core/test_kaydi.py --amac "GPZ6 build geçiyor" -- npm --prefix apps/web run build`: ilk koşu DÜŞTÜ (Google Fonts indirme hatası, geçici ağ; layout GPZ5'in), sonraki iki koşu GEÇTİ; kayıtlar orchestration/testler/.
- Chrome headless (CDP) ile dev 4621'de 1440 ve 390 px: 4 örnek hesap + yeni kullanıcı /hesabim, panel, bağlantı, sertifika, yok hâlleri; yatay kaydırma yok; panel kuralı kaydet toast'u ve panel ekle adım 2 görüldü. Sunucu kapatıldı.
Doğrulanmadı: gerçek backend modu; Yatır/Çek, Elden sat, Gelirimi çek, Sertifika al modalları ve bağlantı oluşturma akışı elle tarayıcıda tam gezilmedi (derleme + tipten geçti; Yatır tıklama koşusu ekran görüntüsü incelenmedi); ekran okuyucu ve klavye turu; QR kodu yok (bağımlılık eklenmedi).
Görüntüler: /private/tmp/claude-501/s/167331107059/scratchpad/gpz6/*.png (commit dışı).
