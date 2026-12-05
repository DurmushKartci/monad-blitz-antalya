'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { RegisterResponse } from '@gunes-payi/shared';
import type { PublicAuth } from '@/lib/api';
import { api, errorMessage, startSession, ApiException } from '@/lib/api';
import { formatMon4, shortAddr } from '@/lib/format';
import { Banner } from '@/components/Banner';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Input } from '@/components/Field';
import { Icon } from '@/components/Icon';

type Stage = 0 | 1 | 2 | 3; // 0 form, tamamlanan adım sayısı üzerinden ilerler

/** Kayıt: form → adımlı "cüzdanın açılıyor" görünümü. "Hesabıma git" tüm adımlar bitene kadar pasif. */
export function KayitFormu() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fe, setFe] = useState<{ name?: string; email?: string; password?: string }>({});
  const [banner, setBanner] = useState<{ title: string; body: React.ReactNode } | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<PublicAuth<RegisterResponse> | null>(null);
  const [done, setDone] = useState(0); // tamamlanan adım (1..4)

  async function submit(e: FormEvent) {
    e.preventDefault();
    const f: typeof fe = {};
    if (!name.trim()) f.name = 'Adını ve soyadını yaz.';
    if (!email.trim()) f.email = 'E-posta adresini yaz.';
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) f.email = 'Geçerli bir e-posta adresi yaz.';
    if (password.length < 8) f.password = 'Şifre en az 8 karakter olmalı.';
    setFe(f);
    setBanner(null);
    if (f.name || f.email || f.password) return;
    setBusy(true);
    try {
      const r = await api.register({ name: name.trim(), email: email.trim(), password });
      startSession(r);
      setRes(r);
      setDone(2);
    } catch (err) {
      if (err instanceof ApiException && err.status === 409) {
        setFe({ email: 'Bu e-posta zaten kayıtlı.' });
        setBanner({ title: 'Kayıt açılamadı', body: <>Bu e-posta ile kayıtlı bir hesap var. <Link className="link" href="/giris">Giriş yap</Link> ya da başka bir e-posta dene.</> });
      } else {
        setBanner({ title: 'Kayıt açılamadı', body: errorMessage(err) });
      }
      setBusy(false);
    }
  }

  // Adımlar sırayla tamamlanır: 2 → 3 (gaz) → 4 (hesabına geçiliyor) → hazır
  useEffect(() => {
    if (!res || done >= 4) return;
    const t = setTimeout(() => setDone((d) => d + 1), done === 2 ? 1200 : 900);
    return () => clearTimeout(t);
  }, [res, done]);

  const ready = done >= 4;
  const gas = res?.gasFunding;
  const gasOk = !!res?.tx?.hash && !!gas && gas.mon > 0;
  const step = (n: number) => (done >= n ? 'is-done' : done === n - 1 ? 'is-current' : '');
  const dot = (n: number) => (done >= n ? <Icon name="check" size="sm" /> : n);

  return (
    <div className="auth-bg">
      <div className="kayit-grid">
        <Card as="section" className="form-card kayit-form" aria-labelledby="kayit-b">
          <div className="form-card__title"><h1 className="h2" id="kayit-b">Hesap oluştur</h1><Badge tone="bilgi">Monad testnet</Badge></div>
          <Banner tone="hata" title={banner?.title}>{banner?.body}</Banner>
          {!res ? (
            <form className="stack--lg" noValidate onSubmit={submit}>
              <Input label="Ad soyad" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={fe.name} />
              <Input label="E-posta" name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} error={fe.email} />
              <Input label="Şifre" name="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fe.password} hint="En az 8 karakter." />
              <Banner tone="bilgi" title="Kaydolunca ne olur?">Sana otomatik bir testnet cüzdanı açılır ve gaz için küçük bir MON gönderilir. Cüzdan emanetlidir: anahtarı bu demoda sunucuda saklanır, yalnız testnet ve demo içindir.</Banner>
              <Button type="submit" block loading={busy} iconAfter="arrow">Hesap oluştur</Button>
              <p className="small">Zaten hesabın var mı? <Link className="link" href="/giris">Giriş yap</Link></p>
            </form>
          ) : (
            <div className="stack--lg" role="status" aria-live="polite">
              <div><h2 className="h3">{ready ? 'Cüzdanın hazır' : 'Cüzdanın açılıyor…'}</h2><p className="small muted">{ready ? 'Her şey tamam; hesabına geçebilirsin.' : 'Birkaç saniye sürer; bu sayfadan ayrılma.'}</p></div>
              <ol className="steps">
                <li className={`steps__item ${step(1)}`}><span className="steps__dot">{dot(1)}</span><div><div className="steps__title">Hesabın oluşturuldu</div><p className="small muted">{res.user.name} · {res.user.email}</p></div></li>
                <li className={`steps__item ${step(2)}`}><span className="steps__dot">{dot(2)}</span><div><div className="steps__title">Testnet cüzdanın hazır</div><p className="small muted"><span className="tx__hash" title={res.user.walletAddress}>{shortAddr(res.user.walletAddress)}</span></p></div></li>
                <li className={`steps__item ${step(3)}`}><span className="steps__dot">{dot(3)}</span><div>
                  <div className="steps__title">{done >= 3 ? (gasOk ? `Gaz için ${formatMon4(gas!)} yüklendi` : 'Gaz yüklemesi tamamlanamadı') : `Gaz için ${gas ? formatMon4(gas) : 'MON'} gönderiliyor`}</div>
                  <p className="small muted">{res.tx?.hash && <><span className="tx__hash">{shortAddr(res.tx.hash)}</span> · <a className="tx__link link link--ext" href={res.tx.explorerUrl} target="_blank" rel="noopener">Gezginde gör<span className="sr-only"> (yeni sekme)</span></a></>}
                    {done >= 3 && !gasOk && 'Hesabın açık; gaz sonra yüklenebilir.'}</p></div></li>
                <li className={`steps__item ${step(4)}`}><span className="steps__dot">{dot(4)}</span><div><div className="steps__title">{ready ? 'Hesabına geçmeye hazırsın' : 'Hesabına geçiliyor'}</div><p className="small muted">Oturumun açık kalır.</p></div></li>
              </ol>
              {done >= 3 && !gasOk && <Banner tone="uyari" title="Gaz yüklenemedi">Cüzdanın açıldı ama başlangıç gazı gönderilemedi. Devam edebilirsin; işlem yaparken uyarı görürsen sonra tekrar dene.</Banner>}
              <Button block disabled={!ready} iconAfter="arrow" onClick={() => router.push('/hesabim')}>Hesabıma git</Button>
            </div>
          )}
        </Card>
        <Card as="aside" className="kayit-side sky-panel" aria-labelledby="sonra">
          <span className="label-mono">Kayıttan sonra</span>
          <h2 className="h2" id="sonra">Dört adımda payına ulaşırsın.</h2>
          <ol className="steps">
            <li className="steps__item is-done"><span className="steps__dot">1</span><div><div className="steps__title">Hesabını aç</div><p className="small">Ad, e-posta ve şifre yeter.</p></div></li>
            <li className="steps__item is-current"><span className="steps__dot">2</span><div><div className="steps__title">Cüzdanın kendiliğinden açılır</div><p className="small">Testnet cüzdanı ve gaz için 0,05 MON.</p></div></li>
            <li className="steps__item"><span className="steps__dot">3</span><div><div className="steps__title">Panelini ve tüketim noktanı ekle</div><p className="small">Üretici ve tüketici tanımlarını ekle.</p></div></li>
            <li className="steps__item"><span className="steps__dot">4</span><div><div className="steps__title">Kuralını kur</div><p className="small">Satış ve alım kurallarını belirle.</p></div></li>
          </ol>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/maskot/gunes.svg" alt="" width={96} height={96} className="side-mascot" />
        </Card>
      </div>
    </div>
  );
}
