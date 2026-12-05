'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { shortAddr } from '@/lib/format';
import { useSession } from '@/lib/session';
import '@/styles/vitrin.css';
import { CopyButton } from './CopyButton';
import { ExampleAccountMenu } from './ExampleAccountMenu';
import { Icon } from './Icon';
import { buttonClass } from './Button';

const NAV = [
  { href: '/', label: 'Ana sayfa' },
  { href: '/#nasil', label: 'Nasıl çalışır' },
  { href: '/pazarlar', label: 'Pazarlar' },
  { href: '/#sss', label: 'SSS' },
];

/**
 * Galerideki Header, landing hâli: gökyüzü üstünde cam efektli geniş hap çubuk (landing'de sabit, kaydırmaya göre gizlenir/gelir) (logo, hap menü, Giriş yap + Payımı gör).
 * Girişliyken sağ düğme "Hesabım". Mobilde tek satır: logo + hamburger + CTA.
 */
export function Header() {
  const { user, ready } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const landing = pathname === '/';
  // Menü açıkken arka plan kaydırması kilitlenir; Escape kapatır.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [open]);
  const openRef = useRef(open);
  openRef.current = open;
  // Landing'de header sabittir: aşağı kaydırınca gizlenir, yukarı kaydırınca (ya da en üstte) görünür.
  useEffect(() => {
    if (!landing) return;
    let last = window.scrollY, acc = 0;
    const onScroll = () => {
      const y = Math.max(0, window.scrollY), d = y - last;
      last = y;
      if (y <= 8 || openRef.current) { acc = 0; setHidden(false); return; }
      if (d === 0) return;
      acc = Math.sign(acc) === Math.sign(d) ? acc + d : d; // yön değişince eşik sıfırlanır
      if (acc > 8) setHidden(true);
      else if (acc < -8) setHidden(false);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [landing]);
  const cur = (h: string) => (h === '/' ? pathname === '/' : h === '/pazarlar' ? pathname.startsWith('/pazar') : false);
  return (
    <>
    {open && <div className="header__scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
    <header className={`header header--landing${landing ? ' header--fixed' : ''}${open ? ' is-open' : ''}${landing && hidden && !open ? ' is-hidden' : ''}`} onFocusCapture={() => setHidden(false)}>
      <Link className="header__logo" href="/" aria-label="Güneş Payı, ana sayfa">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo/gunes-payi-logo.svg" alt="Güneş Payı" width={137} height={36} />
      </Link>
      <nav aria-label="Ana menü" id="ana-menu">
        <ul className="header__nav">
          {NAV.map((n) => <li key={n.href}><Link href={n.href} aria-current={cur(n.href) ? 'page' : undefined}>{n.label}</Link></li>)}
        </ul>
      </nav>
      <div className="header__actions">
        {ready && user
          ? <Link className={buttonClass({ size: 'sm' })} href="/hesabim">Hesabım</Link>
          : <>
              <Link className={buttonClass({ variant: 'ghost', size: 'sm' }, 'hide-sm')} href="/giris">Giriş yap</Link>
              <Link className={buttonClass({ size: 'sm' })} href="/kayit">Payımı gör</Link>
            </>}
        <button className="btn btn--ghost btn--sm btn--icon header__burger" type="button" aria-label="Menü" aria-expanded={open} aria-controls="ana-menu" onClick={() => setOpen((o) => !o)}><Icon name={open ? 'x' : 'menu'} /></button>
      </div>
    </header>
    </>
  );
}

/**
 * Galerideki Header, uygulama hâli (dashboard.html üst barı): arama, canlı göstergesi, bildirim, kullanıcı avatarı ve menüsü.
 * Mobilde logo görünür; Otomasyon ve Ayarlar menüde.
 */
export function AppTopbar() {
  const { user, signOut } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  useEffect(() => setOpen(false), [pathname]);
  const first = user?.name.split(' ')[0] ?? '';
  return (
    <div className="topbar header--app">
      <Link className="topbar__logo" href="/" aria-label="Güneş Payı">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo/gunes-payi-isaret.svg" alt="" width={36} height={36} />
      </Link>
      <form className="search topbar__search" role="search" action="/pazarlar" method="get">
        <span className="search__icon" aria-hidden="true"><Icon name="search" /></span>
        <label className="sr-only" htmlFor="genel-ara">Pazar, panel, tüketim noktası, sertifika veya işlem ara</label>
        <input className="input" id="genel-ara" name="q" type="search" placeholder="Ara" autoComplete="off" />
        <input type="hidden" name="sekme" value="bende" />
      </form>
      <span className="live topbar__live">Canlı</span>
      <button className="btn btn--ghost btn--icon btn--sm" type="button" aria-label="Bildirimler, 2 yeni" onClick={() => router.push('/hesabim')}>
        <Icon name="bell" /><span className="topbar__dot" aria-hidden="true" />
      </button>
      {user && (
        <div className="menu-wrap" ref={wrap}>
          <button className="menu-trigger" type="button" style={{ minHeight: 40 }} aria-haspopup="menu" aria-expanded={open} aria-controls="hesap-menusu" onClick={() => setOpen((o) => !o)}>
            <span className="avatar avatar--sm avatar--gunes" aria-hidden="true">{first.charAt(0).toLocaleUpperCase('tr-TR')}</span>
            <span className="hide-sm">{first}</span><Icon name="down" size="sm" />
          </button>
          {open && (
            <ul className="menu menu--floating" id="hesap-menusu" role="menu">
              <li className="menu__head" role="none">
                <b>{user.name}</b>
                <div className="row small muted"><span className="mono" title={user.walletAddress}>{shortAddr(user.walletAddress)}</span><CopyButton value={user.walletAddress} /></div>
              </li>
              <li role="none"><Link className="menu__item" role="menuitem" href="/hesabim"><Icon name="user" />Hesabım</Link></li>
              <li role="none"><Link className="menu__item" role="menuitem" href="/hesabim/otomasyon"><Icon name="bolt" />Otomasyon</Link></li>
              <li role="none"><Link className="menu__item" role="menuitem" href="/hesabim/ayarlar"><Icon name="gear" />Ayarlar</Link></li>
              <li role="none"><ExampleAccountMenu variant="menu" /></li>
              <li role="none"><button className="menu__item menu__item--danger" role="menuitem" type="button" onClick={() => { signOut(); setOpen(false); router.push('/'); }}><Icon name="logout" />Çıkış yap</button></li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
