import type { Market, UserResponse } from '@gunes-payi/shared';
import { CONNECTION_LABEL, KIND_LABEL, formatKwh2, formatMon4, kwhNum, formatDateTime } from './format';

/** Türkçe/aksan duyarsız küçük harf: "Güneşli" ile "gunesli" eşleşir. */
export const norm = (s: string): string =>
  s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[’']/g, '');

export type ResultGroupKey = 'pazar' | 'panel' | 'baglanti' | 'sertifika' | 'islem';
export interface SearchResult {
  id: string;
  group: ResultGroupKey;
  title: string;
  sub: string;
  /** Uygulama içi yol; işlem sonuçlarında gezgin adresi (external=true) */
  href: string;
  external?: boolean;
  badge?: string;
}
export const GROUP_LABEL: Record<ResultGroupKey, string> = {
  pazar: 'Pazarlar', panel: 'Panellerim', baglanti: 'Tüketim noktalarım', sertifika: 'Sertifikalarım', islem: 'İşlemlerim',
};
export const GROUP_ORDER: ResultGroupKey[] = ['pazar', 'panel', 'baglanti', 'sertifika', 'islem'];

const hit = (q: string, ...parts: (string | undefined)[]) => {
  const n = norm(q.trim());
  return n === '' || parts.some((p) => p && norm(p).includes(n));
};

/** Pazar arama: ad ve tür (Site/Apartman/Fabrika/OSB). */
export function filterMarkets(markets: Market[], q: string, kind: string = 'all'): Market[] {
  return markets.filter((m) => (kind === 'all' || m.kind === kind) && hit(q, m.name, KIND_LABEL[m.kind], m.kind, m.manager.name));
}

/**
 * "Bende ara": GET /users/:id verisinden istemci tarafı filtre. Paneller, bağlantılar, sertifikalar,
 * işlemler (recentTrades) ve eşleşen pazarlar türüne göre gruplanır; her sonuç ilgili sayfaya gider.
 */
export function searchAccount(q: string, markets: Market[], account: UserResponse | null): SearchResult[] {
  const mname = (id: string) => markets.find((m) => m.id === id)?.name ?? id;
  const out: SearchResult[] = [];
  for (const m of filterMarkets(markets, q)) {
    out.push({ id: `p-${m.id}`, group: 'pazar', title: m.name, sub: `${KIND_LABEL[m.kind]} · ${formatMon4(m.currentPrice)}/kWh`, href: `/pazar/${encodeURIComponent(m.id)}`, badge: KIND_LABEL[m.kind] });
  }
  if (!account) return out;
  for (const p of account.panels) {
    if (hit(q, p.name, mname(p.marketId), 'panel', `${p.capacityKwp} kWp`))
      out.push({ id: `pn-${p.id}`, group: 'panel', title: p.name, sub: `${mname(p.marketId)} · ${p.capacityKwp} kWp`, href: `/panel/${encodeURIComponent(p.id)}`, badge: 'Panel' });
  }
  for (const c of account.connections) {
    if (hit(q, c.name, mname(c.marketId), CONNECTION_LABEL[c.kind], 'tüketim noktası', 'bağlantı'))
      out.push({ id: `bg-${c.id}`, group: 'baglanti', title: c.name, sub: `${mname(c.marketId)} · ${CONNECTION_LABEL[c.kind]}`, href: `/baglanti/${encodeURIComponent(c.id)}`, badge: CONNECTION_LABEL[c.kind] });
  }
  for (const c of account.certificates) {
    if (hit(q, c.no, mname(c.marketId), 'sertifika', `${kwhNum(c.wh)}`))
      out.push({ id: `s-${c.no}`, group: 'sertifika', title: c.no, sub: `${formatKwh2(c.wh)} · ${mname(c.marketId)} · ${formatDateTime(c.issuedAt)}`, href: `/sertifika/${encodeURIComponent(c.no)}`, badge: 'Sertifika' });
  }
  for (const t of account.recentTrades) {
    if (hit(q, t.tx.hash, t.id, mname(t.marketId), 'alım', 'işlem', t.buyer.name))
      out.push({ id: `i-${t.id}`, group: 'islem', title: `${formatKwh2(t.wh)} alım · ${formatMon4(t.total)}`, sub: `${mname(t.marketId)} · ${formatDateTime(t.at)}`, href: t.tx.explorerUrl, external: true, badge: 'Gezgin' });
  }
  return out;
}
