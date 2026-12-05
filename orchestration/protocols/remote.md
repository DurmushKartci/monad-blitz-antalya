# Uzaktan erişim

Pano varsayılan olarak yalnız çalıştığı bilgisayardan açılır. Proje sahibi isterse bir projeyi sürekli açık bir bilgisayarda çalıştırıp panoyu kendi alt alan adına bağlar; böylece bilgisayarın başında değilken durumu izler, soruları cevaplar ve yöneticiye iş yazar. Bu kip **her proje için değildir**: yalnız proje sahibinin açıkça istediği projede ve yalnız onun kurmasıyla açılır. Agent kendiliğinden tünel kurmaz, alan adı bağlamaz, şifre belirlemez.

## Parçalar

| Parça | Ne yapar | Kim çalıştırır |
|---|---|---|
| Tünel | Bilgisayardaki panoyu alt alan adına bağlar; evde port açılmaz | Proje sahibi (kendi Cloudflare hesabıyla) |
| Tünelin giriş kapısı | Alan adına yalnız proje sahibinin e-postasıyla girilir | Proje sahibi (Cloudflare Access) |
| Pano şifresi | Tünelden gelen her istek ayrıca panonun kendi şifresini ister | Proje sahibi belirler; agent görmez |
| Bekçi | Masada panoyu dinleyen yönetici yokken panodan yazılan mesajı kendi yönetici oturumuna iletir, cevabı panoya yazar | Pano açılırken kendisi başlatır |

İki giriş katmanı bilerek vardır: tünel yanlış ayarlansa da pano açıkta kalmaz; pano şifresi sızsa da tünelin kapısı durur.

## Kurulum

Yönetici 1. ve 5. adımı çalıştırır; 2–4. adımlar proje sahibinindir.

1. Alan adlarını tanımla. Önizleme, panodan ayrı bir adresten sunulduğu için ikinci bir alt alan adı ister; ikisi aynı ana alan adının altında olmalıdır.

   ```sh
   python3 scripts/izleme/izleme.py uzak kur --host pano.ornek.com --onizleme-host onizleme.ornek.com
   python3 scripts/izleme/izleme.py ac
   python3 scripts/izleme/izleme.py uzak durum    # pano ve önizleme portlarını yazar
   ```

2. Proje sahibi şifreyi **kendi terminalinde** belirler (en az 12 karakter): agent oturumunun içinden değil, ayrı bir terminal penceresinde. Komut terminal dışında çalışmaz; şifre dosyaya yazılmaz, yalnız tuzlu özeti saklanır.

   ```sh
   python3 scripts/izleme/izleme.py uzak sifre
   ```

3. Proje sahibi tüneli kurar. Alan adının DNS'i Cloudflare'de olmalıdır. İki alan adı `uzak durum` çıktısındaki iki porta bağlanır:

   ```sh
   cloudflared tunnel login
   cloudflared tunnel create <proje>
   cloudflared tunnel route dns <proje> pano.ornek.com
   cloudflared tunnel route dns <proje> onizleme.ornek.com
   ```

   ```yaml
   # ~/.cloudflared/config.yml
   tunnel: <proje>
   credentials-file: <tunnel create çıktısındaki dosya>
   ingress:
     - hostname: pano.ornek.com
       service: http://127.0.0.1:<pano portu>
     - hostname: onizleme.ornek.com
       service: http://127.0.0.1:<önizleme portu>
     - service: http_status:404
   ```

   `httpHostHeader` ayarı yazılmaz: pano, isteğin tünelden geldiğini alan adından ve Cloudflare'in eklediği başlıklardan tanır.

4. Proje sahibi Cloudflare Zero Trust içinde iki alan adı için bir Access uygulaması açar ve yalnız kendi e-postasına izin verir. Bu adım atlanırsa pano yalnız kendi şifresiyle korunur; önerilmez. Atlanmasın diye 1. adımdaki komuta `--access-zorunlu` eklenir: pano, Access'in eklediği başlığı taşımayan uzak isteği reddeder. Bu bir kurulum denetimidir (Access unutulduysa pano açılmaz); başlığın gerçekliğini doğrulamaz, doğrulamayı Cloudflare yapar.

