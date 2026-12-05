# Araçlar

Yönetici ve worker görevin adımına göre aşağıdaki sistemi seçer. Python 3.11+ ve Git yeterlidir; bunlar MCP istemcisi değildir, canlı çağrı ve taze geri okumanın sahibi yetkili agenttır.

- [Core](core/README.md): görev/kayıt üretimi, validate, işin boyut ölçümü, test kaydı, hook, contributor ve skill kurulumu.
- [Koordinasyon](coordination/README.md): kapsam sahipliği ve eski çalışma ağaçlarının temizliği.
- [Asset hattı](assets/README.md): yönetici onaylı sınırlı görüntü çağrısı.
- Toplantı aracı: video, ses ve WhatsApp kaydından döküm, rapor iskeleti ve görevler.
- [Pano](izleme/README.md): canlı durum, sorular, planlar, ekip, testler, Git ağacı, proje beyni ve bağlantı grafiği.

Bunlar projeyi işleten araçlardır; ürün kodu [uygulamalar](../apps/README.md) altındadır. Projeye yeni bir araç eklenirse `scripts/<sistem>/` altına konur, testi `tests/<sistem>/` altına yazılır, buraya ve [sistem kaydına](../SYSTEMS.md) bağlanır ([ne nereye gider](../orchestration/protocols/filing.md)).

[Proje haritası](../README.md)
