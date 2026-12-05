<!-- roku-record type=run id=GPD1 -->
# GPD1 — Worker teslimi

Görev/lane: GPD1 / lane-gpd1; [brief](../briefs/GPD1.md).
Model: istenen gpt-6.1-sol / medium; çalışma zamanı kesin model kimliği UNKNOWN (oturum bunu bildirmiyor).
Sonuç: BLOCKED — ürün/test teslimi hazır; üst dizin indeks bağlantıları yönetici kapsamı bekliyor.
- `scripts/tunel/sunucu.py:17`: kilitli JSONL, Bearer yetki, uzun yoklama, TLS 1.2+, giriş sınırları ve HTTP hata sözleşmesi.
- `scripts/tunel/tunel.py:24`: geçici dizine yönlendirilebilir ayarlar, atomik 0600 yazım, yalnız seçili CA ve SAN doğrulaması.
- `scripts/tunel/tunel.py:118`: mesaj gelince çıkan dinleyici, süre sınırı ve ağ hatasında artan bekleme.
- `scripts/tunel/tunel.py:156`: başarılı Git push sonrası gerçek porcelain aralığıyla bildirim; başarısızsa Git kodu.
- `scripts/tunel/README.md:1`: iki makine kurulumu/günlük akış, TLS/systemd örneği ve sorun giderme (115 satır).
- `SYSTEMS.md:7`, `tests/tunel/README.md:1`: sistem envanteri ve sentetik test açıklaması.
Test: `python3 scripts/core/test_kaydi.py --amac "Tünel sunucusu ve istemcisi sözleşmeye uyuyor" -- python3 -m unittest discover -s tests/tunel -v`.
Son kayıt: `20261205-114016-1c94.json` — 11 geçti, 0 düştü, 0 atlandı.
İlk kayıt: `20261205-113934-e125.json` — 10 geçti, 1 düştü; CN geri dönüşü kapatıldı, test gevşetilmedi.
`python3 scripts/core/roku_project.py validate`: temiz; `git diff --check`: temiz.
Doğrulanmadı: gerçek iki makine/Claude arka plan uyanışı, roku-vds, canlı sertifika, systemd kurulumu; yayın/push yapılmadı.
Yöneticiye engel: `scripts/README.md` ve `tests/README.md` üst indekslerine yeni klasör bağlantıları eklenmeli; brief bu yolları yetkilendirmiyor.
RokuOS ilerleme/senkronu worker tarafından yazılmadı; protokole göre yöneticinin sorumluluğu.

[İlgili görev](../../tasks/GPD1.md) · [Testler](../../tests/tunel/README.md)
## Düzeltme turu
- P1 `scripts/tunel/sunucu.py:91`: TLS el sıkışması işleyicide, 10 sn sınırla; başarısız bağlantı sessiz kapanır. `tests/tunel/test_tunel.py:220`: boş TCP açıkken sağlık <3 sn.
- P2 `scripts/tunel/tunel.py:164`: başarısız push stderr'i URL kimlik bilgileri ve belirteç maskelenerek gösterilir; bildirim gönderilmez. P3 `scripts/tunel/sunucu.py:24`: yarım JSONL kuyruğu uyarıyla temizlenir, sonraki yazım/yeniden açılış korunur.
- Kayıt `20261205-114533-04c8.json`: 14 geçti, 0 düştü, 0 atlandı (11.46 sn); istenen düzeltme test komutu çalıştırıldı. `validate` ve `git diff --check` temiz; canlı/iki makine doğrulanmadı, push yok; önceki indeks engeli yöneticiye ait.
