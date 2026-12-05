<!-- roku-record type=brief id=GPD13 -->
# Lane brief

Görev: GPD13 — GitHub'daki kök README.md'yi, jürinin ve ziyaretçinin Güneş Payı'nı 1 dakikada anlayacağı görsel bir proje sayfasına dönüştürmek; Zeynep'in tasarım diliyle.
Rol: içerik yazarı (content-writer işi; Markdown + GitHub'ın izin verdiği HTML). Model: codex gpt-6.1-sol, medium. Workspace: .worktrees/lane-gpd13 (lane/gpd13, main'den).
İzinli yollar: README.md, docs/readme/ (README'nin kullandığı görseller: Zeynep'in design/assets SVG'lerinin kopyaları ya da README için yeni SVG banner; Claude tarzı elle yazılmış SVG serbest), test kayıtları. Yasak: diğer her şey. Proje beyni bağlantıları (Proje haritası) README'nin en altında küçük bir bölüm olarak korunur — silinmez.
Kaynaklar (oku): PROJECT.md (ürün paragrafı), plans/P-02 (ürün ve sistem tasarımı), decisions S-04, S-07, S-12, S-13, S-16, S-18, S-20, S-21, design/DESIGN.md (renkler, tipografi, ton — README'de renkleri SVG banner ve rozetlerde kullan), design/assets/logo ve maskot SVG'leri, packages/shared/abi/deployment.json (kontrat adresi, demo pazarları 3 ve 5), apps/api/README.md, apps/web/README.md, apps/mcp/README.md, deploy/ (varsa), contracts/README.md.
GitHub README kısıtları: CSS ve betik çalışmaz; `<div align="center">`, `<img>`, `<picture>`, `<table>`, `<details>`, Mermaid kod blokları (GitHub çizer), rozetler (shields.io statik URL) kullanılabilir. SVG görseller göreli yolla (docs/readme/…) gösterilir; SVG içinde dış font yükleme yok (sistem fontu ya da yol).
İçerik (Türkçe, kısa ve vurucu; uydurma metrik yok):
1. Üst bant: logo + maskot (SVG banner, tasarım paletinde), tek cümle söz ("Ortak çatının güneşi, herkesin payı" ya da DESIGN.md'deki slogan), rozetler: Monad Testnet, NestJS, Next.js, Solidity, MCP.
2. Sorun (3 madde) ve Çözüm (tek paragraf).
3. Nasıl çalışır: Mermaid akış diyagramı (Panel → Üretim → Havuz → Fiyat → Tüketim noktası → Otomatik alım → Sertifika) ve 5 adımlık açıklama.
4. Neden blockchain (S-04 testi: çıkarırsak ne olur) ve neden Monad (0,4 sn blok, düşük ücret, dilim başına kayıt; hibrit model: saniyelik akış zincir dışında, toplu kayıt zincirde — S-16, S-22'yi dürüstçe anlat).
5. Mimari: Mermaid bileşen diyagramı (Next.js SSR + SSE → NestJS onion modülleri → PostgreSQL; zincir: GunesPayi kontratı; MCP → Claude). Kısa modül listesi.
6. Zincirde: kontrat adresi ve MonadVision/Monadscan bağlantıları (doğrulanmış kaynak), demo pazarları.
7. Demo: canlı adres https://gunespayi.zeynepsalan.com.tr (yayında olacak), demo saati (1 sn = 15 dk), kayıtta otomatik panel ve 30 günlük simüle geçmiş (açıkça "simüle"), sunum modu.
8. Çalıştırma (yerel): kısa komutlar (contracts, api, web, mcp) — ayrıntı için alt README bağlantıları; deploy/ bağlantısı.
9. Sınırlar ve yol haritası (dürüst): düzenleme (fiziksel ticaret değil, pay ve sertifika muhasebesi), simüle sayaç, emanetli cüzdan (testnet), gelecek: imzalı akıllı sayaç, kendi cüzdanı, kooperatifler.
10. Ekip: Durmuş Kartcı (teknik), Zeynep Salan (tasarım) — GitHub kullanıcı adlarıyla (DurmushKartci, zeynepsalan); Monad Blitz Antalya, 5 Aralık 2026.
11. En altta küçük "Proje beyni" bölümü: mevcut Proje haritası bağlantıları (<details> içinde).
Kontrol: Markdown'da kırık göreli bağlantı yok (kısa betikle doğrula: README'deki göreli yolların hepsi var); Mermaid blokları sözdizimi olarak basit ve GitHub uyumlu. Komut: `python3 scripts/core/test_kaydi.py --amac "README bağlantıları geçerli" -- python3 <betik>` (betiği docs/readme/check_links.py olarak ekle).
Teslim: commit "GPD13: Güneş Payı proje sayfası (README)" + Co-Authored-By; rapor orchestration/runs/GPD13.md (≤ 8 satır). Push yok. Süre hedefi 20 dk.
İzleme: worker `gpd13-readme`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd13-readme --task GPD13 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`.
