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

## Kontrol komutu

`npm run build` (tip kontrolü dahil) · `npm run typecheck` · port 4620 · veritabanı yok.

## Yapı

- `app/` rotalar (/, /giris, /kayit, /hesabim ve alt sayfaları (paneller, baglantilar, pazar, sertifikalar, otomasyon, ayarlar), /panel/yeni, /panel/[id], /baglanti/yeni, /baglanti/[id], /pazarlar, /pazar/[id], /sertifika/[no]).
- `components/Frame.tsx` çerçeveyi seçer: girişli uygulama sayfaları `DashboardShell` (sol sidebar, hap üst bar, mobilde alt sekme), diğerleri cam hap `Header` + footer. `styles/yogunluk.css` uygulama yoğunluk katmanıdır.
- `components/` ortak bileşenler (`components/index.ts` dışa verir).
- `lib/api.ts` mock↔gerçek veri katmanı, `lib/session.ts` oturum, `lib/events.ts` SSE, `lib/format.ts` biçimleyiciler.
- `styles/` GPZ2 stilleri (design/mockups'tan kopya), `public/` design/assets kopyaları.
