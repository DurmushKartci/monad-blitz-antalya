'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { LiveProvider } from '@/lib/live';
import { useSession } from '@/lib/session';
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
  const dash = appOnly || (appIfUser && ready && !!user);
  const landing = pathname === '/';
  if (appIfUser && !ready) {
    return (
      <div className="app-shell"><main id="icerik" aria-busy="true" style={{ flex: 1 }}>
        <div className="page-wrap"><Skeleton variant="title" style={{ width: 240 }} /><Skeleton style={{ width: '100%', height: 320 }} /></div>
      </main></div>
    );
  }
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

export function Frame({ children }: { children: ReactNode }) {
  return <LiveProvider><FrameContent>{children}</FrameContent></LiveProvider>;
}
