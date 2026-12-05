export function consumptionWh(kind: string, hour: number, slotHours: number): number {
    const peak = (center: number, width: number) => Math.exp(-(((hour - center) / width) ** 2));
    const watts = kind === 'facility' ? 8000 : kind === 'shop' ? 1800 : 350;
    return Math.round(watts * (0.4 + peak(8, 2) + 1.4 * peak(19, 3)) * slotHours);
}
