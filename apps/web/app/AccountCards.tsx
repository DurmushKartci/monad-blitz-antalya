import Link from 'next/link';
import type { Certificate, Connection, Panel, Trade } from '@gunes-payi/shared';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { TxRow } from '@/components/TxRow';
import { CONNECTION_LABEL, formatDateTime, formatMon4, formatKwh2, formatPrice, formatTime, kwhNum } from '@/lib/format';
import { buyModeLabel } from '@/lib/rule-labels';
import { sellRuleSummary } from '@/lib/rule-labels';

export function PanelKarti({ panel, marketName }: { panel: Panel; marketName: string }) {
  const r = panel.rule;
  return (
    <Card as="article" className="panel-card">
      <div className="panel-card__name">
        <span className="icon-tile icon-tile--gunes"><Icon name="panel" /></span>
        <div><h3 className="h3">{panel.name}</h3><span className="small muted">{marketName}</span></div>
      </div>
      <div className="row">
        <Badge tone="uretim">{sellRuleSummary(r)}</Badge>
        <Badge>En az {formatPrice(r.minPrice)}</Badge>
        <Badge tone={panel.approved ? 'basari' : 'uyari'}>{panel.approved ? 'Onaylı' : 'Onay bekliyor'}</Badge>
      </div>
      <div className="panel-card__metrics">
        <div><div className="label-mono">Kapasite</div><div className="balance">{panel.capacityKwp.toLocaleString('tr-TR')}<span className="unit">kWp</span></div></div>
        <div><div className="label-mono">Satışa giden pay</div><div className="balance">{r.mode === 'manual' ? '–' : `%${r.sellPercent}`}</div></div>
      </div>
      <div className="meter" aria-hidden="true"><span style={{ ['--p' as string]: `${r.mode === 'manual' ? 0 : r.sellPercent}%` }} /></div>
      <div><Button href={`/panel/${panel.id}`} variant="secondary" size="sm">Üretimi ve kuralı aç</Button></div>
    </Card>
  );
}

export function BaglantiKarti({ c, marketName }: { c: Connection; marketName: string }) {
  const r = c.rule;
  return (
    <Card as="article" className="point-card">
      <div className="row row--between">
        <div className="panel-card__name">
          <span className="icon-tile icon-tile--gece"><Icon name={c.kind === 'home' ? 'home' : c.kind === 'shop' ? 'building' : 'factory'} /></span>
          <div><h3 className="h3">{c.name}</h3><span className="small muted">{marketName}</span></div>
        </div>
        <Badge tone={c.approved ? 'basari' : 'uyari'}>{c.approved ? 'Onaylı' : 'Onay bekliyor'}</Badge>
      </div>
      <div className="point-card__rows">
        <div><span className="muted">Tür</span><b>{CONNECTION_LABEL[c.kind]}</b></div>
        <div><span className="muted">Alım kuralı</span><b>{buyModeLabel(r.mode)}</b></div>
        <div><span className="muted">Tavan fiyat</span><b>{formatPrice(r.maxPrice)}</b></div>
        <div><span className="muted">Günlük bütçe</span><b>{formatMon4(r.dailyBudget)}</b></div>
        <div><span className="muted">Otomasyon bütçesi</span><b>{formatMon4(r.deposit)}</b></div>
      </div>
      {r.deposit.mon <= 0 && r.mode !== 'off' && <Badge tone="uyari" icon="alert">Otomatik alım için bütçe yatır</Badge>}
      <div><Button href={`/baglanti/${c.id}`} variant="secondary" size="sm">Tüketimi, kuralı ve bütçeyi aç</Button></div>
    </Card>
  );
}

export function SertifikaKarti({ c, marketName }: { c: Certificate; marketName: string }) {
  return (
    <Card as="article" className="cert">
      <div>
        <Badge tone="sertifika" icon="leaf">Yeşil sertifika</Badge>
        <h3 className="h3 cert-title">{formatKwh2(c.wh)} · {marketName}</h3>
        <p className="cert__id">{c.no}</p>
        <p className="small muted">{formatDateTime(c.issuedAt)} · bir kez kullanıldı</p>
        <div className="row">
          <Link className="link cert-link" href={`/sertifika/${c.no}`}>Sertifikayı aç</Link>
          <a className="link link--ext cert-link" href={c.tx.explorerUrl} target="_blank" rel="noopener">Gezginde gör<span className="sr-only"> (yeni sekme)</span></a>
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="cert__mascot" src="/assets/maskot/gunes-yaprak.svg" alt="" width={96} height={96} />
    </Card>
  );
}

export function IslemListesi({ trades, marketName }: { trades: Trade[]; marketName: (id: string) => string }) {
  return (
    <ul className="feed">
      {trades.map((t) => (
        <TxRow key={t.id} icon="down" tile="yaprak" title={`Alım · ${kwhNum(t.wh)} kWh · ${marketName(t.marketId)}`}
          time={`${formatTime(t.at)}${t.isAuto ? ' · otomatik' : ''}`} amount={formatMon4(t.total)} hash={t.tx.hash} explorerUrl={t.tx.explorerUrl} />
      ))}
    </ul>
  );
}
