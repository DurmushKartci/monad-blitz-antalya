# Güneş Payı yayını (GPD11)

Bu klasör yöneticinin roku-vds'te çalıştıracağı Compose dosyasını ve yayın adımlarını içerir. GPD11 sunucuya bağlanmaz ve yayın yapmaz. Build bağlamı repo köküdür; API ve web göreli `packages/shared` kaynaklarını kullanır. Yerel dosya kontrolü: `bash deploy/check.sh`.

## Sunucuda hazırlık

1. Yönetici kabul edilmiş commit'i sunucuya `git pull --ff-only` ile veya repo kökünü rsync ile aktarır. Rsync'te `.git`, `node_modules`, `.next`, `.worktrees`, `.roku-local`, `.env*` dosyalarını hariç tut; sunucudaki ortam dosyasını ezme.
2. Repo kökünden `cp deploy/.env.api.example deploy/.env.api` ve `chmod 600 deploy/.env.api` çalıştır. Dosyayı yalnız sunucuda güvenli editörle doldur. Dosya Git dışında kalır. Sırları sohbete, komut argümanına veya loga yazma.
3. `POSTGRES_PASSWORD` için URL-safe hex üret; aynı değeri `DATABASE_URL` parolasına yaz. DB adı/kullanıcı `gunes_payi`, host `db:5432` olur. JWT, cüzdan şifreleme anahtarı, admin token ve testnet özel anahtarlarını yönetici sağlar. `WALLET_ENC_KEY` değişirse eski cüzdanlar çözülemez. CONTRACT_ADDRESS ve DEPLOY_BLOCK yetkili deployment ile doldurulur.
4. `RPC_URL` için Ankr testnet adresi şablondadır; sağlayıcı erişimini/kotasını yönetici doğrular. CHAIN_ID=10143. Şablonda gerçek anahtar yoktur. Ayrı `.env.web` gerekmez; [web örneği](.env.web.example) açıklama içindir. `NEXT_PUBLIC_API_URL=/api` build sırasında gömülür; değişirse web yeniden derlenir.

Repo kökünden aşağıdaki komutlar kullanılır. `--env-file` Compose değişkenlerini (DB parolası), servisin `env_file` alanı API ortamını yükler. `config --quiet` değerleri basmaz; düz `config` sırları basabileceği için loga alma.

```sh
docker compose --env-file deploy/.env.api -f deploy/docker-compose.yml config --quiet
docker compose --env-file deploy/.env.api -f deploy/docker-compose.yml up -d --build
docker compose --env-file deploy/.env.api -f deploy/docker-compose.yml ps
docker compose --env-file deploy/.env.api -f deploy/docker-compose.yml logs --tail=100 api web
```

PostgreSQL `postgres_data` volume'unda kalır; `down -v` kullanma. Ortam parolasını değiştirmek mevcut DB kullanıcısının parolasını değiştirmez. DB portu yayınlanmaz. API ve web yalnız Docker bridge host adresi `172.17.0.1` üzerinde 4701/4700'e bağlanır; 0.0.0.0 kullanılmaz. Bu bağlama Linux roku-vds içindir; macOS Docker Desktop'ta build/config kontrolü yapılır, aynı port bağlaması beklenmez. NPM'nin varsayılan bridge'deki `npm` konteynerinden bu adrese erişmesi gerekir. Sunucu güvenlik duvarı 4700/4701'e dış erişimi ayrıca engellemelidir.

## Nginx Proxy Manager

Proxy Host: Domain `gunespayi.zeynepsalan.com.tr`, Scheme `http`, Forward Hostname/IP `172.17.0.1`, Forward Port `4700`. Websockets Support açık. SSL sekmesinde Let's Encrypt sertifikası al, Force SSL aç. DNS sunucuyu göstermeli ve 80/443 NPM'de olmalı.

