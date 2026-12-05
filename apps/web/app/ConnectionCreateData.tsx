'use client';
import { useState, type FormEvent } from 'react';
import type { Connection, ConnectionKind } from '@gunes-payi/shared';
import { api } from '@/lib/api';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Input, Select } from '@/components/Field';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { AlimKurali } from '@/components/hesap/AlimKurali';
import { PazarSec } from '@/components/hesap/PazarSec';
import { KIND_OPTIONS, stashCreated, toMon } from '@/components/hesap/util';
import { useMarkets } from '@/components/hesap/useMarkets';
import s from '@/components/hesap/hesap.module.css';

export function BaglantiYeni() {
  const { markets, error, loading, retry } = useMarkets();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [marketId, setMarketId] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ConnectionKind>('home');
  const [errs, setErrs] = useState<{ market?: string; name?: string }>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Connection | null>(null);
  const market = markets.find((m) => m.id === marketId);

  function next(e: FormEvent) {
    e.preventDefault();
    const ne = { market: marketId ? undefined : 'Bir pazar seç.', name: name.trim() ? undefined : 'Tüketim noktasına bir ad ver (örn. Ev, Dükkân).' };
    setErrs(ne);
    if (!ne.market && !ne.name) setStep(2);
  }

  async function create(rule: Connection['rule']) {
    setBusy(true);
    const res = await toast.runTx(() => api.createConnection({ marketId, name: name.trim(), kind, rule: { ...rule, deposit: toMon(0) } }), { done: 'Tüketim noktan zincire yazıldı' });
    setBusy(false);
    if (res) { stashCreated('connection', res.connection); setDone(res.connection); }
  }

  return (
    <div className="uyg-sayfa">
      <div className="page-head"><div><span className="label-mono">Tüketici ol</span><h1 className="h1">Tüketim noktası ekle</h1><p className="small muted">Elektrik kullandığın yer: ev, dükkân, tesis — yani sayacın.</p></div></div>
      <ol className={s.steps} aria-label="Adımlar">
        <li className={s.step} aria-current={step === 1 && !done ? 'step' : undefined}>1 · Tüketim noktası</li>
        <li className={s.step} aria-current={step === 2 && !done ? 'step' : undefined}>2 · Alım kuralı</li>
      </ol>
      {error && <Banner tone="hata" title="Pazarlar yüklenemedi">{error} <Button size="sm" variant="secondary" onClick={retry}>Tekrar dene</Button></Banner>}
      {done ? (
        <Card variant="soft" aria-live="polite">
          <Banner tone="basari" title="Tüketim noktan kaydedildi">{done.name} için alım kuralın hazır.</Banner>
          <Banner tone="uyari" title="Otomatik alım için bütçe yatır">Bütçe 0 iken sistem senin yerine alım yapamaz. Tüketim noktası sayfasından MON yatırabilirsin.</Banner>
          <div className="row" style={{ marginTop: 'var(--s-4)' }}><Button href={`/baglanti/${done.id}`}>Bütçe yatır</Button><Button href="/hesabim" variant="ghost">Hesabıma dön</Button></div>
        </Card>
      ) : loading ? (
        <Skeleton style={{ width: '100%', height: 260 }} />
      ) : step === 1 ? (
        <Card as="section" className="form-card"><form className="stack" onSubmit={next} noValidate>
          <PazarSec markets={markets} value={marketId} onChange={setMarketId} error={errs.market} />
          <div className={s.formRow}>
            <Input label="Tüketim noktası adı" value={name} error={errs.name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ev" />
            <Select label="Tür" value={kind} onChange={(e) => setKind(e.target.value as ConnectionKind)}>
              {KIND_OPTIONS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </Select>
          </div>
          <div><Button type="submit" iconAfter="arrow">Devam: alım kuralı</Button></div>
        </form></Card>
      ) : (
        <Card as="section" className="form-card" aria-labelledby="kural-b">
          <h2 className="h3" id="kural-b">Alım kuralı</h2>
          <p className="small muted">{name} · {market?.name}. Varsayılan: tüketimini karşıla, günlük bütçe 0,02 MON.</p>
          <AlimKurali key={marketId} market={market} busy={busy} submitLabel="Tüketim noktasını kaydet"
            initial={{ mode: 'consumption', maxPrice: market?.cap ?? toMon(0), dailyBudget: toMon(0.02), deposit: toMon(0), dailyTargetWh: 5000 }} onSubmit={create} />
          <div style={{ marginTop: 'var(--s-3)' }}><Button variant="ghost" size="sm" onClick={() => setStep(1)}>Geri: tüketim noktası bilgileri</Button></div>
        </Card>
      )}
    </div>
  );
}
