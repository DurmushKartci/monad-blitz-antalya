import type { Series } from '@/components/hesap/util';

/** İstanbul demo günü: 06:30–18:30 sinüs eğrisi, %80 verim, tamamlanan 15 dk dilimler. */
export function estimatedProduction(capacityKwp: number, demoTime: string): Series {
  const date = new Date(demoTime);
  const slots = Array<number>(96).fill(0);
  if (!Number.isFinite(date.getTime()) || !Number.isFinite(capacityKwp) || capacityKwp < 0) {
    return { data: [], slots, totalWh: 0, day: null, isToday: false, count: 0 };
  }
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const minutes = Number(parts.find(p => p.type === 'hour')!.value) * 60 + Number(parts.find(p => p.type === 'minute')!.value);
  const count = Math.floor(minutes / 15);
  const data = [];
  for (let i = 0; i < count; i++) {
    const hour = i / 4;
    const curve = hour >= 6.5 && hour < 18.5 ? Math.sin(Math.PI * (hour - 6.5) / 12) : 0;
    const wh = capacityKwp * Math.max(0, curve) * 0.25 * 0.8 * 1000;
    slots[i] = wh;
    data.push({ label: `${String(Math.floor(hour)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`, wh });
  }
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(date);
  return { data, slots, totalWh: slots.reduce((a, b) => a + b, 0), day, isToday: true, count };
}
