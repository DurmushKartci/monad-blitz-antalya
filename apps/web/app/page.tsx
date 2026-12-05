import Link from 'next/link';
import { Banner } from '@/components/Banner';
import { Badge } from '@/components/Badge';
import { buttonClass } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { CanliBolum, HeroKartlari } from '@/components/vitrin/LandingCanli';
import '@/styles/vitrin.css';

const ADIMLAR = [
  ['Üret', 'Çatıdaki panelin sayacı her 15 dakikada kaç kWh ürettiğini bildirir; her kWh zincirde bir enerji birimi olarak basılır.'],
  ['Havuza düş', 'Satış kuralına göre, örneğin üretimin %70\'i pazarın havuzuna girer; kalanı sende durur.'],
  ['Fiyat oluşur', 'Havuzda arz arttıkça fiyat düşer, azaldıkça yükselir. Herkes aynı eğriyi görür.'],
  ['Al ya da yak', 'Komşundan al, ya da kendi tüketimin kadar yak; yakılan her kWh bir kez kullanılır ve sertifikaya dönüşür.'],
] as const;

const TURLER = [
  { ad: 'Site', ikon: 'sun', gunes: true, metin: 'Ortak çatı santrali, daire payları. Güneşli Konut Sitesi canlı demoda.', rozet: 'Güneşli Konut Sitesi', href: '/pazar/gunesli' },
  { ad: 'Apartman', ikon: 'building', metin: 'Birkaç daire, tek çatı, yöneticisiz basit paylaşım.', rozet: 'apartman' },
  { ad: 'Fabrika', ikon: 'factory', metin: 'Çatı üretimini vardiya tüketimiyle eşleştirir, sertifikayı müşterisine gösterir.', rozet: 'fabrika' },
  { ad: 'Sanayi (OSB)', ikon: 'users', metin: 'Sanayi bölgesinde onlarca firma, tek pazar, ortak fiyat eğrisi. Antalya OSB canlı demoda.', rozet: 'Antalya OSB', href: '/pazar/antalya-osb' },
] as const;

const SSS = [
  ['Gerçek elektrik mi alıp satıyorum?', 'Hayır. İlk sürüm pay ve sertifika muhasebesidir; fiziksel elektrik ticareti değildir. Fatura ve şebeke ilişkin aynı kalır.'],
  ['Para yatırmam gerekiyor mu?', 'Demo Monad testnet\'te çalışır; MON bu ağda değersizdir. Kaydolunca cüzdanına gaz için küçük bir miktar gönderilir. Gerçek para gerekmez.'],
  ['Cüzdanım yoksa kullanabilir miyim?', 'Evet. E-posta ve şifreyle kaydolursun; sana otomatik bir testnet cüzdanı açılır. Bu cüzdan emanetlidir ve yalnız demo içindir.'],
  ['Sertifikayı kim doğrular?', 'Herkes. Sertifika sayfası herkese açıktır; köken pazar, paneller ve yakma kaydı zincirden okunur.'],
  ['Fiyat nasıl belirleniyor?', 'Pazarın havuzundaki arza bağlı bir eğriyle. Arz arttıkça fiyat düşer, azaldıkça yükselir; taban ve tavanı pazar belirler.'],
] as const;