5. Tüneli başlat; bilgisayar açık kaldıkça çalışmalıdır. Bekçiyi pano kendisi başlatır. Açılışta kendiliğinden başlamaları için [aşağıdaki bölüme](#açılışta-başlatma) bak.

   ```sh
   python3 scripts/izleme/izleme.py bekci        # ön planda çalışır; arka planda ya da açılışta başlatılır
   cloudflared tunnel run <proje>
   ```

   Bilgisayar uyursa pano da, bekçi de durur; uyku kapatılır (macOS: `caffeinate -i -s`).

Kapatmak: `python3 scripts/izleme/izleme.py uzak kapat` ayarı, şifreyi ve açık oturumları siler; tünel ve bekçi ayrıca durdurulur. Bu komut ve `uzak kilit-ac`, şifre koymak gibi yalnız proje sahibinindir: terminalde çalışır ve şifreyi sorar; agent çalıştıramaz.

## Açılışta başlatma

İskelet Linux ve macOS'ta çalışır. **Windows'ta proje WSL içinde durur ve orada çalışır**; yerel Windows Python'ı ile çalışmaz (dosya kilidi ve süreç araçları POSIX'tir).

```sh
python3 scripts/izleme/izleme.py servis --tur systemd          # Linux: servis dosyalarını ve komutları yazdırır
python3 scripts/izleme/izleme.py servis --tur systemd --yaz    # dosyaları ~/.config/systemd/user altına yazar
python3 scripts/izleme/izleme.py servis --tur wsl              # Windows: aynısı ve WSL'i açılışta kaldıran adımlar
```

Komut iki kullanıcı servisi üretir: pano (her açılışta aynı portta) ve bekçi. Etkinleştirme komutlarını proje sahibi çalıştırır (`systemctl --user enable --now …`, `loginctl enable-linger`). Tünel kendi servisini kurar (`cloudflared service install`). Windows'ta ek olarak WSL içinde systemd açılır ve Windows oturum açılışında WSL'i ayağa kaldıran bir zamanlanmış görev eklenir; adımlar komutun çıktısındadır. Bilgisayarın uykuya geçmesi kapatılır.

## Panodan gelen mesaj

- Panodaki **Yönetici sohbetinden** (Yönetici sayfası ya da her sayfada sağda duran sohbet paneli) gelen mesaj **proje sahibinin sözüdür** ve sohbete yazılmış mesajla aynı yetkiyi taşır: iş açar, plan ister, karar verir. Push, yayın ve dış mesaj için açık yetki de bu yoldan verilebilir; yetkinin kapsamı [güvenlik protokolündeki](safety.md) gibi yorumlanır, genişletilmez.
- **Dosya eklenebilir:** sohbete dosya sürüklenir, yapıştırılır ya da ataş düğmesiyle seçilir. Yönetici dosyayı yolundan okur. Pano bu bilgisayardan açıksa dosya kopyalanmaz, aslının yolu aktarılır; uzaktan açıksa dosyanın kendisi yüklenir (en çok 25 MB) ve panonun çalıştığı bilgisayarda Git dışı bir klasörde 30 gün durur. Uzaktan gelen istek bu bilgisayardaki bir yolu gösteremez.
- **Pano açıkken bekçi de çalışır**, yerelde de: pano onu açılırken başlatır, düşerse yeniden başlatır; pano kapanınca bekçi elindeki turu bitirip çıkar. Koşulu bu makinede `claude` komutunun ve `models.json` içinde bir Claude yönetici modelinin bulunmasıdır; `ROKU_PANO_BEKCI=kapali` ortam değişkeni kapatır. Bekçi, yönetici en son hangi model ve effort'la çalıştıysa onu kullanır.
- Bekçi her mesajda yöneticiyi **aynı oturumdan** devam ettirir; oturum sürdürülemezse yenisini açar ve yönetici [oturum başı notundan](hooks.md) durumu alır.
- Yönetici bu oturumda başında kimse olmadan çalışır ve araç izin sormaz. Bu yüzden kurallar aynen geçerlidir: soru panodan sorulur ve cevabı beklenir, büyük iş plansız başlamaz, plan onayı panodan alınır, birleşim kanıtsız yapılmaz. "Proje sahibi uzakta" bir kuralı atlamanın gerekçesi değildir.
- Aynı sayfa agent'ların **canlı hareketlerini** gösterir: sözleri, çağırdıkları araçlar ve komutlar. Gizli görünen değerler örtülür, ama örtme bir güvence değildir: komuta sır yazılmaz ([güvenlik](safety.md)).
- Yönetici çalışırken yazılan mesaj beklemez: bir sonraki araç çağrısında yöneticinin bağlamına eklenir ve panoda "Yöneticiye iletildi" görünür; cevabı ayrı bir balon olarak değil, yöneticinin akıştaki sözleri olarak gelir. Yönetici boştayken yazılan mesaj yeni bir tur başlatır. Yönetici hiçbir araç çağırmadan bekliyorsa (ör. bir cevabı dinliyorsa) mesaj, tekrar çalışmaya başladığında iletilir.
- **Mesaj önce masadaki yöneticiye gider.** Bilgisayarın başında açılmış yönetici oturumu, pano açıkken her turunun sonunda panoyu arka planda dinler (`python3 scripts/izleme/izleme.py dinle`); hook bunu durmadan önce hatırlatır. Proje sahibi Yönetici sohbetinden yazınca komut mesajı alıp çıkar, oturum uyanır ve mesajı aynı konuşmada ele alır; panoda "Yöneticiye iletildi" görünür, cevap yöneticinin akıştaki sözüdür. Aynı komut soru cevabı gelince de çıkar; `cevaplar --bekle` yerine geçer. Oturum turun ortasındaysa mesaj bir sonraki araç çağrısında, turu biterken ya da terminalden yazılan bir sonraki sözde eklenir. Bu iki durumda bekçi mesajı almaz; ikinci bir yönetici açılmaz.
- **Bekçi yedektir.** Masada panoyu dinleyen ya da turu süren bir yönetici yoksa (oturum kapalı, dinleme izi doksan saniyeden, tur izi on dakikadan eski) mesajı bekçi alır ve kendi oturumunda tur açar. Bekçinin açtığı turda pano dinlenmez (`dinle` reddeder); sonraki mesajı yine bekçi getirir.
- Bekçi bir mesajı işlerken kesilirse ya da yöneticinin turu yarıda hata verirse o mesaj yeniden çalıştırılmaz, hata olarak işaretlenir; yarım iş iki kez yapılmaz. Tek istisna, sürdürülecek oturumun hiç açılamamasıdır: o zaman mesaj bir kez yeni oturumla denenir. Tek mesaj en çok altı saat sürer (`bekci --sure <saat>`); aşılırsa oturum durdurulur.
- Bekçinin oturumu ile bilgisayarın başında açılan etkileşimli yönetici oturumu **ayrı oturumlardır ve birbirinin konuşmasını görmez**; ortak bildikleri projenin kayıtlarıdır (durum, görevler, pano). Boştaki masa oturumu yalnız panoyu dinliyorsa uyanır. Aynı anda ikisinden iş verilmez; tek yönetici kuralı geçerlidir. Bekçinin yöneticisi, masadaki oturumun başlattığı işi panodaki durumdan okur ve ikinci kez başlatmaz.

