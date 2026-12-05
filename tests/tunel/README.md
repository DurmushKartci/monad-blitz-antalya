# Tünel testleri

Sentetik belirteç, geçici ayar/JSONL/Git dizinleri ve rastgele loopback portları kullanır.
TLS testi `openssl` gerektirir; araç yoksa test başarısız olur, atlanmaz.
Gerçek kullanıcı ayarları ve roku-vds kullanılmaz.

```sh
python3 scripts/core/test_kaydi.py --amac "Tünel sunucusu ve istemcisi sözleşmeye uyuyor" -- python3 -m unittest discover -s tests/tunel -v
```

[İstemci ve sunucu](../../scripts/tunel/README.md) · [Testler](../README.md)
