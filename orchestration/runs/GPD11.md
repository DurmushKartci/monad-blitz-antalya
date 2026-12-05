<!-- roku-record type=run id=GPD11 -->
# GPD11 düzeltme raporu
Görev / lane / brief: GPD11 / lane-gpd11 / [brief](../briefs/GPD11.md).
Model: istenen codex gpt-6.1-sol low; gerçek model kimliği runtime tarafından bildirilmedi (UNKNOWN).
Sonuç: düzeltme incelemeye hazır; başlangıç HEAD 35821db (istekteki 3e63f0a bu ağaçta HEAD değildi).
Değişiklik: API host portu kaldırıldı; web API_URL=http://api:4100; NEXT_PUBLIC_API_URL build/runtime tanımı kaldırıldı.
Rehber: NPM yalnız web:4700, custom location yok, SSE buffering kapalı, Websockets ve SSL açık; admin komutları exec api içinde.
CORS: genel web origin'i korundu, tarayıcının backend'e doğrudan erişmediği örnekte açıklandı.
Test: `python3 scripts/core/test_kaydi.py --amac "Yayın dosyaları (düzeltme)" -- bash deploy/check.sh`; [kayıt](../testler/20261205-144119-0fc3.json) GEÇTİ.
Doğrulanmadı: imaj build/runtime, NPM/TLS ve gerçek tarayıcı/SSE; sunucuya bağlantı, deploy ve push yapılmadı.
Yönetici: önceki rapordaki kök README indeks bağlantısı kontrolü izin dışı olarak kendisinde kalır.
[İlgili görev](../../tasks/GPD11.md) · [Kalite kapıları](../protocols/quality-gates.md)
