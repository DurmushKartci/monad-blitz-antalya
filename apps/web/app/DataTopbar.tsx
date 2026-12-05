'use client';
import { useLive } from '@/lib/live';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { shortAddr } from '@/lib/format';
import { useSession } from '@/lib/session';
import '@/styles/vitrin.css';
import { CopyButton } from '@/components/CopyButton';
import { ExampleAccountMenu } from '@/components/ExampleAccountMenu';
import { Icon } from '@/components/Icon';
import { buttonClass } from '@/components/Button';

export function AppTopbar() {
  const { online } = useLive();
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
      <span className={`${online ? "live" : "muted"} topbar__live`} role="status">{online ? "Canlı" : "Bağlantı bekleniyor"}</span>
      <button className="btn btn--ghost btn--icon btn--sm" type="button" aria-label="Hesabımı aç" onClick={() => router.push('/hesabim')}>
        <Icon name="bell" />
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
