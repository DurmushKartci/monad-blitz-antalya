# Lane brief — GPD6 düzeltme turu (rebase sonrası)

Görev: GPD6 — main'e GPD5 (demo saati) girdikten sonra web tip denetiminin düzelmesi.
Rol: yazar. Model: codex gpt-6.1-sol, medium. Workspace: .worktrees/lane-gpd6 (lane/gpd6, main üzerine alındı; son commit fbc53a5).
Sorun: `npm --prefix apps/web run typecheck` düşüyor: packages/shared ApiContract'ta `clock` (GPD5) var ama API_ROUTES'ta yok → apps/web/lib/api.ts:33,34,134,151 hataları.
Yapılacak: (1) packages/shared/src/api.ts: API_ROUTES'a `clock: { method: 'GET', path: '/clock' }` ekle (yalnız ekleme; ApiContract ile API_ROUTES anahtarları birebir olsun; varsa admin uçlarını web'e açma). (2) apps/web/lib/api.ts tiplerini ApiContract/API_ROUTES ile uyumlu, sağlam hâle getir (anahtar kümesi farkında derleme hatası vermeyen genel tip). (3) apps/web/lib/events.ts: yeni SSE türleri `tick` ve `demoStopped` yok sayılmadan tiplenir; exhaustive switch varsa ekle. (4) Web'de demo saati: lib'de `getClock()` ve `tick` olayından saat/öngörülen fiyat okuyan küçük bir yardımcı (sayfa görünümüne dokunmadan; kullanıma hazır).
İzinli yollar: packages/shared/src/api.ts, packages/shared/src/events.ts (yalnız tip uyumu), apps/web/lib/, apps/web/tests/, test kayıtları.
Test: `npm --prefix apps/web run typecheck` ve `npm --prefix apps/web run build` geçer; `node packages/shared/test/check.mjs` geçer; `python3 scripts/core/test_kaydi.py --amac "GPD6 düzeltme: web typecheck/build" -- npm --prefix apps/web run typecheck`. Sunucu başlatırsan kapat.
Teslim: tek commit "GPD6: GPD5 sonrası tip uyumu ve demo saati yardımcısı" + Co-Authored-By; orchestration/runs/GPD6.md'ye 3 satırlık düzeltme notu. Push yapma. Süre hedefi 10 dk.
İzleme: worker `gpd6-web-api`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd6-web-api --task GPD6 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "düzeltme teslim edildi"`.
