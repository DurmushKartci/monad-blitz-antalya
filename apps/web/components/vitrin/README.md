# components/vitrin

GPZ5 vitrin sayfalarının (pazar, giriş, kayıt, landing, pazarlar) sayfaya özgü bileşenleri. Ortak bileşenler `components/` kökündedir.

- `Sparkline.tsx`: küçük fiyat çizgisi (SVG).
- `MarketCard.tsx`: pazar kartı (pazarlar listesi ve landing şeridi).
- `PazarSayfasi.tsx`: /pazar/[id] istemci sayfası.
- `GirisFormu.tsx`, `KayitFormu.tsx`: giriş ve kayıt formları.
- `landingCurve.ts`, `landingCurve.test.ts`: landing için hareketli ortalama, gün eğrisi ve monoton kübik çizim; kısa birim testleri.
- `LandingCanli.tsx`: landing'in canlı fiyat şeridi ve grafiği.
- `PazarlarSayfasi.tsx`: /pazarlar listesi ve "Bende ara".
