'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useState } from 'react';
import type { Market, MarketKind, MarketResponse, UserResponse } from '@gunes-payi/shared';
import { api, errorMessage } from '@/lib/api';
import { KIND_LABEL } from '@/lib/format';
import { GROUP_LABEL, GROUP_ORDER, filterMarkets, searchAccount, type SearchResult } from '@/lib/search';
import { useSession } from '@/lib/session';
import { Badge } from '../Badge';
import { Banner } from '../Banner';
import { Button } from '../Button';
import { Card } from '../Card';
import { EmptyState } from '../EmptyState';
import { Icon } from '../Icon';
import { Segment } from '../Segment';
import { Skeleton } from '../Skeleton';
import { TabPanel, Tabs } from '../Tabs';
import { MarketCard } from './MarketCard';

type KindFilter = 'all' | MarketKind;
const GROUP_ICON = { pazar: 'store', panel: 'panel', baglanti: 'plug', sertifika: 'leaf', islem: 'cube' } as const;

function ResultRow({ r }: { r: SearchResult }) {
  const body = (
    <>
      <span className={`icon-tile${r.group === 'sertifika' ? ' icon-tile--yaprak' : r.group === 'panel' ? ' icon-tile--gunes' : ''}`}><Icon name={GROUP_ICON[r.group]} /></span>
      <div className="result-row__body"><div className="body-strong">{r.title}</div><div className="small muted">{r.sub}</div></div>
      {r.badge && <Badge tone={r.group === 'sertifika' ? 'sertifika' : r.group === 'panel' ? 'uretim' : 'nötr'}>{r.badge}</Badge>}
    </>
  );
  return (
    <li className="result-row">
      {r.external
        ? <a className="result-row__link" href={r.href} target="_blank" rel="noopener">{body}<span className="sr-only"> (yeni sekme, gezgin)</span></a>
        : <Link className="result-row__link" href={r.href}>{body}</Link>}
    </li>
  );
}

