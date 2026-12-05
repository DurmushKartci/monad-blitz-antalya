<!-- roku-record type=brief id=GPD6 -->
# Lane brief

Görev: GPD6 — Zeynep'in Next.js uygulamasını (apps/web) gerçek NestJS backend'e bağlamak: API istemcisi, giriş/kayıt/oturum (JWT), korumalı sayfalar, SSE canlı akış, yazma uçları; gerçek backend'e karşı kısa testlerle doğrulamak. Sayfa tasarımlarına dokunmadan, veri katmanından.
Rol: yazar (implementer). Model: codex gpt-6.1-sol, high. Workspace: .worktrees/lane-gpd6 (lane/gpd6, main'den).
Karar: decisions/S-17-web-api-entegrasyonu-sirasi.md (bu lane süresince lib/ ve auth dosyaları bizde; Zeynep sayfa bileşenlerinde).
Portlar: web 4621 (`next dev -p 4621`), yerel backend 4101 (bu lane'in apps/api'si, `npm --prefix apps/api run start:dev`). Veritabanı `gunes_payi_gpd6` (yalnız bu lane). `apps/api/.env` ve `apps/web/.env.local` yönetici tarafından hazırlandı (Git dışında, 0600; okuma/yazdırma/değiştirme). Bu backend'de gaz kaynağı boş bir anahtardır ve GAS_TOPUP kapalıdır: kayıt tamamlanır, zincire para gitmez; yazma uçları (alım vb.) gaz yetersizliği hatası dönebilir — bu beklenen durumdur, arayüz Türkçe hatayı göstermeli. Simülatör ve otomasyon kapalı.
İzinli yollar: apps/web/lib/, apps/web/middleware.ts, apps/web/app/giris/, apps/web/app/kayit/ (yalnız form gönderimi ve yönlendirme mantığı; görsel düzen aynı kalır), apps/web/.env.example, apps/web/README.md, apps/web/package.json ve package-lock.json (gerekirse test bağımlılığı), apps/web/tests/, test kayıtları.
Yasak: apps/web/components/, diğer apps/web/app sayfa bileşenlerinin görünümü (veri çağrısı lib üzerinden zaten geliyorsa dokunma; gerekirse yalnız lib arayüzünü uyumlu tut), apps/api/ (yalnız çalıştır, değiştirme), packages/, contracts/, design/, scripts/, kayıt dosyaları.

Otorite: packages/shared (src/api.ts uçları ve tipleri, events.ts, price.ts), plans/P-03 (sayfa ve durum tablosu: hangi sayfa hangi ucu kullanır, herkese açık sayfalar: /, /pazarlar, /pazar/[id], /sertifika/[no], /giris, /kayit), S-13 (kendi giriş sistemi, JWT), apps/api/README.md (uçlar).

Yapılacaklar:
1. lib/api.ts: tek istemci. NEXT_PUBLIC_API_URL boşsa mevcut mock davranışı aynen kalır; doluysa gerçek uçlar (packages/shared API_ROUTES), `Authorization: Bearer <jwt>`, JSON hata gövdesi `{error:{code,message}}` → Türkçe mesajlı hata nesnesi; 401'de oturumu temizle ve /giris'e yönlendir (korumalı sayfalarda).
2. lib/session.ts: kayıt ve giriş (POST /auth/register, /auth/login), JWT ve kullanıcıyı sakla (localStorage + bellek; SSR'da güvenli), GET /me ile doğrula, çıkış. Mock modundaki "örnek hesap" menüsü yalnız mock modunda görünsün.
3. Korumalı sayfalar: /hesabim, /panel/*, /baglanti/* oturum ister; yoksa /giris?next=… (middleware ya da istemci koruması — hangisi uygunsa, kısa).
4. Giriş ve kayıt formları gerçek uçlara gönderir; başarıda /hesabim; hata mesajları Türkçe (409 kayıtlı e-posta, 401 hatalı şifre).
5. lib/events.ts: gerçek modda GET /events SSE'ye bağlan (kopunca yeniden bağlan), olayları mevcut aboneliklere dağıt; `tick` olayı (GPD5 ile gelecek; yoksa yok say) için tip uyumu.
6. Yazma işlemleri (panel/bağlantı ekleme, kural kaydetme, alım, satış, gelir çekme, bütçe, yakma) lib üzerinden gerçek uçlara; cevaptaki tx.explorerUrl mevcut Toast/TxRow bileşenlerine iletilir (bileşenler değişmez).
7. apps/web/README.md: gerçek backend'e bağlanma (NEXT_PUBLIC_API_URL), mock/gerçek mod, korumalı sayfalar.
Testler (blitz, kısa, gerçek backend'e karşı): yerel backend'i 4101'de başlat; bir Node betiği ya da Playwright yerine hafif bir test (apps/web/tests/integration.mjs veya vitest — bağımlılık eklemek serbest ama kısa tut): kayıt → giriş → /me → /markets → /markets/1 → /users/:id lib fonksiyonlarıyla; yanlış şifre 401 Türkçe mesaj; aynı e-posta 409. Ayrıca `npm --prefix apps/web run typecheck` ve `npm --prefix apps/web run build` geçmeli. Bir kez gerçek tarayıcı kontrolü gerekmez (tasarım hakemi ayrı). Komut: `python3 scripts/core/test_kaydi.py --amac "Web-backend bağlantısı: auth ve okuma uçları" -- node apps/web/tests/integration.mjs` (ya da seçtiğin test koşucusu).
ZORUNLU temizlik: başlattığın backend ve next süreçlerini teslimden önce kapat; `lsof -nP -iTCP:4101 -sTCP:LISTEN` ve 4621 boş olmalı; raporda yaz.
Kabul: mock modu bozulmadı; gerçek modda giriş/kayıt/oturum ve okuma uçları çalışıyor; yazma uçlarının hatası Türkçe gösteriliyor; typecheck ve build geçiyor; anahtar commit'te yok; süreç kalmadı.
Teslim: commit'ler "GPD6: ..." + Co-Authored-By; rapor orchestration/runs/GPD6.md (≤ 20 satır). Push yapma. Süre hedefi 35 dk.
İzleme: worker `gpd6-web-api`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd6-web-api --task GPD6 --model "gpt-6.1-sol" --effort high --step 3 --durum bekliyor --olay "teslim edildi"`.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md)
