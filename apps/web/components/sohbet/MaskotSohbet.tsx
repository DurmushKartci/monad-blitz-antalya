'use client';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { HAZIR_SORULAR, HATA_METNI, cevapla, type Mesaj } from './cevap';
import s from './sohbet.module.css';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type Satir = { id: number; rol: 'kullanici' | 'asistan'; metin: string; kaynak?: string };

const KARSILAMA = 'Merhaba, ben Güneş Payı asistanıyım. Projeyi, fiyatın nasıl oluştuğunu, sertifikayı ya da Monad\'ı bana sorabilirsin.';
const GOZ_MAKS = 3; // göz bebeği en çok bu kadar SVG birimi kayar
const YAZIYOR_MIN_MS = 700;

/** Gülen yüz mimiği (nese.svg) ve normal yüz (gunes.svg) aynı geometride; gözler ve ağız yüz grubunda. */
function MaskotSvg({ gozRef, yuzRef, kucuk }: { gozRef?: React.Ref<SVGGElement>; yuzRef?: React.Ref<SVGGElement>; kucuk?: boolean }) {
  return (
    <svg className={kucuk ? s.svgKucuk : s.svg} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <g className={s.isinlar} fill="none" stroke="#FFC23D" strokeWidth="7" strokeLinecap="round">
        <path d="M60 6v12M60 102v12M6 60h12M102 60h12M21.8 21.8l8.5 8.5M89.7 89.7l8.5 8.5M98.2 21.8l-8.5 8.5M30.3 89.7l-8.5 8.5" />
      </g>
      <circle cx="60" cy="60" r="32" fill="#FFC23D" />
      <g className={s.normal}>
        <g ref={yuzRef}>
          <g ref={gozRef}>
            <circle className={s.goz} cx="51" cy="57" r="3.8" fill="#0E1B4D" />
            <circle className={s.goz} cx="69" cy="57" r="3.8" fill="#0E1B4D" />
          </g>
          <path d="M52 67q8 6.5 16 0" fill="none" stroke="#0E1B4D" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      </g>
      <g className={s.nese}>
        <path d="M45 59q6 -8 12 0M63 59q6 -8 12 0" fill="none" stroke="#0E1B4D" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M46 65h28q-1 15 -14 15t-14 -15z" fill="#0E1B4D" />
      </g>
    </svg>
  );
}