## Telefona bildirim

Pano canlıya alındıysa telefona uygulama olarak kurulur ve pano kapalıyken de push bildirimi gelir: seni bekleyen yeni bir iş (soru, onay) çıkınca ve bir görev ya da plan tamamlanınca. Yöneticinin turunu bitirmesi bildirilmez.

1. Telefonda panonun uzak adresini aç ve giriş yap.
2. **iPhone:** Safari'de Paylaş → Ana Ekrana Ekle; panoyu ana ekrandaki simgeden aç (iOS push'u yalnız ana ekrana eklenmiş uygulamaya verir, iOS 16.4 ve üstü). **Android:** Chrome menüsünden Uygulamayı yükle (ya da doğrudan tarayıcıda da çalışır).
3. Beni bekleyenler sayfasındaki **Bildirimleri aç** düğmesine dokun ve izin ver. "Dene" düğmesi hemen bir deneme bildirimi yollar.

Nasıl çalışır: pano her on saniyede bir bekleyen işlere, biten görevlere ve tamamlanan planlara bakar; yeni bir şey görünce (aynı anda ikisi varsa bekleyen iş bildirilir) abone cihazların push servisine (Apple, Google, Mozilla, Microsoft) **içeriksiz** bir uyarı yollar. Telefonun service worker'ı ayrıntıyı panodan kendi oturumuyla çeker ve bildirimi gösterir; soru metni push servisinden geçmez. Oturum düştüyse (otuz gün doldu, çıkış yapıldı ya da şifre değişti) bildirim genel metinle gelir, dokununca giriş istenir. Abonelik adresi yalnız bilinen push servislerinden olabilir; servis aboneliğin silindiğini söylerse kayıt düşer. VAPID anahtarı ve abonelikler Git dışındadır (`.roku-local/izleme/push*.json`). `ROKU_PANO_PUSH=kapali` bekçiyi kapatır.

## Sınırlar

