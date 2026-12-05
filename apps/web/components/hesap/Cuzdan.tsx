'use client';
import { useState } from 'react';
import type { Certificate, MarketBalance, PoolShare, UserResponse } from '@gunes-payi/shared';
import { api } from '@/lib/api';
import { formatKwh2, formatMon4, parseKwhToWh, tlHint } from '@/lib/format';
import { Badge } from '../Badge';
import { Button } from '../Button';
import { Card, CardHead } from '../Card';
import { Input, Select } from '../Field';
import { Modal } from '../Modal';
import { useToast } from '../Toast';
import s from './hesap.module.css';

type Op = { kind: 'sell' | 'retire'; marketId: string } | null;

/**
 * Cüzdan: pazar başına enerji bakiyesi (Elden sat / Sertifika al) ve çekilebilir gelir (Gelirimi çek).
 * Birden çok pazarda her satır pazar adıyla ayrı görünür.
 */
export function Cuzdan({ data, marketName, patch, showIncome, showWallet }: {
  data: UserResponse; marketName: (id: string) => string; patch: (fn: (d: UserResponse) => UserResponse) => void; showIncome: boolean; showWallet: boolean;
}) {
  const toast = useToast();
  const [op, setOp] = useState<Op>(null);
  const [val, setVal] = useState('');
  const [conn, setConn] = useState('');
  const [err, setErr] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [claiming, setClaiming] = useState<string | null>(null);

  const balances = data.balances;
  const incomes = data.poolShares;
  const multi = new Set([...data.balances.map((b) => b.marketId), ...incomes.map((i) => i.marketId)]).size > 1;
  const connsIn = (mid: string) => data.connections.filter((c) => c.marketId === mid);
  const upBal = (b: MarketBalance) => (d: UserResponse): UserResponse => ({ ...d, balances: d.balances.some((x) => x.marketId === b.marketId) ? d.balances.map((x) => (x.marketId === b.marketId ? b : x)) : [...d.balances, b] });
  const upShare = (p: PoolShare) => (d: UserResponse): UserResponse => ({ ...d, poolShares: d.poolShares.some((x) => x.marketId === p.marketId) ? d.poolShares.map((x) => (x.marketId === p.marketId ? p : x)) : [...d.poolShares, p] });

  async function claim(marketId: string) {
    setClaiming(marketId);
    const res = await toast.runTx(() => api.claim({ marketId }), { done: 'Gelirin cüzdanına geçti' });
    setClaiming(null);
    if (res) patch(upShare(res.poolShare));
  }

  async function submit() {
    if (!op) return;
    const bal = data.balances.find((b) => b.marketId === op.marketId)?.wh ?? 0;
    const wh = parseKwhToWh(val);
    if (wh === null) { setErr('0\'dan büyük bir kWh değeri yaz (örn. 1,5).'); return; }
    if (wh > bal) { setErr(`Cüzdanında en fazla ${formatKwh2(bal)} var.`); return; }
    setErr(undefined); setBusy(true);
    if (op.kind === 'sell') {
      const res = await toast.runTx(() => api.sell({ marketId: op.marketId, wh }));
      if (res) { patch((d) => upShare(res.poolShare)(upBal(res.balance)(d))); close(); }
    } else {
      const res = await toast.runTx(() => api.retire({ marketId: op.marketId, wh, connectionId: conn || undefined }), { done: 'Sertifikan zincire yazıldı' });
      if (res) { patch((d) => ({ ...upBal(res.balance)(d), certificates: [res.certificate as Certificate, ...d.certificates.filter((c) => c.no !== res.certificate.no)] })); close(); }
    }
    setBusy(false);
  }
  const close = () => { setOp(null); setVal(''); setErr(undefined); setConn(''); };

  return (
    <div className={s.stack}>
      {showWallet && (
        <Card aria-labelledby="cuzdan-b">
          <CardHead id="cuzdan-b" title="Cüzdandaki enerji" hint={multi ? 'Pazar başına ayrı bakiye' : 'Elden satabilir ya da yeşil sertifikaya çevirebilirsin'} />
          {balances.length === 0 && <p className="small muted">Cüzdanında henüz enerji yok. Üretim ya da alım olunca burada görünür.</p>}
          {balances.map((b) => (
            <div className={s.row} key={b.marketId}>
              <div><Badge tone="bilgi">{marketName(b.marketId)}</Badge><p className="balance balance--sm" style={{ marginTop: 'var(--s-1)' }}>{formatKwh2(b.wh)}</p></div>
              <div className={s.actions}>
                {data.panels.some((p) => p.marketId === b.marketId) && <Button variant="secondary" size="sm" disabled={b.wh <= 0} onClick={() => setOp({ kind: 'sell', marketId: b.marketId })}>Elden sat</Button>}
                <Button variant="ghost" size="sm" disabled={b.wh <= 0} onClick={() => setOp({ kind: 'retire', marketId: b.marketId })}>Sertifika al</Button>
              </div>
            </div>
          ))}
        </Card>
      )}
      {showIncome && (
        <Card aria-labelledby="gelir-b">
          <CardHead id="gelir-b" title="Çekilebilir gelir" hint={multi ? 'Pazar başına ayrı gelir' : 'Havuz payından biriken MON'} />
          {incomes.length === 0 && <p className="small muted">Henüz çekilebilir gelirin yok.</p>}
          {incomes.map((p) => (
            <div className={s.row} key={p.marketId}>
              <div>
                <Badge tone="bilgi">{marketName(p.marketId)}</Badge>
                <p className="balance balance--sm" style={{ marginTop: 'var(--s-1)' }}>{formatMon4(p.claimableIncome)}</p>
                <span className="small muted">{tlHint(p.claimableIncome)} · temsili · havuz payın {Number(p.shares).toLocaleString('tr-TR')} / {Number(p.totalShares).toLocaleString('tr-TR')}</span>
              </div>
              <Button size="sm" loading={claiming === p.marketId} disabled={p.claimableIncome.mon <= 0} onClick={() => claim(p.marketId)} iconAfter="wallet">Gelirimi çek</Button>
            </div>
          ))}
        </Card>
      )}
      <Modal open={op !== null} onClose={close} title={op?.kind === 'sell' ? 'Elden sat' : 'Sertifika al'}
        actions={<><Button variant="ghost" onClick={close}>Vazgeç</Button><Button loading={busy} onClick={submit}>{op?.kind === 'sell' ? 'Havuza sat' : 'Yak ve sertifika al'}</Button></>}>
        {op && <p className="small muted">{marketName(op.marketId)} · cüzdanında {formatKwh2(data.balances.find((b) => b.marketId === op.marketId)?.wh ?? 0)} var.</p>}
        <Input label="Miktar" unit="kWh" inputMode="decimal" value={val} error={err} data-autofocus onChange={(e) => setVal(e.target.value)}
          hint={op?.kind === 'retire' ? 'Bu enerji bir kez kullanıldı sayılır ve tekrar sayılamaz.' : 'Satılan enerji havuza girer, gelirin payına göre birikir.'} />
        {op?.kind === 'retire' && connsIn(op.marketId).length > 0 && (
          <Select label="Hangi bağlantı için?" value={conn} onChange={(e) => setConn(e.target.value)}>
            <option value="">Seçme (genel)</option>
            {connsIn(op.marketId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
      </Modal>
    </div>
  );
}
