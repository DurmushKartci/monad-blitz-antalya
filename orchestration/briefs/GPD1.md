# Lane brief

Görev: GPD1 — İki makinedeki Claude oturumlarının roku-vds üzerinden mesajlaştığı tüneli ve push bildirimini yazmak; kullanımını iki makinelik ortak çalışma rehberiyle birlikte belgelemek.
İş türü / rol: yazılım / yazar (implementer).
Lane / ortak repo Task kodu ve UUID / contributor / yönetici / üst lane ve run: lane-gpd1 / GPD1 (tasks/GPD1.md) / durmus / manager (Claude Opus 5.5) / plan P-01, lane L0.
Workspace / repo / branch / base SHA: .worktrees/lane-gpd1 / DurmushKartci/monad-blitz-antalya / lane/gpd1 / 9e49e2d (main).
Model / effort / raporun döneceği yönetici: models.json `implementer` (codex gpt-6.1-sol, medium) / manager.
Ortak port / geçici test veritabanı / build kaynakları ve sorumlular: testlerde rastgele boş port (0) kullanılır; sabit port yok. Sunucu roku-vds'te 0.0.0.0:4790 üzerinde TLS ile dinleyecek (yayını yönetici yapar, sen yapmazsın). Karar: decisions/S-10-tunel-adresi.md.

Bağlam: Hackathon (Monad Blitz Antalya, teslim 16:30). Durmuş ve Zeynep iki ayrı makinede, her biri kendi Claude oturumuyla çalışıyor; ortak repo GitHub `main`. Kurallar: RULES.md (iki makine düzeni, dosya sahipliği, push öncesi `git pull --rebase`, push sonrası tünelden bildirim, anahtarlar repo dışında `~/.config/gunes-payi/`). Plan: plans/P-01-gunes-payi-hackathon-plani.html (L0). Repo herkese açık: hiçbir belirteç, IP dışında sır veya kişisel veri commit edilmez. Şablonun izleme aracı `python3 scripts/izleme/izleme.py dinle` örüntüsü örnektir: komut bir olay gelene kadar bekler, yazar ve çıkar; Claude oturumu bunu arka planda çalıştırıp çıkınca uyanır.

Amaç / kapsam / kapsam dışı:
- `scripts/tunel/sunucu.py`: Yalnız Python standart kütüphanesi (3.10+). `--host` (varsayılan 127.0.0.1), `--port` (varsayılan 4790), `--veri` (JSONL dosya yolu) ve belirteç `TUNEL_TOKEN` ortam değişkeni. Uçlar:
  - `POST /v1/mesaj` gövde `{"kimden","kime","tur","metin","commit"?}`; `tur` ∈ {push, not, soru, cevap}; `kime` bir kimlik ya da `herkes`. Artan tamsayı `id` ve ISO zaman damgası (`at`) verir, JSONL'e ekler, kaydı döner (201).
  - `GET /v1/mesaj?kime=<ben>&sonra=<id>&bekle=<sn, en çok 55>`: `kime` ya da `herkes`e giden, `id > sonra` olan mesajları döner; hiç yoksa `bekle` saniye kadar uzun yoklama (long-poll) yapar, sonra boş liste döner.
  - `GET /v1/saglik`: belirteçsiz `{"ok":true}`.
  - TLS: `--sertifika <pem>` ve `--anahtar <pem>` verilirse soket `ssl` ile sarılır (TLS 1.2+); verilmezse düz HTTP (yalnız test ve localhost için).
  - Her uç (sağlık hariç) `Authorization: Bearer <TUNEL_TOKEN>` ister; yanlışsa 401. Gövde 16 KB ile sınırlı, metin 4000 karakter; aşımda 413/400. Eşzamanlı istekler için ThreadingHTTPServer; yazma kilitli.
