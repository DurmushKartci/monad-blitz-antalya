import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  /** true iken düğme pasif ve dönen gösterge görünür */
  loading?: boolean;
  /** Verilirse <Link> olarak çizilir (dış bağlantı için external). */
  href?: string;
  external?: boolean;
  /** Sondaki ikon adı (örn. "arrow") */
  iconAfter?: string;
  iconOnly?: boolean;
  children?: ReactNode;
}

export function buttonClass(p: Pick<ButtonProps, 'variant' | 'size' | 'block' | 'iconOnly' | 'loading'>, extra = '') {
  return ['btn', p.variant === 'secondary' && 'btn--secondary', p.variant === 'ghost' && 'btn--ghost', p.variant === 'danger' && 'btn--danger',
    p.size === 'sm' && 'btn--sm', p.size === 'lg' && 'btn--lg', p.block && 'btn--block', p.iconOnly && 'btn--icon', p.loading && 'is-loading', extra]
    .filter(Boolean).join(' ');
}

export function Button({ variant = 'primary', size = 'md', block, loading, href, external, iconAfter, iconOnly, className = '', children, disabled, type = 'button', ...rest }: ButtonProps) {
  const cls = buttonClass({ variant, size, block, iconOnly, loading }, className);
  const inner = (
    <>
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
      {iconAfter && <Icon name={iconAfter} />}
    </>
  );
  if (href && !disabled) {
    return external
      ? <a className={cls} href={href} target="_blank" rel="noopener">{inner}</a>
      : <Link className={cls} href={href}>{inner}</Link>;
  }
  return (
    <button className={cls} type={type} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>{inner}</button>
  );
}
