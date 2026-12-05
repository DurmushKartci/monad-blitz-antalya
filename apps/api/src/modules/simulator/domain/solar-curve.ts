export function productionWh(capacityKwp: number, hour: number, slotHours: number, cloud: number): number {
    const sun = hour >= 6 && hour <= 20 ? Math.sin(Math.PI * (hour - 6) / 14) : 0;
    return Math.max(0, Math.round(capacityKwp * 1000 * sun * slotHours * cloud));
}
