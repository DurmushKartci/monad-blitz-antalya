import Link from 'next/link';
import { isMockServer } from '@/lib/server-api';
import { Banner } from '@/components/Banner';
import { Badge } from '@/components/Badge';
import { buttonClass } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Header } from '@/components/Header';
import { Reveal } from '@/components/Reveal';
import { HesapVeCanli, HeroKartlari, IstatistikSeridi } from './LandingLive';
import { HeroKoreografi, HERO_ILK_STIL } from '@/components/vitrin/HeroKoreografi';
import '@/styles/vitrin.css';

const ADIMLAR = [
  ['Üret', 'Panelin sayacı her 15 dakikada ürettiğin kWh\'i bildirir; her kWh zincirde bir enerji birimi olur.', '15 dk'],
  ['Havuza düş, fiyat oluşsun', 'Satış kuralına göre üretimin bir kısmı havuza girer; arz arttıkça fiyat düşer, azaldıkça yükselir.', 'Eğri'],
  ['Al ya da yak', 'Komşundan al ya da tüketimin kadar yak; yakılan her kWh bir kez kullanılır ve sertifikaya dönüşür.', 'Sertifika'],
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
  const mock = isMockServer();
  return (
    <div className="landing">
      <Header />
      <div className="hero-wrap">
        <section className="hero" aria-labelledby="baslik">
          {/* GPZ13: başlangıç gizliliğini ilk boyamadan önce kuran satır içi betik; JS kapalıyken çalışmaz → içerik görünür kalır. */}
          <script dangerouslySetInnerHTML={{ __html: HERO_ILK_STIL }} />
          <HeroKoreografi />
          <div className="hero__sol">
          <div className="hero__inner">
            <div className="hg hg--rozet" style={{ ['--i' as string]: 0 }}><Badge tone="uretim">Ortak çatı güneş santrali</Badge></div>
            <h1 className="display hero__title hg" style={{ ['--i' as string]: 1 }} id="baslik">Çatının güneşi, herkesin payı.</h1>
            <p className="hero__sub hg" style={{ ['--i' as string]: 2 }}>Çatıda üretilen her kWh zincirde sayılır; payını havuza bırak, fiyat kendiliğinden oluşsun, yeşil sertifikaya çevir.</p>
            <div className="row cta-row hg" style={{ ['--i' as string]: 3 }}>
              <Link className={buttonClass({ size: 'lg' })} href="/kayit">Payımı gör</Link>
              <Link className={buttonClass({ variant: 'secondary', size: 'lg' })} href="/pazarlar">Pazarı gör</Link>
            </div>
            <div className="hero-checks hg" style={{ ['--i' as string]: 4 }}><span>Cüzdan kendiliğinden açılır</span><span>Gerçek para yok</span><span>Zincirde doğrulanır</span></div>
          </div>
          <HeroKartlari />
          </div>
          <div className="hero__sahne hg hg-sahne" style={{ ['--i' as string]: 7 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero__binalar" src="/sahne/hero-binalar.png" alt="Konut sitesinin çatısında güneş panelleri olan üç bina" width={1536} height={1024} fetchPriority="high" />
            <svg className="hero__isik hg hg-sahne" style={{ ['--i' as string]: 9 }} viewBox="0 0 860 700" aria-hidden="true" focusable="false">
              <circle className="isik" cx="740" cy="95" r="11" style={{ ['--dx' as string]: '-10px', ['--dy' as string]: '235px', ['--d' as string]: '0s' }} />
              <circle className="isik" cx="740" cy="95" r="9" style={{ ['--dx' as string]: '-105px', ['--dy' as string]: '150px', ['--d' as string]: '1.4s' }} />
              <circle className="isik" cx="740" cy="95" r="10" style={{ ['--dx' as string]: '-470px', ['--dy' as string]: '95px', ['--d' as string]: '2.8s' }} />
              <circle className="isik" cx="740" cy="95" r="8" style={{ ['--dx' as string]: '-120px', ['--dy' as string]: '165px', ['--d' as string]: '4.2s' }} />
            </svg>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero__gunes hg hg-sahne" style={{ ['--i' as string]: 8 }} src="/assets/maskot/gunes.svg" alt="" width={112} height={112} />
          </div>
        </section>
      </div>

      <IstatistikSeridi />

      <HesapVeCanli />

      <section className="section section--tight" aria-labelledby="neden-b">
        <div className="container">
          <Reveal className="section__head"><span className="badge">Neden Güneş Payı</span><h2 className="h1" id="neden-b">Ortak çatıda herkesin payı kanıtlı.</h2></Reveal>
          <div className="feat-grid">
            <Reveal as="article" className="card feat-card">
              <div className="feat-top"><span className="icon-tile icon-tile--gece"><Icon name="copy" /></span><Icon name="arrow" size="sm" /></div>
              <h3 className="h3">Çift sayım yok</h3><p className="small muted">Her kWh tek bir kayıttır; yakıldığında bir daha sayılamaz.</p>
              {mock && <div className="feat-vis"><div className="row row--between"><span>Üretilen</span><b>12,0 kWh</b></div><div className="meter"><span style={{ ['--p' as string]: '100%' }} /></div><div className="row row--between"><span>Yakılan</span><b>4,5 kWh</b></div><div className="meter meter--yaprak"><span style={{ ['--p' as string]: '38%' }} /></div></div>}
            </Reveal>
            <Reveal as="article" className="card feat-card" delay={80}>
              <div className="feat-top"><span className="icon-tile icon-tile--gunes"><Icon name="shield" /></span><Icon name="arrow" size="sm" /></div>
              <h3 className="h3">Kural kontratta</h3><p className="small muted">Satış ve alım kuralların zincire yazılır; yönetici değiştiremez.</p>
              {mock && <div className="feat-vis"><div className="chips"><span className="badge badge--uretim">Sat %70</span><span className="badge">En az 0,40 MON</span><span className="badge badge--basari">Onaylı</span></div><span className="small muted">Kuralı sen değiştirirsin, işlem zincirde görünür.</span></div>}
            </Reveal>
            <Reveal as="article" className="card feat-card" delay={160}>
              <div className="feat-top"><span className="icon-tile icon-tile--yaprak"><Icon name="leaf" /></span><Icon name="arrow" size="sm" /></div>
              <h3 className="h3">Yeşil sertifika</h3><p className="small muted">Yaktığın her kWh herkesin doğrulayabildiği bir sertifikaya dönüşür.</p>
              {mock && <div className="feat-vis"><div className="row row--between"><span className="badge badge--sertifika">Yeşil sertifika</span><span className="mono">GP-2026-0001</span></div><span className="small muted">Köken pazar, paneller ve yakma kaydı zincirden okunur.</span></div>}
            </Reveal>
          </div>
        </div>
      </section>

      <section className="section section--tight" id="nasil" aria-labelledby="nasil-b">
        <div className="container">
          <Reveal className="how-big">
            <div className="how-big__top">
              <div style={{ display: 'grid', gap: 'var(--s-3)', justifyItems: 'start' }}>
                <span className="badge badge--uretim">Nasıl çalışır</span>
                <h2 className="h1 how-big__title" id="nasil-b">Güneşten sertifikaya üç adım.</h2>
                <p>Sayaçtan zincire, havuzdan cüzdana: sen yalnız kuralını koyarsın, gerisini sistem yürütür.</p>
                <Link className={buttonClass({})} href="/kayit">Payımı gör</Link>
              </div>
              {mock && <div className="how-app" aria-hidden="true">
                <div><span className="label-mono">Üretim · bugün</span><div className="balance balance--sm">4,2<span className="unit">kWh</span></div><div className="minibar">{[8, 20, 38, 58, 80, 100, 92, 70, 44, 22, 8].map((v, i) => <i key={i} style={{ height: `${v}%` }} className={i === 5 ? 'is-now' : undefined} />)}</div></div>
                <div><span className="label-mono">Çekilebilir gelir</span><div className="balance balance--sm">3,00<span className="unit">MON</span></div><p className="small">≈ ₺7,50 · temsili</p><span className="badge badge--sertifika">Sertifika hazır</span></div>
              </div>}
            </div>
            <ol className="how-steps how-list">
              {ADIMLAR.map(([b, m, t], i) => <li key={b} className="how__step"><div className="row row--between"><span className="how__no">{i + 1}</span><span className="label-mono" style={{ color: 'var(--gok-2)' }}>{t}</span></div><h3 className="h3">{b}</h3><p>{m}</p></li>)}
            </ol>
          </Reveal>
        </div>
      </section>

      <section className="section section--tight" id="sinirlar" aria-label="Sınırlar">
        <div className="container">
          <Reveal><Banner tone="uyari" title="Sınırlar açıkça burada">İlk sürüm pay ve sertifika muhasebesidir; fiziksel elektrik ticareti değildir. Faturanı ya da şebeke ilişkini değiştirmez. Fiyatlar MON cinsindendir, TL karşılığı yalnız bilgi içindir.</Banner></Reveal>
        </div>
      </section>

      <section className="section section--tight" id="pazarlar" aria-labelledby="pazarlar-b">
        <div className="container">
          <Reveal className="section__head"><span className="label-mono">Pazar türleri</span><h2 className="h1" id="pazarlar-b">Her ortak çatıya bir pazar.</h2></Reveal>
          <div className="grid grid--4">
            {TURLER.map((t, i) => {
              const inner = (<><span className={`icon-tile${'gunes' in t ? ' icon-tile--gunes' : ''}`}><Icon name={t.ikon} /></span><h3 className="h3">{t.ad}</h3><p className="small muted">{t.metin}</p><span className="badge">{t.rozet}</span></>);
              return 'href' in t
                ? <Reveal key={t.ad} delay={i * 80}><Link className="card market-card market-link" href={t.href}>{inner}</Link></Reveal>
                : <Reveal key={t.ad} delay={i * 80}><article className="card market-card">{inner}</article></Reveal>;
            })}
          </div>
        </div>
      </section>

      <section className="section section--soft" id="sss" aria-labelledby="sss-b">
        <div className="container">
          <Reveal><h2 className="h1" id="sss-b" style={{ marginBottom: 'var(--s-4)' }}>Sık sorulanlar</h2></Reveal>
          <Reveal className="faq">
            {SSS.map(([s, c], i) => <details key={s} open={i === 0}><summary>{s}</summary><p>{c}</p></details>)}
          </Reveal>
        </div>
      </section>

      <section className="section" aria-label="Demoyu aç">
        <div className="container">
          <Reveal className="cta">
            <div><h2 className="h1">Payını üç saniyede gör.</h2><p>E-postanla kaydol, cüzdanın kendiliğinden açılsın.</p></div>
            <Link className={buttonClass({ size: 'lg' })} href="/kayit">Payımı gör</Link>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