export function MaskotSohbet() {
  const [acik, setAcik] = useState(false);
  const [satirlar, setSatirlar] = useState<Satir[]>([{ id: 0, rol: 'asistan', metin: KARSILAMA }]);
  const [yaziyor, setYaziyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null); // başarısız sorunun metni
  const [girdi, setGirdi] = useState('');
  const [selam, setSelam] = useState(false);
  const [buyuk, setBuyuk] = useState(false);
  const boyutSurukleme = useRef<{ id: number; x: number; y: number; width: number; height: number } | null>(null);
  const idRef = useRef(1);
  const btnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const gozRef = useRef<SVGGElement>(null);
  const yuzRef = useRef<SVGGElement>(null);
  const oncekiAcik = useRef(false);
  const baslikId = useId();

  useEffect(() => {
    const panel = panelRef.current;
    if (!acik || !panel) return;
    try {
      const size = JSON.parse(localStorage.getItem('gp.sohbet.boyut') ?? 'null');
      if (size && Number.isFinite(size.width) && Number.isFinite(size.height)) {
        panel.style.width = `${Math.max(320, size.width)}px`;
        panel.style.height = `${Math.max(360, size.height)}px`;
      }
    } catch { /* depolama kapalı veya geçersiz kayıt */ }
    const observer = new ResizeObserver(() => {
      const width = panel.offsetWidth, height = panel.offsetHeight;
      try { localStorage.setItem('gp.sohbet.boyut', JSON.stringify({ width, height })); } catch { /* depolama kapalı */ }
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [acik]);

  /* Göz takibi: yalnız ince işaretçi + hareket serbestse; rAF ile yumuşatılır, pasif dinleyici. */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dokunmatik = window.matchMedia('(hover: none), (pointer: coarse)');
    if (mq.matches || dokunmatik.matches) return;
    const hedef = { x: 0, y: 0 };
    const simdi = { x: 0, y: 0 };
    let raf = 0;
    let sonPt: { x: number; y: number } | null = null;

    const uygula = () => {
      gozRef.current?.setAttribute('transform', `translate(${simdi.x.toFixed(2)} ${simdi.y.toFixed(2)})`);
      yuzRef.current?.setAttribute('transform', `translate(${(simdi.x * 0.8).toFixed(2)} ${(simdi.y * 0.8).toFixed(2)})`);
    };
    const adim = () => {
      raf = 0;
      if (sonPt && btnRef.current) {
        const r = btnRef.current.getBoundingClientRect();
        const dx = sonPt.x - (r.left + r.width / 2);
        const dy = sonPt.y - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const f = Math.min(1, d / 160);
        hedef.x = (dx / d) * GOZ_MAKS * f;
        hedef.y = (dy / d) * GOZ_MAKS * f;
      } else { hedef.x = 0; hedef.y = 0; }
      simdi.x += (hedef.x - simdi.x) * 0.3;
      simdi.y += (hedef.y - simdi.y) * 0.3;
      uygula();
      if (Math.abs(hedef.x - simdi.x) > 0.02 || Math.abs(hedef.y - simdi.y) > 0.02) raf = requestAnimationFrame(adim);
    };
    const iste = () => { if (!raf) raf = requestAnimationFrame(adim); };
    const hareket = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      sonPt = { x: e.clientX, y: e.clientY };
      iste();
    };
    const cik = () => { sonPt = null; iste(); };
    window.addEventListener('pointermove', hareket, { passive: true });
    document.documentElement.addEventListener('mouseleave', cik);
    window.addEventListener('blur', cik);
    return () => {
      window.removeEventListener('pointermove', hareket);
      document.documentElement.removeEventListener('mouseleave', cik);
      window.removeEventListener('blur', cik);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  /* İlk ziyarette kısa bir selam balonu (oturum başına bir kez). */
  useEffect(() => {
    let g: number | undefined;
    let k: number | undefined;
    try { if (sessionStorage.getItem('gp.sohbet.selam')) return; } catch { /* depolama kapalı */ }
    g = window.setTimeout(() => {
      setSelam(true);
      try { sessionStorage.setItem('gp.sohbet.selam', '1'); } catch { /* yok say */ }
      k = window.setTimeout(() => setSelam(false), 7000);
    }, 3500);
    return () => { clearTimeout(g); clearTimeout(k); };
  }, []);

  /* Odak yönetimi: açılınca girişe, kapanınca maskota. */
  useEffect(() => {
    if (acik) {
      setSelam(false);
      const t = requestAnimationFrame(() => inputRef.current?.focus());
      oncekiAcik.current = true;
      return () => cancelAnimationFrame(t);
    }
    if (oncekiAcik.current) { oncekiAcik.current = false; btnRef.current?.focus(); }
  }, [acik]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [satirlar, yaziyor, hata, acik]);

  const sor = useCallback(async (soru: string, tekrar = false) => {
    const q = soru.trim();
    if (!q || yaziyor) return;
    setHata(null);
    const gecmis: Mesaj[] = satirlar.slice(1).map((m) => ({ rol: m.rol, metin: m.metin }));
    if (!tekrar) setSatirlar((p) => [...p, { id: idRef.current++, rol: 'kullanici', metin: q }]);
    setYaziyor(true);
    const bekle = new Promise((r) => setTimeout(r, YAZIYOR_MIN_MS));
    try {
      const [c] = await Promise.all([cevapla(q, tekrar ? gecmis.slice(0, -1) : gecmis), bekle]);
      setSatirlar((p) => [...p, { id: idRef.current++, rol: 'asistan', metin: c.metin, kaynak: c.kaynak }]);
    } catch {
      await bekle;
      setHata(q);
    } finally { setYaziyor(false); }
  }, [satirlar, yaziyor]);

  function gonder(e: FormEvent) {
    e.preventDefault();
    const q = girdi;
    if (!q.trim() || yaziyor) return;
    setGirdi('');
    void sor(q);
  }
  function tus(e: KeyboardEvent) {
    if (e.key === 'Escape' && acik) { e.stopPropagation(); setAcik(false); }
  }

  function boyutla(width: number, height: number) {
    const panel = panelRef.current;
    if (!panel) return;
    panel.style.width = `${Math.min(window.innerWidth * 0.9, Math.max(320, width))}px`;
    panel.style.height = `${Math.min(window.innerHeight * 0.9, window.innerHeight - 120, Math.max(360, height))}px`;
  }

  function boyutBaslat(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || !panelRef.current) return;
    e.preventDefault();
    const panel = panelRef.current;
    boyutSurukleme.current = { id: e.pointerId, x: e.clientX, y: e.clientY, width: panel.offsetWidth, height: panel.offsetHeight };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function boyutTasi(e: ReactPointerEvent<HTMLButtonElement>) {
    const start = boyutSurukleme.current;
    if (!start || start.id !== e.pointerId) return;
    boyutla(start.width + start.x - e.clientX, start.height + start.y - e.clientY);
    setBuyuk(false);
  }

  function boyutBitir(e: ReactPointerEvent<HTMLButtonElement>) {
    if (boyutSurukleme.current?.id !== e.pointerId) return;
    boyutSurukleme.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  function boyutDegistir() {
    boyutla(buyuk ? 340 : 640, buyuk ? 460 : Math.min(window.innerHeight * 0.8, 760));
    setBuyuk(!buyuk);
  }

  const ciplerGoster = satirlar.length === 1;
  const Cipler = (
    <ul className={s.cipler} aria-label="Hazır sorular">
      {HAZIR_SORULAR.map((q) => (
        <li key={q}><button type="button" className={s.cip} disabled={yaziyor} onClick={() => void sor(q)}>{q}</button></li>
      ))}
    </ul>
  );

  return (
    <div className={`${s.kok} ${acik ? s.acik : ''}`} onKeyDown={tus}>
      {acik && (
        <section ref={panelRef} className={s.panel} role="dialog" aria-modal="false" aria-labelledby={baslikId}>
          <button type="button" className={s.boyutTutamac} aria-label="Pencereyi boyutlandır"
            onPointerDown={boyutBaslat} onPointerMove={boyutTasi} onPointerUp={boyutBitir}
            onPointerCancel={boyutBitir} onLostPointerCapture={() => { boyutSurukleme.current = null; }}
            onKeyDown={(e) => {
              const panel = panelRef.current;
              if (!panel || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
              e.preventDefault();
              boyutla(panel.offsetWidth + (e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0),
                panel.offsetHeight + (e.key === 'ArrowUp' ? 20 : e.key === 'ArrowDown' ? -20 : 0));
              setBuyuk(false);
            }} />
          <header className={s.baslik}>
            <span className={s.avatar} aria-hidden="true"><MaskotSvg kucuk /></span>
            <div className={s.baslikMetin}>
              <h2 id={baslikId} className={s.h}>Güneş Payı asistanı</h2>
              <span className={s.alt}>Proje hakkında sorabilirsin</span>
            </div>
            <button type="button" className={s.boyutDugme} aria-label={buyuk ? 'Pencereyi küçült' : 'Pencereyi büyüt'} onClick={boyutDegistir}>{buyuk ? 'Küçült' : 'Büyüt'}</button>
            <button type="button" className={s.kapat} aria-label="Sohbeti kapat" onClick={() => setAcik(false)}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            </button>
          </header>
          <div className={s.liste} ref={logRef} role="log" aria-live="polite" aria-relevant="additions" aria-label="Sohbet mesajları">
            {satirlar.map((m) => (
              <div key={m.id} className={`${s.satir} ${m.rol === 'kullanici' ? s.sag : s.sol}`}>
                {m.rol === 'asistan' && <span className={s.mini} aria-hidden="true"><MaskotSvg kucuk /></span>}
                <div className={`${s.balon} ${m.rol === 'kullanici' ? s.balonK : s.balonA}`}>
                  <span className="sr-only">{m.rol === 'kullanici' ? 'Sen: ' : 'Asistan: '}</span>
                  {m.rol === 'asistan' ? <div className={s.markdown}><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml
                    components={{ a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />, img: () => null }}
                  >{m.metin}</ReactMarkdown></div> : m.metin}
                  {m.kaynak && <span className={s.kaynak}>Kaynak: {m.kaynak}</span>}
                </div>
              </div>
            ))}
            {ciplerGoster && Cipler}
            {yaziyor && (
              <div className={`${s.satir} ${s.sol}`}>
                <span className={s.mini} aria-hidden="true"><MaskotSvg kucuk /></span>
                <div className={`${s.balon} ${s.balonA}`} role="status">
                  <span className={s.nokta} aria-hidden="true"><i /><i /><i /></span>
                  <span className="sr-only">Asistan yazıyor…</span>
                </div>
              </div>
            )}
            {hata && !yaziyor && (
              <div className={`${s.satir} ${s.sol}`}>
                <span className={s.mini} aria-hidden="true"><MaskotSvg kucuk /></span>
                <div className={`${s.balon} ${s.balonH}`} role="alert">
                  {HATA_METNI}
                  <button type="button" className={s.tekrar} onClick={() => void sor(hata, true)}>Tekrar dene</button>
                </div>
              </div>
            )}
          </div>
          {!ciplerGoster && <div className={s.cipSerit}>{Cipler}</div>}
          <form className={s.form} onSubmit={gonder}>
            <label className="sr-only" htmlFor={`${baslikId}-g`}>Sorunu yaz</label>
            <input ref={inputRef} id={`${baslikId}-g`} className={`input ${s.giris}`} type="text" value={girdi} maxLength={300} autoComplete="off"
              placeholder="Sorunu yaz…" onChange={(e) => setGirdi(e.target.value)} />
            <button type="submit" className={`btn ${s.gonder}`} disabled={!girdi.trim() || yaziyor}>Gönder</button>
          </form>
        </section>
      )}
      {selam && !acik && <div className={s.selam} aria-hidden="true">Merhaba! Bana projeyi sorabilirsin.</div>}
      <button ref={btnRef} type="button" className={s.maskot} aria-label="Güneş Payı asistanı" aria-expanded={acik} onClick={() => setAcik((a) => !a)}>
        <MaskotSvg gozRef={gozRef} yuzRef={yuzRef} />
      </button>
    </div>
  );
}
