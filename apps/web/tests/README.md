# Web veri katmanı testleri

[Web rehberi](../README.md). `npm run test:integration`: 4101'de çalışan lane backend'ine gerçek lib çağrıları; benzersiz sentetik kayıt açar ve fonlanmamış cüzdanla panel eklemenin Türkçe hata verdiğini doğrular. Anahtar veya ortam dosyası okumaz.

`npm run test:client`: HTTP taşıma sözleşmesi, oturum ve SSE yeniden bağlanma kontrolleri (sentetik fetch).
`npm run test:mock`: backend olmadan mevcut örnek hesap/okuma/yazma akışı.
