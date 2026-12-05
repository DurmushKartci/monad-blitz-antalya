<!-- roku-record type=integration id=GPD20 -->
# GPD20 — inceleme ve kabul

Görev: GPD20 · Yazar: Codex gpt-6.1-sol (medium) · Yönetici: Claude Opus 5.5
Kök sebep: giriş başarısında yalnız router.push, busy yalnız catch'te kapanıyordu; auth isteğinde zaman aşımı yoktu.
Düzeltme: giriş ve kayıt sonrası location.assign (güvenli next, yoksa /hesabim), auth isteklerinde 30 sn zaman aşımı.
İnceleme: bağımsız Claude verifier: açık yönlendirme yok, görünüm aynı, typecheck ve test:client geçti. MERGE-OK
Karar: kabul, birleştir.
