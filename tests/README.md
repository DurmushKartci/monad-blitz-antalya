# Testler

Worker değişiklikte ilgili alt dizinin dar regresyonlarını, yönetici son adayda tam kapıyı çalıştırır. Test sayısını bu dosyada sabitleme; komut çıktısındaki sayı kanıttır.

```sh
python3 scripts/core/roku_project.py validate --rapor
python3 scripts/core/test_kaydi.py --amac "Proje araçlarının testleri geçiyor" -- python3 -m unittest discover -s tests
```

Yeni test klasörüne Python'un kendi modüllerinden birinin adını verme (`site`, `test`, `json`, `http`…): `unittest discover` onu içe aktaramaz. `validate` böyle bir klasörü hata olarak bildirir.

- [Core](core/README.md): kayıt üretimi. Init, contributor, görev ve koordinasyon regresyonları şablon deposunda koşar.
- [İzleme/graf](izleme/README.md): loopback HTTP ve Markdown ayrıştırma/sağlık sözleşmesi.
- Toplantı aracı: döküm, rapor, WhatsApp ayrıştırma ve görev açma; sahte dökümle.

Canlı MCP/provider çağrısı yapılmaz; geçici sentetik kök kullanılır, fixture `.worktrees` ve ortak dışlama kümesini kopyalamaz. Kaynak testi gerçek kullanıcı/üretim kabulü değildir. [Kalite kapıları](../orchestration/protocols/quality-gates.md) · [Proje](../README.md)
