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
