import type { HTMLAttributes } from 'react';

/** Yükleniyor iskeleti. variant: satır (varsayılan) | title | num | circle. Boyut style ile verilir. */
export function Skeleton({ variant, className = '', ...rest }: HTMLAttributes<HTMLSpanElement> & { variant?: 'title' | 'num' | 'circle' }) {
  const cls = ['skeleton', variant && `skeleton--${variant}`, className].filter(Boolean).join(' ');
  return <span className={cls} aria-hidden="true" {...rest} />;
}
