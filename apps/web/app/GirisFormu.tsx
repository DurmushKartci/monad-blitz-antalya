'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, errorMessage, IS_MOCK, startSession, ApiException } from '@/lib/api';
import { Banner } from '@/components/Banner';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Input } from '@/components/Field';
import { Icon } from '@/components/Icon';

/** Yalnız uygulama içi yola izin verir (açık yönlendirme olmasın). */
const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') && !n.includes('\\') && !/[\u0000-\u001f]/.test(n) ? n : '/hesabim');

export function GirisFormu() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const fe: typeof fieldErr = {};
    if (!email.trim()) fe.email = 'E-posta adresini yaz.';
    if (!password) fe.password = 'Şifreni yaz.';
    setFieldErr(fe);
    setBanner(null);
    if (fe.email || fe.password) return;
    setBusy(true);
    try {
      startSession(await api.login({ email: email.trim(), password }));
      router.push(next);
    } catch (err) {
      // 401'de alan bazlı ipucu verilmez; genel banner (GPZ4 notu). Diğer hatalarda backend mesajı.
      setBanner(err instanceof ApiException && err.status === 401 ? 'E-posta ya da şifre hatalı.' : errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="auth-bg">
      <div className="kayit-grid">
        <Card as="section" className="form-card kayit-form" aria-labelledby="giris-b">
          <div className="form-card__title"><h1 className="h2" id="giris-b">Giriş yap</h1><Badge tone="bilgi">Monad testnet</Badge></div>
          <p className="small muted">E-posta ve şifrenle gir; testnet cüzdanın hesabına bağlıdır.</p>
          <Banner tone="hata" title={banner ? 'Giriş yapılamadı' : undefined}>{banner}</Banner>
          <form className="stack--lg" noValidate onSubmit={submit}>
            <Input label="E-posta" name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldErr.email} />
            <Input label="Şifre" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fieldErr.password} />
            <Button type="submit" block loading={busy} iconAfter="arrow">Giriş yap</Button>
            <p className="small">Hesabın yok mu? <Link className="link" href="/kayit">Kayıt ol</Link></p>
            {IS_MOCK && <p className="demo-note">Örnek mod: <code>ayse@example.invalid</code>, <code>mehmet@…</code>, <code>elif@…</code>, <code>can@…</code> ile herhangi bir şifre girer; şifre olarak <code>hatali</code> yazarsan hata görürsün. Üstteki “Örnek hesap” menüsü tek tıkla geçer.</p>}
          </form>
        </Card>
        <Card as="aside" className="kayit-side sky-panel" aria-labelledby="not-b">
          <span className="label-mono">Demo sınırı</span>
          <h2 className="h2" id="not-b">Bu bir testnet demosu.</h2>
          <p>Her hesabın bir testnet cüzdanı vardır ve anahtarı bu demoda sunucuda saklanır (emanetli cüzdan). MON değersizdir; gerçek para harcanmaz.</p>
          <ul className="check-list">
            <li><Icon name="shield" size="sm" /><span>Özel anahtar hiçbir ekranda ya da cevapta görünmez.</span></li>
            <li><Icon name="wallet" size="sm" /><span>Gerçek kullanımda kendi cüzdanına geçiş yol haritasındadır.</span></li>
          </ul>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/maskot/gunes.svg" alt="" width={96} height={96} className="side-mascot" />
        </Card>
      </div>
    </div>
  );
}
