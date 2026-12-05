'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Diyalog. open=false iken çizilmez. Esc ve arka plan tıklaması onClose çağırır; odak diyalog içinde kalır
 * (Tab döngüsü) ve kapanınca önceki öğeye döner. Eylem düğmeleri `actions` içinde verilir (.modal__actions).
 */
export function Modal({ open, onClose, title, children, actions, tone = 'default' }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; actions?: ReactNode; tone?: 'default' | 'danger' }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open || !mounted) return;
    const prev = document.activeElement as HTMLElement | null;
    const root = ref.current;
    const focusables = () => Array.from(root?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
    (focusables().find((f) => f.dataset.autofocus !== undefined) ?? focusables()[0] ?? root)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus(); };
  }, [open, mounted, onClose]);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} tabIndex={-1}
        style={tone === 'danger' ? { border: '1px solid var(--hata)' } : undefined}>
        <h3 className="h3 modal__title" id={titleId}>{title}</h3>
        {children}
        {actions && <div className="modal__actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Modal içi özet satırları: <Sum rows={[['Miktar','5,00 kWh']]} /> */
export function Sum({ rows }: { rows: [string, string][] }) {
  return <div className="sum">{rows.map(([k, v]) => <div key={k}><span className="muted">{k}</span><b>{v}</b></div>)}</div>;
}
