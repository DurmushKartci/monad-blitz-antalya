'use client';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

type Etiket = 'div' | 'section' | 'article' | 'aside' | 'li' | 'p';

/**
 * Kaydırmayla gelen bileşen (GPZ9): görünür alana girince opacity 0→1 + translateY 20px→0, 500 ms, bir kez.
 * Başlangıç gizliliği yalnız istemcide, bileşen bağlandıktan sonra (ilk ekranın altındaki öğelere) uygulanır;
 * SSR çıktısı, JS kapalıyken ve prefers-reduced-motion'da içerik doğrudan görünür.
 * delay: kart gruplarında kademe için ms (ör. i * 80).
 */
export function Reveal({ as = 'div', delay = 0, className, style, children }: {
  as?: Etiket; delay?: number; className?: string; style?: CSSProperties; children?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // ilk ekranda ya da üstünde: animasyonsuz
    el.style.setProperty('--rv-delay', `${delay}ms`);
    el.classList.add('rv--wait');
    const bitir = () => { el.classList.remove('rv--wait', 'rv--in'); el.style.removeProperty('--rv-delay'); };
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      requestAnimationFrame(() => el.classList.add('rv--in'));
      window.setTimeout(bitir, 520 + delay + 80); // hover geçişleri geri gelsin
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    io.observe(el);
    return () => { io.disconnect(); bitir(); };
  }, [delay]);
  const Tag = as as 'div';
  return <Tag ref={ref as React.RefObject<HTMLDivElement>} className={className} style={style}>{children}</Tag>;
}
