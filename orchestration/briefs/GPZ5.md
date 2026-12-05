<!-- roku-record type=brief id=GPZ5 -->
# Lane brief

Görev: GPZ5 — apps/web Next.js uygulaması: iskelet, veri katmanı (mock ↔ gerçek backend), ortak bileşenler; landing, giriş, kayıt, pazarlar, pazar sayfaları.
İş türü / rol: arayüz / arayüz yazarı (ui-implementer).
Lane / Task / contributor / yönetici: lane-gpz5 / GPZ5 / zeynep / manager. Plan P-01 L4; ekran şablonu plans/P-03-gunes-payi-arayuz-ekran-sablonu.html (Durmuş).
Workspace / branch / base: .worktrees/lane-gpz5 / lane/gpz5 / main.
Model / effort / rapor: claude-sonnet-5-5 / high / manager.
Port: geliştirme sunucusu 4620 (`next dev -p 4620`); iş bitince kapat. Veritabanı: uygulanmaz.

Bağlam (oku):
- plans/P-03-gunes-payi-arayuz-ekran-sablonu.html — sayfalar, adresler, ortak iskelet, 4 kullanıcı durumu, sayfa başına veri ve bölümler, birimler, toast, SSE. TEK yerleşim otoritesi.
- packages/shared/abi/deployment.json (kontrat adresi, ağ, pazarlar) — alt bilgideki kontrat bağlantısı ve gezgin adresleri buradan.
- packages/shared/ (README, src/api.ts, types.ts, price.ts, events.ts, mocks/) — veri sözleşmesi; YALNIZ OKU, değiştirme. Tipleri ve formatlayıcıları (formatKwh, priceAt, formatTl, API_ROUTES) doğrudan kullan.
- decisions/S-12, S-13 — e-posta+şifre giriş (JWT), kayıtta emanetli cüzdan, herkes kaydolur.
- design/DESIGN.md + design/mockups/ (ortak/gunes-payi.css, bilesenler.html, sayfalar/*.html) — görünüm otoritesi. Mockup'ları birebir taşı: aynı sınıflar/belirteçler, aynı his. design/assets/ SVG'leri ve design/mockups/sayfalar/sahne/hero-binalar.png'yi apps/web/public/ altına kopyala (kaynağı değiştirme).
- orchestration/integration/GPZ4.md — hakem ZAYIF notları; Next.js'te düzelt: 401'de alan bazlı ipucu verme (genel banner "E-posta ya da şifre hatalı"); kayıt başarı adımları bitmeden "Hesabıma git" pasif; boş banner yer tutmasın; tablo başlığı kırpılmasın.

Teknik kararlar (P-01 Karar 3 / S-12 madde 11):
- Next.js App Router + TypeScript, npm. Tailwind ZORUNLU DEĞİL: GPZ2'nin gunes-payi.css'ini ve sayfalar.css'i global CSS olarak taşı (app/globals.css ya da styles/), bileşenleri React'e çevir. Ek UI kütüphanesi yok. Grafikler elle SVG (mockup'taki gibi).
- packages/shared'i workspace bağımlılığı yerine göreli import/tsconfig path ile kullan (`@gunes-payi/shared` alias'ı → ../../packages/shared/src; next.config'te transpilePackages ya da experimental externalDir gerekiyorsa ekle). JSON mock'ları import et.
- Veri katmanı (apps/web/lib/api.ts): `NEXT_PUBLIC_API_URL` boşsa mock modu (packages/shared/mocks'tan, P-03 eşlemesi ve mocks/README.md'deki uç→dosya eşlemesi), doluysa gerçek backend (fetch, JWT Authorization: Bearer, hata `{error:{code,message}}` → Türkçe mesaj). Sayfalar farkı bilmez. Oturum: JWT localStorage'da (demo); `useSession` benzeri küçük hook. SSE: gerçek modda fetch stream (`/events`, Last-Event-ID), mock modunda events.sample.json'dan zamanlayıcıyla oynat.
- Mock modunda header'da ya da giriş sayfasında yalnız mock modunda görünen küçük "örnek hesap" menüsü (Ayşe/Mehmet/Elif/Can) ZORUNLU (P-03; Hesabım'ın 4 durumunu göstermek için); gerçek modda gizli. Aşama 1'de session katmanına bu seçimi koy.
- packages/shared'de eksik görürsen değiştirme; raporda listele (yönetici tünelden Durmuş'a yazar).
- apps/web/.env.example (NEXT_PUBLIC_API_URL=) — gerçek .env commit edilmez.
- apps/web/README.md: ne olduğu, çalıştırma, kontrol komutu (`npm run build` + `npm run lint` varsa + tip), port 4620, mock/gerçek mod. apps/README.md tablosuna satır ekle ("Henüz uygulama yok." satırını kaldır).

İKİ AŞAMA (önemli):
- AŞAMA 1 (~15 dk, öncelikli): iskelet — package.json, next.config, tsconfig (alias), app/layout.tsx (fontlar: Bricolage Grotesque + Inter, next/font/google, latin-ext), global CSS taşıması, ortak bileşenler (components/: Header [girişsiz/girişli: ad, kısa cüzdan adresi + kopyala, MON bakiyesi, Çıkış], Footer [testnet notu, kontrat adresi gezgin bağlantısı], Toast + işlem bildirimi (gönderildi → zincire yazıldı + Gezginde gör), Button, Card, Badge, Field/Input, StatCard/KPI, PriceChart (çizgi+alan SVG), BarChart, TxRow, EmptyState (maskotla), Skeleton, Tabs, Segment, Modal), lib/api.ts + lib/session.ts + lib/format.ts, public/ asset kopyaları, boş placeholder sayfa rotaları P-03'teki 10 adres için (her biri başlık + "hazırlanıyor"). `npm install` ve `npm run build` geçsin. Bunu TEK commit yap ("GPZ5 aşama 1: Next.js iskeleti, veri katmanı, ortak bileşenler"), sonra DUR ve yöneticiye rapor ver (SHA, bileşen listesi ve props özetleri, klasör yapısı). Yönetici bu commit'in üstünden GPZ6'yı (hesabım, panel, bağlantı, sertifika sayfaları) paralel başlatacak.
- AŞAMA 2 (yönetici "devam" dediğinde): landing (/), giriş (/giris), kayıt (/kayit), pazarlar (/pazarlar — arama mockup'ının dönüşmüş hâli: arama kutusu, tür filtresi, pazar kartları), pazar (/pazar/[id] — anlık fiyat, 24 s fiyat+arz grafiği, Hemen al kartı + onay modali, canlı işlem akışı, kullanıcı bu pazardaysa havuz payı/gelir). Proje sahibi kararı GPZ-Q16 (5 Aralık 2026, Zeynep): /pazarlar sayfası + "kullanıcının sahip olduğu her şeyi aratabilsin": header'da (girişliyken) genel arama kutusu ve /pazarlar'da 'Bende ara' sekmesi — kullanıcının panelleri, bağlantı noktaları, sertifikaları ve işlemleri (GET /users/:id verisinden istemci tarafında filtre) + pazarlar; sonuçlar türüne göre gruplu, her sonuç ilgili sayfaya gider (/panel/[id], /baglanti/[id], /sertifika/[no], işlem → gezgin). Girişsizken yalnız pazar araması. GPZ-Q15: pazar ve sertifika sayfaları herkese açık, 'Hemen al' girişe yönlendirir. Hibrit hero (raster binalar + SVG güneş + ışık topları, reduced-motion). Aşama 2'de app/hesabim, app/panel, app/baglanti, app/sertifika klasörlerine DOKUNMA (GPZ6'nın). Aşama 2 sırası (Durmuş/P-03 önceliği): Pazar, Kayıt/Giriş, Landing, Pazarlar.

İzinli yollar: apps/web/ (aşama 2'de yukarıdaki dört klasör hariç), apps/README.md (tablo satırı), orchestration/runs/GPZ5.md + runs/README.md indeks satırı, orchestration/testler/.
Yasak yollar: packages/, design/ (yalnız oku/kopyala), contracts/, apps/api, apps/mcp, scripts/, decisions/, plans/, PROJECT.md, STATUS.md, RULES.md, BACKLOG.md. node_modules ve .next commit edilmez (.gitignore'da).
Davranış sözleşmesi: Türkçe metin; birimler P-03'teki biçimde (kWh 2 ondalık, MON/kWh, ≈ ₺ temsili); her yazma işleminde toast + gezgin bağlantısı; hata mesajı backend'in Türkçe mesajı; erişilebilirlik (label, odak, 44 px, reduced-motion); 390 px'te yatay kaydırma yok.
Testler (blitz): `npm run build` (tip kontrolü dahil) test_kaydi.py ile lane ağacından: `python3 scripts/core/test_kaydi.py --amac "GPZ5 build geçiyor" -- npm --prefix apps/web run build`. Aşama 2 sonunda dev sunucusunda (4620) gerçek tarayıcıda sayfaları 1440 ve 390 px (iframe) aç, kendin bak; görüntüler /private/tmp/claude-501/s/167331107059/scratchpad/gpz5/ altına.
Kabul ölçütleri:
- Build geçer; mock modunda beş sayfa P-03'e göre çalışır; NEXT_PUBLIC_API_URL ile aynı sayfalar gerçek backend'e gider (kod yolu hazır).
- Görünüm mockup'larla tutarlı; GPZ4 ZAYIF notları düzeltilmiş.
İzleme: worker adı `gpz5-web`. Her aşama teslimde:
`python3 scripts/izleme/izleme.py calisan --worker gpz5-web --task GPZ5 --model "claude-sonnet-5-5" --effort high --step 3 --durum bekliyor --olay "aşama N teslim edildi"`.
Teslim: aşama başına tek commit + "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; rapor orchestration/runs/GPZ5.md ≤ 30 satır.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve yöneticiye bildir.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ5.md)