- `scripts/tunel/tunel.py` (istemci, yalnız stdlib): ayarları `~/.config/gunes-payi/tunel.env` dosyasından okur (`TUNEL_URL`, `TUNEL_TOKEN`, `TUNEL_BEN`, `TUNEL_CA`). `TUNEL_CA` bir sertifika dosyasıdır; https adreslerinde istemci yalnız bu dosyayı güven kökü alan bir SSL bağlamı kullanır (sertifika sabitleme). IP adresli kendinden imzalı sertifikada ad doğrulaması sertifikanın subjectAltName IP alanıyla yapılır; doğrulamayı kapatma (`CERT_NONE` yasak). Varsayılan CA yolu repodaki `scripts/tunel/roku-vds.crt` (dosyayı yönetici yayında ekler; yoksa açık hata ver); ortam değişkeni varsa o geçer. Alt komutlar:
  - `kur --url <u> --ben <kimlik> [--ca <dosya>]`: belirteci terminalden gizli sorar (getpass) ya da `--token-stdin` ile stdin'den okur; dosyayı 0600 izinle yazar; belirteci asla ekrana veya log'a basmaz. Sonunda `saglik` çağırır.
  - `gonder --kime <k> --metin "…" [--tur not]`
  - `dinle [--sure <sn>]`: son görülen id'yi `~/.config/gunes-payi/tunel.son` dosyasında tutar; yeni mesaj gelene kadar long-poll'u tekrarlar (ağ hatasında artan beklemeyle yeniden dener), gelen mesajları okunur biçimde yazar ve 0 ile çıkar. `--sure` verilirse o süre dolunca mesajsız 0 ile çıkar.
  - `son [-n 10]`: son mesajları gösterir (son id'yi değiştirmez).
  - `push [git push argümanları]`: `git push` çalıştırır; başarılıysa dal, kısa SHA ve son commit başlıklarından (push edilen aralık; bilinmiyorsa son 3) bir `tur=push` mesajını `herkes`e gönderir. Push başarısızsa mesaj göndermez ve git'in çıkış kodunu döner.
  - `saglik`
  - Çıkış kodları: 0 başarı, 2 yapılandırma eksik, 3 ağ/sunucu hatası, 4 yetki hatası; hata mesajları Türkçe ve tek satır.
- `scripts/tunel/README.md`: Türkçe kullanım rehberi; ilk bölüm "İki makinede ortak çalışma": (1) roller: her makinenin ana oturumu kendi yöneticisi, Durmuş L0–L3 ve L6, Zeynep L4; (2) dosya sahipliği ve görev kodu önekleri (GPD/GPZ) — RULES.md'ye bağlantı ver, kuralları kopyalama; (3) günlük akış: işe başlarken `git pull --rebase origin main`, tüneli dinlemek için oturumun arka planda `python3 scripts/tunel/tunel.py dinle` çalıştırması ve mesaj gelince ne yapacağı (push mesajı → pull; soru → cevapla ya da proje sahibine sor), push için `python3 scripts/tunel/tunel.py push origin main`; (4) kurulum: belirteç Durmuş'tan yüz yüze alınır, `tunel.py kur` ile girilir, belirteç hiçbir yere yazılmaz/yapıştırılmaz; (5) sunucunun roku-vds'te nasıl çalıştığı (systemd kullanıcı servisi örneği, 0.0.0.0:4790, kendinden imzalı TLS ve sabitlenmiş sertifika `scripts/tunel/roku-vds.crt`, sertifikanın `openssl req -x509 ... -addext subjectAltName=IP:<ip>` ile üretilişi; adres `TUNEL_URL` ile verilir, README'ye sabit adres yazma — "adres Durmuş'tan alınır" de); (6) sorun giderme (401, bağlantı yok, saat). Kısa tut: en çok ~120 satır.
- `tests/tunel/test_tunel.py`: unittest; sunucuyu iş parçacığında rastgele portta başlatır. En az: belirteçsiz 401; gönder/al; `sonra` filtresi; `herkes` dağıtımı; long-poll'un yeni mesajla erken dönmesi; boyut sınırı; istemcinin `dinle --sure` ile mesajsız çıkışı ve mesajla çıkışı (ayar yolu geçici dizine yönlendirilerek, gerçek `~/.config`'e dokunmadan); `push` başarısız git'te mesaj göndermemesi (geçici git deposu, uzak yok); TLS: testte geçici dizinde openssl ile IP SAN'lı (127.0.0.1) kendinden imzalı sertifika üretilip sunucu TLS ile başlatılır, istemci o sertifikayla bağlanır ve başka bir sertifikayla bağlanamaz (openssl yoksa bu test atlanmaz, açık hata verir).
- `SYSTEMS.md`: tünel için tek satır kayıt (ne, nerede, nasıl çalıştırılır).
- Kapsam dışı: roku-vds'e yayın, Nginx Proxy Manager, DNS, belirteç üretimi, systemd'nin gerçekten kurulması (yalnız README'de örnek), git hook kurulumu.

İzinli yollar: scripts/tunel/, tests/tunel/, SYSTEMS.md (kayıt araçlarının yazdığı indeks satırları ve test kayıtları ayrıca izinlidir).
Yasak yollar: RULES.md, PROJECT.md, STATUS.md, BACKLOG.md, decisions/, plans/, tasks/, design/, apps/, diğer scripts/ alt klasörleri.
Korunan alanlar: kullanıcının gerçek `~/.config/gunes-payi/` dizini (testler geçici dizin kullanır); roku-vds'e bağlanma; ağ çağrısı yalnız localhost testleri.
Davranış sözleşmesi: yukarıdaki uç ve alt komut tanımları; belirteç hiçbir çıktıda görünmez; sunucu bilinmeyen yola 404, yanlış yönteme 405 döner; bozuk JSON 400.
Testler: yukarıdaki test dosyası; komut: `python3 scripts/core/test_kaydi.py --amac "Tünel sunucusu ve istemcisi sözleşmeye uyuyor" -- python3 -m unittest discover -s tests/tunel -v` (kayıt `orchestration/testler/` altında oluşur, teslim commit'ine eklenir); zayıflatma/skip/only, beklenti gevşetme, timeout bütçesi yükseltme yasak. Ayrıca `python3 scripts/core/roku_project.py validate` temiz olmalı.
Kabul ölçütleri:
- Bütün testler geçer; test kaydı commit'te.
- `tunel.py dinle` bir mesaj gelince mesajı yazıp 0 ile çıkar; Claude oturumu bunu arka planda çalıştırabilir.
- `tunel.py push` yalnız başarılı push'tan sonra bildirim gönderir.
- README, Zeynep'in makinesinde sıfırdan kurulumu ve günlük akışı 5 dakikada anlatır; sabit adres, belirteç ya da kişisel veri içermez.

İzleme: worker adı `gpd1-tunel`. Başlangıcın ve duruşun panoya kendiliğinden yazılır; yalnız teslimde adımını yaz:
`python3 scripts/izleme/izleme.py calisan --worker gpd1-tunel --task GPD1 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`.

Teslim: tek commit, mesaj "GPD1: roku-vds mesaj tüneli, istemci ve ortak çalışma rehberi" + Co-Authored-By; rapor `orchestration/runs/GPD1.md` (≤ 25 satır: dosya:satır, test sayıları, doğrulanmayanlar). Push yapma.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır (push, reset, sır dosyaları, süreç listesi, alt agent). Not gelmediyse hook'lar yüklü değildir: çalışmaya başlamadan dur ve yöneticiye bildir. Başkalarının değişiklikleri korunur.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md) · [Şablonlar](../../templates/README.md)
