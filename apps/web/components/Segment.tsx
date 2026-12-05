'use client';

export interface SegmentOption<T extends string> { value: T; label: string; disabled?: boolean }

/** Hap düğme grubu (filtre / zaman aralığı). Tek seçim, aria-pressed. */
export function Segment<T extends string>({ options, value, onChange, label }: { options: SegmentOption<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segment" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="segment__btn" aria-pressed={o.value === value} disabled={o.disabled} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