/** /pazarlar: arama kutusu, tür filtresi, pazar kartları ve girişliyken "Bende ara" (panel, bağlantı, sertifika, işlem). */
export function PazarlarSayfasi() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { user, ready } = useSession();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [tab, setTab] = useState(params.get('sekme') === 'bende' ? 'bende' : 'pazarlar');
  const [kind, setKind] = useState<KindFilter>('all');
  const [markets, setMarkets] = useState<Market[] | null>(null);
  const [details, setDetails] = useState<Record<string, MarketResponse>>({});
  const [loadErr, setLoadErr] = useState('');
  const [account, setAccount] = useState<UserResponse | null>(null);
  const base = useId();
  const inputId = useId();

  // Header aramasından gelen (?q=&sekme=) değişiklikleri
  const pq = params.get('q') ?? '', ps = params.get('sekme');
  useEffect(() => { setQ(pq); setTab(ps === 'bende' ? 'bende' : 'pazarlar'); }, [pq, ps]);

  useEffect(() => {
    let off = false;
    api.markets().then(async (r) => {
      if (off) return;
      setMarkets(r.markets);
      const all = await Promise.allSettled(r.markets.map((m) => api.market(m.id)));
      if (off) return;
      const map: Record<string, MarketResponse> = {};
      all.forEach((d) => { if (d.status === 'fulfilled') map[d.value.market.id] = d.value; });
      setDetails(map);
    }).catch((e) => !off && setLoadErr(errorMessage(e)));
    return () => { off = true; };
  }, []);
  useEffect(() => {
    if (!user) { setAccount(null); return; }
    let off = false;
    api.user(user.id).then((a) => !off && setAccount(a)).catch(() => !off && setAccount(null));
    return () => { off = true; };
  }, [user]);

  // URL'yi aramayla eşitle (geri/ileri ve paylaşım için)
  function sync(nq: string, ntab: string) {
    const sp = new URLSearchParams();
    if (nq) sp.set('q', nq);
    if (ntab === 'bende') sp.set('sekme', 'bende');
    const s = sp.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }

  const showMine = tab === 'bende' && !!user;
  const shown = useMemo(() => (markets ? filterMarkets(markets, q, kind) : []), [markets, q, kind]);
  const mine = useMemo(() => (markets && showMine ? searchAccount(q, markets, account) : []), [markets, q, account, showMine]);
  const groups = GROUP_ORDER.map((g) => ({ g, rows: mine.filter((r) => r.group === g) })).filter((x) => x.rows.length);
  const hasQ = q.trim() !== '';

  return (
    <div className="page-wrap">
      <div className="page-head"><div><span className="label-mono">Keşfet</span><h1 className="h1">Pazarlar</h1></div></div>

      <form className="search-bar" role="search" onSubmit={(e) => { e.preventDefault(); sync(q, tab); }}>
        <span className="search__icon" aria-hidden="true"><Icon name="search" size="lg" /></span>
        <label className="sr-only" htmlFor={inputId}>{user ? 'Pazar, panel, tüketim noktası, sertifika veya işlem ara' : 'Pazar adı ya da türü ara'}</label>
        <input className="input" id={inputId} type="search" value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} onBlur={() => sync(q, tab)}
          placeholder={user ? 'Pazar, panel, tüketim noktası, sertifika veya işlem ara' : 'Pazar adı ya da türü ara (örn. Güneşli, OSB)'} />
        <Button type="submit">Ara</Button>
      </form>

      {ready && user && (
        <Tabs idBase={base} label="Arama kapsamı" value={tab} onChange={(t) => { setTab(t); sync(q, t); }}
          items={[{ id: 'pazarlar', label: 'Pazarlar', count: shown.length }, { id: 'bende', label: 'Bende ara', count: mine.length }]} />
      )}
      {ready && !user && tab === 'bende' && <Banner tone="bilgi" title="Bende ara için giriş yap">Panellerini, tüketim noktalarını, sertifikalarını ve işlemlerini aramak için <Link className="link" href="/giris?next=/pazarlar%3Fsekme%3Dbende">giriş yap</Link>. Şimdilik yalnız pazarlar aranıyor.</Banner>}

      {(!user || tab === 'pazarlar') && (
        <div className="toolbar">
          <Segment<KindFilter> label="Pazar türü" value={kind} onChange={setKind}
            options={[{ value: 'all', label: 'Tümü' }, ...(Object.keys(KIND_LABEL) as MarketKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))]} />
          <p className="small muted" role="status">{markets ? `${shown.length} pazar${hasQ ? ` · “${q.trim()}”` : ''}` : ''}</p>
        </div>
      )}

      {loadErr && <Banner tone="hata" title="Pazarlar yüklenemedi">{loadErr}</Banner>}

      {!markets && !loadErr && (
        <div className="market-grid" aria-busy="true">{[0, 1].map((i) => <Card key={i}><Skeleton variant="title" /><Skeleton variant="num" style={{ marginTop: 16 }} /><Skeleton style={{ height: 40, marginTop: 16 }} /></Card>)}</div>
      )}

      {markets && !showMine && (
        shown.length ? (
          <div className="market-grid">
            {shown.map((m) => <MarketCard key={m.id} market={m} panels={details[m.id]?.panels.length} connections={details[m.id]?.connections.length} history={details[m.id]?.priceHistory} />)}
          </div>
        ) : (
          <Card><EmptyState title={hasQ ? `“${q.trim()}” için pazar bulunamadı` : 'Bu türde pazar yok'} action={<Button variant="secondary" onClick={() => { setQ(''); setKind('all'); sync('', tab); }}>Aramayı temizle</Button>}>Adı ya da türü farklı yazmayı dene (Site, Apartman, Fabrika, OSB).</EmptyState></Card>
        )
      )}

      {markets && showMine && (
        <TabPanel idBase={base} id="bende" value="bende">
          <p className="small muted" role="status">{hasQ ? `“${q.trim()}” için ${mine.length} sonuç` : `Hesabında ${mine.length} kayıt`}</p>
          {groups.length ? (
            <div className="stack--lg">
              {groups.map(({ g, rows }) => (
                <section key={g} className="result-group" aria-labelledby={`${base}-${g}`}>
                  <h2 className="h3" id={`${base}-${g}`}>{GROUP_LABEL[g]} <Badge>{rows.length}</Badge></h2>
                  <ul className="card result-list">{rows.map((r) => <ResultRow key={r.id} r={r} />)}</ul>
                </section>
              ))}
            </div>
          ) : (
            <Card><EmptyState title={hasQ ? `“${q.trim()}” için sonuç yok` : 'Henüz kaydın yok'} action={hasQ ? <Button variant="secondary" onClick={() => { setQ(''); sync('', 'bende'); }}>Aramayı temizle</Button> : <Button href="/hesabim">Hesabıma git</Button>}>{hasQ ? 'Panel adı, tüketim noktası adı, sertifika numarası ya da işlem kodu (0x…) deneyebilirsin.' : 'Panel ya da tüketim noktası ekleyince burada aranabilir.'}</EmptyState></Card>
          )}
        </TabPanel>
      )}
    </div>
  );
}
