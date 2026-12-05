# GPD13 düzeltme turu
Workspace .worktrees/lane-gpd13 (main'in üzerine alındı; artık deploy/ var). Model codex gpt-6.1-sol, low. İzinli yollar aynı (README.md, docs/readme).
Düzelt: (1) 'Bu çalışma ağacında…' diye başlayan iç çalışma notlarını kaldır; README ziyaretçiye yazılır. Doğrulanmamış şeyleri tek bir kısa 'Sınırlar' bölümünde dürüstçe yaz (simüle sayaç, emanetli testnet cüzdanı, simüle geçmiş, fiziksel ticaret değil). (2) Yayın bölümü: deploy/README.md bağlantısı (Docker Compose, NPM arkasında gunespayi.zeynepsalan.com.tr). (3) Blok süresi: kaynak gösterilemiyorsa sayı verme; 'saniyenin altında blok süresi ve düşük işlem ücreti' de. (4) Demo: demo saati 1 sn = 15 dk; zincire toplu kayıt birkaç dakikada bir (S-22), sunum modunda dakikada bir.
Kontrol: python3 scripts/core/test_kaydi.py --amac "README bağlantıları (düzeltme)" -- python3 docs/readme/check_links.py
Teslim: commit "GPD13: README düzeltmeleri" + Co-Authored-By. Push yok. 6 dk. İzleme worker gpd13-readme.
