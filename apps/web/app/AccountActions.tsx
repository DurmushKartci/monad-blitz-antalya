'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { UserResponse, Market, Panel, Connection, BuyRule, SellRule } from '@gunes-payi/shared';
import { Cuzdan } from '@/components/hesap/Cuzdan';
import { SatisKurali } from '@/components/hesap/SatisKurali';
import { AlimKurali } from '@/components/hesap/AlimKurali';
import { ButceKarti } from '@/components/hesap/ButceKarti';
import { useToast } from '@/components/Toast';
import { api } from '@/lib/api';
export function WalletActions({ initial, markets }: { initial: UserResponse; markets: Market[] }) {
  const [data, setData] = useState(initial);
  const router = useRouter();
  useEffect(() => setData(initial), [initial]);
  return <Cuzdan marketSupply={id => markets.find(m => m.id === id)?.supplyWh} data={data} marketName={id => markets.find(m => m.id === id)?.name ?? id} showIncome={!!data.panels.length} showWallet patch={fn => { setData(fn); router.refresh(); }} />;
}
export function RuleEditor({ panel, connection, market }: { panel?: Panel; connection?: Connection; market?: Market }) {
  const toast = useToast(); const router = useRouter(); const [busy, setBusy] = useState(false);
  const [conn, setConn] = useState(connection);
  useEffect(() => setConn(connection), [connection]);
  async function save(rule: BuyRule | SellRule) {
    setBusy(true);
    const result = await toast.runTx(async () => { if (panel) return { tx: (await api.panelRule({ id: panel.id, rule: rule as SellRule })).tx }; return { tx: (await api.connectionRule({ id: connection!.id, rule: rule as BuyRule })).tx }; }, { done: 'Kuralın zincire yazıldı' });
    setBusy(false); if (result) router.refresh();
  }
  if (panel) return <SatisKurali key={JSON.stringify(panel.rule)} initial={panel.rule} market={market} busy={busy} onSubmit={save} />;
  if (!conn) return null;
  return <AlimKurali key={JSON.stringify(conn.rule)} initial={conn.rule} market={market} busy={busy} onSubmit={save} />;
}

export function BudgetEditor({ connection }: { connection: Connection }) {
  const [current, setCurrent] = useState(connection);
  const router = useRouter();
  useEffect(() => setCurrent(connection), [connection]);
  return <ButceKarti connection={current} onChange={next => { setCurrent(next); router.refresh(); }} />;
}
