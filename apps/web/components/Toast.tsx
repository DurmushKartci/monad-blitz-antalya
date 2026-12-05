'use client';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { TxRef } from '@gunes-payi/shared';
import { errorMessage } from '@/lib/api';
import { Icon } from './Icon';

type Kind = 'bilgi' | 'basari' | 'hata';
interface ToastItem { id: number; kind: Kind; text: string; href?: string; busy?: boolean }

export interface RunTxLabels {
  /** Gönderilirken (varsayılan "İşlem gönderildi") */
  sending?: string;
  /** Zincire yazılınca (varsayılan "Zincire yazıldı") */
  done?: string;
}

export interface ToastApi {
  info: (text: string) => void;
  success: (text: string, tx?: TxRef) => void;
  error: (text: string) => void;
  /**
   * Yazma işlemi sarmalayıcısı: "İşlem gönderildi" → başarıda "Zincire yazıldı" + "Gezginde gör" (tx.explorerUrl);
   * hatada backend'in Türkçe mesajı. Hatada null döner (fırlatmaz); başarıda cevabı döner.
   */
  runTx: <T extends { tx: TxRef }>(fn: () => Promise<T>, labels?: RunTxLabels) => Promise<T | null>;
}

const Ctx = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast: ToastProvider içinde kullanılmalı');
  return v;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const add = useCallback((t: Omit<ToastItem, 'id'>, ttl = 7000): number => {
    const id = ++seq.current;
    setItems((l) => [...l, { ...t, id }]);
    if (ttl > 0) setTimeout(() => remove(id), ttl);
    return id;
  }, [remove]);
  const replace = useCallback((id: number, t: Omit<ToastItem, 'id'>, ttl = 8000) => {
    setItems((l) => l.map((x) => (x.id === id ? { ...t, id } : x)));
    if (ttl > 0) setTimeout(() => remove(id), ttl);
  }, [remove]);

  const api = useMemo<ToastApi>(() => ({
    info: (text) => { add({ kind: 'bilgi', text }); },
    success: (text, tx) => { add({ kind: 'basari', text, href: tx?.explorerUrl }, 8000); },
    error: (text) => { add({ kind: 'hata', text }, 10000); },
    runTx: async (fn, labels) => {
      const id = add({ kind: 'bilgi', text: labels?.sending ?? 'İşlem gönderildi', busy: true }, 0);
      try {
        const res = await fn();
        replace(id, { kind: 'basari', text: labels?.done ?? 'Zincire yazıldı', href: res.tx.explorerUrl });
        return res;
      } catch (e) {
        replace(id, { kind: 'hata', text: errorMessage(e) }, 10000);
        return null;
      }
    },
  }), [add, replace]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={t.kind === 'bilgi' ? 'toast' : `toast toast--${t.kind}`} role={t.kind === 'hata' ? 'alert' : 'status'}>
            {t.busy ? <span className="spinner" aria-hidden="true" /> : <Icon name={t.kind === 'hata' ? 'alert' : t.kind === 'basari' ? 'check' : 'bolt'} />}
            <span>{t.text}</span>
            {t.href && <a href={t.href} target="_blank" rel="noopener">Gezginde gör<span className="sr-only"> (yeni sekme)</span> ↗</a>}
            <button className="toast__close" type="button" aria-label="Bildirimi kapat" onClick={() => remove(t.id)}><Icon name="x" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
