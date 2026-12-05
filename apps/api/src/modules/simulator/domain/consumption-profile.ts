import { productionWh } from './solar-curve';
const peak = (hour: number, center: number, width: number) => Math.exp(-(((hour - center) / width) ** 2));
export const demandWeight = (kind: string) => kind === 'facility' ? 10 : kind === 'shop' ? 3 : 1;
export const demandShape = (hour: number) => 0.4 + peak(hour, 8, 2) + 1.4 * peak(hour, 19, 3);
const dailyShape = Array.from({ length: 96 }, (_, i) => demandShape(i / 4)).reduce((a, b) => a + b, 0);
export function dailyProductionWh(capacityKwp: number): number {
    return Array.from({ length: 96 }, (_, i) => productionWh(capacityKwp, i / 4, 0.25, 0.9)).reduce((a, b) => a + b, 0);
}
/** Per-market demand is 115% of generation, distributed by connection load and time. */
export function balancedConsumptionWh(kind: string, hour: number, dailyProduction: number, totalWeight: number): number {
    if (totalWeight <= 0 || dailyProduction <= 0) return 0;
    return Math.round(1.15 * dailyProduction * demandWeight(kind) / totalWeight * demandShape(hour) / dailyShape);
}
export function consumptionWh(kind: string, hour: number, slotHours: number): number {
    const watts = kind === 'facility' ? 8000 : kind === 'shop' ? 1800 : 350;
    return Math.round(watts * demandShape(hour) * slotHours);
}
