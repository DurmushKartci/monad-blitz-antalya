'use client';
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Icon } from './Icon';

interface FieldShell { label: string; hint?: ReactNode; error?: string; success?: string }

function Shell({ label, hint, error, success, id, children, grow }: FieldShell & { id: string; children: ReactNode; grow?: boolean }) {
  const cls = ['field', error && 'field--error', !error && success && 'field--success'].filter(Boolean).join(' ');
  const msg = error ?? success;
  return (
    <div className={cls} style={grow ? undefined : undefined}>
      <label className="field__label" htmlFor={id}>{label}</label>
      {children}
      {hint && !msg && <span className="field__hint" id={`${id}-h`}>{hint}</span>}
      {msg && <span className="field__msg" id={`${id}-m`}><Icon name={error ? 'alert' : 'check'} size="sm" />{msg}</span>}
    </div>
  );
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>, FieldShell {
  id?: string;
  /** Sağdaki birim kutusu (kWh, MON…) → input-group */
  unit?: string;
}

/** Etiketli metin girişi (label + input + ipucu/hata). Hata varsa aria-invalid ve aria-describedby bağlanır. */
export function Input({ label, hint, error, success, unit, id, className = '', ...rest }: InputProps) {
  const auto = useId();
  const fid = id ?? auto;
  const describedBy = error || success ? `${fid}-m` : hint ? `${fid}-h` : undefined;
  const input = (
    <input className={`input ${className}`.trim()} id={fid} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...rest} />
  );
  return (
    <Shell label={label} hint={hint} error={error} success={success} id={fid}>
      {unit ? <div className="input-group">{input}<span className="input-group__unit">{unit}</span></div> : input}
    </Shell>
  );
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'>, FieldShell { id?: string }

export function Select({ label, hint, error, success, id, className = '', children, ...rest }: SelectProps) {
  const auto = useId();
  const fid = id ?? auto;
  const describedBy = error ? `${fid}-m` : hint ? `${fid}-h` : undefined;
  return (
    <Shell label={label} hint={hint} error={error} success={success} id={fid}>
      <select className={`select ${className}`.trim()} id={fid} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...rest}>{children}</select>
    </Shell>
  );
}

/** Serbest alan sarmalayıcı: kendi kontrolünü (range, radio…) etiketle sarmak için. htmlFor kontrol id'si. */
export function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return <Shell label={label} id={htmlFor} hint={hint} error={error}>{children}</Shell>;
}
