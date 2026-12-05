# Test kayıtları

Projede çalıştırılan her testin kaydı burada durur: amacı, komutu, sonucu, sayıları, süresi, kimin ve hangi kod üzerinde çalıştırdığı. Kayıtlar panonun **Testler** sayfasında kendiliğinden görünür; kimse ayrıca rapor yazmaz.

Kayıt elle yazılmaz. Test şu komutla çalıştırılır ve kayıt kendiliğinden oluşur:

```sh
python3 scripts/core/test_kaydi.py --amac "Bu testin neyi kanıtladığı" -- <test komutu>
```

Her koşu `<tarih>-<saat>-<kod>.json` adlı tek bir dosyadır; dosyalar elle düzenlenmez ve silinmez. Klasör büyüdüğünde yönetici ana kökte `python3 scripts/core/test_kaydi.py --temizle 30` çalıştırır: 30 günden eski kayıtlar silinir, her komutun en son kaydı kalır; silme ayrı bir yönetim commit'idir. Worker kayıtlarını teslim commit'ine ekler; bu klasör her lane'in izinli yoludur. Biçim ve kurallar [kalite kapılarındadır](../protocols/quality-gates.md#test-kayıtları).

[Orkestrasyon](../README.md) · [Ne nereye gider](../protocols/filing.md)
