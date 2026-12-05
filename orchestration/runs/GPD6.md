<!-- roku-record type=run id=GPD6 -->
# GPD6 — Web API bağlantısı
Görev / lane / brief: GPD6 · lane/gpd6 · orchestration/briefs/GPD6.md.
Model: istenen gpt-6.1-sol/high; çalışan Codex oturumunun model/effort kimliği araçta bildirilmedi (UNKNOWN).
Sonuç: READY_FOR_REVIEW; bağımsız yönetici kabulü beklenir.
`apps/web/lib/session.ts:27`: korumalı yönlendirme/next, JWT saklama, SSR/bellek, süre, /me doğrulama, çıkış.
`apps/web/lib/api.ts:133`: shared uçları, doğru {rule} gövdesi, 401 temizliği ve Türkçe hatalar; tx cevabı korunur.
`apps/web/lib/events.ts:41`: SSE parçalama, yeniden bağlanma, Last-Event-ID, iptal ve isteğe bağlı tick.
`apps/web/app/kayit/RegistrationRedirect.tsx:8`: gerçek kayıt başarısında /hesabim; mock görünümü korunur.
Rehber/.env.example ve tests/ eklendi; apps/api, packages, components değişmedi.
Gerçek test: orchestration/testler/20261205-134321-d50f.json (auth, /me, pazarlar, /markets/1, /users, SSE, Türkçe 401/409/yazma hatası).
İstemci/mock: 20261205-134224-a137.json / 20261205-134050-97dd.json; typecheck/build: 20261205-134154-78fd.json / 20261205-134233-ab8d.json.
İlk /users isteklerinde 500 görüldü, son koşuda geçti; kök neden doğrulanmadı. Backend indeksleyici uyarıları sürdü.
Yazma gerçek backend'de önce gaz/zincir hatası, sonra SPEND_LIMIT verdi; bunlar Türkçe iletildi, limit değiştirilmedi.
Zincirde başarılı yazma, canlı üretim olayı/tick ve tarayıcı/görsel katman doğrulanmadı (fonlama/simülatör kapalı, ayrı tasarım incelemesi).
Başlatılan backend PTY kapatıldı; Next sunucusu açılmadı. lsof -t kontrollerinde 4101 ve 4621 boş.
Sır dosyaları okunmadı/değişmedi; canlı RokuOS yazımı worker protokolü gereği yöneticiye ait; push yapılmadı.
[Görev](../../tasks/GPD6.md) · [Brief](../briefs/GPD6.md)

Düzeltme: /clock rotası, opsiyonel sözleşmeye dayanıklı istemci tipleri, getClock/readDemoTick ve tipli tick/demoStopped iletimi eklendi; görünüm değişmedi.
Kanıt: web typecheck 20261205-134630-4b18, build 20261205-134638-2afa ve istemci 20261205-134700-b1ed geçti; sunucu başlatılmadı.
BLOCKED: shared check 20261205-134637-c66d "Uç doğrulaması eksik: clock"; packages/shared/test/check.mjs ve clock fixture güncellemesi izinli kapsam dışında, yöneticiye aktarılmalı.
