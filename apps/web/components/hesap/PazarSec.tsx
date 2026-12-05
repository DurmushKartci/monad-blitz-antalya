'use client';
import { useMemo, useState } from 'react';
import type { Market } from '@gunes-payi/shared';
import { Icon } from '../Icon';
import { Input } from '../Field';
import { Badge } from '../Badge';
import { KIND_ICON, KIND_LABEL, formatPrice, marketPrice } from '@/lib/format';
import s from './hesap.module.css';

/** Arama kutulu pazar seçici (radyo listesi). */
export function PazarSec({ markets, value, onChange, error }: { markets: Market[]; value: string; onChange: (id: string) => void; error?: string }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => markets.filter((m) => `${m.name} ${KIND_LABEL[m.kind]}`.toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr'))), [markets, q]);
  return (
    <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend className="field__label">Pazar</legend>
      <Input label="Pazar ara" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad ya da tür (Site, OSB…)" />
      <div className={s.marketList} role="radiogroup" aria-label="Pazar listesi">
        {list.map((m) => (
          <label key={m.id} className={s.marketItem}>
            <input type="radio" name="pazar" value={m.id} checked={value === m.id} onChange={() => onChange(m.id)} />
            <span className="icon-tile icon-tile--gunes"><Icon name={KIND_ICON[m.kind]} /></span>
            <div><div className="body-strong">{m.name}</div><div className="small muted">{KIND_LABEL[m.kind]} · şimdi {formatPrice(marketPrice(m))}</div></div>
            {value === m.id && <Badge tone="basari" icon="check">Seçili</Badge>}
          </label>
        ))}
        {!list.length && <p className="small muted">Aramana uyan pazar yok.</p>}
      </div>
      {error && <span className="field__msg" role="alert"><Icon name="alert" size="sm" />{error}</span>}
    </fieldset>
  );
}
