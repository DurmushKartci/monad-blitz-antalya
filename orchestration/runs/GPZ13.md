<!-- roku-record type=run id=GPZ13 -->
# Worker raporu — 14 satır

Görev / lane / brief: GPZ13 / lane-gpz13 / orchestration/briefs/GPZ13.md
İstenen model ve effort / gerçekte bildirilen model / bilgi kaynağı / UNKNOWN: claude-sonnet-5-5 high / claude-sonnet-5-5 / çağrı bilgisi / effort UNKNOWN
Sonuç: READY_FOR_REVIEW; yönetici kabulü ayrı.
Ne değişti ve neden: teşhis doğrulandı (HeroKartlari `return null`, düzen kayması). Koreografi: page.tsx `hg` sınıfı + `--i` sırası (rozet 0, başlık 1, alt 2, CTA 3, notlar 4, kart L 5, kart R 6, sahne 7, güneş 8, ışık 9), kademe 80 ms, 520–600 ms, cubic-bezier(.4,0,.2,1), toplam ~1,2 sn (hidrasyondan).
- components/vitrin/HeroKoreografi.tsx (yeni): ilk boyamadan önce satır içi betik yalnız hareket serbestken başlangıç gizliliğini `<head>`'e ekler (JS kapalı / reduced-motion'da eklenmez; hidrasyon olmazsa 4 sn'de kendini kaldırır); bileşen hero'ya `js-ready`, `hg-in`, `hg-sahne-in` ekler; bina görseli geç gelirse load/error/4 sn'de aynı geçişle getirir; bitince `.hg` sınıfları kalkar (hover geçişleri geri gelir). `translate`/`scale` ayrı özellikleri kullanıldığı için güneşin `nefes` animasyonuyla çakışmaz.
- LandingCanli.tsx: HeroKartlari null dönmez; veri gelene kadar aynı boyutta iskelet çerçeve, veri gelince içerik 400 ms fade; veri hiç gelmezse (hata/boş) önceki gibi gizlenir. Reveal, Header, lib dokunulmadı.
- styles/yogunluk.css: GPZ13 bloğu (geçişler, iskelet, reduced-motion).
Test kayıtları: orchestration/testler/20261205-141843-3ce8.json (build GEÇTİ). Tarayıcı (Chrome headless CDP, port 4630, kapatıldı): rAF ile opaklık örneklemesi 1440×900 ve 390×844, CPU 1x/4x/6x: sıra rozet→başlık→alt→CTA→notlar→kartlar→sahne→güneş, kart yüksekliği iskelet↔veri 203/203 (197/197 mobil) = kayma yok; görsel 1,8 sn geciktirilince sahne yüklenince geliyor; reduced-motion ilk karede hepsi opaklık 1. Kareler scratchpad/gpz13/.
Düzeltme 1: yogunluk.css:284 `.landing .hero__float` static→relative + inset:auto (iskelet ::after kartı baz alıyor), yinelenen kural silindi; iskelet hali 1440/390 karelendi, parıltı kart içinde; build yeniden GEÇTİ (20261205-142250-d00b).
Doğrulanmayanlar: gerçek ağ gecikmeli API (mock anlık; veri gecikmesi yalnız iskelet↔veri yükseklik eşitliğiyle kanıtlandı); JS kapalı (CSS yapısıyla, gerçek çalıştırılmadı); Safari/Firefox; <1024 px düzende sahne görsel olarak kartların üstünde ama koreografide sonra geliyor (sıra DOM'a göre).
