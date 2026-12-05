<!-- roku-record type=integration id=GPD7 -->
# GPD7 — inceleme ve kabul

Görev: GPD7 · Yazar: Codex gpt-6.1-sol (high) · Yönetici: Claude Opus 5.5
Kapsam: zincir kurallarından autoBuy miktarı (shortfall/hedef, havuz, bütçe/deposit), demo pazarları 3 (site) ve 5 (osb), DEMO_MARKET_IDS filtresi (liste, simülatör, otomasyon), dengeli tüketim (%120), tohum taşıma. Pazar 4 yanlış enumla açıldı, filtre dışı.
İnceleme: bağımsız Claude verifier (tek tur): P1/P2 yok; 34/34 test, mimari testi. MERGE-OK
P3: deployment.json her çağrıda okunuyor; DEMO_MARKET_IDS açılışta doğrulanmıyor; simülatörde karesel toplama; mod sabitleri.
Canlı: iki başarılı autoBuy (0x2293…cf16, 0x41e1…3e54); 0,77 MON. Fiyatın iki yönlü hareketi ve sertifika harcama sınırı nedeniyle doğrulanmadı — demo backend'inde yapılacak.
Karar: kabul, birleştir.
