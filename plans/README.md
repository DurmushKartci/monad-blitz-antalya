# Planlar

Büyük bir işe başlamadan önce yazılan planlar burada durur; her plan tek bir HTML dosyasıdır ve [panodaki](../scripts/izleme/README.md) Planlar sayfasında okunur. Ne zaman plan gerektiği, içinde neler bulunacağı ve onayın nasıl alınacağı [planlama protokolündedir](../orchestration/protocols/planning.md).

Yeni plan: `python3 scripts/izleme/izleme.py plan yeni --title "Plan başlığı" --kind software`. Araç dosyayı [şablondan](../templates/PLAN.html) açar, kodu (`P-01-…`) sırayla verir, satırını bu tablonun en üstüne ekler ve panodaki adresini yazar. Durum plan dosyasının içindedir: `python3 scripts/izleme/izleme.py plan durum <kod> <durum>`.

| Plan | Başlık | Tür | Tarih |
|---|---|---|---|
| [P-03-gunes-payi-arayuz-ekran-sablonu](P-03-gunes-payi-arayuz-ekran-sablonu.html) | Güneş Payı — arayüz ekran şablonu | general | 2026-12-05 |
| [P-02-gunes-payi-urun-ve-sistem-tasarimi](P-02-gunes-payi-urun-ve-sistem-tasarimi.html) | Güneş Payı — ürün ve sistem tasarımı | software | 2026-12-05 |
| [P-01-gunes-payi-hackathon-plani](P-01-gunes-payi-hackathon-plani.html) | Güneş Payı — hackathon planı | software | 2026-12-05 |


[Proje haritası](../README.md)
