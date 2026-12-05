<!-- roku-record type=decision id=S-12-urun-tasarim-kararlari -->
# S-12-urun-tasarim-kararlari — P-02 ürün tasarımı kararları (Q11–Q21)

Tarih: 5 Aralık 2026 · Kaynak: sorular panosu Q11–Q21 (Durmuş)
Durum: kabul edildi · Görev: atanmadı

Proje sahibinin sözü aynen: Q15 notu “şimdilik demo için herkes kaydol”; diğerleri panodaki seçimler.
Bağlam / seçenekler / öneri: [P-02](../plans/P-02-gunes-payi-urun-ve-sistem-tasarimi.html) planındaki 11 karar.
Sonuç / gerekçe / etkilenen kayıtlar:
1. Birim: zincirde 1 Wh; her panel her 15 dakikalık dilimde (demoda 10 sn) ürettiğini tek işlemle yazar; ekranlar kWh gösterir. (öneri)
2. Fiyat: arz havuzu ve fiyat eğrisi; fiyat = referans fiyat × (referans arz ÷ mevcut arz), taban ve tavan arasında; alım anında; satıcılar havuz payıyla orantılı gelir alır. (öneri)
3. Pazar: tek kavram, tür yalnız etiket (site, apartman, fabrika, OSB). (öneri)
4. Panel ve bağlantı noktası tek pazara bağlı; kullanıcının farklı pazarlarda birden çok paneli ve bağlantı noktası olabilir; pazarlar arası alım satım yok. (öneri)
5. **Katılım: herkes kendi kaydını açar, onay yok** (demo için; yönetici onayı sonraya). Önerinin yerine seçildi.
6. Otomasyon: kurallar ve bütçe kontratta; sunucu yalnız kural içinde tetikler. (öneri)
7. Ödeme: testnet MON; ödeme birimi tasarımda soyut, ekranda temsili TL. (öneri)
8. Tüketim simüle edilir; tüketilen kadar birim otomatik yakılır, sertifika olur; elle yakma da var. (öneri)
9. **Giriş: e-postayla giriş ve otomatik cüzdan (Privy vb.).** Önerinin (demo kullanıcıları) yerine seçildi. Etkisi: kullanıcı kendi gömülü cüzdanıyla işlemleri tarayıcıda imzalar; yeni cüzdanlara gaz için faucet'ten MON gerekir; Privy uygulaması ve App ID gerekir.
10. Satılmayan üretim cüzdanda birim olarak kalır; öz tüketimde yakılır ya da sonra satışa konur. (öneri)
11. Tek kontrat (ERC-1155, token kimliği = pazar), Solidity + Foundry; MCP TypeScript; arayüz Next.js; backend S-11. (öneri)
Yerine geçtiği karar: P-01 Karar 1 (giriş) ve Karar 3'ün kalan kısmı
Yerine geçen karar: yok

[Karar indeksi](README.md) · [İletişim](../orchestration/protocols/communication.md) · [Şablonlar](../templates/README.md)
