'use client';
import { useState } from 'react';
import type { Connection } from '@gunes-payi/shared';
import { api } from '@/lib/api';
import { formatMon4, tlHint } from '@/lib/format';
import { Banner } from '../Banner';
import { Button } from '../Button';
import { Card, CardHead } from '../Card';
import { Input } from '../Field';
import { Modal } from '../Modal';
import { useToast } from '../Toast';
import { NUM_ERR, parseDecimal, toMon } from './util';
import s from './hesap.module.css';

/** Otomasyon bütçesi kartı: kalan MON, Yatır, Çek. Başarıda güncel bağlantıyı onChange ile verir. */
export function ButceKarti({ connection, onChange }: { connection: Connection; onChange: (c: Connection) => void }) {
  const toast = useToast();
  const [op, setOp] = useState<'deposit' | 'withdraw' | null>(null);
  const [val, setVal] = useState('');
  const [err, setErr] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const left = connection.rule.deposit;

  async function go() {
    const n = parseDecimal(val);
    if (n === null) { setErr(NUM_ERR); return; }
    if (n <= 0) { setErr('0\'dan büyük bir MON tutarı yaz.'); return; }
    if (op === 'withdraw' && n > left.mon) { setErr(`En fazla ${formatMon4(left)} çekebilirsin.`); return; }
    setErr(undefined); setBusy(true);
    const req = { connectionId: connection.id, amount: toMon(n) };
    const res = await toast.runTx(() => (op === 'deposit' ? api.deposit(req) : api.withdraw(req)));
    setBusy(false);
    if (res) { onChange(res.connection); setOp(null); setVal(''); }
  }
  const close = () => { setOp(null); setVal(''); setErr(undefined); };

  return (
    <>
    <Card variant="data" className={s.butce} aria-labelledby="butce-b">
      <CardHead id="butce-b" title="Otomasyon bütçesi" hint="Sistemin senin yerine alım yaparken harcayabileceği MON" />
      <p className="balance">{left.mon.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}<span className="unit">MON</span></p>
      <span className="small">{tlHint(left)} · temsili</span>
      {left.mon <= 0 && <Banner tone="uyari" title="Otomatik alım için bütçe yatır">Bütçe 0 iken sistem senin yerine alım yapamaz.</Banner>}
      <div className="row" style={{ marginTop: 'var(--s-3)' }}>
        <Button variant="primary" onClick={() => setOp('deposit')}>Yatır</Button>
        <Button variant="secondary" onClick={() => setOp('withdraw')} disabled={left.mon <= 0}>Çek</Button>
      </div>
    </Card>
    <Modal open={op !== null} onClose={close} title={op === 'deposit' ? 'Bütçe yatır' : 'Bütçeden çek'}
        actions={<><Button variant="ghost" onClick={close}>Vazgeç</Button><Button loading={busy} onClick={go}>{op === 'deposit' ? 'Yatır' : 'Çek'}</Button></>}>
        <Input label="Tutar" unit="MON" inputMode="decimal" value={val} error={err} data-autofocus onChange={(e) => setVal(e.target.value)}
          hint={`Şu an bütçede ${formatMon4(left)} var.`} />
      </Modal>
    </>
  );
}
