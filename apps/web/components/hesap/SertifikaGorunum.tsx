'use client';
import { useEffect, useState } from 'react';
import type { Certificate } from '@gunes-payi/shared';
import { api, errorMessage, ApiException } from '@/lib/api';
import { Badge } from '../Badge';
import { Banner } from '../Banner';
import { Button } from '../Button';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import { EmptyState } from '../EmptyState';
import { Icon } from '../Icon';
import { Skeleton } from '../Skeleton';
import { formatDateTime, formatKwh2, formatTime, shortAddr, shortHash, explorerAddressUrl } from '@/lib/format';
import s from './hesap.module.css';

type State = { kind: 'loading' } | { kind: 'ok'; c: Certificate; market: string } | { kind: 'missing' } | { kind: 'error'; msg: string };

/** Herkese açık sertifika belgesi; giriş gerekmez. */
export function SertifikaGorunum({ no }: { no: string }) {
  const [st, setSt] = useState<State>({ kind: 'loading' });
  const [url, setUrl] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => { setUrl(window.location.href); }, []);
  useEffect(() => {
    let live = true;
    setSt({ kind: 'loading' });
    Promise.all([api.certificate(no), api.markets().catch(() => null)])
      .then(([r, m]) => live && setSt({ kind: 'ok', c: r.certificate, market: m?.markets.find((x) => x.id === r.certificate.marketId)?.name ?? r.certificate.marketId }))
      .catch((e) => live && setSt(e instanceof ApiException && e.status === 404 ? { kind: 'missing' } : { kind: 'error', msg: errorMessage(e) }));
    return () => { live = false; };
  }, [no, n]);

  if (st.kind === 'loading') return <div className="container page-main" aria-busy="true"><Skeleton variant="title" style={{ width: 240 }} /><Skeleton style={{ width: '100%', height: 280 }} /></div>;
  if (st.kind === 'missing') {
    return (
      <div className="container page-main">
        <EmptyState title="Böyle bir sertifika yok" image="/assets/maskot/gunes-yaprak.svg" action={<Button href="/pazarlar" variant="secondary">Pazarlara göz at</Button>}>
          <span className={`mono ${s.plain}`}>{no}</span> numaralı bir sertifika bulamadık. Numarayı kontrol edip tekrar dene.
        </EmptyState>
      </div>
    );
  }
  if (st.kind === 'error') return <div className="container page-main"><Banner tone="hata" title="Sertifika yüklenemedi">{st.msg}</Banner><div><Button onClick={() => setN((x) => x + 1)}>Tekrar dene</Button></div></div>;

  const { c, market } = st;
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
