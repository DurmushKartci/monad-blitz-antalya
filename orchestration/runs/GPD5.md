<!-- roku-record type=run id=GPD5 -->
# GPD5 — hibrit demo saati

Görev / lane / brief: GPD5 · lane/gpd5 · orchestration/briefs/GPD5.md.
İstenen model/effort: codex gpt-6.1-sol / high; gerçekte Codex, kesin runtime model kimliği UNKNOWN (oturum model etiketi sağlamıyor).
Sonuç: READY_FOR_REVIEW; bağımsız yönetici kabulü bekleniyor.
Clock modülü: global 1 sn/15 dk, duraklat/devam, GET /clock; token yokken kapalı admin start/stop/spend uçları.
RunDemo: tüm onaylı varlıklar, zincir dışı pending Wh, ayrı fiyat projeksiyonu, tick SSE; 30 sn pencerede değişmez payload ve DuplicateReading uzlaştırması.
SpendLedger: kalıcı saatlik üst sınır ve belirsiz gönderim rezervleri; sınırda demo stop + SSE/log. Kayıt gaz bayrağı ve IP başına 5 kayıt/dk.
P3: scheduler DemoRunner portuna bağlı; MeController importu düzeldi. GasFunder zaten tek domain tanımı + application re-export; ikinci tanım yok.
Shared ekler opsiyoneldir; mevcut katı JSON fixture'lar korundu, yeni örnekler mocks/demo.ts içinde. Kaynak runner için ts-node moduleTypes uyumu eklendi.
Test: 20261205-133244-e97a (30 test, onion dahil); build 20261205-133343-f670; shared 20261205-132805-f523; kaynak yükleme 20261205-133325-37b4.
Canlı: iki pencere; 6 Produced, 6 PoolDeposit, 8 Consumed, 2 sertifika; arz 100500 → 147804 Wh. Kanıt: apps/api/evidence/testnet.json.
Kesin receipt maliyeti 0,2100362 MON; /admin/spend son saat/toplam 231771380000000000 wei (0,23177138 MON; belirsiz rezerv dahil), 0,5 MON altında.
Fiyat başlangıçtan kontrat tabanında 0,0004 MON/kWh: arz değişirken sabit kaldı; sayısal fiyat hareketi doğrulanmadı. Öngörülen arz HTTP üzerinden aktı.
Ham canlı koşu 20261205-132804-d0ef fiyat hareketi assertion'ında düştü; taban fiyat koşulu düzeltilerek aynı kanıt 20261205-133211-5576 ile geçti; yeni harcama yapılmadı.
Önceki hazırlık hataları: ts-node ESM yüklemesi ve kanıt sorgusunda reserved window sözcüğü; düzeltildi, başarısız test kayıtları korundu.
Canlı autoBuy başarısı doğrulanmadı (RPC/gönderim reddi); bekleyen payloadlar kalıcıdır. SSE tick birim testiyle, admin uçları gerçek HTTP testiyle doğrulandı.
Genel validate: kapsam dışı beş yetim belge nedeniyle başarısız (GPD1-duzeltme, GPD4-entegrasyon, GPD4-mimari, GPZ6 integration, packages/README); kırık link yok.
RokuOS: bu lane'de .roku-local/active.json yok; worker canlı kayıt yazmadı, senkron yöneticiye aittir.
Temizlik: bütün başlatılan süreçler kapandı; lsof -nP -iTCP:4100 -sTCP:LISTEN çıktısı boş. Pano gpd5-saat, step 3, bekliyor.

[API](../../apps/api/README.md) · [Kanıtlar](../../apps/api/evidence/README.md) · [Görev](../../tasks/GPD5.md)
