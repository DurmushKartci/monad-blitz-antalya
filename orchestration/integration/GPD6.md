<!-- roku-record type=integration id=GPD6 -->
# GPD6 — inceleme ve kabul

Görev: GPD6 · Lane: lane-gpd6 · Yazar: Codex gpt-6.1-sol (high, düzeltmeler medium/low) · Yönetici: Claude Opus 5.5
Kapsam: apps/web gerçek backend bağlantısı: tek API istemcisi (mock/gerçek), JWT oturumu, korumalı sayfalar (/hesabim, /panel, /baglanti → /giris?next), Türkçe hatalar, SSE (tick, demoStopped tipli), yazma uçları; GPD5 sonrası tip uyumu; packages/shared API_ROUTES.clock + mocks/clock.json (yalnız ekleme).
İnceleme: bağımsız Claude verifier (claude-opus-5-5, tek tur): P1 yok; JWT yalnız localStorage/bellek, URL/log'da yok, şifre saklanmıyor, .env.local Git dışında, bileşenlere dokunulmamış; typecheck ve shared kontrolü geçti. MERGE-OK
P2 (sonraki arayüz bağlantısı işine): apps/web/lib/api.ts mockCall'da `clock` dalı yok → getClock mock modunda 400. P3: mock SSE oynatımında onTick/onDemoStopped çağrılmıyor; korumalı yönlendirme mock modunda da çalışıyor.
Karar: kabul, birleştir.
