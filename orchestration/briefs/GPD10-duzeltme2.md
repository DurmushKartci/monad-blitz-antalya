# GPD10 düzeltme 2 (kısa, canlı test yok)
Workspace .worktrees/lane-gpd10 (son commit 4c03c5b). Model codex gpt-6.1-sol, medium. İzinli yollar aynı (apps/api).
1) Birikim riski (inceleme): demo kapalıyken ya da mutabakat gecikince biriken bekleyen okumalar demo açılınca topluca havuza yazılıp arzı şişiriyor. Düzelt: mutabakatta yalnız son N pencerenin (env PENDING_MAX_WINDOWS, varsayılan 2) bekleyen okumaları gönderilsin; daha eski bekleyenler 'expired' işaretlenip zincire gönderilmesin (silme yok, işaret). Demo başlarken (StartDemo) eski bekleyenler expired olsun. Birim testi: eski pencere gönderilmez; demo başlangıcında temizlenir.
2) Kanıt: apps/api/evidence/gpd10-revision.json fiyat girdilerine marketId ekle (mevcut receipt/log verisinden; uydurma yok; bilinmiyorsa null).
Test: python3 scripts/core/test_kaydi.py --amac "GPD10 birikim sınırı" -- npm --prefix apps/api test -- --runInBand ; build. Canlı zincir işlemi YAPMA.
Teslim: commit "GPD10: bekleyen okuma birikimi sınırı" + Co-Authored-By. Push yok. 10 dk. İzleme worker gpd10-demo.
