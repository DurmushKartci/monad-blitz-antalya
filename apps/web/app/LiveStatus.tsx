'use client';
import { useLive } from '@/lib/live';
import { LiveDot } from '@/components/Badge';
import { formatTime } from '@/lib/format';
export function LiveStatus() {
  const { online, clock, stopped } = useLive();
  return <div className="row row--between" role="status"><LiveDot online={online} /><span className="small">Demo saati: {clock ? formatTime(clock.demoTime) : 'bekleniyor'}{clock && !clock.running ? ' · duraklatıldı' : ''}</span><span className="small">{stopped ? 'Harcama sınırı: demo durduruldu' : clock?.running ? `Sonraki zincir kaydı: ${Math.ceil(clock.nextSettlementInSec)} sn` : 'Sonraki zincir kaydı: bekleniyor'}</span></div>;
}
export function LiveBadge() { const { online } = useLive(); return <LiveDot online={online} />; }
