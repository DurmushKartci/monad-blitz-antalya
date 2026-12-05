import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Inter } from 'next/font/google';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { Sprite } from '@/components/Sprite';
import { ToastProvider } from '@/components/Toast';
import './globals.css';

const baslik = Bricolage_Grotesque({ subsets: ['latin', 'latin-ext'], weight: ['600', '800'], variable: '--nf-baslik', display: 'swap' });
const metin = Inter({ subsets: ['latin', 'latin-ext'], weight: ['400', '600'], variable: '--nf-metin', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Güneş Payı', template: '%s · Güneş Payı' },
  description: 'Güneşini komşunla paylaş: Monad testnet üzerinde mahalle enerji pazarı.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#3D7BFF' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={`${baslik.variable} ${metin.variable}`}>
      <body>
        <a className="skip-link" href="#icerik">İçeriğe geç</a>
        <Sprite />
        <ToastProvider>
          <div className="app-shell">
            <Header />
            <main id="icerik" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>{children}</main>
            <Footer />
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
