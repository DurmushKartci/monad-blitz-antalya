<!-- roku-record type=run id=GPD7 -->
# GPD7 — fiyat dinamiği
Görev / lane: GPD7 · lane/gpd7 · İstenen codex gpt-6.1-sol high; gerçek runtime model etiketi UNKNOWN.
Sonuç: BLOCKED — kod ve tohum hazır; 0,8 MON sınırı içinde dört pencere/fiyat hareketi/sertifika kabulü tamamlanamadı.
Teşhis: eth_call eski bağlantılarda BudgetLimit, ModeLimit ve InsufficientPool üretti; GPD5'in geçmiş tekil RPC hatasının kesin kökü bilinmiyor. Bu koşuda HTTP 429 ve bakiyeli cüzdanda gaz tahmini “insufficient balance” yeniden üretildi. Bakiyeye göre gaz tahmin tavanı, RPC hız sınırı/yedek ve zincirden rule/fiyat/UTC gün okuması eklendi; iki autoBuy başarılı.
Yeni pazarlar: 3 site, 5 osb; adres değişmedi. Yanlış enum ile oluşturduğum pazar 4 apartman olarak kaldı, filtre dışında (0,0166159 MON dahil).
Referans arz: günlük üretim × %80 × 30/56 gündüz dilimi → site 34368 Wh, OSB 20622 Wh; ref/floor/cap 0,001/0,0003/0,003 MON/kWh.
DEMO_MARKET_IDS veya deployment.demoMarkets listesi hem pazarları hem simülatör/otomasyonu sınırlar; eski varlıklar korunur.
Tohum dört kullanıcı için 3 yeni panel + 4 bağlantı açtı; Elif paneli OSB, Ayşe panelleri site; consumption, cap maxPrice, 0,02 MON bütçe/deposit. İdempotence kaynakta; ikinci seed canlı koşulmadı.
Saf tüketim fonksiyonu günlük üretimin %120'si, tür ağırlıkları ve sabah/akşam tepeleriyle; bakiyeyi önce kontrat yakar.
Canlı: 1 pencere / 7 okuma; Bought(isAuto=true) ×2; PriceChanged olayları yalnız tavanda 0,003 MON/kWh. Yükseliş/düşüş ve sertifika DOĞRULANMADI.
AutoBuy OSB: 0x2293fb53bf3fa1d118624d5b067930eaf3ad31c929406459265321bb4b27cf16 (6463 Wh).
AutoBuy site: 0x41e13371ca23d3573c565ce8b021b1fed9154819ee4fed102d7fae25fc943e54 (5729 Wh).
/admin/spend toplam/saat: 1,001603837940659027 MON; GPD5 tabanı 0,23177138 çıkarılınca GPD7 0,769832457940659027 MON (iki belirsiz rezerv dahil); limit gevşetilmedi.
Test: 20261205-135600-f395 — 34/34 (mimari dahil); build 20261205-135822-8aed. Tohum 135159-fc24; canlı kabul 135405-3787 DÜŞTÜ, kanıt kurtarma 135657-d21b yalnız teşhis.
Kanıt: [canlı](../../apps/api/evidence/gpd7-testnet.json), [pazarlar](../../apps/api/evidence/gpd7-markets.json). RPC 35 hatası toplu log okumasında çıktı; yeni kabul receipt'lerden toplar.
RokuOS: canlı kayıt/senkron bu worker'da doğrulanmadı; yöneticiye aktarım bekler. Push yapılmadı.
Temizlik: başlatılan tüm CLI/API süreçleri kapandı; lsof -nP -iTCP:4100 -sTCP:LISTEN boş.
