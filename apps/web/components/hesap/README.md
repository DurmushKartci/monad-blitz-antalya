# components/hesap

GPZ6 hesap sayfalarına (Hesabım, Panel, Bağlantı, Sertifika) özel yerel bileşenler. Ortak olmayanlar burada kalır; ortak bileşene taşınması önerilenler `orchestration/runs/GPZ6.md` içinde listelidir.

- `useAccount.ts`: oturum + `GET /users/:id` + pazar adları; girişsizse /giris.
- `util.ts`: MON tutarı üretme, bugünkü 15 dk seri (readings'ten), yeni kayıt önbelleği.
- `HesapView.tsx` (+ `Ozet.tsx`, `Cuzdan.tsx`, `Kartlar.tsx`): Hesabım, dört durum.
- `PazarSec.tsx`, `SatisKurali.tsx`, `AlimKurali.tsx`, `ButceKarti.tsx`: formlar.
- `PanelYeni.tsx`, `PanelDetay.tsx`, `BaglantiYeni.tsx`, `BaglantiDetay.tsx`, `SertifikaGorunum.tsx`: sayfa gövdeleri.
- `hesap.module.css`: yalnız bu klasörün düzeni.
