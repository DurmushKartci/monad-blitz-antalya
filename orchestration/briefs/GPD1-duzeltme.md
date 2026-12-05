# Lane brief — düzeltme turu

Görev: GPD1 — İncelemedeki P1 ve P2 bulgularını düzeltmek.
İş türü / rol: yazılım / yazar (implementer). Model: codex gpt-6.1-sol, medium.
Workspace / branch: .worktrees/lane-gpd1 / lane/gpd1 (son commit 2d6a4b5). Ana brief: orchestration/briefs/GPD1.md (izinli ve yasak yollar aynı).

Düzeltilecekler:
1. P1 — scripts/tunel/sunucu.py:77: TLS el sıkışması kabul döngüsünde zaman sınırsız yapılıyor; tek boş TCP bağlantısı bütün sunucuyu kilitliyor. `wrap_socket(..., server_side=True, do_handshake_on_connect=False)` kullan; el sıkışmasını işleyicinin `setup` aşamasında, sokete `settimeout` (ör. 10 sn) verdikten sonra yap; işleyici sınıfına `timeout` tanımla ki boşta bekleyen bağlantılar düşsün. Hata durumunda bağlantıyı sessizce kapat. Test ekle: TLS sunucusuna boş bir TCP bağlantısı açıkken `/v1/saglik` 3 saniye içinde cevap verir (testte işleyici zaman aşımı kısa ayarlanabilir).
2. P2 — scripts/tunel/tunel.py:161-165: `git push` başarısız olduğunda git'in stderr'ini kullanıcıya göster (URL içindeki kullanıcı:parola@ kısmını maskeleyerek). Başarılı push'ta da git çıktısının özeti görünebilir.
3. P3 (kolaysa): sunucu açılışında JSONL'in yarım kalan son satırını atlayıp uyarı yaz; çökme yerine devam et.

Testler: `python3 scripts/core/test_kaydi.py --amac "Tünel boş bağlantıda kilitlenmiyor ve push hatası görünür" -- python3 -m unittest discover -s tests/tunel -v`. Blitz modu: kısa testler; mevcut testleri zayıflatma.
Teslim: tek commit, mesaj "GPD1: TLS el sıkışması zaman sınırı, push hata çıktısı" + Co-Authored-By; orchestration/runs/GPD1.md raporuna kısa düzeltme bölümü ekle. Push yapma.
İzleme: worker adı `gpd1-tunel`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd1-tunel --task GPD1 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "düzeltme teslim edildi"`.
