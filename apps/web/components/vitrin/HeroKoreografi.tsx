'use client';
import { useEffect } from 'react';

/**
 * GPZ13: hero giriş koreografisi için ilk boyamadan önce çalışan satır içi betik.
 * Hareket serbestse `<head>`'e yalnız başlangıç gizliliğini ekler; JS kapalıyken ya da
 * prefers-reduced-motion'da hiçbir şey eklenmez → içerik doğrudan görünür.
 * Bitiş durumu, geçişler ve kademe styles/yogunluk.css içindedir (.hero.hg-in .hg).
 */
export const HERO_ILK_STIL = `(function(){try{if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var s=document.createElement('style');s.setAttribute('data-hg','');s.textContent='.hero .hg{opacity:0;translate:0 18px}.hero .hg-sahne{scale:.97}';document.head.appendChild(s);setTimeout(function(){if(!document.querySelector('.hero.js-ready'))s.remove();},4000);}catch(e){}})();`;

const ADIM_MS = 80;
const SURE_MS = 600;

/** Hero'ya `js-ready` ekler, koreografiyi başlatır; bina sahnesi görseli yüklenmediyse onload'da aynı geçişle getirir. */
export function HeroKoreografi() {
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>('.hero');
    if (!hero) return;
    const azHareket = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    hero.classList.add('js-ready');
    if (azHareket) return;
    const img = hero.querySelector<HTMLImageElement>('.hero__binalar');
    const hazir = !img || (img.complete && img.naturalWidth > 0);
    let kapat = 0;
    let beklet = 0;
    const sahneyiAc = () => {
      if (!hazir) hero.style.setProperty('--hg-ofs', '7'); // geç gelen görsel gecikmeden, sahne kademesiyle girer
      hero.classList.add('hg-sahne-in');
    };
    const baslat = requestAnimationFrame(() => requestAnimationFrame(() => {
      hero.classList.add('hg-in');
      if (hazir) sahneyiAc();
    }));
    if (!hazir && img) {
      const yuklendi = () => { requestAnimationFrame(() => requestAnimationFrame(sahneyiAc)); };
      img.addEventListener('load', yuklendi, { once: true });
      img.addEventListener('error', yuklendi, { once: true });
      beklet = window.setTimeout(yuklendi, 4000); // görsel hiç gelmese de sahne (ışık, güneş) açılsın
    }
    // geçişler bitince .hg sınıfları kalkar: kartların hover geçişleri geri gelir
    kapat = window.setTimeout(() => {
      hero.querySelectorAll('.hg').forEach((e) => e.classList.remove('hg', 'hg-sahne'));
      hero.classList.remove('hg-in', 'hg-sahne-in');
      document.head.querySelector('style[data-hg]')?.remove();
    }, 9 * ADIM_MS + SURE_MS + 6000);
    return () => { cancelAnimationFrame(baslat); clearTimeout(kapat); clearTimeout(beklet); };
  }, []);
  return null;
}
