<!-- roku-record type=brief id=GPD15 -->
# Lane brief

Görev: GPD15 — GitHub README'sini jüri ve diğer katılımcılar için yeniden yazmak: README'yi okuyan biri projeyi 1 dakikada anlamalı ve 2 dakikada canlı denemeli. Durmuş'un sözü: "readme alanı jürilere ve diğer katılımcılara yönelik olmalı orayı okuyunca projeyi anlamaları lazım".
Rol: içerik yazarı. Model: codex gpt-6.1-sol, medium. Workspace: .worktrees/lane-gpd15 (lane/gpd15, main'den; mevcut README GPD13'ün hâli).
İzinli yollar: README.md, docs/readme/ (ekran görüntüleri buraya), test kayıtları. Yasak: diğer her şey.
Ekran görüntüleri (canlı siteden, 14:55): /private/tmp/claude-501/s/709928718628/scratchpad/ekran/anasayfa.jpg, pazar.jpg, pazarlar.jpg → `docs/readme/ekran-anasayfa.jpg`, `ekran-pazar.jpg`, `ekran-pazarlar.jpg` olarak kopyala (dosyaları değiştirme, yalnız kopyala).
Canlı site: https://gunespayi.zeynepsalan.com.tr (yayında). Kontrat: packages/shared/abi/deployment.json (adres, demo pazarları 3 ve 5); gezgin: https://testnet.monadvision.com/address/<adres>.

Yapı (Türkçe, sade, satış dili değil ama net; jargon yok; uydurma sayı yok):
1. Üst bant: mevcut banner.svg + tek cümle: "Güneş Payı: aynı çatıyı paylaşan komşuların güneş enerjisini adil ve hilesiz paylaştığı, Monad üzerinde çalışan topluluk enerji pazarı." Altında üç düğme benzeri bağlantı: **Canlı demoyu aç** · **Zincirde incele** · **2 dakikada dene** (aşağıdaki bölüme).
2. "60 saniyede Güneş Payı": 4 kısa madde — sorun (ortak çatı santralinde kim ne üretti/aldı belirsiz; yeşil enerji belgesi iki kez satılabiliyor), çözüm (her kWh zincirde birim, havuzda fiyat arz-talebe göre kendiliğinden, otomatik alım kuralı, tüketilen enerji yakılıp tek kullanımlık sertifika), neden blockchain (aynı birim iki yerde olamaz, sertifika bir kez yakılır, kuralı sunucu bile aşamaz), neden Monad (sık ve ucuz işlem gerekiyor: her panelin üretimi düzenli zincire yazılıyor; düşük ücret ve hızlı blok bunu mümkün kılıyor — sayı verme).
3. Ekran görüntüleri: 3 görsel bir tabloda ya da alt alta, kısa açıklamalarla (Ana sayfa, Pazarlar, Pazar: canlı fiyat ve arz).
4. "2 dakikada dene" (jüri için adım adım): 1) siteye gir, Kayıt ol (e-posta + şifre; testnet cüzdanın kendiliğinden açılır, gerçek para yok) 2) hesabına otomatik bir güneş paneli, bir tüketim noktası ve 30 günlük simüle geçmiş gelir 3) Pazar sayfasında canlı fiyatı ve arzı izle, "Hemen al" ile enerji al 4) işlemi "Gezginde gör" ile zincirde doğrula 5) Sertifikalar'da tüketilen enerjinin yeşil sertifikasını gör. Not: demo saati hızlıdır (1 sn = 15 dk).
5. Nasıl çalışır: mevcut Mermaid akış diyagramı (sade) + "Panel üretir ve satar; tüketim noktası kullanır ve alır" cümlesi.
6. Teknik özet (kısa, jüri teknik ise): Mimari Mermaid (mevcut), yığın tek satır (Solidity + Foundry, NestJS + PostgreSQL + TypeORM onion mimari, Next.js SSR + SSE, Claude MCP), kontrat adresi ve doğrulanmış kaynak bağlantısı. Ayrıntılar `<details>` içinde: modüller, yerel kurulum komutları, deploy/README bağlantısı, alt README bağlantıları.
7. Dürüst sınırlar (kısa): prototip testnet'te; sayaç ve 30 günlük geçmiş simüle; cüzdanlar emanetli (testnet); fiziksel elektrik ticareti değil, pay ve sertifika muhasebesi; saniyelik akış zincir dışında, zincire toplu kayıt birkaç dakikada bir (maliyet için).
8. Yol haritası: imzalı akıllı sayaç, kullanıcının kendi cüzdanı, enerji kooperatifleri ve OSB pilotu.
9. Ekip: Durmuş Kartcı (@DurmushKartci) — teknik; Zeynep Salan (@zeynepsalan) — tasarım. Monad Blitz Antalya, 5 Aralık 2026.
10. En altta `<details>` "Proje beyni" bağlantıları (mevcut, korunur).
Kaldır: iç çalışma dili (lane, GPD, S-xx karar numaraları, "doğrulanmadı" listeleri yerine 7. bölüm), "yayında olacak" gibi gelecek zaman (site yayında).
Kontrol: `python3 docs/readme/check_links.py` (yeni görselleri de kapsasın); `python3 scripts/core/test_kaydi.py --amac "README (jüri) bağlantıları geçerli" -- python3 docs/readme/check_links.py`.
Teslim: commit "GPD15: README jüri ve katılımcılar için" + Co-Authored-By; rapor orchestration/runs/GPD15.md (≤ 6 satır). Push yok. Süre hedefi 12 dk.
İzleme: worker `gpd15-readme`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd15-readme --task GPD15 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`.
