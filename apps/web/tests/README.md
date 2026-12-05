# Web veri testleri

[Web rehberi](../README.md).

- `npm --prefix apps/web run test:client`: aynı köken çerezli taşıma, yazma vekili, URI kodlama, JWT/localStorage yasağı, kesin wei kayma tavanı ve 401.
- `npm --prefix apps/web run test:mock`: mock oturumu/hesap/pazar/clock, yazma cevabı, yeni hesabın boş durumu, SSE tick ve demoStopped callback'leri.
- `node apps/web/tests/pages-integration.mjs`: 4622 web + 4103 gerçek lane backend. Bir sentetik hesap; giriş/çerez, /me, bir panel, bir bağlantı, iki kural, /users ve 9 SSR rota. Görünen HTML'deki panel adı kontrol edilir; RSC script içindeki veri tek başına geçmez. JWT HTML sızıntısı, yetkisiz yönlendirme ve CSRF denetlenir. Al/sat/bütçe yatırımı yapmaz. Yeni kayıt gazı en çok 0,05 MON. Toplam en çok iki sentetik kayıt açılır; tekrar için `GPD8_REUSE=1 GPD8_TEST_EMAIL=<aynı test e-postası>` kullan. Önceden yazılmış kurallar tekrar yazılmaz. `WEB_TEST_URL` ve `BACKEND_TEST_URL` isteğe bağlıdır.
- `integration.mjs` GPD6'nın eski doğrudan JWT testi idi; çerezli SSR akışına yönlendirilir.

Kayıt: `python3 scripts/core/test_kaydi.py --amac "GPD8 sayfalar gerçek veride" -- node apps/web/tests/pages-integration.mjs`.

`node apps/web/tests/mock-ssr.mjs`: `API_URL= NEXT_PUBLIC_API_URL= npm exec -- next start -p 4622` ile açılan aynı üretim build'inde dört örnek hesap, yeni hesap ve herkese açık sayfaların görünen SSR gövdesini kontrol eder; gerçek backend'e kayıt açmaz.
`npm run test:client`: HTTP taşıma sözleşmesi, oturum ve SSE yeniden bağlanma kontrolleri (sentetik fetch).
`npm run test:mock`: backend olmadan mevcut örnek hesap/okuma/yazma akışı.

`apps/web/node_modules/.bin/tsx --tsconfig apps/web/tsconfig.json apps/web/tests/price-chart.mjs` (repo kökünden): fiyat ekseni basamakları, mutabakat tekilleştirmesi, demo/gerçek zaman etiketleri ve zincir/öngörülen çizgi yolları (backend gerektirmez).

`apps/web/node_modules/.bin/tsx --tsconfig apps/web/tsconfig.json apps/web/tests/pool-share.mjs`: GPD14 havuz payı yüzde/kWh, büyük tamsayı ve boş durumlar; oturumsuz korumalı rota yönlendirmeleri.

`apps/web/node_modules/.bin/tsx --tsconfig apps/web/tsconfig.json apps/web/tests/sohbet.mjs`: gerçek Claude çağrısı olmadan eksik anahtar (503), uzun soru/geçersiz geçmiş (400), cross-site (403), hız sınırı (429) ve mesaj dönüşümü. [Sohbet bilgi tabanı](../lib/sohbet/README.md) · [Sohbet ucu](../app/api/sohbet/README.md).
