import type { ReactNode } from 'react';

/** Boş hâl, maskotla. image: public yolu (varsayılan güneş maskotu). */
export function EmptyState({ title, children, action, image = '/assets/maskot/gunes.svg' }: { title: string; children?: ReactNode; action?: ReactNode; image?: string }) {
  return (
    <div className="empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" width={96} height={96} />
      <p className="empty__title">{title}</p>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
