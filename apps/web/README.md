# Güneş Payı web

Next.js 15 App Router. Görünüm otoritesi [design/DESIGN.md](../../design/DESIGN.md), veri sözleşmesi [packages/shared](../../packages/shared/README.md). [Rotalar ve veri parçaları](app/README.md) · [Testler](tests/README.md).

## Çalıştırma

`npm install`, ardından bu lane'de `npm exec -- next dev -p 4622` (`apps/web` içinden). Backend için kökte `npm --prefix apps/api run build`, ardından `npm --prefix apps/api start`; port 4103. Ortam/sır dosyaları okunmaz, yazdırılmaz, Git'e eklenmez.

Sunucu backend adresi `API_URL`, yoksa `NEXT_PUBLIC_API_URL`; ikisi de boşsa mock modu. HTTPS adresi veya aynı origin altında `/api` gibi göreli taban desteklenir. Örnek hesap menüsü yalnız mock modundadır. Üretimde ters vekil `/api/oturum/*`, `/api/veri/*`, `/api/olaylar` yollarını Next'e; backend'in `/api/markets` gibi yollarını backend'e yönlendirmelidir.

## Oturum ve veri

- Giriş/kayıt `/api/oturum/login|register`, çıkış `/api/oturum/logout`: JWT `gp_session` httpOnly çerezde, `SameSite=Lax; Path=/`; Secure yalnız HTTPS'te. JWT JSON'dan çıkarılır ve istemciye verilmez. Tarayıcıda yalnız kullanıcı bilgisi bellekte kalır; eski `gp.session` localStorage kaydı okunmadan silinir.
- Bütün istemci veri işlemleri izin listeli `/api/veri/:key` üzerinden geçer. Sunucu çerezden Bearer başlığı ekler; farklı origin yazımları reddedilir. Oturum hatası 401 olarak korunur, çerez silinir.
- Hesabım ve altı, panel/bağlantı detayları, pazar, pazarlar ve sertifika ilk veriyi async sunucu bileşeninde çeker. Formlar ve canlı grafikler istemci parçalarıdır. Veri yokken sunucu hatası gösterilir; yanlış boş hesap çizilmez.
- Korumalı sayfalar sunucuda `requireAccount(next)` ile doğrulanır. **Yönetici entegrasyonu:** middleware kök dosyası lane'in izinli yolları dışındadır. Hazır `lib/route-guard.ts` için `apps/web/middleware.ts` içinde `export { middleware } from './lib/route-guard';` ve statik `export const config = { matcher: ['/hesabim/:path*', '/panel/:path*', '/baglanti/:path*'] };` eklenmelidir. Bu dosya lane'de yazılmadı.
- SSE herkese açık `/api/olaylar` akışıdır; JWT gönderilmez. `Last-Event-ID`, kopma/yeniden bağlanma ve iptal desteklenir. Tick öngörülen fiyat/arzı günceller; zincir fiyatı ayrı gösterilir. “Canlı” yalnız SSE bağlandığında görünür. Hesap etkinliği sunucu gövdesini yeniler.
- Panel/bağlantı listesi yalnız API'nin döndürdüğü demo pazarlarıdır. Günlük varsayılan bütçe 0,02 MON; ilk yatırılan bütçe 0. Alım kayma tavanı kesin wei ile hesaplanır ve pazar tavanını aşmaz.

## Kontroller

`npm run typecheck`, `npm run build`, `npm run test:client`, `npm run test:mock`. Gerçek SSR akışı: `node apps/web/tests/pages-integration.mjs` (repo kökünde). Kayıt aracı ile çalıştırma ayrıntıları [test rehberinde](tests/README.md).

Next 15 geliştirme modunda awaited `cookies()`/`headers()` değerlerinin RSC debug HTML'ine girmesini önlemek için yalnız geliştirmede Next 15'in senkron uyumluluk API'si kullanılır; Next bir geçiş uyarısı yazabilir. Üretimde asenkron API kullanılır. Gerçek SSR testi her iki modda JWT'nin HTML'de bulunmadığını denetler. Next sürüm yükseltmesinde bu uyarlama yeniden değerlendirilmelidir.
