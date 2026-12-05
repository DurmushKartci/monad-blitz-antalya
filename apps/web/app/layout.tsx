import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Inter } from 'next/font/google';
import { Frame } from './DataFrame';
import { Frame } from '@/components/Frame';
import { MaskotSohbet } from '@/components/sohbet/MaskotSohbet';
import { Sprite } from '@/components/Sprite';
import { ToastProvider } from '@/components/Toast';
import './globals.css';
import { currentUser, accountData, marketData, isMockServer } from '@/lib/server-api';

const baslik = Bricolage_Grotesque({ subsets: ['latin', 'latin-ext'], weight: ['600', '800'], variable: '--nf-baslik', display: 'swap' });
const metin = Inter({ subsets: ['latin', 'latin-ext'], weight: ['400', '600'], variable: '--nf-metin', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Güneş Payı', template: '%s · Güneş Payı' },
  description: 'Güneşini komşunla paylaş: Monad testnet üzerinde mahalle enerji pazarı.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#3D7BFF' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser().catch(() => null);
  const [data, { markets }] = await Promise.all([user ? accountData().catch(() => null) : Promise.resolve(null), marketData().catch(() => ({ markets: [] }))]);
  return (
    <html lang="tr" className={`${baslik.variable} ${metin.variable}`}>
      <body>
        <a className="skip-link" href="#icerik">İçeriğe geç</a>
        <Sprite />
        <ToastProvider>
          <Frame session={user ? { user } : null} data={data} markets={markets} mock={isMockServer()}>{children}</Frame>
          <Frame>{children}</Frame>
          <MaskotSohbet />
        </ToastProvider>
      </body>
    </html>
  );
}
