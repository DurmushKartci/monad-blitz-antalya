import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** data: lacivert veri kartı; soft/outline/glass: mockup varyantları */
  variant?: 'default' | 'data' | 'soft' | 'outline' | 'glass';
  as?: 'div' | 'section' | 'article' | 'aside';
  children?: ReactNode;
}

export function Card({ variant = 'default', as: Tag = 'div', className = '', children, ...rest }: CardProps) {
  const cls = ['card', variant !== 'default' && `card--${variant}`, className].filter(Boolean).join(' ');
  return <Tag className={cls} {...rest}>{children}</Tag>;
}

/** Kart başlığı: sol başlık (+ açıklama), sağ eylem. */
export function CardHead({ title, hint, id, action }: { title: ReactNode; hint?: ReactNode; id?: string; action?: ReactNode }) {
  return (
    <div className="card__head">
      <div><h2 className="h3" id={id}>{title}</h2>{hint && <p className="small muted">{hint}</p>}</div>
      {action}
    </div>
  );
}
