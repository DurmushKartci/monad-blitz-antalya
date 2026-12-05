import type { ConnectionKind, Connection, Market, MonAmount, Panel, Reading, Wh } from '@gunes-payi/shared';

/** MON/kWh ya da MON sayısından MonAmount (wei 6 ondalıkla yuvarlanır, 10^18 tabanında). */
export function toMon(mon: number): MonAmount {
  if (!Number.isFinite(mon) || mon < 0) return { wei: '0', mon: 0 }; // BigInt(NaN/Infinity) fırlatır; çağıranlar zaten doğrular
  const micro = Math.round(mon * 1e6);
  return { wei: (BigInt(micro) * 10n ** 12n).toString(), mon: micro / 1e6 };
}

export const NUM_ERR = 'Geçerli bir sayı yaz.';
const MAX_DECIMAL = 1e9;

/** "0,4" ya da "0.4" → sayı. Yalnız rakam ve tek ondalık ayracı kabul edilir; boş, 1e3, 0x10, negatif ve 1e9 üstü null. */
export function parseDecimal(input: string): number | null {
  const t = input.trim();
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  const v = Number(t.replace(',', '.'));
  return Number.isFinite(v) && v <= MAX_DECIMAL ? v : null;
}

const TZ = 'Europe/Istanbul';
const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));
const hm = (iso: string) => new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));

export interface Series { data: { label: string; wh: Wh }[]; totalWh: Wh; day: string | null; isToday: boolean; /** 96 dilimlik (15 dk) gün; okuması olmayan dilim 0 */ slots: Wh[]; count: number }

const partsFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ });
const slotIndex = (iso: string) => {
  const p = partsFmt.formatToParts(new Date(iso));
  const h = Number(p.find((x) => x.type === 'hour')?.value ?? 0), m = Number(p.find((x) => x.type === 'minute')?.value ?? 0);
  return Math.min(95, h * 4 + Math.floor(m / 15));
};

/** Okumalardan (readings) 15 dk seri. Bugün okuma yoksa en son okuma gününü gösterir (isToday=false). Okuma yoksa boş. */
export function slotSeries(readings: Reading[], kind: Reading['kind'], sourceIds?: string[]): Series {
  const rs = readings.filter((r) => r.kind === kind && (!sourceIds || sourceIds.includes(r.sourceId)));
  if (!rs.length) return { data: [], totalWh: 0, day: null, isToday: false, slots: Array(96).fill(0), count: 0 };
  const today = dayKey(new Date().toISOString());
  const last = rs.map((r) => dayKey(r.slot)).sort().pop() as string;
  const day = rs.some((r) => dayKey(r.slot) === today) ? today : last;
  const bySlot = new Map<string, number>();
  for (const r of rs) if (dayKey(r.slot) === day) bySlot.set(r.slot, (bySlot.get(r.slot) ?? 0) + r.wh);
  const data = [...bySlot.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([slot, wh]) => ({ label: hm(slot), wh }));
  const slots: Wh[] = Array(96).fill(0);
  for (const [slot, wh] of bySlot) slots[slotIndex(slot)] += wh;
  return { data, totalWh: data.reduce((a, d) => a + d.wh, 0), day, isToday: day === today, slots, count: data.length };
}

export const dayLabel = (day: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

export const KIND_OPTIONS: { value: ConnectionKind; label: string; icon: string }[] = [
  { value: 'home', label: 'Ev', icon: 'home' },
  { value: 'shop', label: 'Dükkân', icon: 'building' },
  { value: 'facility', label: 'Tesis', icon: 'factory' },
];

export const BUY_MODE_HELP = {
  consumption: 'Ölçülen tüketimin kadar enerji, fiyat tavanın altındayken alınır.',
  daily_target: 'Her gün belirlediğin kWh hedefine ulaşana kadar alınır.',
  off: 'Otomatik alım durur; istediğin zaman pazardan elle alabilirsin.',
} as const;

/** Yeni kaydedilen panel/bağlantıyı detay sayfası bulabilsin diye oturum boyunca saklar (sunucu listesi henüz görmemiş olabilir). */
const KEY = 'gp.yeni-kayit';
export function stashCreated(kind: 'panel' | 'connection', item: Panel | Connection) {
  try { sessionStorage.setItem(`${KEY}.${kind}.${item.id}`, JSON.stringify(item)); } catch { /* özel mod */ }
}
export function readCreated<T>(kind: 'panel' | 'connection', id: string): T | null {
  try { const raw = sessionStorage.getItem(`${KEY}.${kind}.${id}`); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}

export const marketLabel = (m: Market | undefined, id: string) => m?.name ?? id;