export default function Home() {
  return (
    <div className="landing">
      <div className="container hero-wrap">
        <section className="hero" aria-labelledby="baslik">
          <div className="hero__inner">
            <Badge tone="uretim">Ortak çatı güneş santrali</Badge>
            <h1 className="display hero__title" id="baslik">Çatının güneşi, herkesin payı.</h1>
            <p className="hero__sub">Sitenin çatısında üretilen her kWh zincirde sayılır; payını havuza bırak, fiyat kendiliğinden oluşsun, yeşil sertifikaya çevir.</p>
            <div className="row cta-row">
              <Link className={buttonClass({ size: 'lg' })} href="/pazarlar">Pazarı gör</Link>
              <Link className={buttonClass({ variant: 'secondary', size: 'lg' })} href="/kayit">Kayıt ol</Link>
            </div>
          </div>
          <div className="hero__sahne">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero__binalar" src="/sahne/hero-binalar.png" alt="Konut sitesinin çatısında güneş panelleri olan üç bina" width={1536} height={1024} fetchPriority="high" />
            <svg className="hero__isik" viewBox="0 0 860 700" aria-hidden="true" focusable="false">
              <circle className="isik" cx="740" cy="95" r="11" style={{ ['--dx' as string]: '-10px', ['--dy' as string]: '235px', ['--d' as string]: '0s' }} />
              <circle className="isik" cx="740" cy="95" r="9" style={{ ['--dx' as string]: '-105px', ['--dy' as string]: '150px', ['--d' as string]: '1.4s' }} />
              <circle className="isik" cx="740" cy="95" r="10" style={{ ['--dx' as string]: '-470px', ['--dy' as string]: '95px', ['--d' as string]: '2.8s' }} />
              <circle className="isik" cx="740" cy="95" r="8" style={{ ['--dx' as string]: '-120px', ['--dy' as string]: '165px', ['--d' as string]: '4.2s' }} />
            </svg>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero__gunes" src="/assets/maskot/gunes.svg" alt="" width={112} height={112} />
          </div>
          <HeroKartlari />
        </section>
      </div>

      <CanliBolum />

      <section className="section" aria-labelledby="sorun">
        <div className="container">
          <div className="section__head">
            <span className="label-mono">Sorun</span>
            <h2 className="h1" id="sorun">Ortak çatıda kimse kimin payını bilmiyor.</h2>
            <p className="lead">Üretim tek sayaçta toplanır, paylaşım yıl sonunda tahmini bir tabloyla yapılır. Kimse neyin kime ait olduğunu kanıtlayamaz.</p>
          </div>
          <div className="grid grid--3">
            {[['copy', 'Çift sayım', 'Aynı kWh hem siteye hem daireye, hem de yeşil enerji beyanına yazılabilir. Birimi bir kez sayan bir kayıt yok.'],
              ['search', 'Şeffaf olmayan paylaşım', 'Yönetici tablosu "güven bana" der. Payının nasıl hesaplandığını görmek ve itiraz etmek için elinde veri yok.'],
              ['leaf', 'Kanıtlanamayan "yeşil"', 'Bir kurum "yeşil enerji kullandım" dese bile, hangi kWh\'in, ne zaman, kimin için yakıldığını kimse doğrulayamaz.']].map(([ik, b, m]) => (
              <article key={b} className="card card--soft feature">
                <span className="icon-tile icon-tile--gece"><Icon name={ik} size="lg" /></span>
                <h3 className="h3">{b}</h3><p>{m}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--tight" id="nasil" aria-labelledby="nasil-b">
        <div className="container">
          <div className="card card--data how-panel">
            <span className="label-mono">Nasıl çalışır</span>
            <h2 className="h1 how-panel__title" id="nasil-b">Dört adımda güneşten sertifikaya.</h2>
            <ol className="how how-list">
              {ADIMLAR.map(([b, m], i) => <li key={b} className="how__step"><span className="how__no">{i + 1}</span><h3 className="h3">{b}</h3><p>{m}</p></li>)}
            </ol>
          </div>
        </div>
      </section>

      <section className="section section--tight" id="sinirlar" aria-label="Sınırlar">
        <div className="container">
          <Banner tone="uyari" title="Sınırlar açıkça burada">İlk sürüm pay ve sertifika muhasebesidir; fiziksel elektrik ticareti değildir. Faturanı ya da şebeke ilişkini değiştirmez. Fiyatlar MON cinsindendir, TL karşılığı yalnız bilgi içindir.</Banner>
        </div>
      </section>

      <section className="section section--soft" aria-labelledby="neden">
        <div className="container">
          <div className="section__head">
            <span className="label-mono">Neden blockchain ve Monad</span>
            <h2 className="h1" id="neden">Herkesin baktığı tek defter.</h2>
            <p className="lead">Defteri bir kişi tutarsa güven o kişidedir. Zincirde kayıt herkesin elindedir ve sonradan değiştirilemez.</p>
          </div>
          <div className="grid grid--3">
            {[['shield', 'Bir kWh, bir kez', 'Her birim tek bir kayıttır; yakıldığında bir daha kullanılamaz. Çift sayım teknik olarak mümkün olmaz.'],
              ['cube', 'Saniyeler içinde kesinleşir', 'Monad hızlı kesinleşme ve düşük işlem ücreti için seçildi; küçük, sık işlemler (günlük kWh) buna uygun. Demo testnet\'tedir.'],
              ['wallet', 'Cüzdan seni beklemez', 'Kaydolunca sana otomatik bir testnet cüzdanı açılır; cüzdan kurmadan başlarsın. Demoda anahtar sunucuda saklanır (emanetli).']].map(([ik, b, m]) => (
              <article key={b} className="card feature"><span className="icon-tile icon-tile--gunes"><Icon name={ik} size="lg" /></span><h3 className="h3">{b}</h3><p>{m}</p></article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="pazarlar" aria-labelledby="pazarlar-b">
        <div className="container">
          <div className="section__head">
            <span className="label-mono">Pazar türleri</span>
            <h2 className="h1" id="pazarlar-b">Her ortak çatıya bir pazar.</h2>
          </div>
          <div className="grid grid--4">
            {TURLER.map((t) => {
              const inner = (<><span className={`icon-tile${'gunes' in t ? ' icon-tile--gunes' : ''}`}><Icon name={t.ikon} size="lg" /></span><h3 className="h3">{t.ad}</h3><p className="small muted">{t.metin}</p><span className="badge">{t.rozet}</span></>);
              return 'href' in t
                ? <Link key={t.ad} className="card market-card market-link" href={t.href}>{inner}</Link>
                : <article key={t.ad} className="card market-card">{inner}</article>;
            })}
          </div>
        </div>
      </section>

      <section className="section section--soft" id="sss" aria-labelledby="sss-b">
        <div className="container">
          <h2 className="h1" id="sss-b" style={{ marginBottom: 'var(--s-6)' }}>Sık sorulanlar</h2>
          <div className="faq">
            {SSS.map(([s, c], i) => <details key={s} open={i === 0}><summary>{s}</summary><p>{c}</p></details>)}
          </div>
        </div>
      </section>

      <section className="section" aria-label="Demoyu aç">
        <div className="container">
          <div className="cta">
            <div><h2 className="h1">Payını üç saniyede gör.</h2><p>E-postanla kaydol, cüzdanın kendiliğinden açılsın.</p></div>
            <Link className={buttonClass({ size: 'lg' })} href="/kayit">Kayıt ol</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
