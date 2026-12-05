'use client';
import { useState, type FormEvent } from 'react';
import type { BuyRule, Market } from '@gunes-payi/shared';
import { Button } from '../Button';
import { Input } from '../Field';
import { monNum, parseKwhToWh, priceNum, kwhNum } from '@/lib/format';
import { BUY_MODE_HELP, parseDecimal, toMon } from './util';
import s from './hesap.module.css';

const MODES = [
  { value: 'consumption', label: 'Tüketimimi karşıla' },
  { value: 'daily_target', label: 'Günlük hedef' },
  { value: 'off', label: 'Kapalı' },
] as const;

/** Alım kuralı formu (mod, tavan fiyat, günlük bütçe, günlük hedef). deposit mevcut değerle korunur; bütçe ayrı kartta yönetilir. */
export function AlimKurali({ initial, market, submitLabel = 'Kaydet', busy, onSubmit }: {
  initial: BuyRule; market?: Market; submitLabel?: string; busy?: boolean; onSubmit: (rule: BuyRule) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<BuyRule['mode']>(initial.mode);
  const [max, setMax] = useState(monNum(initial.maxPrice).replace('.', ''));
  const [budget, setBudget] = useState(monNum(initial.dailyBudget).replace('.', ''));
  const [target, setTarget] = useState(kwhNum(initial.dailyTargetWh).replace('.', ''));
  const [errs, setErrs] = useState<{ max?: string; budget?: string; target?: string }>({});
  const maxV = parseDecimal(max);

  function submit(e: FormEvent) {
    e.preventDefault();
    const m = parseDecimal(max), b = parseDecimal(budget);
    const t = mode === 'daily_target' ? parseKwhToWh(target) : initial.dailyTargetWh;
    const next = {
      max: m === null ? 'Tavan fiyatı sayı olarak yaz (örn. 2,00).' : undefined,
      budget: b === null ? 'Günlük bütçeyi sayı olarak yaz (örn. 10).' : undefined,
      target: t === null ? 'Günlük hedefi 0\'dan büyük bir kWh değeri olarak yaz.' : undefined,
    };
    setErrs(next);
    if (next.max || next.budget || next.target) return;
    void onSubmit({ mode, maxPrice: toMon(m as number), dailyBudget: toMon(b as number), deposit: initial.deposit, dailyTargetWh: t as number });
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <fieldset className={s.radioGrid}>
        <legend className="field__label">Alım modu</legend>
        {MODES.map((m) => (
          <label key={m.value} className="radio-card">
            <span className={s.radioItem}>
              <span className="radio"><input type="radio" name="alim-modu" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} /><span className="body-strong">{m.label}</span></span>
              <span className="small muted">{BUY_MODE_HELP[m.value]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className={s.formRow}>
        <Input label="Tavan fiyat" unit="MON/kWh" inputMode="decimal" value={max} error={errs.max} disabled={mode === 'off'}
          hint={market ? `Pazar tavanı ${priceNum(market.cap.mon)} MON/kWh.` : undefined} onChange={(e) => setMax(e.target.value)} />
        <Input label="Günlük bütçe" unit="MON" inputMode="decimal" value={budget} error={errs.budget} disabled={mode === 'off'} onChange={(e) => setBudget(e.target.value)} />
        {mode === 'daily_target' && <Input label="Günlük hedef" unit="kWh" inputMode="decimal" value={target} error={errs.target} onChange={(e) => setTarget(e.target.value)} />}
      </div>
      <p className="small muted">
        {mode === 'off'
          ? 'Otomatik alım kapalı; enerjiyi pazardan elle alırsın.'
          : `Fiyat ${maxV === null ? 'X' : priceNum(maxV)} MON'un altındayken ve günlük bütçen dolmadıysa sistem senin yerine alır; bu kuralı sunucu bile aşamaz.`}
      </p>
      <div><Button type="submit" loading={busy}>{submitLabel}</Button></div>
    </form>
  );
}

export const buyModeLabel = (m: BuyRule['mode']) => MODES.find((x) => x.value === m)?.label ?? m;
