import type { ReactNode } from 'react';
import { Icon } from './Icon';

export type BadgeTone = 'nötr' | 'bilgi' | 'basari' | 'uyari' | 'hata' | 'uretim' | 'sertifika' | 'koyu';

export function Badge({ tone = 'nötr', icon, children }: { tone?: BadgeTone; icon?: string; children: ReactNode }) {
  return <span className={tone === 'nötr' ? 'badge' : `badge badge--${tone}`}>{icon && <Icon name={icon} size="sm" />}{children}</span>;
}

/** "Canlı" göstergesi; online=false iken "Çevrimdışı". */
export function LiveDot({ online = true }: { online?: boolean }) {
  return <span className={online ? 'live' : 'live live--off'}>{online ? 'Canlı' : 'Çevrimdışı'}</span>;
}
