'use client';
import { useRouter } from 'next/navigation';
import { IS_MOCK, signInAsExample } from '@/lib/api';
import { EXAMPLE_ACCOUNTS, clearSession, useSession, type ExampleId } from '@/lib/session';

/**
 * Yalnız mock modunda görünen "Örnek hesap" seçici (Ayşe/Mehmet/Elif/Can). Gerçek modda hiçbir şey çizmez.
 * variant="menu": avatar menüsünün içinde (girişliyken). variant="pill": girişsizken sol altta küçük yüzen hap.
 */
export function ExampleAccountMenu({ variant = 'pill' }: { variant?: 'pill' | 'menu' }) {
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
    <div className={variant === 'pill' ? 'example-menu example-pill' : 'example-menu example-in-menu'}>
      <label className="label-mono" htmlFor={`ornek-hesap-${variant}`}>Örnek hesap</label>
      <select className="select" id={`ornek-hesap-${variant}`} value={current} onChange={(e) => onChange(e.target.value)}>
        <option value="">{session && !current ? session.user.name : 'Misafir (girişsiz)'}</option>
        {EXAMPLE_ACCOUNTS.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.desc}</option>)}
      </select>
    </div>
  );
}