- Uzak erişim ayarı, şifre özeti, oturumlar ve mesajlar Git dışındadır (`.roku-local/izleme/`); başka makineye taşınmaz.
- Bilgisayarın kendisinden açılan pano okumak için giriş istemez. Proje sahibi şifre koyduysa (`python3 scripts/izleme/izleme.py sifre`, kendi terminalinde; alan adı gerekmez) cevap vermek ve mesaj yazmak yerelde de giriş ister.
- Yanlış şifre denemeleri, deneyen adresi katlanarak bekletir (bir saate kadar). Bütün adreslerden bir saatte 40 yanlış deneme gelirse yeni giriş bir saat kapanır: adres değiştirerek deneyen biri de durur. Bedeli, o bir saatte proje sahibinin de yeni giriş yapamamasıdır; açık oturumu sürer. Access kuruluysa bu denemeler panoya hiç ulaşmaz. Bekleme `uzak kilit-ac` ile silinir. Oturum otuz gün sürer; bir kez giriş yeter. Oturum kaydı yalnız çalışan panonun belleğindedir (diske yazılmaz); pano yeniden başlayınca proje sahibinin tarayıcısındaki çerezden geri kurulur, yeniden şifre sorulmaz. Çıkış yapılınca ve şifre değişince düşer; önizleme geçişleri de şifreyle birlikte düşer. Aynı bilgisayarda birden çok projenin panosu açıksa her biri kendi çerezini kullanır (yerel çerezin adı portu taşır): birine giriş diğerinin oturumunu düşürmez.
- Giriş korumaları **Cloudflare Tunnel** içindir: pano, tünelden gelen isteği Cloudflare'in eklediği başlıklardan tanır. Host'u yerel adrese çevirip başlık eklemeyen başka bir aracı (düz ters vekil, ssh yönlendirmesi) yerel sayılır ve giriş istemez; pano böyle bir araçla dışarı açılmaz.
- **Onay kanalının imzası.** Şifre konduysa pano her cevabı ve mesajı, şifreden türettiği ve yalnız belleğinde tuttuğu bir anahtarla imzalar; anahtar diske yazılmaz ve proje sahibi giriş yapınca oluşur. Birleşim kapısı, plan onayı, `cevaplar` komutu, bekçi ve tur ortası iletim kaydı çalışan panoya doğrulatır: dosyaya elle eklenen ya da şifresiz atılan cevap ve mesaj geçersizdir. Şifre konmadan önce verilmiş cevaplar imzasızdır: kaybolmaz, ama birleşim ve plan onayı sayılmaz; şifre konduktan sonra süren işin onayı bir kez yeniden sorulur. Anahtar, girişte verilen oturum çerezinin içinde de durur (yalnız proje sahibinin tarayıcısında; `HttpOnly`, uzakta `Secure`); diskte yalnız anahtarın özeti vardır. Pano yeniden başlarsa proje sahibinin tarayıcısından gelen ilk istek anahtarı ve oturumu geri kurar; o ana kadar hiçbir kayıt doğrulanmaz ve çerezsiz istek cevap ya da mesaj yazamaz, böylece geçersiz kalacak bir onay hiç kaydedilmez. Giriş gerektiğinde pano sayfadan ayrılmaz: şifreyi aynı sayfada sorar ve isteği yeniden gönderir; yazılmış cevap yerinde kalır, ayrıca tarayıcıda taslak olarak saklanır. Bu, şifreyi bilmeyen agent'ın onay üretmesini engeller; aynı kullanıcı hesabıyla panonun belleğini ya da tarayıcının çerezlerini okuyan, ya da şifre özetini değiştirip panoyu yeniden başlatan bir süreci durdurmaz. Çerezi ele geçiren biri, şifre değişene kadar geçerli imza üretebilir: şüphede şifreyi değiştir.
- Şifre konmadıysa bilgisayarın kendisinden gelen yazma isteği giriş istemez ve cevaplar imzasızdır; bu, bilgisayarı **tek kişinin** kullandığı ve agent'ın kuralı dolanmadığı varsayımına dayanır. Bekçi çalışırken aynı bilgisayardaki başka bir kullanıcı hesabı panoya mesaj yazıp yöneticiye iş yaptırabilir; ortak kullanılan bilgisayarda pano şifresi konur ya da bekçi `ROKU_PANO_BEKCI=kapali` ile kapatılır.
- Önizleme uzaktan yalnız statik klasör kipinde açılır; bilgisayardaki geliştirme sunucusuna bağlı önizleme uzaktan gösterilmez.
- Pano şifresi tek kişiliktir; ekip üyelerine ayrı hesap yoktur. Kimin girebileceğini tünelin giriş kapısı belirler.
- Proje sahibinin cevabı ve mesajı agent'a kapalıdır: hook, agent'ın panonun yazma adresine istek atmasını ve pano kayıtlarını elle değiştirmesini engeller; pano kökenini göstermeyen yazma isteğini reddeder. Bu, kazayı ve kolay yolu kapatır. Aynı bilgisayarda çalışan ve kuralı bilerek dolanan bir süreci durdurmaz; onay kanalı bir kimlik doğrulaması değildir.
- Pano bir güvenlik ürünü değildir: şifreyi ele geçiren kişi bu bilgisayarda yöneticiye komut çalıştırtabilir. Uzak erişim yalnız gerektiği projede açık tutulur.

[Protokoller](README.md) · [Güvenlik](safety.md) · [İletişim](communication.md)
