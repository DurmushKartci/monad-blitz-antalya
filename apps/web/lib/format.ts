import deployment from '@gunes-payi/shared/abi/deployment.json';
import { priceAt } from '@gunes-payi/shared';
import type { Market, MarketKind, MonAmount, Wh, ConnectionKind, ISODate } from '@gunes-payi/shared';

/** Temsili TL/MON oranı (canlı kur iddiası yok); mockup'ta 1 MON ≈ ₺2,50. */
export const TL_RATE = 2.5;

export const EXPLORER_BASE = 'https://testnet.monadvision.com';
export const CONTRACT_ADDRESS: string = deployment.address;
export const CHAIN_ID: number = deployment.chainId;
export const explorerAddressUrl = (addr: string) => `${EXPLORER_BASE}/address/${addr}`;
export const explorerTxUrl = (hash: string) => `${EXPLORER_BASE}/tx/${hash}`;

const nf = (min: number, max: number) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: min, maximumFractionDigits: max });
const n2 = nf(2, 2);
const nPrice = nf(2, 4);
const nMon = nf(2, 4);

/** 12,40 kWh (2 ondalık). Birimsiz sayı için kwhNum. */
export const kwhNum = (wh: Wh): string => n2.format(wh / 1000);
export const formatKwh2 = (wh: Wh): string => `${kwhNum(wh)} kWh`;
/** 0,0012 MON/kWh benzeri; en az 2, en çok 4 ondalık. */
export const priceNum = (mon: number): string => nPrice.format(mon);
export const formatPrice = (mon: number | MonAmount): string => `${priceNum(typeof mon === 'number' ? mon : mon.mon)} MON/kWh`;
export const monNum = (mon: number | MonAmount): string => nMon.format(typeof mon === 'number' ? mon : mon.mon);
export const formatMon4 = (mon: number | MonAmount): string => `${monNum(mon)} MON`;
/** ≈ ₺0,05 (temsili). */
export const tlHint = (mon: number | MonAmount, rate = TL_RATE): string =>
  `≈ ${new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format((typeof mon === 'number' ? mon : mon.mon) * rate)}`;
export const formatPercent = (v: number): string => `%${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(v)}`;

/** Kullanıcının yazdığı "1,5" ya da "1.5" kWh değerini Wh tam sayısına çevirir; geçersizse null. */
export function parseKwhToWh(input: string): Wh | null {
  const t = input.trim();
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(t)) return null;
  const v = Number(t.replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0 || v > 1e9) return null;
  const wh = Math.round(v * 1000);
  return Number.isSafeInteger(wh) && wh > 0 ? wh : null;
}

export const shortAddr = (a: string): string => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
export const shortHash = shortAddr;

const TZ = 'Europe/Istanbul';
export const formatTime = (iso: ISODate): string =>
  new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));
export const formatDateTime = (iso: ISODate): string =>
  new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));
export const formatDate = (iso: ISODate): string =>
  new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(new Date(iso));

export const KIND_LABEL: Record<MarketKind, string> = { site: 'Site', apartman: 'Apartman', fabrika: 'Fabrika', osb: 'OSB' };
export const KIND_ICON: Record<MarketKind, string> = { site: 'sun', apartman: 'building', fabrika: 'factory', osb: 'factory' };
export const CONNECTION_LABEL: Record<ConnectionKind, string> = { home: 'Ev', shop: 'Dükkân', facility: 'Tesis' };
export const BUY_MODE_LABEL = { consumption: 'Tüketimimi karşıla', daily_target: 'Günlük hedef', off: 'Kapalı' } as const;
export const SELL_MODE_LABEL = { auto: 'Tam otomatik', manual: 'Elle' } as const;

/** Pazarın anlık fiyatı (arzdan, MON/kWh). */
export const marketPrice = (m: Market): number => priceAt(m.supplyWh, m);

/** On-chain shares are integers of arbitrary size; supply is Wh, displayed as kWh. */
export function formatPoolShare(shares: string, totalShares: string, supplyWh?: number): string {
  try {
    const own = BigInt(shares), total = BigInt(totalShares);
    if (own <= 0n || total <= 0n) return 'Bu pazarda havuz payın yok';
    const ratio = Number(own * 10n ** 15n / total) / 1e15;
    const percent = formatPercent(ratio * 100);
    const energy = supplyWh === undefined ? '' : ` · ≈ ${nf(0, 1).format(ratio * supplyWh / 1000)} kWh`;
    return `Havuz payın: ${percent}${energy}`;
  } catch { return 'Bu pazarda havuz payın yok'; }
}
