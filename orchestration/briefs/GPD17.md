<!-- roku-record type=brief id=GPD17 -->
# Lane brief
Görev: GPD17 (acil, küçük) — Yayında kayıt 57 sn sürüyor: register use case'i gaz yüklemesi ve onboarding zincir işlemlerini (panel, tüketim noktası, kurallar, deposit) bitirmeden cevap vermiyor. Kullanıcı ekranda donuyor.
Model codex gpt-6.1-sol, medium. Workspace .worktrees/lane-gpd17. İzinli: apps/api, test kayıtları.
Yap: register kullanıcıyı + emanetli cüzdanı DB'ye yazıp hemen token dönsün (< 2 sn). Gaz yüklemesi + onboarding zincir işlemleri arka planda (await edilmeyen, hatası yakalanıp loglanan iş; aynı kullanıcı için tek seferlik). Simüle 30 gün geçmiş (DB, hızlı) cevaptan önce yazılsın ki hesap ilk açılışta dolu görünsün. Cevapta ve /users/:id'de `onboarding.status`: 'pending' | 'done' | 'failed' (packages/shared'a dokunma; yalnız API cevabına opsiyonel alan). Zincir işlemleri sırası ve harcama sınırları değişmez. S-14 katman kuralı.
Test (kısa): register'ın onboarding'i beklemediği birim testi (sahte zincir 5 sn gecikmeli → register < 1 sn döner, iş arka planda tamamlanır). API testlerini test_kaydi.py ile koş (amaç: "Kayıt onboarding'i beklemez"). Canlı zincir işlemi yok.
Teslim: commit "GPD17: kayıt onboarding'i arka plana" + Co-Authored-By. Push yok. 10 dk. İzleme worker gpd17-kayit.
