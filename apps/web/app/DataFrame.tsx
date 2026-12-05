'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { LiveProvider } from '@/lib/live';
import { useSession, SessionContext, type Session } from '@/lib/session';
import { AccountProvider } from '@/lib/account-context';
import type { UserResponse, Market } from '@gunes-payi/shared';
import { configureMode } from '@/lib/api';
import { DashboardShell } from './DataShell';
import { ExampleAccountMenu } from '@/components/ExampleAccountMenu';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { Skeleton } from '@/components/Skeleton';

/**
 * Sayfa çerçevesi. Girişli uygulama sayfaları (/hesabim, /panel, /baglanti; girişliyken /pazar ve /pazarlar)
 * dashboard kabuğunu paylaşır; diğerleri landing hâlli cam header + footer ile çizilir (landing'de header hero içindedir).
 */
function FrameContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, ready } = useSession();
  const appOnly = /^\/(hesabim|panel|baglanti)(\/|$)/.test(pathname);
  const appIfUser = /^\/pazar(lar)?(\/|$)/.test(pathname);
  const dash = appOnly || (appIfUser && !!user);
  const landing = pathname === '/';

  return (
    <>
      {dash ? <DashboardShell>{children}</DashboardShell> : (
        <div className="app-shell">
          {!landing && <div className="pub-top"><div className="container"><Header /></div></div>}
          <main id="icerik" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>{children}</main>
          <Footer />
        </div>
      )}
      {!user && <ExampleAccountMenu variant="pill" />}
    </>
  );
}

export function Frame({ children, session, data, markets, mock }: { children: ReactNode; session: Session | null; data: UserResponse | null; markets: Market[]; mock: boolean }) {
  configureMode(mock);
  return <SessionContext.Provider value={session}><AccountProvider data={data} markets={markets}><LiveProvider><FrameContent>{children}</FrameContent></LiveProvider></AccountProvider></SessionContext.Provider>;
}
