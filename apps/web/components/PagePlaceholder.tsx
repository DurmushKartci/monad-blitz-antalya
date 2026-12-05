import { EmptyState } from './EmptyState';

/** Henüz yazılmamış rota için yer tutucu: başlık + "hazırlanıyor". */
export function PagePlaceholder({ title, route }: { title: string; route: string }) {
  return (
    <div className="container page-main">
      <h1 className="h1">{title}</h1>
      <p className="small muted mono">{route}</p>
      <EmptyState title="Bu sayfa hazırlanıyor">Birazdan burada olacak.</EmptyState>
    </div>
  );
}
