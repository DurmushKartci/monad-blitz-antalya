<!-- roku-record type=run id=GPD9 -->
# GPD9 — MCP teslimi
Görev / lane / brief: GPD9 / lane-gpd9 / orchestration/briefs/GPD9.md.
İstenen: gpt-6.1-sol, medium; gerçek: Codex, kesin model/effort UNKNOWN (oturum aracı bildirmiyor).
Sonuç: BLOCKED — demo zamanlı geçmiş ve geleceğe dönük fiyat eğrisi API sözleşmesinde yok.
Değişiklik: apps/mcp/{index,client,tools}.ts; stdio, ayrı HTTP istemcisi, yedi Türkçe okuma aracı, env ile JWT, sır yansıtmayan hata çıktısı.
Kurulum: apps/mcp/README.md, .mcp.json ve apps/README.md; yazma aracı yok, port/DB açılmaz.
Geçen kayıtlar: 20261205-140934-4af3 (build + tüm araçlar + stdio), 20261205-140809-dc18 (gerçek 4102 pazar/saat).
İlk düşüşler korundu: 20261205-140749-0f24 (test tipi), 20261205-140809-e396 (örnek opaque kimlik); düzeltildi.
Ek geçenler: 20261205-140759-1e17, 20261205-140827-457d.
Eksik: son 24 demo saatinin extrema'sı ve bugünün en ucuz demo saati; araçlar null + açıklama verir, gerçek zamanı demo diye sunmaz.
Devam: yönetici backend/shared sahibinden demoTime/slot taşıyan geçmiş ve gelecek fiyat eğrisi sözleşmesi sağlamalı; lane bu dosyalara yazamaz.
Doğrulanmadı: gerçek özel hesap girişi, Claude Code/Desktop arayüzü, bağımsız RPC sertifika denetimi, RokuOS senkronu (bu worker doğrulamadı).
Temizlik: test HTTP/stdio süreçleri kapatıldı; mevcut backend başlatılmadı/durdurulmadı; push yapılmadı.
[Görev](../../tasks/GPD9.md) · [Kurulum ve sınırlar](../../apps/mcp/README.md)
