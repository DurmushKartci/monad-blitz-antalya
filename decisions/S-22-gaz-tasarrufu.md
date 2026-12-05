<!-- roku-record type=decision id=S-22-gaz-tasarrufu -->
# S-22-gaz-tasarrufu — Demo daha az MON harcayacak şekilde ayarlanır

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş)
Durum: kabul edildi · Görev: GPD10 sonrası ek tur

Proje sahibinin sözü aynen: “o zaman daha az mon kullanacak şekilde ayarlayabilir miyiz?”
Bağlam / seçenekler / öneri: 3 dakikalık canlı demo 0,38 MON harcadı (~0,13 MON/dk); deploy cüzdanında ~1,9 MON; faucet günlük hakkı doldu. Kontrat değişmez.
Sonuç / gerekçe / etkilenen kayıtlar:
- Zincire toplu kayıt aralığı 180 sn (SETTLE_SECONDS=180); ekrandaki akış her saniye sürer.
- Zincire yazılan katılımcı pazar başına sınırlı (tohum + en yeni kullanıcılar; varsayılan en çok 6 panel ve 6 tüketim noktası, env ile); diğerleri zincir dışı akar ve "zincir kaydı sırada" görünür.
- 0 Wh'lik kayıt zincire gönderilmez.
- Kayıt onboarding'inde deposit kayıtta değil, kullanıcı alım kuralını açınca; gaz yüklemesi buna göre düşürülür.
- Hedef: dakikada ≤ 0,04 MON.
- Güncelleme (14:17): Durmuş grup yardımcısından 50 MON aldı (kasa 51,9 MON); Durmuş'un sözü aynen: “50 mon aldım biterse zeynepten de alırız”. Mutabakat aralığı 60 sn'ye döner, saatlik sınır 5 MON, zincire yazılan katılımcı sınırı pazar başına 10 panel + 10 tüketim noktası. Kasa biterse Zeynep kendi faucet hakkını kasaya transfer eder (kişisel anahtar sunucuya konmaz).
- Güncelleme (14:18): Durmuş'un sözü aynen: “artık dikaktli harcayalım”. Mutabakat aralığı 120 sn, saatlik sınır 2 MON, katılımcı sınırı pazar başına 6 panel + 6 tüketim noktası; simülatör yalnız demo ve sunumda açık.
- Güncelleme (14:20): Durmuş'un sözü aynen: “saat mon harcamasını 5 yapabiliriz sıkıntı yok daha akıcı olacaksa”. Saatlik sınır 5 MON; gün boyu mutabakat 240 sn, pazar başına 4 panel + 4 tüketim noktası (~4,3 MON/saat); sunum modu 5 dakika 60 sn mutabakat. Zincir dışı akış her saniye.
Yerine geçtiği karar: S-16'daki 30 sn mutabakat aralığı (180 sn'ye çıkar)
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
