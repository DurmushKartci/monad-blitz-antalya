import type { Market, MonAmount, Wh } from './types.ts';
type PriceMarket = Pick<Market, 'refPrice' | 'refSupplyWh' | 'floor' | 'cap'>;
/** Gösterim fiyatı MON/kWh. Kesin zincir işlemlerinde wei ve tamsayı aritmetiği kullanılır. */
export function priceAt(supplyWh: Wh, market: PriceMarket): number {
  if (!Number.isSafeInteger(supplyWh) || supplyWh < 0) throw new RangeError('Arz geçerli bir Wh tam sayısı olmalı.');
  const { refPrice, refSupplyWh, floor, cap } = market;
  if (!Number.isSafeInteger(refSupplyWh) || refSupplyWh <= 0 ||
      ![refPrice.mon, floor.mon, cap.mon].every(v => Number.isFinite(v) && v >= 0) ||
      floor.mon > refPrice.mon || refPrice.mon > cap.mon) throw new RangeError('Pazar fiyat sınırları geçersiz.');
  return supplyWh === 0 ? cap.mon : Math.min(cap.mon, Math.max(floor.mon, refPrice.mon * (refSupplyWh / supplyWh)));
}
export function kwh(wh: Wh): number { return wh / 1000; }
const decimal = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 });
export function formatKwh(wh: Wh): string { return `${decimal.format(kwh(wh))} kWh`; }
export function formatMon(value: number | MonAmount): string { return `${decimal.format(typeof value === 'number' ? value : value.mon)} MON`; }
/** rate = temsili TL / MON; canlı kur iddiası yoktur. */
export function formatTl(mon: number, rate: number): string {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(mon * rate);
}
