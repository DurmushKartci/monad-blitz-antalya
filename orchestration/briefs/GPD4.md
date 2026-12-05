# Lane brief

Görev: GPD4 — Güneş Payı'nın NestJS backend'ini yazmak: kayıt/giriş, emanetli cüzdan, zincir istemcisi, indeksleyici, sayaç simülatörü, otomasyon, REST + SSE API (packages/shared sözleşmesine birebir), PostgreSQL + TypeORM.
İş türü / rol: yazılım / yazar (implementer).
Lane / Task / yönetici: lane-gpd4 / GPD4 / manager (Claude Opus 5.5) / plan P-02 (onaylı).
Workspace / branch: .worktrees/lane-gpd4 / lane/gpd4.
Model / effort: codex gpt-6.1-sol, high.
Port / DB: geliştirme API portu 4100 (panoda kayıtlı). Yerel PostgreSQL (localhost:5432, mevcut kullanıcı, şifresiz soket): geliştirme `gunes_payi_dev`, testler yalnız `gunes_payi_test`. Gerçek sunucu veritabanına dokunma.

Bağlam: Otorite plans/P-02-gunes-payi-urun-ve-sistem-tasarimi.html (Sistem tasarımı, Veritabanı tabloları, Arayüzler ve sözleşmeler, Çalışma zamanı), decisions/S-11 (NestJS, PostgreSQL, TypeORM), S-12, S-13 (kendi giriş sistemi, emanetli cüzdan). Veri sözleşmesi packages/shared (src/types.ts, src/api.ts, src/events.ts, src/price.ts, mocks/*.json) — API cevapları bu tiplerle ve mock'ların şekliyle birebir uyumlu olmalı; sözleşmede eksik görürsen değiştirme, raporda yaz. Kontrat paralel lane'de (GPD3) yazılıyor: ABI ve adres sonra `packages/shared/abi/GunesPayi.json` ve `deployment.json` olarak gelecek. Bu lane'de zincir katmanını GPD3 brief'indeki işlev ve olay adlarına göre yaz (orchestration/briefs/GPD3.md "Tasarım" bölümü — adlar sabit); ABI dosyası yoksa geçici olarak `apps/api/src/chain/abi.fallback.ts` içinde aynı imzalarla insan yazımı ABI kullan ve raporda belirt. Blitz modu: kısa testler. Repo herkese açık: anahtar commit edilmez.

Kapsam (apps/api/, NestJS 10+, TypeScript, npm):
- Config: `.env.example` (anahtarsız) — DATABASE_URL, JWT_SECRET, WALLET_ENC_KEY (32 bayt hex), RPC_URL, CHAIN_ID=10143, CONTRACT_ADDRESS, DEPLOY_BLOCK, FUNDER_PRIVATE_KEY, METER_PRIVATE_KEY, AUTOMATION_PRIVATE_KEY, GAS_TOPUP_MON=0.05, SLOT_SECONDS=10, DEMO_DAY_MINUTES=16, SIMULATOR_ENABLED, AUTOMATION_ENABLED, INDEXER_ENABLED, CORS_ORIGIN. `.env` gitignore.
- TypeORM (synchronize: true, hackathon) varlıkları P-02 tablolarına göre: users (password_hash bcrypt, wallet, encrypted_key), markets, panels, connections, readings, trades, pool_snapshots, certificates, indexer_state.
- Auth: POST /auth/register (email, password ≥ 8, name) → bcrypt, yeni viem hesabı, özel anahtar AES-256-GCM ile WALLET_ENC_KEY'le şifrelenip saklanır, funder'dan GAS_TOPUP_MON gönderilir (hata olursa kayıt yine tamamlanır, cevapta `gasTopup.status`), JWT döner; POST /auth/login; GET /me. Özel anahtar hiçbir cevapta, log'da yok.
- Yazma uçları (JWT): POST /panels, POST /connections, PUT /panels/:id/rule, PUT /connections/:id/rule, POST /buy, /sell, /claim, /deposit, /withdraw, /retire — backend kullanıcının çözülmüş anahtarıyla kontrata işlem gönderir, `{ tx: { hash, explorerUrl } }` döner; kontrat revert nedenini Türkçe `{error:{code,message}}` olarak döndür.
- Okuma uçları: GET /markets, /markets/:id, /markets/:id/price-history?range=24h, /users/:id (yalnız kendi), /certificates/:no; GET /events (SSE).
- Indexer: INDEXER_ENABLED ise saniyede bir yeni blokların loglarını okur (DEPLOY_BLOCK'tan başlar, indexer_state'te kaldığı yer), tabloları günceller, SSE'ye yayınlar. Monad RPC'de getLogs aralığı sınırlıysa parça parça oku.
- Simülatör: SIMULATOR_ENABLED ise her SLOT_SECONDS'ta bir "demo günü" ilerletir (DEMO_DAY_MINUTES dakikada 24 saat): her panel için güneş eğrisi (sin, 06–20 arası, kapasite × bulut gürültüsü) ile Wh, her bağlantı için tüketim profili (sabah/akşam tepe) ile Wh; METER anahtarıyla recordProduction / recordConsumption gönderir (slot = demo dilim no). Nonce yönetimi: tek göndericiden sıralı gönderim.
- Otomasyon: AUTOMATION_ENABLED ise her dilimde Shortfall olan ya da günlük hedefi eksik bağlantılar için kural uygunsa autoBuy (AUTOMATION anahtarı); kural dışı denemeyi kontrat reddeder — log'la ve geç.
- Tohum: `npm run seed` — dört demo kullanıcı (Ayşe yalnız üretici 2 panel; Mehmet yalnız tüketici; Elif ikisi; Can iki pazarda bağlantı noktası) kayıt akışıyla oluşturulur, panel/bağlantı ve kurallar kontrata yazılır, tüketicilere küçük deposit; şifreleri `.env`'den (SEED_PASSWORD) — repoya yazma. Pazarlar kontrattan (GPD3 deploy) okunur.
- `apps/api/README.md`: çalıştırma, ortam değişkenleri, uçlar; `apps/README.md` indeks satırı.
Kapsam dışı: arayüz, kontrat kodu, MCP, roku-vds'e yayın.

İzinli yollar: apps/api/, apps/README.md (kayıt araçlarının yazdığı indeks satırları ve test kayıtları ayrıca izinlidir).
Yasak yollar: contracts/, packages/ (yalnız oku), design/, apps/web, scripts/, RULES.md, PROJECT.md, STATUS.md, BACKLOG.md, decisions/, plans/, tasks/. `~/.config/gunes-payi/` dosyalarını okuma.
Testler (blitz, kısa, ağ yok): (1) şifreleme: anahtar şifrele/çöz, yanlış anahtarla çözülemez; (2) fiyat: packages/shared price ile aynı sonuç; (3) e2e: `gunes_payi_test` veritabanında register → login → GET /me (zincir çağrıları sahte servisle; gas topup başarısız olsa da kayıt tamamlanır), şifre/özel anahtar cevapta yok. Komut: `python3 scripts/core/test_kaydi.py --amac "Backend: auth, şifreleme, fiyat" -- npm --prefix apps/api test -- --runInBand` (Jest). npm install serbest.
Kabul ölçütleri: `npm --prefix apps/api run build` geçer; testler geçer; `npm --prefix apps/api run start:dev` 4100'de açılır ve INDEXER/SIMULATOR/AUTOMATION kapalıyken GET /markets veritabanından cevap verir; cevaplar packages/shared tipleriyle uyumlu; hiçbir anahtar commit'te yok.
İzleme: worker adı `gpd4-backend`. Teslimde: `python3 scripts/izleme/izleme.py calisan --worker gpd4-backend --task GPD4 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Teslim: commit'ler "GPD4: ..." + Co-Authored-By; rapor orchestration/runs/GPD4.md (≤ 30 satır). Push yapma.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır. Not gelmediyse dur ve bildir.
