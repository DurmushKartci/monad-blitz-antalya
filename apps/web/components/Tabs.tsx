'use client';
import { useId, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem { id: string; label: ReactNode; count?: number; disabled?: boolean }

/**
 * Kontrollü sekmeler (ok tuşlarıyla gezinir). Panelleri çağıran çizer:
 * <div role="tabpanel" id={tabPanelId(idBase, id)} aria-labelledby={...}> — kolaylık için TabPanel var.
 */
export function Tabs({ items, value, onChange, label, idBase }: { items: TabItem[]; value: string; onChange: (id: string) => void; label: string; idBase?: string }) {
  const auto = useId();
  const base = idBase ?? auto;
  const enabled = items.filter((i) => !i.disabled);
  function onKey(e: KeyboardEvent) {
    const i = enabled.findIndex((t) => t.id === value);
    if (i < 0) return;
    let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = enabled.length - 1;
    if (n >= 0) { e.preventDefault(); onChange(enabled[n].id); document.getElementById(`${base}-t-${enabled[n].id}`)?.focus(); }
  }
  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" id={`${base}-t-${t.id}`} className="tabs__tab" aria-selected={t.id === value}
          aria-controls={`${base}-p-${t.id}`} tabIndex={t.id === value ? 0 : -1} disabled={t.disabled} onClick={() => onChange(t.id)}>
          {t.label}{t.count !== undefined && <> <span className="badge badge--uretim">{t.count}</span></>}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ idBase, id, value, children }: { idBase: string; id: string; value: string; children: ReactNode }) {
  return <div className="tabpanel" role="tabpanel" id={`${idBase}-p-${id}`} aria-labelledby={`${idBase}-t-${id}`} hidden={value !== id}>{children}</div>;
}
