<!-- roku-record type=integration id=GPD8 -->
# GPD8 — inceleme ve kabul

Görev: GPD8 · Yazar: Codex gpt-6.1-sol (high); SSR gereksinimi (S-20) için bir kez durdurulup WIP üzerinden yeniden başlatıldı · Yönetici: Claude Opus 5.5
Kapsam: SSR sayfaları (/hesabim ve alt sayfalar, /panel/[id], /baglanti/[id], /pazar/[id], /pazarlar, /sertifika/[no]), gp_session httpOnly çerez, route handler vekâleti (/api/oturum, /api/veri, /api/olaylar), SSE canlı veri, mock modu.
İnceleme: bağımsız Claude verifier (tek tur): P1 yok; belirteç tarayıcı JS'ine ve localStorage'a verilmiyor, components/ değişmemiş, sır yok; typecheck geçti. MERGE-OK
P2 (sonraki tura): apps/web/middleware.ts yok (route-guard hazır, devrede değil; koruma requireAccount ile sunucuda var). P2 (GPD11 birleşiminde): yayında /api yolu backend'e yönlenmemeli — Next'in /api/oturum, /api/veri, /api/olaylar uçlarıyla çakışır; backend dışarı açılmaz, web API_URL=http://api:4100. P3: API_URL mutlak olmalı; mock belirteci yalnız API_URL boşken; çerezlerin eşzamanlı okunması.
Karar: kabul, birleştir.
