'use client';
import { useState, type FormEvent } from 'react';
import type { Panel } from '@gunes-payi/shared';
import { api } from '@/lib/api';
import { Banner } from '../Banner';
import { Button } from '../Button';
import { Card } from '../Card';
import { Input } from '../Field';
import { Skeleton } from '../Skeleton';
import { useToast } from '../Toast';
import { PazarSec } from './PazarSec';
import { SatisKurali } from './SatisKurali';
import { NUM_ERR, parseDecimal, stashCreated } from './util';
import { useMarkets } from './useMarkets';
import s from './hesap.module.css';

export function PanelYeni() {
  const { markets, error, loading, retry } = useMarkets();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [marketId, setMarketId] = useState('');
  const [name, setName] = useState('');
  const [kwp, setKwp] = useState('');
  const [errs, setErrs] = useState<{ market?: string; name?: string; kwp?: string }>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Panel | null>(null);
  const market = markets.find((m) => m.id === marketId);

  function next(e: FormEvent) {
    e.preventDefault();
    const k = parseDecimal(kwp);
    const ne = { market: marketId ? undefined : 'Bir pazar seç.', name: name.trim() ? undefined : 'Panele bir ad ver (örn. Güney çatı).', kwp: k === null ? NUM_ERR : k > 0 ? undefined : 'Kapasite 0\'dan büyük olmalı.' };
    setErrs(ne);
    if (!ne.market && !ne.name && !ne.kwp) setStep(2);
  }

  async function create(rule: Panel['rule']) {
    setBusy(true);
    const res = await toast.runTx(() => api.createPanel({ marketId, name: name.trim(), capacityKwp: parseDecimal(kwp) as number, rule }), { done: 'Panelin zincire yazıldı' });
    setBusy(false);
    if (res) { stashCreated('panel', res.panel); setDone(res.panel); }
  }

  return (
    <div className="container page-main">
      <div className="page-head"><div><span className="label-mono">Üretici ol</span><h1 className="h1">Panel ekle</h1></div></div>
      <ol className={s.steps} aria-label="Adımlar">
        <li className={s.step} aria-current={step === 1 && !done ? 'step' : undefined}>1 · Panel</li>
        <li className={s.step} aria-current={step === 2 && !done ? 'step' : undefined}>2 · Satış kuralı</li>
      </ol>
      {error && <Banner tone="hata" title="Pazarlar yüklenemedi">{error} <Button size="sm" variant="secondary" onClick={retry}>Tekrar dene</Button></Banner>}
      {done ? (
        <Card variant="soft" aria-live="polite">
          <Banner tone="basari" title="Panelin kaydedildi">{done.name} artık {market?.name ?? 'pazarında'} üretim yapıyor. Satış kuralın hazır.</Banner>
          <div className="row" style={{ marginTop: 'var(--s-4)' }}><Button href={`/panel/${done.id}`}>Panele git</Button><Button href="/hesabim" variant="ghost">Hesabıma dön</Button></div>
        </Card>
      ) : loading ? (
        <Skeleton style={{ width: '100%', height: 260 }} />
      ) : step === 1 ? (
        <Card as="section" className="form-card"><form className="stack" onSubmit={next} noValidate>
          <PazarSec markets={markets} value={marketId} onChange={setMarketId} error={errs.market} />
          <div className={s.formRow}>
            <Input label="Panel adı" value={name} error={errs.name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Güney çatı" />
            <Input label="Kapasite" unit="kWp" inputMode="decimal" value={kwp} error={errs.kwp} onChange={(e) => setKwp(e.target.value)} placeholder="6" />
          </div>
          <div><Button type="submit" iconAfter="arrow">Devam: satış kuralı</Button></div>
        </form></Card>
      ) : (
        <Card as="section" className="form-card" aria-labelledby="kural-b">
          <h2 className="h3" id="kural-b">Satış kuralı</h2>
          <p className="small muted">{name} · {market?.name}. Varsayılan: tam otomatik, üretimin %70'i havuza.</p>
          <SatisKurali key={marketId} market={market} busy={busy} submitLabel="Paneli kaydet"
            initial={{ mode: 'auto', sellPercent: 70, minPrice: market?.floor ?? { wei: '400000000000000000', mon: 0.4 } }} onSubmit={create} />
          <div style={{ marginTop: 'var(--s-3)' }}><Button variant="ghost" size="sm" onClick={() => setStep(1)}>Geri: panel bilgileri</Button></div>
        </Card>
      )}
    </div>
  );
}
