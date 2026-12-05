'use client';
import { Button } from '@/components/Button';
import { useSession } from '@/lib/session';
export function SignOutButton() { const { signOut } = useSession(); return <Button variant="danger" onClick={signOut}>Çıkış yap</Button>; }
