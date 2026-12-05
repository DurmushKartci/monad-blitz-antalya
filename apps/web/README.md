# Güneş Payı web (apps/web)

Next.js (App Router, TypeScript) arayüzü. Görünüm otoritesi [design/DESIGN.md](../../design/DESIGN.md) ve `design/mockups/`; yerleşim [P-03](../../plans/P-03-gunes-payi-arayuz-ekran-sablonu.html). Veri sözleşmesi `packages/shared` (alias `@gunes-payi/shared`, yalnız okunur).

## Çalıştırma

```sh
cd apps/web
npm install
npm run dev        # http://localhost:4620
```

- **Mock modu** (varsayılan): `NEXT_PUBLIC_API_URL` boş; veri `packages/shared/mocks` içinden. Header'da "Örnek hesap" menüsü (Ayşe/Mehmet/Elif/Can) görünür.
- **Gerçek mod**: `.env.local` içine `NEXT_PUBLIC_API_URL=http://<backend>` yaz (bkz. `.env.example`); aynı sayfalar backend'e gider, örnek hesap menüsü gizlenir.

## Kontrol komutu

`npm run build` (tip kontrolü dahil) · `npm run typecheck` · port 4620 · veritabanı yok.

## Yapı

- `app/` rotalar (/, /giris, /kayit, /hesabim, /panel/yeni, /panel/[id], /baglanti/yeni, /baglanti/[id], /pazarlar, /pazar/[id], /sertifika/[no]).
- `components/` ortak bileşenler (`components/index.ts` dışa verir).
- `lib/api.ts` mock↔gerçek veri katmanı, `lib/session.ts` oturum, `lib/events.ts` SSE, `lib/format.ts` biçimleyiciler.
- `styles/` GPZ2 stilleri (design/mockups'tan kopya), `public/` design/assets kopyaları.
