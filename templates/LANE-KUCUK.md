# Kısa brief — küçük iş

Görev: {{TASK}} — <tek cümle amaç>
Rol / model / effort: <yazar | arayüz yazarı | içerik yazarı> / <model> / <effort>
İzinli yollar (en çok 5 dosya): <dosya listesi>
Ne değişecek: <girdi → çıktı; bugünkü davranış → istenen davranış>
Test: `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- <komut>`; yalnız belge değişiyorsa "uygulanmaz".
Kabul ölçütü: <gözlenebilir tek ölçüt>

Teslim: tek commit, mesaj "<...>" + Co-Authored-By; test kaydı aynı commit'te. Ayrı rapor yazılmaz.
İş büyürse (altıncı dosya, 150 satırın üstü, hassas alan, yeni bağımlılık) dur ve `BLOCKED` bildir; iş normal yola alınır.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır; not gelmediyse dur ve yöneticiye bildir.

[Worker](../orchestration/roles/worker.md) · [Üç yol](../orchestration/protocols/workflow.md#iş-boyutu-üç-yol) · [Şablonlar](README.md)
