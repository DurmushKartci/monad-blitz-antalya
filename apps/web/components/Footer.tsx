import Link from 'next/link';
import { CONTRACT_ADDRESS, explorerAddressUrl, shortAddr } from '@/lib/format';
import { Icon } from './Icon';

/** Alt bilgi: testnet notu ve kontrat adresinin gezgin bağlantısı (deployment.json). */
export function Footer() {
  return (
    <footer className="footer app-footer">
      <div className="footer__grid">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/logo/gunes-payi-isaret.svg" alt="" width={44} height={44} />
          <p style={{ marginTop: 'var(--s-3)', color: 'var(--gok-2)', maxWidth: '32ch' }}>Ortak çatının güneşi, herkesin payı.</p>
        </div>
        <div><h3>Ürün</h3><ul><li><Link href="/pazarlar">Pazarlar</Link></li><li><Link href="/hesabim">Hesabım</Link></li></ul></div>
        <div>
          <h3>Zincir</h3>
          <ul><li><a href={explorerAddressUrl(CONTRACT_ADDRESS)} target="_blank" rel="noopener">Kontrat {shortAddr(CONTRACT_ADDRESS)} <Icon name="ext" size="sm" /><span className="sr-only"> (yeni sekme, gezgin)</span></a></li></ul>
        </div>
      </div>
      <div className="footer__legal">
        <span>Monad testnet üzerinde çalışır · gerçek para yoktur</span>
        <span>Temsili veriler; yatırım tavsiyesi değildir.</span>
      </div>
    </footer>
  );
}
