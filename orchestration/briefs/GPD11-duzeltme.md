# GPD11 düzeltme turu
Workspace .worktrees/lane-gpd11 (son commit 3e63f0a). Model codex gpt-6.1-sol, low. İzinli yollar ana brief'le aynı.
Sorun (GPD8 incelemesi): web artık tarayıcıya backend'i hiç açmıyor; giriş, yazma ve SSE Next.js route handler'ları üzerinden (/api/oturum, /api/veri, /api/olaylar). NPM'de /api yolunu backend'e yönlendirmek bu uçlarla çakışır.
Düzelt: (1) compose'da api servisi host'a hiç port açmasın (yalnız iç ağ); web API_URL=http://api:4100 (mutlak), NEXT_PUBLIC_API_URL boş ya da kaldırılsın; (2) deploy/README.md NPM tarifi: yalnız gunespayi.zeynepsalan.com.tr → http://172.17.0.1:4700, custom location YOK; SSE için gelişmiş ayarda proxy_buffering off; Websockets desteği açık; SSL Let's Encrypt + Force SSL; (3) admin/sunum modu komutları backend'e sunucu içinden (docker compose exec api … ya da curl http://localhost içinden) gönderilsin; (4) CORS_ORIGIN örneğini güncelle.
Test: bash deploy/check.sh ile kapı kaydı: python3 scripts/core/test_kaydi.py --amac "Yayın dosyaları (düzeltme)" -- bash deploy/check.sh
Teslim: commit "GPD11: backend iç ağda, NPM yalnız web" + Co-Authored-By. Push yok. 8 dk. İzleme worker gpd11-yayin, teslimde calisan --step 3.
