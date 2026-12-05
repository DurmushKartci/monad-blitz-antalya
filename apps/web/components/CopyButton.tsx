'use client';
import { useState } from 'react';
import { Icon } from './Icon';

/** Panoya kopyalar; 1,5 sn "Kopyalandı" gösterir. */
export function CopyButton({ value, label = 'Adresi kopyala' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* pano izni yok */ }
  }
  return (
    <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={copy} aria-label={done ? 'Kopyalandı' : label} title={done ? 'Kopyalandı' : label}>
      <Icon name={done ? 'check' : 'copy'} size="sm" />
    </button>
  );
}
