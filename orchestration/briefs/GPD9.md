<!-- roku-record type=brief id=GPD9 -->
# Lane brief

Görev: GPD9 — Güneş Payı MCP sunucusu (plan P-02, L3): Claude'un (Claude Code / Claude Desktop) pazarı, anlık ve öngörülen fiyatı, demo saatini, kullanıcının hesap özetini ve sertifikaları sade Türkçe ile sorgulayabilmesi.
Rol: yazar (implementer). Model: codex gpt-6.1-sol, medium. Workspace: .worktrees/lane-gpd9 (lane/gpd9, main'den).
İzinli yollar: apps/mcp/ (yeni), apps/README.md (tek satır), .mcp.json (proje kökü; yalnız yerel geliştirme için bu sunucuyu tanımlar, gizli değer içermez), test kayıtları. Yasak: apps/api, apps/web, packages/ (yalnız oku ve tipleri import et), contracts/, design/, scripts/, kayıt dosyaları.
Otorite: packages/shared (src/api.ts API_ROUTES ve tipleri, price.ts, events.ts), apps/api/README.md (uçlar), plans/P-02 ("MCP araçları" satırı), S-14 mimari dili (MCP küçük olduğu için tek katmanlı yeterli ama araçlar ince, HTTP istemcisi ayrı dosya), S-16 (chainPrice ve projectedPrice ayrı).

Kapsam:
- TypeScript, `@modelcontextprotocol/sdk`, stdio taşıması; `npm --prefix apps/mcp run build` ve `start`. Backend adresi env `GUNES_PAYI_API_URL` (varsayılan http://localhost:4102). Kullanıcıya özel araçlar için env `GUNES_PAYI_EMAIL` ve `GUNES_PAYI_PASSWORD` verilirse /auth/login ile JWT alınır (şifre log'a, araç çıktısına yazılmaz); verilmezse yalnız herkese açık araçlar çalışır.
- Araçlar (Türkçe açıklamalı, girdi şemalı, çıktı sade Türkçe metin + yapılandırılmış veri):
  - `pazarlari_listele`: demo pazarları, tür, zincir fiyatı ve öngörülen fiyat, havuz arzı (kWh).
  - `pazar_ozeti` (pazar no): fiyat, arz, son 24 demo saatinin en düşük/en yüksek fiyatı ve saati, son işlemler (gezgin bağlantılı).
  - `demo_saati`: demo zamanı, gün, çalışıyor mu, sonraki zincir kaydına kalan saniye.
  - `hesabim` (giriş gerekli): paneller, bağlantılar, pazar başına bakiye, bekleyen üretim/tüketim, çekilebilir gelir, kurallar.
  - `sertifika_dogrula` (no): sertifika gerçek mi, köken pazar, kWh, yakma işlemi bağlantısı; yoksa "bulunamadı".
  - `kurallari_acikla` (bağlantı ya da panel no, giriş gerekli): satış/alım kuralını ve "sunucu bile aşamaz" garantisini sade dille anlatır.
  - `ne_zaman_alayim` (pazar no): öngörülen fiyat eğrisine bakıp bugünkü en ucuz demo saatini önerir (yatırım tavsiyesi değil, testnet notu).
- Yazma aracı YOK (alım/satış MCP'den yapılmaz; bilinçli karar, README'de yaz).
- `apps/mcp/README.md`: kurulum, Claude Code'a ekleme (`claude mcp add gunes-payi -- node apps/mcp/dist/index.js` ve env), araç listesi, örnek sorular ("Güneşli Konut pazarında şu an fiyat ne?", "Sertifika 3 gerçek mi?").
Testler (blitz): sahte HTTP sunucusuyla (Node http, ağsız) her aracın çıktısı; bir de çalışan yerel backend 4102'ye karşı `pazarlari_listele` ve `demo_saati` (backend kapalıysa bu iki test açık hatayla atlanmaz, raporda belirt). Komut: `python3 scripts/core/test_kaydi.py --amac "MCP araçları" -- npm --prefix apps/mcp test`. Build geçer.
Temizlik: başlattığın süreçleri kapat.
Teslim: commit'ler "GPD9: ..." + Co-Authored-By; rapor orchestration/runs/GPD9.md (≤ 15 satır). Push yapma. Süre hedefi 25 dk.
İzleme: worker `gpd9-mcp`; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpd9-mcp --task GPD9 --model "gpt-6.1-sol" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`.
Sabit kurallar oturumun başındaki `[Roku Project]` notundadır.

[Worker](../roles/worker.md) · [İş akışı](../protocols/workflow.md) · [Güvenlik](../protocols/safety.md)
