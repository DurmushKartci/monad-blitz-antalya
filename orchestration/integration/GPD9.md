<!-- roku-record type=integration id=GPD9 -->
# GPD9 — inceleme ve kabul

Görev: GPD9 · Yazar: Codex gpt-6.1-sol (medium) · Yönetici: Claude Opus 5.5
Kapsam: apps/mcp stdio MCP sunucusu, yedi Türkçe salt okunur araç (pazarlari_listele, pazar_ozeti, demo_saati, hesabim, sertifika_dogrula, kurallari_acikla, ne_zaman_alayim), JWT girişi env ile, .mcp.json (gizli değer yok).
İnceleme: bağımsız Claude verifier (tek tur): P1 yok; yazma aracı yok, sır sızıntısı yok, sözleşmeyle uyumlu, uydurma veri yok; 11/11 test. MERGE-OK
P2 (ayrı backend işi): fiyat geçmişi demo saati değil gerçek zaman tutuyor ve ileriye öngörü eğrisi yok → pazar_ozeti son24DemoSaat ve ne_zaman_alayim önerisi null. P3: chainPrice yoksa yedek fiyat 'zincir fiyatı' diye etiketleniyor; canlı testler test:live'da.
Karar: kabul, birleştir.
