<!-- roku-record type=decision id=S-10-tunel-adresi -->
# S-10-tunel-adresi — Tünel IP ve port üzerinden, domainsiz

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş), sorular panosu Q9 yerine
Durum: kabul edildi · Görev: GPD1

Proje sahibinin sözü aynen: “tünelin portunu sen seç uygun şekilde illa domain mi kullanmak zoorundayız?”
Bağlam / seçenekler / öneri: Sunucuda 80/443'ü Nginx Proxy Manager tutuyor; domain yolu panel girişi ve DNS gerektiriyordu. Domain şart değil.
Sonuç / gerekçe / etkilenen kayıtlar:
- Tünel roku-vds'in IP adresinde **4790/tcp** portundan yayınlanır. Güvenlik duvarında (ufw) yalnız bu port açılır.
- Bağlantı, sunucuda üretilen kendinden imzalı TLS sertifikasıyla şifrelenir. İstemci yalnız bu sertifikaya güvenir (sertifika sabitleme). Sertifika sunucunun IP adresini içerdiği için herkese açık repoya konmaz (sitelerin gerçek IP'si Cloudflare arkasında gizli kalsın); `scripts/tunel/roku-vds.crt` Git dışında tutulur ve Zeynep'e elden (AirDrop) verilir. Özel anahtar sunucuda kalır.
- Yayın: roku-vds'te systemd kullanıcı servisi `gunes-payi-tunel`, ufw'de 4790/tcp açık; 5 Aralık 11:48'de sağlık ve iki yönlü mesaj denendi.
- Her istek paylaşılan bir belirteç ister. Belirteç repoya, sohbete ve log'a yazılmaz; Zeynep'e yüz yüze verilir.
- Nginx Proxy Manager, Cloudflare ve DNS'e dokunulmaz.
Yerine geçtiği karar: yok
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
