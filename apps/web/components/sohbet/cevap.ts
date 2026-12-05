/**
 * GPZ14 / GPZ-Q23: Güneş Payı asistanının cevap kaynağı. Cevaplar Claude ile canlı verilecek; sunucu tarafını Durmuş yazar.
 *
 * Durmuş'a önerilen uç: NEXT_PUBLIC_CHAT_URL doluysa
 *   POST {url}  Content-Type: application/json
 *   gövde: { soru: string, gecmis: { rol: 'kullanici' | 'asistan', metin: string }[] }
 *   cevap: { metin: string }
 * Hata ya da 15 sn zaman aşımında cevapla() fırlatır; arayüz kibar hata + "Tekrar dene" gösterir.
 * NEXT_PUBLIC_CHAT_URL boşken (mock/önizleme) yalnız aşağıdaki hazır sorulara örnek cevap verilir.
 */
export type Mesaj = { rol: 'kullanici' | 'asistan'; metin: string };
export type Cevap = { metin: string; kaynak?: string };

export const HAZIR_SORULAR = ['Güneş Payı nedir?', 'Fiyat nasıl oluşur?', 'Neden Monad?', 'Sertifika nedir?'] as const;
export const HATA_METNI = 'Asistana şu an ulaşılamıyor, birazdan tekrar dene.';
export const YAKINDA_METNI = 'Asistan yakında canlı olacak; şimdilik hazır sorulardan birini dene.';
const ZAMAN_ASIMI_MS = 15000;

/** Türkçe aksan ve büyük/küçük harf duyarsız karşılaştırma için sadeleştirir. */
export function sadelestir(s: string): string {
  return s
    .replace(/İ/g, 'i').replace(/I/g, 'i')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/* ÖRNEK CEVAP: yalnız demo/önizleme için; canlı asistan gelince kullanılmaz. */
const ORNEK: { id: string; anahtar: string[]; metin: string; kaynak: string }[] = [
  { id: 'nedir', kaynak: 'SSS', anahtar: ['gunes payi nedir', 'nedir', 'proje', 'ne yapiyor'],
    metin: 'Güneş Payı, aynı şebeke parçasını paylaşan bir topluluğun (site, apartman, fabrika) kendi güneş enerjisini kendi içinde alıp sattığı bir pazardır. Çatıda üretilen her kWh zincirde sayılır; fiyat kendiliğinden oluşur, yaktığın her kWh yeşil sertifikaya dönüşür.' },
  { id: 'fiyat', kaynak: 'SSS', anahtar: ['fiyat', 'nasil olusur', 'ucret'],
    metin: 'Fiyat, pazarın havuzundaki arza bağlı bir eğriyle oluşur: arz arttıkça düşer, azaldıkça yükselir. Taban ve tavanı pazar belirler.' },
  { id: 'monad', kaynak: 'Monad', anahtar: ['monad'],
    metin: 'Monad EVM uyumlu bir ağdır: saniyede 10.000 işlem, 400 ms blok ve 800 ms kesinlik. Düşük ücreti sayesinde her panel üretimini sık sık zincire yazabilir.' },
  { id: 'sertifika', kaynak: 'SSS', anahtar: ['sertifika'],
    metin: 'Yeşil sertifika, yaktığın her kWh için verilen kayıttır. Sertifika sayfası herkese açıktır; köken pazar, paneller ve yakma kaydı zincirden okunur, herkes doğrulayabilir.' },
  { id: 'gercek', kaynak: 'SSS', anahtar: ['gercek para', 'gercek elektrik', 'testnet', 'demo'],
    metin: 'Demo Monad testnet\'te çalışır; MON bu ağda değersizdir ve gerçek para gerekmez. İlk sürüm pay ve sertifika muhasebesidir, fiziksel elektrik ticareti değildir.' },
];

export function yerelCevap(soru: string): Cevap {
  const q = sadelestir(soru);
  let en: (typeof ORNEK)[number] | null = null;
  let enUzun = 0;
  for (const k of ORNEK) for (const a of k.anahtar) if (q.includes(a) && a.length > enUzun) { en = k; enUzun = a.length; }
  return en ? { metin: en.metin, kaynak: en.kaynak } : { metin: YAKINDA_METNI };
}

/** Canlı uç tanımlıysa ona sorar (hatada fırlatır); değilse örnek cevap verir. */
export async function cevapla(soru: string, gecmis: Mesaj[] = []): Promise<Cevap> {
  const url = process.env.NEXT_PUBLIC_CHAT_URL;
  if (!url) return yerelCevap(soru);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ZAMAN_ASIMI_MS);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soru, gecmis }), signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = (await r.json()) as { metin?: unknown };
    if (typeof j.metin !== 'string' || !j.metin.trim()) throw new Error('boş cevap');
    return { metin: j.metin };
  } finally { clearTimeout(t); }
}
