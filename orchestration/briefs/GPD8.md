<!-- roku-record type=brief id=GPD8 -->
# Lane brief

Görev: <ID> — <tek cümle amaç>
İş türü / rol: <yazılım | arayüz | içerik | araştırma> / <yazar | arayüz yazarı | içerik yazarı | tasarımcı>. İşe uymayan alana "uygulanmaz" yaz.
Lane / ortak repo Task kodu ve UUID / contributor / yönetici / üst lane ve run: <...>; kişisel canlı UUID yazma.
Workspace / repo / branch / base SHA: <...>
Model / effort / raporun döneceği yönetici: <...>; gerçek model kanıtı run'da.
Ortak port / geçici test veritabanı / build kaynakları ve sorumlular: <...>; portlar panoya `kapi ekle` ile kayıtlı.

Bağlam: <neden; ilgili dosya:satır; önceki karar/inceleme bağlantısı; kaynaklar ve bağımlılıklar>
Amaç / kapsam / kapsam dışı: <...>
İzinli yollar: <dosya/klasör listesi> (kayıt araçlarının yazdığı indeks satırları ve test kayıtları ayrıca izinlidir)
Yasak yollar: <BACKLOG gibi kayıt dosyaları; diğer modüller>
Korunan alanlar: <kişinin günlük geliştirme ortamı; paylaşılan kapı ortamı; dokunma modülleri>
Davranış sözleşmesi: <girdi → çıktı; hata yolları; kenar durumlar>
Testler: <yazılacak testler>; komut: `python3 scripts/core/test_kaydi.py --amac "<neyi kanıtlıyor>" -- <tam komut>` (kayıt `orchestration/testler/` altında oluşur, teslim commit'ine eklenir); zayıflatma/skip/only, beklenti gevşetme, timeout/performans bütçesi yükseltme yasak.
Kabul ölçütleri:
- <ölçülebilir ölçüt>

İzleme: worker adı `<ad>`. Başlangıcın ve duruşun panoya kendiliğinden yazılır; yalnız teslimde adımını yaz:
`python3 scripts/izleme/izleme.py calisan --worker <ad> --task <kod> --model "<model>" --effort <effort> --step 3 --durum bekliyor --olay "teslim edildi"`.

Teslim: tek commit, mesaj "<...>" + Co-Authored-By; rapor ≤ N satır (dosya:satır, dar test sayıları, doğrulanmayanlar).
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır (push, reset, sır dosyaları, süreç listesi, alt agent). Not gelmediyse hook'lar yüklü değildir: çalışmaya başlamadan dur ve yöneticiye bildir. Başkalarının değişiklikleri korunur.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)

[İlgili görev](../../tasks/GPD8.md)
