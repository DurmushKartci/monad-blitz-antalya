# İki makinede ortak çalışma

Her makinenin ana Claude oturumu kendi yöneticisidir: Durmuş L0–L3 ve L6,
Zeynep L4 üzerinde çalışır. Dosya sahipliği ve GPD/GPZ görev önekleri için
[proje kuralları](../../RULES.md) geçerlidir. Ortak yüzey GitHub `main` ve bu
tüneldir; yerel panolar makineye özeldir. Python 3.10+ ve Git yeterlidir.

## İlk kurulum (yaklaşık 5 dakika)

1. Repoyu klonla ve kök dizinine geç. Adres Durmuş'tan alınır.
2. Yayında yönetici `scripts/tunel/roku-vds.crt` sertifikasını repoya ekler.
   Sertifikanın kaynağını Durmuş'la doğrula; dosya yoksa kurulumu tamamlamadan bekle.
3. Tünel adresini Durmuş'tan alıp terminalde `TUNEL_URL` değişkenine ata.
   Bu adres bir sır değildir; rehberde sabit adres bulunmaz.
4. Belirteci Durmuş'tan yüz yüze al. Sohbete, repoya, komut argümanına veya
   log'a yazma/yapıştırma. Aşağıdaki komutun gizli istemine gir:

```sh
python3 scripts/tunel/tunel.py kur --url "$TUNEL_URL" --ben zeynep
python3 scripts/tunel/tunel.py saglik
```

Diğer makine `--ben durmus` kullanır. Alternatif sertifika `--ca /dosya/yolu.crt`
ile seçilir. Kurulum belirteci yalnız `~/.config/gunes-payi/tunel.env` dosyasına
0600 izinle kaydeder. Otomasyon için `--token-stdin` vardır; sır içeren komutları
shell geçmişine yazma. `TUNEL_URL`, `TUNEL_TOKEN`, `TUNEL_BEN`, `TUNEL_CA` ortam
ayarları dosyayı ezer. HTTPS yalnız seçilen CA'ya güvenir ve IP SAN/ad doğrular.

## Günlük akış

İşe başlarken temiz çalışma ağacında:

```sh
git pull --rebase origin main
python3 scripts/tunel/tunel.py dinle
```

Claude oturumu `dinle` komutunu kendi arka plan görev mekanizmasıyla çalıştırır.
Komut yeni mesaj gelene kadar bekler, mesajı yazıp 0 ile çıkar; oturum uyanır.
Push mesajında değişiklikleri kontrol edip `git pull --rebase origin main` yap;
yerel değişiklik varsa önce kendi işini güvenle commit et. Soru mesajını cevapla;
proje sahibi kararı gerekiyorsa kendi yöneticinin soru panosuna taşı.
Her çıkıştan sonra yeni mesajlar için `dinle` komutunu yeniden başlat.
Ağ kesilirse artan beklemeyle tekrar dener; `--sure 60` beklemeyi sınırlar.
Son görülen id `~/.config/gunes-payi/tunel.son` dosyasında saklanır.

```sh
python3 scripts/tunel/tunel.py gonder --kime durmus --tur soru --metin "Veri sözleşmesi hazır mı?"
python3 scripts/tunel/tunel.py gonder --kime zeynep --tur cevap --metin "Hazır; son commit'i çekebilirsin."
python3 scripts/tunel/tunel.py son -n 10
```

Push yetkili ana oturumda, commit ve kontrollerden sonra:

```sh
git pull --rebase origin main
python3 scripts/tunel/tunel.py push origin main
```

Başarılı Git push'tan sonra dal/SHA/commit başlıkları `herkes`e gider.
Başarısız push bildirim göndermez ve Git çıkış kodunu döndürür. Bildirim hatası
olursa push zaten gerçekleşmiştir; `son` ile kontrol et, gerekirse `gonder` ile
bildir. `son` dinleyicinin imlecini değiştirmez. Mesaj türleri: push, not, soru, cevap.

## Sunucu (yalnız yayın yöneticisi)

Worker yayın yapmaz. roku-vds üzerinde TLS ile `0.0.0.0:4790` dinlenir.
Anahtar, belirteç ve mesaj günlüğü repo dışında kalır. Aşağıdaki örnekte
`TUNEL_IP` gerçek adresle ortamda tanımlanır; özel anahtar commit edilmez:

```sh
mkdir -p ~/.config/gunes-payi ~/.local/share/gunes-payi
chmod 700 ~/.config/gunes-payi
openssl req -x509 -newkey rsa:3072 -nodes -days 365 -subj /CN=tunel \
  -addext "subjectAltName=IP:${TUNEL_IP}" \
  -keyout ~/.config/gunes-payi/tunel.key -out ~/.config/gunes-payi/tunel.crt
chmod 600 ~/.config/gunes-payi/tunel.key
```

Yalnız açık sertifika `scripts/tunel/roku-vds.crt` olarak paylaşılır.
Sunucuda 0600 izinli `~/.config/gunes-payi/sunucu.env` dosyası `TUNEL_TOKEN`
ayarını tutar; yöneticinin güvenli kanalıyla hazırlanır. Örnek kullanıcı servisi
(`%h/proje` gerçek repo yoluyla değiştirilir):

```ini
[Unit]
Description=Güneş Payı mesaj tüneli
After=network.target
[Service]
WorkingDirectory=%h/proje
EnvironmentFile=%h/.config/gunes-payi/sunucu.env
ExecStart=/usr/bin/python3 scripts/tunel/sunucu.py --host 0.0.0.0 --port 4790 --veri %h/.local/share/gunes-payi/mesaj.jsonl --sertifika %h/.config/gunes-payi/tunel.crt --anahtar %h/.config/gunes-payi/tunel.key
Restart=on-failure
UMask=0077
[Install]
WantedBy=default.target
```

Yönetici bu dosyayı `~/.config/systemd/user/gunes-payi-tunel.service` olarak kurup
`systemctl --user daemon-reload` ve `systemctl --user enable --now gunes-payi-tunel`
çalıştırır. Oturum kapanınca çalışması için sunucunun kullanıcı servisi politikası
ayrıca ayarlanır. TLS yokken sunucu yalnız localhost üzerinde çalışır.
API: `GET /v1/saglik` açık; `POST /v1/mesaj` ve
`GET /v1/mesaj?kime=kimlik&sonra=0&bekle=55` Bearer belirteci ister.
Mesaj gövdesi en çok 16 KiB, metin en çok 4000 karakterdir.

## Sorun giderme

- **401/403:** belirteç uyuşmuyor; gizli istemle `kur` komutunu yeniden çalıştır.
- **Bağlantı yok:** adres/port, sunucu servisi ve güvenlik duvarını yönetici kontrol eder.
- **TLS/saat:** sistem saatini, IP SAN'ı ve paylaşılan CA'yı doğrula; doğrulamayı kapatma.
- **Eksik CA:** yönetici sertifikayı paylaşmalı veya doğru `--ca` seçilmeli.
- Çıkışlar: 0 başarı, 2 ayar, 3 ağ/sunucu, 4 yetki. Git hatası Git kodunu korur.

[Testler](../../tests/tunel/README.md) · [Sistem kaydı](../../SYSTEMS.md)
