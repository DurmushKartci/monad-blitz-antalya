import type { ReactNode } from 'react';
import { Icon } from './Icon';

const ICON = { bilgi: 'info', basari: 'check', uyari: 'alert', hata: 'alert' } as const;

/** Bilgi/hata şeridi. children boşsa (null/false/'') hiçbir şey çizmez; yer tutmaz. */
export function Banner({ tone = 'bilgi', title, children }: { tone?: keyof typeof ICON; title?: string; children?: ReactNode }) {
  if (!title && (children === null || children === undefined || children === false || children === '')) return null;
  return (
    <div className={`banner banner--${tone}`} role={tone === 'hata' ? 'alert' : 'status'}>
      <Icon name={ICON[tone]} />
      <div>{title && <div className="banner__title">{title}</div>}{children && <div className="banner__body">{children}</div>}</div>
    </div>
  );
}
