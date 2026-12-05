<!-- roku-record type=decision id=S-19-yayin-adresi -->
# S-19-yayin-adresi — Yayın adresi gunespayi.zeynepsalan.com.tr

Tarih: 5 Aralık 2026 · Kaynak: sorular panosu Q26 (Durmuş)
Durum: kabul edildi · Görev: GPD10

Proje sahibinin sözü aynen: “gunespayi.zeynepsalan.com.tr domaininden açacaklar biz o domaine roku-vds'in ip'sini yönlendiricez bir yandan sana haber veririm sen oradaki işlemlere bir worekarl başlayabilirsin”
Bağlam / seçenekler / öneri: Seçenekler: Cloudflare hızlı tüneli (öneri), durmuskartci.com alt alanı, Mac'ten yayın.
Sonuç / gerekçe / etkilenen kayıtlar:
- Site `gunespayi.zeynepsalan.com.tr` adresinden yayınlanır; alan adının A kaydını Durmuş ve Zeynep roku-vds'in IP'sine yönlendirir (bu alan adı Zeynep'in; durmuskartci.com sitelerinin Cloudflare arkasındaki IP gizliliği bu alan adından etkilenmez, ama aynı IP'yi gösterdiği için bağlantı kurulabilir — bilinçli kabul).
- roku-vds'te Docker Compose: PostgreSQL, NestJS API, Next.js web; Nginx Proxy Manager'da proxy kaydı ve Let's Encrypt sertifikası (NPM paneline giriş Durmuş'ta). Web `/`, API `/api` altında aynı alan adından (CORS gerekmez).
- Demo backend: Ankr RPC, DEMO_MARKET_IDS=3,5, simülatör ve otomasyon demo modunda, saatlik harcama sınırı.
Yerine geçtiği karar: P-01 Karar 2 (yayın yeri) ayrıntılanır
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
