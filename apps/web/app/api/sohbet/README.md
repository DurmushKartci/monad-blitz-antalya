# Sohbet ucu

POST `/api/sohbet`: `{ soru, gecmis: [{ rol, metin }] }` → `{ metin }`. Node.js üzerinde Anthropic Messages API; anahtar yalnız sunucu ortamındaki `ANTHROPIC_API_KEY` değeridir. Anahtar eksikse 503. Aynı köken kontrolü, 800 karakter soru, mesaj başına 2000 karakter, son 8 mesaj ve süreç içi IP başına 10/dakika sınırı vardır. Güvenilen ters vekil `x-forwarded-for` başlığını yeniden yazmalıdır. Hız sınırı süreçler arasında paylaşılmaz.

[Bilgi tabanı](../../../lib/sohbet/README.md) · [Vekil uçları](../README.md).
