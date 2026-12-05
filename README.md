<div align="center">
  <img src="docs/readme/banner.svg" width="960" alt="Güneş Payı — Ortak çatının güneşi, herkesin payı. Güneş maskotu ve mavi gökyüzü." />

# Güneş Payı

Güneş Payı: aynı çatıyı paylaşan komşuların güneş enerjisini adil ve hilesiz paylaştığı, Monad üzerinde çalışan topluluk enerji pazarı.

[**Canlı demoyu aç ↗**](https://gunespayi.zeynepsalan.com.tr) · [**Zincirde incele ↗**](https://testnet.monadvision.com/address/0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb) · [**2 dakikada dene ↓**](#iki-dakikada-dene)

</div>

## 60 saniyede Güneş Payı

- **Sorun:** Ortak çatı santralinde kimin ne ürettiği ve aldığı belirsiz kalabiliyor; aynı enerji için yeşil enerji belgesi iki kez satılabiliyor.
- **Çözüm:** Üretilen enerji zincirde birimlerle temsil edilir. Ortak havuzda fiyat arz ve talebe göre kendiliğinden değişir; kullanıcı otomatik alım kuralı koyar. Tüketilen birimler yakılır ve aynı enerji için tekrar üretilemeyen yeşil sertifika oluşur.
- **Neden blockchain?** Aynı enerji birimi iki yerde olamaz; yakılan birim yeniden satılamaz veya sertifikalaştırılamaz. Alım kuralını sunucu bile aşamaz.
- **Neden Monad?** Her panelin üretimi düzenli olarak zincire yazılır; sık ve ucuz işlem gerekir. Monad'ın düşük ücretleri ve hızlı blokları bu paylaşımı mümkün kılar.

## Ekranlar

| Ana sayfa | Pazarlar | Pazar: canlı fiyat ve arz |
|---|---|---|
| ![Ana sayfa: Güneş Payı ve topluluk enerjisi](docs/readme/ekran-anasayfa.jpg) | ![Pazarlar: topluluğunun enerji pazarını seç](docs/readme/ekran-pazarlar.jpg) | ![Pazar: canlı fiyatı, arzı ve işlemleri izle](docs/readme/ekran-pazar.jpg) |

<a id="iki-dakikada-dene"></a>

## 2 dakikada dene

1. **[Canlı siteye gir](https://gunespayi.zeynepsalan.com.tr) → Kayıt ol.** E-posta ve şifre yeterli; testnet cüzdanın kendiliğinden açılır. Gerçek para kullanılmaz.
2. **Hesabını aç.** Otomatik olarak bir güneş paneli, bir tüketim noktası ve 30 günlük simüle geçmiş gelir.
3. **Pazarlar'dan bir pazar aç.** Canlı fiyatı ve arzı izle; **Hemen al** ile enerji al. Demo pazarları: **Güneşli Konut Sitesi (3)** ve **Antalya OSB (5)**.
4. **İşlemi doğrula.** İşlemindeki **Gezginde gör** bağlantısından zincir kaydını aç.
5. **Sertifikalar'a bak.** Tüketilen enerjinin yeşil sertifikasını gör. Yeni alımın sertifikası, enerji tüketilip zincire kaydedilince oluşur.

**Demo saati hızlıdır: 1 gerçek saniye = 15 demo dakikası.** Saniyelik akışla zincire toplu kayıt aynı anda gerçekleşmez. 30 günlük simüle geçmiş zincir işlemi değildir; gezgin bağlantısı taşımaz.

## Nasıl çalışır?

**Panel üretir ve satar; tüketim noktası kullanır ve alır.** Aynı kişi hem üretici hem tüketici olabilir.

```mermaid
flowchart LR
    P[Panel üretir] --> H[Ortak satış havuzu]
    H --> F[Arza göre fiyat]
    F --> A[Elle veya kuralla alım]
    A --> T[Tüketim noktası kullanır]
    T --> Y[Enerji birimleri yakılır]
    Y --> S[Yeşil sertifika]
```

## Teknik özet

**Solidity + Foundry · NestJS + PostgreSQL + TypeORM (onion mimari) · Next.js SSR + SSE · Claude MCP**

```mermaid
flowchart LR
    W[Next.js SSR ve SSE] <-->|HTTP ve canlı akış| N[NestJS onion modülleri]
    N --> D[(PostgreSQL)]
    N <-->|İmzalı işlemler ve olaylar| K[Monad Testnet: GunesPayi]
    C[Claude] <--> M[MCP stdio]
    M -->|Salt okunur API araçları| N
```

**Monad Testnet · Chain ID `10143` · GunesPayi (ERC-1155)**

```text
0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb
```

[Kontratı zincirde incele](https://testnet.monadvision.com/address/0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb) · [Doğrulanmış kaynak kodu](https://testnet.monadscan.com/address/0x3a36892fa4c8814294e4b4a7d3d00785639ed0fb#code)

Adres ve demo pazarları: [deployment.json](packages/shared/abi/deployment.json). Kaynak doğrulama sonuçları: [verification.json](contracts/verification.json). Zincirde **1 birim = 1 Wh**, arayüzde **kWh** gösterilir.

<details>
<summary>Teknik ayrıntılar · modüller, yerel kurulum ve yayın</summary>

### Modüller

- **Kimlik ve cüzdan:** e-posta/şifre, JWT, şifreli emanetli testnet anahtarları.
- **Pazar ve ticaret:** panel ve tüketim noktası kuralları, havuz, alım ve satıcı geliri.
- **Sayaç ve otomasyon:** simülasyon, toplu zincir kaydı, zincir olaylarının PostgreSQL'e aktarılması.
- **Hesap ve sertifika:** SSR ile ilk veri, SSE ile canlı güncellemeler ve sertifika sorguları.
- **Claude MCP:** pazar, hesap, saat ve sertifika okuma araçları; işlem yapma yetkisi yoktur.

### Yerel kurulum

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

Web: `http://localhost:4620` · API: `http://localhost:4100`. MCP için HTTP portu açılmaz. Seed ayrıca yerel `SEED_PASSWORD` ayarı ister. Ayrıntılar: [kontrat](contracts/README.md), [API](apps/api/README.md), [web](apps/web/README.md), [MCP / Claude bağlantısı](apps/mcp/README.md).

### Yayın ve alt rehberler

PostgreSQL, API ve web Docker Compose ile, Nginx Proxy Manager arkasında sunulur. Kurulum ve TLS adımları: [yayın rehberi](deploy/README.md).

[Kontrat](contracts/README.md) · [API](apps/api/README.md) · [Web](apps/web/README.md) · [MCP / Claude bağlantısı](apps/mcp/README.md) · [Ortak veri sözleşmesi](packages/shared/README.md)

</details>

## Dürüst sınırlar

- Prototip **testnet'te** çalışır; sayaç ve **30 günlük geçmiş simüledir**. Geçmiş kayıtlar zincir işlemi değildir.
- Cüzdanlar **emanetlidir**; ödemeler testnet MON ile yapılır, TL gösterimi temsilidir.
- Sistem **pay ve sertifika muhasebesidir**; fiziksel elektrik ticareti yapmaz. Sertifikalar resmî karbon kredisi değildir.
- Saniyelik akış zincir dışında hesaplanır; maliyeti azaltmak için zincire **birkaç dakikada bir toplu kayıt** yapılır. Fiziksel üretimin doğruluğu sayaç verisine bağlıdır.

## Yol haritası

- İmzalı akıllı sayaç verisi.
- Kullanıcının kendi cüzdanıyla işlem imzalaması.
- Enerji kooperatifleri ve organize sanayi bölgelerinde pilot uygulama.

## Ekip

**[Durmuş Kartcı (@DurmushKartci)](https://github.com/DurmushKartci)** — teknik · **[Zeynep Salan (@zeynepsalan)](https://github.com/zeynepsalan)** — tasarım

Monad Blitz Antalya · **5 Aralık 2026**

---

<details>
<summary>Proje beyni · proje haritası ve ekip rehberleri</summary>

### Proje haritası

[Proje](PROJECT.md) · [Durum](STATUS.md) · [Proje kuralları](RULES.md) · [Agentlar](AGENTS.md) · [Claude](CLAUDE.md)

[Görevler](tasks/README.md) · [Kişiler](people/README.md) · [Planlar](plans/README.md) · [Backlog](BACKLOG.md) · [Kararlar](decisions/README.md)

[Uygulamalar](apps/README.md) · [Tasarım](design/README.md) · [Araştırma](research/README.md) · [Marketing](marketing/README.md) · Toplantılar · [Çıktılar](outputs/README.md)

[Orkestrasyon](orchestration/README.md) · [Roller](orchestration/roles/README.md) · [Ne nereye gider](orchestration/protocols/filing.md) · [GitHub](.github/REHBER.md) · [Araçlar](scripts/README.md) · [Testler](tests/README.md)

[Şablonlar](templates/README.md) · [Beceriler](skills/README.md) · [Kimlik](.roku/README.md) · [Codex](.codex/README.md) · [Claude profilleri](.claude/README.md)

### Ekip ile çalışma

Normal Git clone mevcut projenin contributor/görev geçmişini korur. Yeni kişi [CONTRIBUTING](CONTRIBUTING.md) ile tanıtılır ve kendi RokuOS eşlemesini kurar. [Contributions](contributions/README.md) alanı ortak profilleri tutar; özel eşlemeler Git dışında kalır.

[Sistem kaydı](SYSTEMS.md) · [Agent kaynakları](.agents/README.md) · [Contributions](contributions/README.md) · [Takipler](followups/README.md) · [Arşiv](archive/README.md)


[README görselleri ve bağlantı kontrolü](docs/readme/README.md)

</details>
