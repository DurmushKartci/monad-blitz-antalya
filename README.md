<div align="center">
  <img src="docs/readme/banner.svg" width="960" alt="Güneş Payı — Ortak çatının güneşi, herkesin payı. Güneş maskotu ve mavi gökyüzü." />

# Güneş Payı

**Topluluğunun güneş üretimini paylaş. Alım kuralını belirle. Tüketimini tek kullanımlık sertifikaya dönüştür.**

![Monad Testnet](https://img.shields.io/badge/Monad-Testnet-0E1B4D?style=flat-square)
![NestJS](https://img.shields.io/badge/API-NestJS-3D7BFF?style=flat-square)
![Next.js](https://img.shields.io/badge/Web-Next.js-0E1B4D?style=flat-square)
![Solidity](https://img.shields.io/badge/Kontrat-Solidity-FFC23D?style=flat-square)
![MCP](https://img.shields.io/badge/Claude-MCP-22A06B?style=flat-square)

[**Demoyu aç ↗**](https://gunespayi.zeynepsalan.com.tr) · [Zincirde incele ↗](https://testnet.monadvision.com/address/0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb) · [Yerel kurulum](#yerel-kurulum)

</div>

## Sorun

- Ortak çatının üretiminden kime ne düştüğünü takip etmek zor.
- Aynı enerji için birden fazla yeşil tüketim iddiasında bulunulabilir.
- Küçük üretici ve tüketici, paylaşımı ve alım kararlarını elle yönetmek zorunda kalır.

**Çözüm:** Güneş Payı; site, apartman ve sanayi toplulukları için bir enerji payı pazarıdır. Aynı kişi hem üretir hem tüketir. Üretimin seçilen kısmı ortak havuza girer; arz arttıkça fiyat düşer, azaldıkça yükselir. Alımlar kullanıcının fiyat ve bütçe sınırları içinde gerçekleşir. Tüketilen birimler yakılır; tekrar kullanılamayan bir sertifika kaydı oluşur. **Bu prototip fiziksel elektrik ticareti değil, pay ve sertifika muhasebesidir.**

## Nasıl çalışır?

```mermaid
flowchart LR
    P[Panel] --> U[Üretim]
    U --> H[Havuz]
    H --> F[Fiyat]
    F --> T[Tüketim noktası]
    T --> A[Otomatik alım]
    A --> S[Sertifika]
```

1. **Katıl:** E-posta ve şifreyle kaydol; testnet cüzdanın otomatik açılsın. Panelini ve ev, dükkân veya tesis bağlantını bir pazara bağla.
2. **Üret:** Simüle sayaç üretimi ölçer. Satış kuralın üretimin ne kadarının havuza gireceğini belirler; kalan pay cüzdanında durur.
3. **Paylaş:** Havuz fiyatı `referans fiyat × referans arz / mevcut arz` ile, taban ve tavan arasında oluşur. Satıcı geliri havuz payıyla orantılıdır.
4. **Al:** Elle al veya tavan fiyatını, günlük bütçeni ve tüketim/hedef modunu seç. Kontrat kural dışı otomatik alımı reddeder.
5. **Belgele:** Tüketimde mevcut enerji birimleri yakılır. Eksik miktar otomatik alımla karşılanabilir; alınan birimler sonraki tüketimde yakılır ve sertifikalaşır.

## Neden blockchain? Neden Monad?

**Zinciri çıkarırsak**, enerji payının sahipliği, havuz geliri, alım sınırları ve yakma kaydı tek işletmecinin veritabanına emanet kalır. Kontrat bunları herkesin inceleyebildiği ortak kurallara bağlar: aynı panelin aynı kayıt dilimi tekrar yazılamaz; yakılan birim yeniden satılamaz; otomasyon fiyat ve bütçe sınırını aşamaz. Sayaç verisinin fiziksel doğruluğu ise hâlâ güvenilen sayaç servisine bağlıdır.

**Monad**, EVM uyumu sayesinde Solidity ve Foundry ile bu küçük, sık işlemleri destekler. İlk **0,4 sn blok** referansı güncel mainnet ölçütü değildir; [resmî geliştirici kaynağı](https://github.com/monad-developers) artık **0,3 sn** bildiriyor. Testnet demo gecikmesini burada ölçülmüş bir hız olarak sunmuyoruz. Düşük ücretli işlem hedefi önemli olsa da sık sayaç yazımları toplam gaz maliyeti doğurur; bu yüzden demo **hibrittir**:

| Her saniye, zincir dışında | Toplu kayıt, zincirde |
|---|---|
| Simüle üretim ve tüketim; öngörülen arz ve fiyat; SSE canlı akışı | Üretim/tüketim toplamları; gerçek havuz fiyatı, paylar ve sertifikalar |
| **1 gerçek saniye = 15 demo dakikası** | Kullanıcının elle yaptığı işlemler toplu kayıt penceresini beklemez |

Zincirde **1 birim = 1 Wh**, ekranda kWh. Her sanal 15 dakikalık dilim ayrı zincir işlemi değildir. [S-16](decisions/S-16-hibrit-demo-saati.md) toplu modeli kurar; son [S-22](decisions/S-22-gaz-tasarrufu.md) kararı normalde **240 sn**, sunumda beş dakika boyunca **60 sn** mutabakat ve pazar başına **4 panel + 4 tüketim noktası** sınırı öngörür. Diğer kayıtlar sırada kalır. Bu çalışma ağacındaki API varsayılanı hâlâ **30 sn**; yayın ayarları ayrıca uygulanmalıdır.

## Mimari

```mermaid
flowchart LR
    W[Next.js SSR ve SSE] <-->|HTTP ve canlı akış| N[NestJS onion modülleri]
    N --> D[(PostgreSQL)]
    N <-->|İmzalı işlemler ve olaylar| K[Monad Testnet: GunesPayi]
    C[Claude] <--> M[MCP stdio]
    M -->|Salt okunur API araçları| N
```

- **Kimlik ve cüzdan:** bcrypt, JWT, şifreli emanetli testnet anahtarları.
- **Pazar, varlık ve ticaret:** panel/bağlantı kuralları, havuz, alım ve gelir.
- **Sayaç, otomasyon ve indeksleyici:** simülasyon, toplu yazım, zincir olaylarının PostgreSQL'e aktarılması.
- **Hesap, sertifika ve canlı akış:** SSR ilk veri, SSE güncellemeleri, sertifika sorguları.
- **MCP → Claude:** pazar, hesap, saat ve sertifika okuma; alım/satım yetkisi yok.

[API](apps/api/README.md) · [Web](apps/web/README.md) · [MCP](apps/mcp/README.md) · [Ortak veri sözleşmesi](packages/shared/README.md)

## Zincirde

**Monad Testnet · Chain ID `10143` · GunesPayi (ERC-1155)**

```text
0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb
```

[MonadVision ↗](https://testnet.monadvision.com/address/0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb) · [Monadscan: kaynak kodu ↗](https://testnet.monadscan.com/address/0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb#code)

Kaynak doğrulama yanıtları [depoda kayıtlıdır](contracts/verification.json): Monadscan “Pass - Verified”, MonadVision “Verified with perfect match”. Adres ve pazarların kaynağı: [deployment.json](packages/shared/abi/deployment.json).

| Demo pazarı | Kimlik |
|---|---|
| Güneşli Konut Sitesi | **3** |
| Antalya OSB | **5** |

İlk kurulumdaki pazar 1 ve 2 korunur; demo pazarları 3 ve 5'tir.

## Demoyu dene

**[gunespayi.zeynepsalan.com.tr ↗](https://gunespayi.zeynepsalan.com.tr)** — hedef yayın adresi; erişilebilirlik bu README tesliminde doğrulanmadı.

Pazarı aç → fiyat ve arzı izle → hesap oluştur → panel ve bağlantını yönet → alım kuralını belirle → tüketimden doğan sertifikayı incele. Demo açıkken bir gün **96 saniye** sürer. Zincir fiyatı ile saniyelik **öngörülen fiyat** ayrı gösterilir.

[S-21 kayıt deneyimi](decisions/S-21-demo-hesap-zenginlestirme.md): otomatik panel ve tüketim noktası, son **30 günlük simüle üretim, tüketim, alım ve sertifika geçmişi**. Bu geçmiş zincir işlemi değildir; sahte hash veya gezgin bağlantısı taşımaz. Bu çalışma ağacında kayıt zenginleştirmesi ve S-22 sunum modu henüz doğrulanmış özellik değildir; yukarıdaki süreler onaylı hedef ayarlardır.

## Yerel kurulum

Node.js 20+, PostgreSQL ve Foundry gerekir. Komutlar depo kökünden; API'nin zorunlu kimlik/şifreleme ve zincir ayarlarını [API rehberine](apps/api/README.md) göre yerel ortamında hazırla.

```sh
# Kontrat: bağımlılık ve kısa test (deploy yapmaz)
bash contracts/script/install-deps.sh
forge test --root contracts

# API: PostgreSQL çalışırken, ilk kurulumda
npm --prefix apps/api ci
createdb gunes_payi_dev
npm --prefix apps/api run seed
npm --prefix apps/api run start:dev
```

Ayrı terminallerde:

```sh
# Web: gerçek API ile (API_URL verilmezse mock modu)
npm --prefix apps/web install
API_URL=http://localhost:4100 npm --prefix apps/web run dev

# MCP: API'yi okuyan stdio sunucusu
npm --prefix apps/mcp ci
npm --prefix apps/mcp run build
GUNES_PAYI_API_URL=http://localhost:4100 npm --prefix apps/mcp start
```

Web: `http://localhost:4620` · API: `http://localhost:4100`. MCP için HTTP portu açılmaz. Seed ayrıca yerel `SEED_PASSWORD` ayarı ister. Ayrıntılar: [kontrat](contracts/README.md), [API](apps/api/README.md), [web](apps/web/README.md), [MCP / Claude bağlantısı](apps/mcp/README.md). `deploy/` bu çalışma ağacında henüz yok; [yayın adresi kararı](decisions/S-19-yayin-adresi.md) mevcut.

## Sınırlar ve sonraki adımlar

| Bugünkü prototip | Sonraki adım |
|---|---|
| Fiziksel elektrik satışı yerine pay ve sertifika muhasebesi | Düzenleyici çerçeveyle uyumlu kooperatif pilotları |
| Simüle sayaç, güvenilen sayaç/otomasyon servisleri | İmzalı akıllı sayaç ve fiziksel veri doğrulaması |
| Emanetli cüzdan, testnet MON; TL gösterimi temsili | Kullanıcının kendi cüzdanıyla imzalama |
| Üretim güvenliği denetimi ve gerçek para yok | Bağımsız güvenlik denetimi ve pilot doğrulaması |

Sertifikalar bu prototipin yakma kayıtlarıdır; resmî karbon kredisi veya fiziksel üretim doğrulaması değildir.

## Ekip

**[Durmuş Kartcı](https://github.com/DurmushKartci)** — teknik · **[Zeynep Salan](https://github.com/zeynepsalan)** — tasarım

Monad Blitz Antalya · **5 Aralık 2026**

---

<details>
<summary>Proje beyni · proje haritası ve ekip rehberleri</summary>

### Proje haritası

[Proje](PROJECT.md) · [Durum](STATUS.md) · [Proje kuralları](RULES.md) · [Agentlar](AGENTS.md) · [Claude](CLAUDE.md)

[Görevler](tasks/README.md) · [Kişiler](people/README.md) · [Planlar](plans/README.md) · [Backlog](BACKLOG.md) · [Kararlar](decisions/README.md)

[Uygulamalar](apps/README.md) · [Tasarım](design/README.md) · [Araştırma](research/README.md) · [Marketing](marketing/README.md) · Toplantılar · [Çıktılar](outputs/README.md)

[Orkestrasyon](orchestration/README.md) · [Roller](orchestration/roles/README.md) · [Ne nereye gider](orchestration/protocols/filing.md) · [GitHub](.github/README.md) · [Araçlar](scripts/README.md) · [Testler](tests/README.md)

[Şablonlar](templates/README.md) · [Beceriler](skills/README.md) · [Kimlik](.roku/README.md) · [Codex](.codex/README.md) · [Claude profilleri](.claude/README.md)

### Ekip ile çalışma

Normal Git clone mevcut projenin contributor/görev geçmişini korur. Yeni kişi [CONTRIBUTING](CONTRIBUTING.md) ile tanıtılır ve kendi RokuOS eşlemesini kurar. [Contributions](contributions/README.md) alanı ortak profilleri tutar; özel eşlemeler Git dışında kalır.

[Sistem kaydı](SYSTEMS.md) · [Agent kaynakları](.agents/README.md) · [Contributions](contributions/README.md) · [Takipler](followups/README.md) · [Arşiv](archive/README.md)


[README görselleri ve bağlantı kontrolü](docs/readme/README.md)

</details>
