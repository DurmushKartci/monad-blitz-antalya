'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { MonAmount } from '@gunes-payi/shared';
import { formatMon4, shortAddr } from '@/lib/format';
import { useSession } from '@/lib/session';
import '@/styles/vitrin.css';
import { Badge } from './Badge';
import { CopyButton } from './CopyButton';
import { ExampleAccountMenu } from './ExampleAccountMenu';
import { Icon } from './Icon';
import { buttonClass } from './Button';

const NAV = [
  { href: '/pazarlar', label: 'Pazarlar' },
  { href: '/hesabim', label: 'Hesabım' },
];

/**
 * Üst çubuk. Girişsiz: Giriş yap / Kayıt ol. Girişli: ad menüsü (kısa cüzdan adresi + kopyala, MON bakiyesi, Çıkış).
 * Mock modunda "Örnek hesap" seçici de burada. Props yok; oturum useSession'dan gelir.
 * MON bakiyesi: User'da `monBalance` alanı gelirse gösterilir (sözleşmede henüz yok).
 */
export function Header() {
  const { user, ready, signOut } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  useEffect(() => setOpen(false), [pathname]);

  const mon = (user as unknown as { monBalance?: MonAmount } | null)?.monBalance;
  const first = user?.name.split(' ')[0] ?? '';

  return (
    <header className="header header--app app-header">
      <div className="row">
        <Link className="header__logo" href="/" aria-label="Güneş Payı, ana sayfa">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/logo/gunes-payi-isaret.svg" alt="" width={36} height={36} /><span>Güneş Payı</span>
        </Link>
        <span className="hide-sm"><Badge tone="bilgi">Monad testnet</Badge></span>
      </div>
      <nav aria-label="Ana gezinme">
        <ul className="header__nav">
          {NAV.map((n) => (
            <li key={n.href}><Link href={n.href} aria-current={pathname === n.href || pathname.startsWith(n.href + '/') ? 'page' : undefined}>{n.label}</Link></li>
          ))}
        </ul>
      </nav>
      {ready && user && (
        <form className="search header-search" role="search" action="/pazarlar" method="get">
          <span className="search__icon" aria-hidden="true"><Icon name="search" /></span>
          <label className="sr-only" htmlFor="genel-ara">Pazar, panel, bağlantı, sertifika veya işlem ara</label>
          <input className="input" id="genel-ara" name="q" type="search" placeholder="Bende ara: panel, bağlantı, sertifika…" autoComplete="off" />
          <input type="hidden" name="sekme" value="bende" />
        </form>
      )}
      <div className="header__actions">
        <ExampleAccountMenu />
        {ready && !user && (
          <>
            <Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href="/giris">Giriş yap</Link>
            <Link className={buttonClass({ size: 'sm' })} href="/kayit">Kayıt ol</Link>
          </>
        )}
        {ready && user && (
          <>
            <span className="profile__addr hide-sm" title={user.walletAddress}>
              <span>{shortAddr(user.walletAddress)}</span><CopyButton value={user.walletAddress} />
            </span>
            {mon && <span className="badge badge--uretim hide-sm" aria-label={`Bakiye ${formatMon4(mon)}`}>{formatMon4(mon)}</span>}
            <div className="menu-wrap" ref={wrap}>
              <button className="menu-trigger" type="button" aria-haspopup="menu" aria-expanded={open} aria-controls="hesap-menusu" onClick={() => setOpen((o) => !o)}>
                <span className="avatar avatar--sm avatar--gunes" aria-hidden="true">{first.charAt(0).toLocaleUpperCase('tr-TR')}</span>
                <span>{first}</span><Icon name="down" size="sm" />
              </button>
              {open && (
                <ul className="menu menu--floating" id="hesap-menusu" role="menu">
                  <li className="menu__head" role="none">
                    <b>{user.name}</b>
                    <div className="row small muted"><span className="mono">{shortAddr(user.walletAddress)}</span><CopyButton value={user.walletAddress} /></div>
                    {mon && <div className="small">Bakiye: <b>{formatMon4(mon)}</b></div>}
                  </li>
                  <li role="none"><Link className="menu__item" role="menuitem" href="/hesabim"><Icon name="user" />Hesabım</Link></li>
                  <li role="none"><button className="menu__item menu__item--danger" role="menuitem" type="button" onClick={() => { signOut(); setOpen(false); router.push('/'); }}><Icon name="logout" />Çıkış yap</button></li>
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </header>
  );
}
