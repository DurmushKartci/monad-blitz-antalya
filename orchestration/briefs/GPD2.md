# Lane brief

Görev: GPD2 — Ekranlarla backend arasındaki veri sözleşmesini (TypeScript tipleri, API uç tanımları ve gerçekçi örnek JSON) `packages/shared` altında yazmak; Zeynep bu sözleşmeyle ekranları backend hazır olmadan kuracak.
İş türü / rol: yazılım / yazar (implementer).
Lane / Task / contributor / yönetici: lane-gpd2 / GPD2 (tasks/GPD2.md) / durmus / manager (Claude Opus 5.5) / plan P-02.
Workspace / branch: .worktrees/lane-gpd2 / lane/gpd2 (main).
Model / effort: models.json implementer (codex gpt-6.1-sol, medium).
Port / veritabanı: uygulanmaz.

Bağlam: Hackathon, blitz modu (RULES: uzun test yok). Otorite: plans/P-02-gunes-payi-urun-ve-sistem-tasarimi.html (bölümler "Veri modeli", "Zincir yapısı", "Veritabanı tabloları", "Arayüzler ve sözleşmeler", "Ekran taslakları") ve kararlar decisions/S-11, S-12, S-13. Özet: kullanıcılar e-posta+şifre ile kayıt olur (JWT), backend her kullanıcıya emanetli testnet cüzdanı açar; kullanıcı hem üretici hem tüketici olabilir; birden çok Panel ve Bağlantı noktası (ev/dükkân/tesis); her biri tek Pazar'a bağlı; Pazar türleri site/apartman/fabrika/osb; birim zincirde Wh, ekranda kWh; 15 dk dilim; fiyat = refPrice × (refSupply ÷ supply), floor..cap arası; satıcılar havuz payıyla gelir alır; satış kuralı (mode auto|manual, sellPercent, minPrice), alım kuralı (mode consumption|daily_target|off, maxPrice, dailyBudget, deposit); sertifika = yakılan Wh; ödeme MON (ekranda temsili TL). İçerik Türkçe; alan adları İngilizce camelCase.

Amaç / kapsam:
- `packages/shared/package.json` (ad `@gunes-payi/shared`, type module, bağımlılık yok, `exports` ile `./src/index.ts` ve `./mocks/*`), `tsconfig.json` (strict).
- `packages/shared/src/types.ts`: varlık tipleri (User, PublicUser, Market, MarketKind, Panel, SellRule, Connection, ConnectionKind, BuyRule, Reading, Trade, PoolSnapshot, PoolShare, Certificate, TxRef {hash, explorerUrl}), birim yardımcı tipleri (Wh sayı; MON değerleri string wei ve number gösterim alanı birlikte: `{ wei: string; mon: number }`).
- `packages/shared/src/api.ts`: her uç için istek ve cevap tipleri ve `API_ROUTES` sabiti: POST /auth/register, POST /auth/login, GET /me, GET /markets, GET /markets/:id, GET /markets/:id/price-history?range=24h, GET /users/:id (kendi hesabı: paneller, bağlantılar, pazar başına bakiye Wh, havuz payı ve çekilebilir gelir, kurallar, son işlemler), POST /panels, POST /connections, PUT /panels/:id/rule, PUT /connections/:id/rule, POST /buy (marketId, wh, maxUnitPrice), POST /sell (marketId, wh), POST /claim, POST /deposit, POST /withdraw, POST /retire, GET /certificates/:no, GET /events (SSE). Hata tipi `{ error: { code, message } }` (message Türkçe). Yazma uçlarının cevabı `{ tx: TxRef; ... }`.
- `packages/shared/src/events.ts`: SSE olay birliği (production, consumption, poolDeposit, priceChanged, trade, certificate, claim) ve alanları.
- `packages/shared/src/price.ts`: saf fonksiyon `priceAt(supplyWh, market)` ve `kwh(wh)`, `formatKwh`, `formatMon`, `formatTl(mon, rate)` — ekranın ve backend'in aynı formülü kullanması için; formül P-02 ile aynı.
- `packages/shared/src/index.ts`: hepsini dışa verir.
- `packages/shared/mocks/*.json`: her GET ucu için gerçekçi Türkçe örnek veri: iki pazar ("Güneşli Konut Sitesi" site, "Antalya OSB" osb), dört kullanıcı (Ayşe: yalnız üretici 2 panel; Mehmet: yalnız tüketici; Elif: hem üretici hem tüketici; Can: iki pazarda bağlantı noktası), son 24 saat fiyat noktaları (sabah pahalı, öğlen ucuz, akşam pahalı; 15 dk aralıklı ~96 nokta, bir betikle üretilebilir), işlemler, sertifika, birkaç SSE olayı örneği (`events.sample.json`). Adresler ve hash'ler açıkça örnek (0x000…, 0xabc… biçiminde, gerçek görünmesin diye `"_ornek": true` alanı kök nesnede). explorerUrl biçimi `https://testnet.monadvision.com/tx/<hash>`.
- `packages/shared/README.md`: kısa Türkçe: ne var, Zeynep ekranlarda nasıl kullanır (tipleri import, mock JSON ile çalışma, gerçek API gelince yalnız taban adres değişir), sözleşmeyi yalnız Durmuş'un değiştirdiği (RULES) ve değişikliğin tünelden duyurulduğu.
- `packages/README.md`: tek satırlık indeks.
Kapsam dışı: NestJS, veritabanı, kontrat, arayüz kodu, gerçek ağ çağrısı.

İzinli yollar: packages/shared/, packages/README.md (kayıt araçlarının yazdığı indeks satırları ve test kayıtları ayrıca izinlidir).
Yasak yollar: apps/, design/, contracts/, scripts/ (scripts/core araçlarını yalnız çalıştır), RULES.md, PROJECT.md, STATUS.md, BACKLOG.md, decisions/, plans/, tasks/.
Davranış sözleşmesi: tipler mock JSON'larla uyumlu olmalı; priceAt floor/cap sınırına uyar, supply 0'da cap döner.
Testler (blitz, kısa): `packages/shared/test/price.test.mjs` yerine Node yerleşik test koşucusu yoksa basit bir doğrulama betiği: `node --experimental-strip-types packages/shared/test/check.ts` ya da TypeScript yoksa `npx -y tsc` kullanmadan saf JS ile priceAt sınırlarını ve mock JSON'ların parse edildiğini doğrulayan `packages/shared/test/check.mjs`. Komut: `python3 scripts/core/test_kaydi.py --amac "Veri sözleşmesi: fiyat formülü ve örnek JSON geçerli" -- node packages/shared/test/check.mjs`. Uzun test yok; ağ yok; npm install gerekiyorsa yapma (bağımlılıksız kal).
Kabul ölçütleri:
- Tüm uçlar için tip ve en az bir mock JSON var; mock'lar check betiğinde parse ediliyor ve temel alanları doğrulanıyor.
- priceAt: supply=refSupply → refPrice; çok düşük arz → cap; çok yüksek arz → floor.
- README Zeynep'in 3 dakikada kullanmaya başlamasına yetiyor.

İzleme: worker adı `gpd2-sozlesme`. Teslimde: `python3 scripts/izleme/izleme.py calisan --worker gpd2-sozlesme --task GPD2 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: tek commit, mesaj "GPD2: veri sözleşmesi, tipler ve örnek JSON" + Co-Authored-By; rapor orchestration/runs/GPD2.md (≤ 20 satır). Push yapma.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve bildir. Başkalarının değişiklikleri korunur.
