# Güneş Payı web (apps/web)

Next.js (App Router, TypeScript) arayüzü. Görünüm otoritesi [design/DESIGN.md](../../design/DESIGN.md) ve `design/mockups/`; yerleşim [P-03](../../plans/P-03-gunes-payi-arayuz-ekran-sablonu.html). Veri sözleşmesi `packages/shared` (alias `@gunes-payi/shared`, yalnız okunur).

## Çalıştırma

```sh
cd apps/web
npm install
npm run dev        # http://localhost:4620
```

- **Mock modu** (varsayılan): `NEXT_PUBLIC_API_URL` boş; veri `packages/shared/mocks` içinden. Sağ altta yüzen "Örnek hesap" hapı (Ayşe/Mehmet/Elif/Can) görünür.
- **Gerçek mod**: `.env.local` içine `NEXT_PUBLIC_API_URL=http://<backend>` yaz (bkz. `.env.example`); aynı sayfalar backend'e gider, örnek hesap menüsü gizlenir.

## Gerçek backend ve oturum

`NEXT_PUBLIC_API_URL=http://localhost:4101` ile Next'i yeniden başlat; bu değer istemci paketine build sırasında gömülür. Lane için `npm exec -- next dev -p 4621` kullanılır. Backend'in `CORS_ORIGIN` ayarı web origin'ini içermelidir; backend kurulumu [API rehberindedir](../api/README.md). Yerel gizli ortam dosyaları Git'e eklenmez.

- Giriş/kayıt `POST /auth/login` ve `/auth/register` uçlarına gider. Başarılı gerçek kayıt `/hesabim` yoluna geçer; giriş, varsa uygulama içi `next` adresine döner.
- JWT/kullanıcı `gp.session` localStorage kaydında ve bellekte tutulur; depolama engelliyse yalnız bellekte kalır. SSR oturumu okumaz. Yenilenen sayfada `/me` ile doğrulanır; süre dolması, çıkış ve korumalı isteğin 401 cevabı oturumu temizler.
- `/hesabim` ve altı, `/panel/*`, `/baglanti/*` istemcide oturum ister; eksik/geçersiz oturum `/giris?next=…` yoluna gider. Yetki kontrolünü backend JWT guard'ı yapar. `/`, `/pazarlar`, `/pazar/[id]`, `/sertifika/[no]`, `/giris`, `/kayit` herkese açıktır.
- Yazma uçları shared sözleşmesini aynen kullanır; kural PUT gövdesi `{ rule }` olur. Türkçe API hataları mevcut banner/toast'a, `tx.explorerUrl` mevcut işlem bağlantılarına iletilir. Lane'de gaz fonlaması kapalıdır; zincir yazımı hata verebilir ve başarı gösterilmez.
- SSE `/events` üzerinden akar; kopunca 3 saniyede tekrar bağlanır, `Last-Event-ID` gönderir. İsteğe bağlı `onTick` GPD5 tick'ini dinler; mevcut iş olayı abonelikleri tick'i yok sayar. Abonelik kapatılınca istek ve tekrar deneme iptal edilir.

[Testler](tests/README.md): `npm run test:integration` gerçek 4101 backend'ini ister; `npm run test:client` taşıma/oturum/SSE sözleşmesini, `npm run test:mock` örnek modu doğrular. Entegrasyon hesabı yalnız lane veritabanında sentetik olarak oluşturulur.

## Kontrol komutu

`npm run build` (tip kontrolü dahil) · `npm run typecheck` · port 4620 · veritabanı yok.

## Yapı

- `app/` rotalar (/, /giris, /kayit, /hesabim ve alt sayfaları (paneller, baglantilar, pazar, sertifikalar, otomasyon, ayarlar), /panel/yeni, /panel/[id], /baglanti/yeni, /baglanti/[id], /pazarlar, /pazar/[id], /sertifika/[no]).
- `components/Frame.tsx` çerçeveyi seçer: girişli uygulama sayfaları `DashboardShell` (sol sidebar, hap üst bar, mobilde alt sekme), diğerleri cam hap `Header` + footer. `styles/yogunluk.css` uygulama yoğunluk katmanıdır.
- `components/` ortak bileşenler (`components/index.ts` dışa verir).
- `lib/api.ts` mock↔gerçek veri katmanı, `lib/session.ts` oturum, `lib/events.ts` SSE, `lib/format.ts` biçimleyiciler.
- `styles/` GPZ2 stilleri (design/mockups'tan kopya), `public/` design/assets kopyaları.
