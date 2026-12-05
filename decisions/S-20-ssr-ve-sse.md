<!-- roku-record type=decision id=S-20-ssr-ve-sse -->
# S-20-ssr-ve-sse — Sayfalar sunucuda oluşturulur, canlı veri SSE ile akar

Tarih: 5 Aralık 2026 · Kaynak: sohbet (Durmuş)
Durum: kabul edildi · Görev: GPD8

Proje sahibinin sözü aynen: “bazen sayfası yenileyince panelim yok diye geliyor SSR olsun çoğu sayfa SSE ile de veri akışı sağlansın”
Bağlam / seçenekler / öneri: Panel veritabanında ve zincirde var (panel 7, pazar 3); istemci oturumu localStorage'dan yüklemeden veri istediği için yenilemede bazen boş liste geliyor.
Sonuç / gerekçe / etkilenen kayıtlar:
- Sayfaların çoğu Next.js App Router sunucu bileşeniyle (SSR) ilk veriyi sunucuda çeker; ilk açılışta boş/yanlış durum görünmez.
- Oturum JWT'si httpOnly, Secure (yayında), SameSite=Lax bir çerezde tutulur; giriş ve kayıt Next.js'in kendi sunucu uçları (route handler/server action) üzerinden yapılır, sunucu bileşenleri backend'i bu çerezle çağırır. localStorage'da belirteç tutulmaz.
- Canlı güncellemeler (tick, üretim, alım, fiyat) istemci bileşenlerinde SSE ile gelir ve sunucuda çekilen ilk verinin üzerine işlenir.
- Mock modu geliştirme için kalır.
Yerine geçtiği karar: GPD6'nın localStorage oturum yaklaşımı
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
