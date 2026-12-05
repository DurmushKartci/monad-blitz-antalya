<!-- roku-record type=integration id=GPZ6 -->
# GPZ6 — İnceleme ve kabul

Görev: GPZ6 · Durum: kabul edildi.
Bağımsız inceleyen / model / effort / oturum / karar: inceleyici-gpz6 (verifier) / claude-sonnet-5-5 / medium / ayrı salt okunur oturum / fa7284c MERGE-OK-KOŞULLU (P2 sayı ayrıştırma) → rebase + düzeltmeler (6769e79) sonrası MERGE-OK. Tasarım hakemi hakem-gpz6 (design-referee) / claude-sonnet-5-5 / high / Chrome headless 1440+390 / BOZUK: Yatır modali başlık/etiket görünmüyor; /kayit yer tutucu (lane GPZ5 aşama 1 üzerindeydi, rebase ile çözüldü). Düzeltme sonrası modal yöneticinin ekran görüntüsü kontrolüyle doğrulandı (scratchpad/gpz6/d2-yatir-1440.png).
İnceleme bulguları ve delta: P2 parseDecimal/toMon kapandı; BOZUK modal kapandı (modal kart dışına taşındı); ZAYIF grafik (96 dilimlik SlotChart), bütçe kartı kontrastı, PazarSec başlık tekrarı, sertifika boşluğu kapandı. Takip: ortak Modal portal kullanmalı; ortak bileşene taşınacaklar (PazarSec, SatisKurali, AlimKurali, ButceKarti, useAccount, useMarkets); global .mono adresleri büyük harfe çeviriyor; parseKwhToWh (lib/format.ts) sıkılaştırılmalı.
Worker SHA / test edilen SHA / birleşen SHA / ağaç eşitliği: fa7284c + e904848 + 6769e79 (main üzerine rebase) / 6769e79 / merge commit / eşit.
Kapı komutu / çıkış kodu / sonuç / başarısız kontroller: lane içinden test_kaydi.py --kapi · npm --prefix apps/web run build GEÇTİ (20261205-131032-e2b2) · araç testleri 45/45 GEÇTİ (20261205-131038-5bad).
Proje sahibinin kabul sözü / tarih / arşiv etiketi: Zeynep 5 Aralık 2026 "Landing page, dashboard, login/register ekranı vs vs aklına gelen diğer ekranlar"; GPZ-Q14 Başlat; P-03 (Durmuş, onaylı) · archive/gpz6-20261205.
Doğrulanmayan katmanlar / açık takipler: gerçek backend modu; bazı modallar (Elden sat, Gelirimi çek, Sertifika al) tarayıcıda tam gezilmedi; klavye/ekran okuyucu. Sözleşme eksikleri (MON bakiyesi, sertifika köken türü, panel başına seri) Durmuş'a.

[Entegrasyon protokolü](../protocols/integration.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPZ6.md)