Custom location `/api/`: Scheme `http`, IP `172.17.0.1`, Port `4701`, Forward Path `/`. Üretilen direktif **`proxy_pass http://172.17.0.1:4701/;`** olmalı; sondaki `/`, `/api/` önekini siler. Location'ın gelişmiş alanına `proxy_buffering off;` ve `proxy_read_timeout 3600s;` ekle (SSE). Kurulu NPM arayüzü Forward Path alanı sunmuyorsa aynı `/api/` location'ını UI'da oluşturma; Proxy Host Advanced alanına tek blok ekle:

```nginx
location /api/ {
    proxy_pass http://172.17.0.1:4701/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $http_connection;
    proxy_buffering off;
    proxy_read_timeout 3600s;
}
```

GPD8 entegrasyon kapısı: httpOnly oturum için Next.js `/api` route handler'ları kullanıldığında bu genel location onları atlar. Yönetici GPD8'in gerçek route listesini kontrol etmeden bu yönlendirmeyi canlıya almamalı. Oturum/vekil yolları web'e gitmeli; GPD8 bütün `/api` isteklerini vekilliyorsa genel API location'ı kaldırılır, `/api` web'e gider ve `API_URL=http://api:4100` kullanılır. Doğrudan API SSE yolu kullanılıyorsa onun için dar location korunur. GPD11 uygulama route'larını değiştirmez.

Yayın sonrası yönetici `/`, `/api/clock`, oturum açma ve SSE akışını gerçek tarayıcıda kontrol eder; `/api/clock` yalnız doğrudan API yönlendirme düzeninde geçerlidir. API healthcheck `/clock`, web healthcheck `/` kullanır; zincir işlemini kanıtlamaz.

## Sunum modu

ADMIN_TOKEN tarayıcıya verilmez. Aşağıdaki sunucu içi komut token'ı API konteynerinin ortamından okur; komut satırında ve çıktıda basmaz. `start` yerine `stop` demo saatini durdurur; servisleri kapatmaz. Saatin durması bekleyen zincir işlemlerini geri almaz.

```sh
docker compose --env-file deploy/.env.api -f deploy/docker-compose.yml exec -T api node -e '
fetch("http://127.0.0.1:4100/admin/demo/start", {
  method: "POST", headers: {"x-admin-token": process.env.ADMIN_TOKEN}
}).then(r => { console.log("HTTP", r.status); if (!r.ok) process.exitCode = 1; })
.catch(() => { console.error("Admin isteği başarısız"); process.exitCode = 1; });'
```

`SETTLE_SECONDS` için dinamik admin ucu yoktur. Önce `stop` isteğini gönder; sunucudaki `deploy/.env.api` içinde `SETTLE_SECONDS=240` değerini değiştir. Sonra aşağıdaki komutla API'yi yeniden oluştur ve `start` isteğini gönder. `restart` yeni ortamı yüklemez. `SECONDS_PER_SLOT=1`, `DEMO_MARKET_IDS=3,5`, `MON_SPEND_LIMIT_PER_HOUR=5`; `DEMO_AUTOSTART=false` yönetici başlatmasını bekler. Yeniden oluşturma bellekteki demo saatini sıfırlar; demoda işlem yokken uygula.

```sh
docker compose --env-file deploy/.env.api -f deploy/docker-compose.yml up -d --no-deps --force-recreate api
```

## Doğrulama ve kaynaklar

`check.sh` Docker daemon kapalıyken de Compose CLI ile şemayı doğrular; gerçek `.env` dosyalarını çözmez, sentetik DB parolası kullanır. CLI yoksa PyYAML ile yalnız YAML parse edilir; parser da yoksa kontrol başarısız olur. İmaj build, ABI erişimi, PostgreSQL başlangıcı, SSR, NPM/TLS ve gerçek zincir akışı sunucuda yönetici doğrulamasını bekler.

Resmî dayanaklar: [Next.js standalone ve statik dosyalar](https://nextjs.org/docs/app/api-reference/config/next-config-js/output), [Compose ortam çözümlemesi](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/), [NPM location şablonu](https://github.com/NginxProxyManager/nginx-proxy-manager/blob/develop/backend/templates/_location.conf).

[Kök proje haritası](../README.md) · [Compose](docker-compose.yml) · [API ortam şablonu](.env.api.example)
