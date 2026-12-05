<!-- roku-record type=decision id=S-15-tunelden-vazgecildi -->
# S-15-tunelden-vazgecildi — roku-vds mesaj tünelinden vazgeçildi

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş)
Durum: kabul edildi · Görev: GPD1

Proje sahibinin sözü aynen: “tüne lişinden vazgeçtik not al başka sorma”
Bağlam / seçenekler / öneri: Tünel (GPD1, S-10) yayındaydı; Zeynep'in makinesi hiç bağlanmadı, iletişim git push/pull ve yüz yüze yürüdü.
Sonuç / gerekçe / etkilenen kayıtlar:
- Tünel kullanılmaz; konu bir daha sorulmaz. İki makine arasındaki ortak yüzey yalnız GitHub `main`'dir; haberleşme yüz yüze.
- roku-vds'te `gunes-payi-tunel` servisi durduruldu ve devre dışı bırakıldı, ufw'deki 4790/tcp kuralı silindi. Sertifika, anahtar ve mesaj kaydı sunucuda `~/gunes-payi-tunel/` altında duruyor (silinmedi).
- RULES'taki tünel bildirimi kuralları kaldırıldı: push öncesi `git pull --rebase origin main`, push düz `git push`. `scripts/tunel/` kodu repoda kalır (kullanılmaz).
Yerine geçtiği karar: S-10 (tünel adresi), S-01'deki tünel bildirimi maddesi
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
