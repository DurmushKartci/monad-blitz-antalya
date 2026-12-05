<!-- roku-record type=run id=GPD4 -->
# GPD4 — Backend teslimi

Görev / lane / brief: GPD4 / lane-gpd4 / [brief](../briefs/GPD4.md).
İstenen model/effort: gpt-6.1-sol / high; gerçekte bildirilen: Codex, GPT-6 ailesi; kesin model kimliği UNKNOWN (oturum sistem bilgisi).
Sonuç: READY_FOR_REVIEW; bağımsız yönetici kabulü bekleniyor.
Değişiklik: apps/api — NestJS, PostgreSQL/TypeORM, JWT/bcrypt, AES-GCM emanet cüzdanı, viem imzalama, tüm REST uçları.
Zincir projeksiyonu: parçalı getLogs, atomik cursor + kayıtlar, kalıcı SSE replay; simülatör, otomasyon ve tekrar çalıştırılabilir seed.
Cevaplar shared API tipleriyle derlenir; sayaç/trade iç alanları HTTP'den çıkarılır; apps/README.md indekslendi.
Kanıt: [auth/şifreleme/fiyat/indeksleyici/SSE](../testler/20261205-124234-6350.json); sekiz hedefli test.
Kanıt: [4100 start:dev /markets + yerel dev DB](../testler/20261205-123948-06af.json); başlatılan süreç kapatıldı.
Derleme ve son smoke kayıtları aynı teslimde orchestration/testler altında.
Entegrasyon: resmî GPD3 ABI/deployment bu lane'de yok; src/chain/abi.fallback.ts kullanılıyor. Gerçek event/getter imzaları ve testnet akışı doğrulanmadı.
Sözleşme boşluğu: RegisterResponse gaz hatasını modellemiyor; hatada tx alanları boş, gasFunding sıfır, ek gasTopup.status=failed; sahte hash yok.
Sözleşme farkı: kontrat bütçesi kullanıcı bazında ortak; bağlantılar aynı bakiyeyi gösterir. Rule.deposit yatırma komutu değildir.
Sözleşme farkı: elle retire connectionId almaz; zincir sertifikasında null korunur. Kontratta köken bağı yok; originReadings boş.
Veri modeli: para/kural yapıları JSONB; kalıcı SSE için server_events, ortak bütçe için wallet_budgets ek tabloları.
Sınır: zincir reorg geri alma yok; imzacı sıralaması tek API süreci içindir; seed gerçek zincirde çalıştırılmadı.
İşlem notu: panel/bağlantı kayıt+kural iki işlem; ikinci başarısızsa ilk zincirde kalır. README kurtarma yolunu açıklar.
RokuOS: lane'de .roku-local/active.json yok; worker canlı kayıt yazmadı, senkron yöneticiye ait.
Güvenlik: anahtar dosyası okunmadı; ortam şablonu anahtarsız; test değerleri sentetik; push yapılmadı.
Sonraki adım: GPD3 ABI/adresiyle getter/event uyumunu ve seed → sayaç → otomasyon akışını yönetici entegrasyonda doğrular.

[Uygulama](../../apps/api/README.md) · [Görev](../../tasks/GPD4.md)

## Mimari ve entegrasyon
Bu bölüm, önceki teslimin düz yapı/fallback ABI notlarının yerine geçer. Mimari READY_FOR_REVIEW; canlı kabul BLOCKED.
İstenen: gpt-6.1-sol/high; oturumun doğruladığı: GPT-6 ailesi, kesin alt model UNKNOWN. Alt ajan açılmadı.
Ağaç: `src/{main,app.module}.ts`; `shared/{kernel,config,persistence,chain,http}`; `modules/{identity,wallet,market,asset,trading,certificate,account,indexer,simulator,automation,realtime}`.
Katmanlar: modül içinde `domain/application/infrastructure/presentation` + `*.module.ts`; `cli/{seed,verify-testnet}`; `test/{unit,e2e}`.
Use case constructor’ları port arayüzlerine bağlı; repository, zincir ve dışa açılan application portları Symbol DI ile bağlanır. Domain/application çerçevesizdir.
Hedef ağaçtan fark: küçük repository işlemleri bağlam başına tek portta; ortak DTO shared/http içinde; global Nest modülleri yalnız dar application yüzeylerini export eder (import döngüsünü önler).
Atomik olay/cursor ve kalıcı SSE korunur; ABI/adres yalnız shared ABI/deployment kaynağından; Türkçe DomainError filtresi, nonce sırası ve işlem öncesi MON sınırı eklendi.
Kanıt: [19/19 birim + auth/projeksiyon e2e](../testler/20261205-131116-9358.json); [son build](../testler/20261205-131155-757e.json).
Seed: [gerçek testnet koşusu](../testler/20261205-130542-c106.json), dört mevcut kullanıcı/kural/deposit korundu, 0 işlem, 0 MON; idempotent tekrar kanıtlandı.
Deneme: [3 tamamlanmış dilim, 15 sn, 4101](../testler/20261205-130734-0f62.json); [açık veri kanıtı](../../apps/api/evidence/testnet.json). Kendi sunucusu kapatıldı, port kaydı kaldırıldı.
Penceredeki projeksiyonlar: Produced 5, PoolDeposit 5, PriceChanged 5, Consumed 8, CertificateIssued 3; Bought 0. Ortak süreç nedeniyle bu sayılar yalnız bu koşuya atfedilemez.
HTTP /markets/1 arzı 98372 → 100500 Wh; fiyat 0,0004 MON/kWh tabanında kaldı. Otomatik alım ve fiyat değişimi kabulü sağlanmadı.
Bu süreçte doğrulanan 5 işlem gazı: 0,0837025 MON; seed dahil doğrulanan tutar < 1 MON. Gönderim hatalarındaki belirsiz işlemler için tam maliyet iddiası yok.
Hash (recordProduction): `0xf54a598fbcaeb56c57db9900c48a1d55e0507e11da134ebc45de9281ee535148`; gaz 0.0183020 MON.
Hash (recordConsumption): `0x71f869e0baff05d3c2580658fee127fead38a64be4385f3420c95fcd69a5acd7`; gaz 0.0181420 MON.
Hash (recordConsumption): `0x9404c7bc9793c40641610e6fc8655ff15c0cbdda232e75d8bd0b5eb18851ec45`; gaz 0.0106521 MON.
Hash (recordProduction): `0x4153bc6e51babf89a8c5219895d326cd0a83c630341e5b6e3dddebd08c37e542`; gaz 0.0183032 MON.
Hash (recordProduction): `0x5cdcd05e3c836ed366c2823b7496de86ffdd6930c721b8a75d7827c9200058a8`; gaz 0.0183032 MON.
Engel: önceden açık 4100/PID 92627 aynı lane DB/imzacıyla çalışıyor; filtreli /tmp/gpd4-e2e.log, 13:08:40’ta 374 sistem işlemi / 5,982136188 MON gösterdi (bu oturumun harcaması değildir).
Yöneticiye panodan bildirildi; yalnız kendi süreçlerini kapatma kuralı gereği eski süreç durdurulmadı. Yeni zincir denemesi başlatılmadı.
Sonraki: yönetici eski süreci kapatmalı; tek imzacıyla günlük bütçe/deposit ve taban fiyattaki yüksek arz dikkate alınarak sınırlı canlı kabul yeniden koşulmalı.
Güvenlik: .env okunmadı/yazdırılmadı/değiştirilmedi; Git dışında; kayıtlarda yalnız açık zincir verisi. Push yok; bağımsız kabul bekleniyor.
