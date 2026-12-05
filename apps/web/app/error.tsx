'use client';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="page-wrap"><Banner tone="hata" title="Veriler yüklenemedi">Sunucuya ulaşılamadı ya da istek tamamlanamadı. Biraz sonra tekrar dene.</Banner><Button onClick={reset}>Tekrar dene</Button></div>;
}
