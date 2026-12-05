import type { Certificate } from '@gunes-payi/shared';
import { serverCall, marketData } from '@/lib/server-api';
import { notFound } from 'next/navigation';
import { ApiException } from '@/lib/transport';
import { Badge } from '@/components/Badge';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CopyButton } from '@/components/CopyButton';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { formatDateTime, formatKwh2, formatTime, shortAddr, shortHash, explorerAddressUrl } from '@/lib/format';
import s from '@/components/hesap/hesap.module.css';

export async function SertifikaGorunum({ no }: { no: string }) {
  let c: Certificate;
  try { c = (await serverCall('certificate', { no })).certificate; }
  catch (e) { if (e instanceof ApiException && e.status === 404) notFound(); throw e; }
  const market = (await marketData()).markets.find(m => m.id === c.marketId)?.name ?? c.marketId;
  const url = `/sertifika/${encodeURIComponent(no)}`;
  const production = c.originReadings.filter((r) => r.kind === 'production');
  return (
    <div className="container page-main">
      <div className={s.certWrap}>
        <div><span className="label-mono">Herkese açık doğrulama</span><h1 className="h1">Yeşil enerji sertifikası</h1></div>
        <Card as="article" className="cert" aria-labelledby="sert-no">
          <div>
            <Badge tone="sertifika" icon="leaf">Doğrulandı · zincirde kayıtlı</Badge>
            <p className="cert__id cert-id" id="sert-no">{c.no}</p>
            <p className="balance">{(c.wh / 1000).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<span className="unit">kWh</span></p>
            <dl className={s.certFacts}>
              <div><dt>Sahip</dt><dd>{c.owner.name} · <span className={`mono ${s.plain}`} title={c.owner.walletAddress}>{shortAddr(c.owner.walletAddress)}</span> <a className="link link--ext" href={explorerAddressUrl(c.owner.walletAddress)} target="_blank" rel="noopener">Adres<span className="sr-only"> (yeni sekme)</span></a></dd></div>
              <div><dt>Pazar</dt><dd>{market}</dd></div>
              <div><dt>Düzenlenme</dt><dd>{formatDateTime(c.issuedAt)}</dd></div>
              <div><dt>Yakma işlemi</dt><dd><span className={`mono ${s.plain}`}>{shortHash(c.tx.hash)}</span> <a className="link link--ext" href={c.tx.explorerUrl} target="_blank" rel="noopener">Gezginde gör<span className="sr-only"> (yeni sekme)</span></a></dd></div>
              <div><dt>Yakılan tüketim noktası</dt><dd>{c.connectionId ?? 'Tüketim noktası belirtilmedi'}</dd></div>
            </dl>
            <div style={{ marginTop: 'var(--s-5)' }}><Banner tone="bilgi" title="Bu enerji bir kez kullanıldı ve tekrar sayılamaz">Sertifikadaki kWh zincirde yakıldı; aynı enerji bir daha sertifikaya çevrilemez.</Banner></div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cert__mascot" src="/assets/maskot/gunes-yaprak.svg" alt="" width={96} height={96} />
        </Card>

        <Card as="section" aria-labelledby="kok-b">
          <h2 className="h3" id="kok-b">Köken</h2>
          <p className="small muted">{market} pazarındaki {production.length || 'ilgili'} güneş üretimi okumasından gelir.</p>
          {production.length ? (
            <ul className="feed">
              {production.map((r) => (
                <li className="tx" key={r.id}>
                  <span className="icon-tile icon-tile--gunes"><Icon name="sun" /></span>
                  <div><div className="tx__title">Üretim · {formatKwh2(r.wh)}</div><div className="tx__time">{formatTime(r.slot)} · blok {r.blockNumber} · <span className="tx__hash">{shortHash(r.tx.hash)}</span></div></div>
                  <div><a className="tx__link link link--ext" href={r.tx.explorerUrl} target="_blank" rel="noopener">Gezginde gör<span className="sr-only"> (yeni sekme)</span></a></div>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">Köken okumaları bu sertifikada listelenmemiş.</p>}
        </Card>

        <Card as="section" aria-labelledby="adr-b" variant="outline">
          <h2 className="h3" id="adr-b">Bu sayfanın adresi</h2>
          <div className="row"><span className={`mono small ${s.addr} ${s.plain}`}>{url}</span><CopyButton value={url} label="Sayfa adresini kopyala" /></div>
          <p className="small muted">Sertifikayı paylaşmak için adresi kopyala. QR kodu henüz yok.</p>
        </Card>
      </div>
    </div>
  );
}
