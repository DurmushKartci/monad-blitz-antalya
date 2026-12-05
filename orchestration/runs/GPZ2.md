<!-- roku-record type=run id=GPZ2 -->
# Worker raporu: GPZ2

Görev / lane / brief: GPZ2 / lane-gpz2 / orchestration/briefs/GPZ2.md
İstenen model ve effort / bildirilen: claude-sonnet-5-5 high / claude-sonnet-5-5 (oturum bilgisi).
Sonuç: READY_FOR_REVIEW; tasarım hakemi ve yönetici kabulü ayrı.
Ne değişti: design/mockups/ortak/gunes-payi.css (belirteçler + bileşen sınıfları, içindekiler başlıkta), tasarim-dili.html (8 bölüm), bilesenler.html (7 grup, ~50 bileşen, sabit içindekiler sidebar'ı), index.html, README.md x2. Sayfalar saf HTML+CSS, küçük satır içi JS (sekme, segment, menü, kaydırıcı, modal, toast, sidebar daraltma); harici kütüphane yok.
Test: orchestration/testler/20261205-122157-7d0e.json (HTML etiket dengesi + CSS/HTML'de DESIGN.md dışı hex yok: GEÇTİ). Betik repoya girmedi; scratchpad'deki dosyadan çalıştırıldı (brief satır içi python istiyordu, sapma).
Tarayıcı: Chrome headless, 1440 px bölüm bölüm ve 390 px iframe ile görüldü; 390 ve 1440'ta yatay taşma ölçüldü (SW=IW; tablo/segment/sekme kendi içinde kayar). Görüntüler repoda değil: /private/tmp/claude-501/s/167331107059/scratchpad/gpz2/g/ (s-*-1440.png, m390-*.png).
Varsayımlar: 1 MON ≈ ₺2,50 temsili kur; örnek yorumlar/isimler kurgusal; hero sahne yeri boş yer tutucu (görsel stil karar bekliyor).
Doğrulanmayanlar: gerçek 390 px cihaz (headless en az 500 px; iframe ile ölçüldü); Bricolage/Inter latin-ext çevrimdışı yüklenmedi (Google Fonts bağlantısı çevrimiçi denendi, yedek yazı tipi geçerli); kontrast oranları DESIGN.md tablosundan alındı, yeniden hesaplanmadı; ekran okuyucu ve klavye turu yapılmadı; tüm bölümler 1440'ta görülmedi (tabbar, adımlar, banner, toast, profil, demo kullanıcı, SSS, CTA yalnız kodla/390'da).
Eksik/öneri: design/README.md indeksi izinli yol dışı; mockups/README.md'ye bağlantı yöneticiden. Satır içi stil tasarim-dili.html'de çok (swatch ve yerleşim); ikinci turda yardımcı sınıflara taşınabilir. Işık topu galeride güneşle yan yana gösterildi (hakem notu).

## Düzeltme turu 1 (hakem BOZUK 3 + GPZ-Q13)
- Header: `.header` sarılır, eylemler sağa yaslı sarılır, dar ekranda küçük düğme dolgusu; logo üstüne binme yok.
- Segment: kaydırma yerine `flex-wrap`, köşe `--r-lg`; "Fabrika" kesilmiyor.
- Tooltip: sol hizalı, `max-width: min(240px, 100vw-64px)`; 1440, 500 ve 390 px'te kenardan taşmıyor.
- Demo veri tek set: Ayşe Kaya, Mert Aksoy, Deniz Yıldız, Selin Arslan; Güneşli Konut Sitesi ve Akdeniz OSB; 1,24 MON/kWh ≈ ₺3,10 temsili (1 MON ≈ ₺2,50). Eski isim/pazar/kur kalmadı (test kontrol eder). Alıntılar Ayşe ve Selin'den; demo kullanıcı kartları dörde çıktı; profil kartı Selin (iki pazar).
- İkincil düğmede sarı halka, hayalet düğmede açık mavi dolgu hover'ı korundu; DESIGN.md'ye dokunulmadı, sözleşmede tanımsız (öneri: eklensin).
- Doğrulama: 390 px iframe ve 500 px'te yatay taşma yok (SW=IW); header, tooltip, rozet/segment bölümleri görüntüden kontrol edildi.

[Kalite kapıları](../protocols/quality-gates.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ2.md)
