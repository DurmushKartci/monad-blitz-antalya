'use client';
import { useRouter } from 'next/navigation';
import { IS_MOCK, signInAsExample } from '@/lib/api';
import { EXAMPLE_ACCOUNTS, clearSession, useSession, type ExampleId } from '@/lib/session';

/**
 * Yalnız mock modunda görünen "Örnek hesap" seçici (Ayşe/Mehmet/Elif/Can): Hesabım'ın 4 durumunu hızlı gösterir.
 * Gerçek modda (NEXT_PUBLIC_API_URL dolu) hiçbir şey çizmez. Seçince oturum açılır; "Misafir" oturumu kapatır.
 */
export function ExampleAccountMenu() {
  const { session, ready } = useSession();
  const router = useRouter();
  if (!IS_MOCK || !ready) return null;
  const current = EXAMPLE_ACCOUNTS.find((a) => a.id === session?.user.id)?.id ?? '';
  function onChange(v: string) {
    if (!v) { clearSession(); return; }
    signInAsExample(v as ExampleId);
    router.refresh();
  }
  return (
    <div className="example-pill"><div className="example-menu">
      <label className="label-mono" htmlFor="ornek-hesap">Örnek hesap</label>
      <select className="select" id="ornek-hesap" value={current} onChange={(e) => onChange(e.target.value)}>
        <option value="">{session && !current ? session.user.name : 'Misafir (girişsiz)'}</option>
        {EXAMPLE_ACCOUNTS.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.desc}</option>)}
      </select>
    </div></div>
  );
}
