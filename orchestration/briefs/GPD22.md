<!-- roku-record type=brief id=GPD22 -->
# Lane brief
Görev: GPD22 — Üç küçük arayüz düzeltmesi (proje sahibinin istekleri, 16:00).
Proje sahibi bu iş için commit izni verdi (16:02). Push yapma.
Model codex gpt-6.1-sol, medium. Workspace .worktrees/lane-gpd22. İzinli: apps/web/app/panel, apps/web/components/sohbet, apps/web/components (yalnız panel detay grafiği boş durumu), apps/web/lib, apps/web/tests. Tasarım dili (renk, tipografi ailesi) aynı.
1) Panel oluşturma: başarılı "Paneli kaydet" sonrası doğrudan /hesabim/paneller sayfasına git (tam sayfa, window.location.assign).
2) Panel detay (/panel/[id]) "Bugünkü üretim": gerçek okuma yoksa "Veri yok" yerine panel kapasitesine göre güneş eğrisiyle (gün doğumu ~06:30, tepe 12:30, batış ~18:30; üretim kWh/15 dk = kapasite × eğri × 0,25 × 0,8) demo saatine kadar dolan TAHMİNİ eğri göster; başlık yanında küçük "Tahmini" etiketi; demo saati ilerledikçe (SSE tick) eğri uzar. "Son üretim günü" kutusu gerçek veri yoksa tahmini bugünkü toplamı "≈" ile göstersin. Gerçek okuma gelince gerçek veri gösterilir, etiket kalkar.
3) Chatbot (components/sohbet): konuşma penceresi kullanıcı tarafından yeniden boyutlandırılabilir (sol-üst köşe tutamacı ya da CSS resize; min 320×360, max ekranın %90'ı; boyut localStorage'da hatırlanır); mesaj yazı boyutu bir kademe küçülsün (ör. 15px → 14px, satır aralığı 1.5), markdown başlıkları orantılı küçülsün.
Test (kısa): typecheck ve test:client; tahmini eğri fonksiyonu için kısa birim testi. Testleri test_kaydi.py ile koş (amaç: "GPD22 arayüz düzeltmeleri").
Teslim: commit "GPD22: panel yönlendirme, tahmini üretim, sohbet penceresi" + Co-Authored-By; rapor orchestration/runs/GPD22.md (≤ 6 satır, değişen dosyalar). 10 dk. İzleme worker gpd22-arayuz.
