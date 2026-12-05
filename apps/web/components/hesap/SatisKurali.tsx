'use client';
import { useState, type FormEvent } from 'react';
import type { Market, SellRule } from '@gunes-payi/shared';
import { Button } from '../Button';
import { Field, Input } from '../Field';
import { Segment } from '../Segment';
import { monNum, priceNum, formatMon4 } from '@/lib/format';
import { parseDecimal, toMon } from './util';

/** Satış kuralı formu (Tam otomatik / Elle, yüzde, en düşük fiyat). Kaydet çağrısını üst bileşen yapar. */
export function SatisKurali({ initial, market, submitLabel = 'Kaydet', busy, onSubmit }: {
  initial: SellRule; market?: Market; submitLabel?: string; busy?: boolean; onSubmit: (rule: SellRule) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<SellRule['mode']>(initial.mode);
  const [pct, setPct] = useState(initial.sellPercent);
  const [min, setMin] = useState(monNum(initial.minPrice).replace('.', ''));
  const [err, setErr] = useState<string | undefined>();
  const manual = mode === 'manual';
  const minVal = parseDecimal(min);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (minVal === null) { setErr('En düşük fiyatı sayı olarak yaz (örn. 0,40).'); return; }
    setErr(undefined);
    void onSubmit({ mode, sellPercent: manual ? initial.sellPercent : pct, minPrice: toMon(minVal) });
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <Segment label="Satış modu" value={mode} onChange={setMode}
        options={[{ value: 'auto', label: 'Tam otomatik' }, { value: 'manual', label: 'Elle' }]} />
      <Field label={`Satış yüzdesi: %${pct}`} htmlFor="sat-yuzde" hint={manual ? 'Elle modda yüzde kapalıdır; enerjiyi sen "Elden sat" ile satarsın.' : 'Üretimin kaçta kaçının havuza satılacağı.'}>
        <input id="sat-yuzde" className="range" type="range" min={0} max={100} step={5} value={pct} disabled={manual}
          style={{ ['--val' as string]: `${pct}%` }} onChange={(e) => setPct(Number(e.target.value))} />
        <div className="range__scale"><span>%0</span><span>%50</span><span>%100</span></div>
      </Field>
      <Input label="En düşük fiyat" unit="MON/kWh" inputMode="decimal" value={min} error={err}
        hint={market ? `Pazar tabanı ${priceNum(market.floor.mon)}, tavanı ${priceNum(market.cap.mon)} MON/kWh.` : undefined}
        onChange={(e) => setMin(e.target.value)} />
      <p className="small muted">
        {manual
          ? 'Elle modda otomatik satış yapılmaz; üretimin cüzdanında birikir.'
          : `Üretiminin %${pct}'i fiyat en az ${minVal === null ? 'X' : priceNum(minVal)} MON iken havuza düşer, kalanı cüzdanında kalır.`}
      </p>
      <div><Button type="submit" loading={busy}>{submitLabel}</Button></div>
    </form>
  );
}

export const sellRuleSummary = (r: SellRule) => (r.mode === 'manual' ? 'Elle satış' : `Tam otomatik · %${r.sellPercent}`);
export const minPriceText = (r: SellRule) => formatMon4(r.minPrice);
