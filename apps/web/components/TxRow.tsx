import type { ReactNode } from 'react';
import { shortHash } from '@/lib/format';
import { Icon } from './Icon';

export interface TxRowProps {
  /** İkon adı (down=alım, sun=üretim, leaf=sertifika, wallet=gelir, swap, flame, bolt) */
  icon: string;
  tile?: 'gunes' | 'yaprak' | 'gece' | 'nötr';
  title: ReactNode;
  /** "12:00" ya da "12:00 · Mehmet D." */
  time: ReactNode;
  /** Sağdaki tutar ("1,00 MON", "+1,25 kWh") */
  amount?: ReactNode;
  /** Gelen tutar yeşil görünür */
  incoming?: boolean;
  hash?: string;
  explorerUrl?: string;
  /** Yeni gelen satır vurgusu */
  isNew?: boolean;
}

/** İşlem/olay satırı. <ul className="feed"> içinde kullanılır. Gezgin bağlantısı explorerUrl ile. */
export function TxRow({ icon, tile = 'nötr', title, time, amount, incoming, hash, explorerUrl, isNew }: TxRowProps) {
  return (
    <li className={isNew ? 'tx is-new' : 'tx'}>
      <span className={tile === 'nötr' ? 'icon-tile' : `icon-tile icon-tile--${tile}`}><Icon name={icon} /></span>
      <div>
        <div className="tx__title">{title}</div>
        <div className="tx__time">{time}{hash && <> · <span className="tx__hash">{shortHash(hash)}</span></>}</div>
      </div>
      <div>
        {amount && <div className={incoming ? 'tx__amount tx__amount--in' : 'tx__amount'}>{amount}</div>}
        {explorerUrl && <a className="tx__link link link--ext" href={explorerUrl} target="_blank" rel="noopener">Gezginde gör<span className="sr-only"> (yeni sekme)</span></a>}
      </div>
    </li>
  );
}
