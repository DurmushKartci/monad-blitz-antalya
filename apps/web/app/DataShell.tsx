'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { AccountSync } from './AccountSync';
import { shortAddr } from '@/lib/format';
import { useSession } from '@/lib/session';
import { AppTopbar } from './DataTopbar';
import { Icon } from '@/components/Icon';
import { HesapProvider, useHesap } from '@/components/hesap/HesapContext';

/** Sidebar ve alt sekme rotaları: her öğe ayrı sayfa. match: etkin sayılacak yol önekleri. */
function useItems() {
  const { data } = useHesap();
  const mk = data?.panels[0]?.marketId ?? data?.connections[0]?.marketId;
  return [
    { href: '/hesabim', label: 'Genel bakış', tab: 'Genel', icon: 'home', exact: true, match: [] as string[] },
    { href: '/hesabim/paneller', label: 'Panellerim', tab: 'Paneller', icon: 'panel', match: ['/hesabim/paneller', '/panel'] },
    { href: '/hesabim/baglantilar', label: 'Bağlantılarım', tab: 'Bağlantılar', icon: 'plug', match: ['/hesabim/baglantilar', '/baglanti'] },
    { href: '/hesabim/pazar', label: 'Pazar', tab: 'Pazar', icon: 'store', match: ['/hesabim/pazar', '/pazar'], mk },
    { href: '/hesabim/sertifikalar', label: 'Sertifikalar', tab: 'Sertifika', icon: 'leaf', match: ['/hesabim/sertifikalar', '/sertifika'] },
    { href: '/hesabim/otomasyon', label: 'Otomasyon', icon: 'bolt', match: ['/hesabim/otomasyon'] },
    { href: '/hesabim/ayarlar', label: 'Ayarlar', icon: 'gear', match: ['/hesabim/ayarlar'] },
  ];
}
const isOn = (p: string, it: { href: string; exact?: boolean; match: string[] }) =>
  it.exact ? p === it.href : it.match.some((m) => p === m || p.startsWith(m + '/'));

function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useSession();
  const { markets, data } = useHesap();
  const items = useItems();
  const urlMk = pathname.match(/^\/pazar\/([^/]+)/)?.[1];
  const own = data?.panels[0]?.marketId ?? data?.connections[0]?.marketId ?? data?.balances[0]?.marketId ?? markets[0]?.id ?? '';
  const cur = urlMk ? decodeURIComponent(urlMk) : own;
  return (
    <aside className="sidebar" aria-label="Uygulama menüsü">
      <Link className="sidebar__logo" href="/">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo/gunes-payi-logo.svg" alt="Güneş Payı" width={137} height={36} />
      </Link>
      <div className="field side-market">
        <label className="label-mono" htmlFor="pazar-sec">Pazar</label>
        <select className="select" id="pazar-sec" value={cur} onChange={(e) => e.target.value && router.push(`/pazar/${encodeURIComponent(e.target.value)}`)}>
          {markets.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <nav aria-label="Panel gezinmesi" className="side-nav">
        {items.map((it) => (
          <Link key={it.href} className="sidebar__item" href={it.href} aria-current={isOn(pathname, it) ? 'page' : undefined}>
            <Icon name={it.icon} /><span className="sidebar__text">{it.label}</span>
            {it.href === '/hesabim/ayarlar' && <span className="side-soon">yakında</span>}
          </Link>
        ))}
      </nav>
      {user && (
        <div className="side-user">
          <span className="avatar avatar--gunes" role="img" aria-label={user.name}>{user.name.charAt(0).toLocaleUpperCase('tr-TR')}</span>
          <div style={{ minWidth: 0 }}><div className="body-strong">{user.name}</div><div className="label-mono side-addr" title={user.walletAddress}>{shortAddr(user.walletAddress)}</div></div>
        </div>
      )}
    </aside>
  );
}

function Tabbar() {
  const pathname = usePathname();
  const items = useItems().filter((i) => 'tab' in i);
  return (
    <nav className="tabbar" aria-label="Alt sekmeler">
      {items.map((it) => (
        <Link key={it.href} className="tabbar__item" href={it.href} aria-current={isOn(pathname, it) ? 'page' : undefined}>
          <Icon name={it.icon} /><span>{it.tab}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Girişli uygulama kabuğu (dashboard.html): sol sidebar, hap üst bar, içerik; mobilde alt sekme çubuğu. */
export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <HesapProvider>
      <AccountSync />
      <div className="app">
        <Sidebar />
        <div className="app__main">
          <AppTopbar />
          <main id="icerik" className="app__content">{children}</main>
        </div>
      </div>
      <Tabbar />
    </HesapProvider>
  );
}
