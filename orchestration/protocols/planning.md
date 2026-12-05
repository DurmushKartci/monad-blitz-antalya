# Planlama

Büyük iş plansız başlamaz. Plan, kod veya içerik yazılmadan önce çıkarılır, [panoda](../../scripts/izleme/README.md) proje sahibine gösterilir ve onaylanmadan hiçbir brief açılmaz.

## Ne zaman plan gerekir

- Proje sahibi "plan oluştur", "planla", "plan çıkar" dediğinde veya bir işi planlamamı istediğinde: başka bir şey sormadan plan açılır.
- İş büyükse: birden çok görev veya lane, yeni bir sistem veya uygulama, bir entegrasyon, veri taşıma, mimariyi veya birden çok ekranı değiştiren iş.
- Geri alması pahalı olan her iş.

Tek dosyalık düzeltme, tek ekranlık küçük değişiklik, tek bir karar veya kural kaydı plan gerektirmez. Emin değilsen plan aç; küçük iş için plan kısa olur.

## Planı kim, nasıl yazar

Planı yönetici **kendisi** yazar; worker'a ya da alt agent'a yazdırmaz, çünkü plan yöneticinin proje sahibine verdiği sözdür. Plan Markdown değil, kabuğu olmayan tek bir HTML dosyasıdır: stil, gezinme ve şema çizimi panodan gelir, dosyaya yalnız içerik yazılır.

**Plan bir insana anlatır.** İlk iki bölümü ("Yönetici özeti" ve "Senin kararın gereken konular") okuyan proje sahibi başka hiçbir yere bakmadan karar verebilmelidir: bu iki bölümde dosya adı, komut ve kısaltma geçmez; bugün ne olduğu ve bittiğinde neyin değişeceği yan yana yazılır; sayılar kartlarla, beklenen her karar seçenekleri ve öneriyle ayrı kutuda verilir. Teknik ayrıntı sonraki bölümlerdedir. Bir şey şemayla ya da ekran taslağıyla daha iyi anlaşılıyorsa paragraf yerine o çizilir.

```sh
python3 scripts/izleme/izleme.py plan yeni --title "Plan başlığı" --kind software   # software | research | marketing | general
python3 scripts/izleme/izleme.py plan onaya-sun P-01-<kisa-ad>
```

Araç `plans/P-<nn>-<kisa-ad>.html` dosyasını [şablondan](../../templates/PLAN.html) açar, türe uymayan bölümleri çıkarır, [plan indeksine](../../plans/README.md) satırını ekler, pano kapalıysa açar ve planın adresini yazar. Yönetici şablondaki örnekleri gerçek içerikle değiştirir; örnek metin planda kalmaz.

Bir bölüm bu işe uymuyorsa silinmez; `<p class="uygulanmaz">Uygulanmaz: neden</p>` yazılır. Bilinmeyen şey tahmin edilmez; "Senin kararın gereken konular" bölümüne yazılır.

Plan pano olmadan da okunabilir: `python3 scripts/izleme/izleme.py plan disa-aktar <kod>` planı çift tıklayınca açılan tek bir HTML dosyası olarak yazar (stil ve şemalar içinde; Git dışında, `.roku-local/planlar/`). Proje sahibine plan gösterilirken panodaki adres ve bu dosyanın yolu birlikte verilir.

**Onaya sunmadan önce sına.** `python3 scripts/izleme/izleme.py plan denetle <kod>` kalan şablon cümlelerini, çizilemeyen şemaları ve panoda atılacak parçaları söyler; yönetici panoyu açamadığı için planın çizilebildiğini buradan görür. `onaya-sun` çizilemeyen şemalı planı kabul etmez. Arayüzü olan işte plan yazılmadan önce [tasarım sözleşmesine](../../design/DESIGN.md) bakılır: boşsa tasarım yönü planın ilk işidir ve iş kırılımında ayrı satırdır.

## Planda neler bulunur

Her planda:

| Bölüm | İçerik |
|---|---|
| Özet | Tek paragraf: ne, neden, bittiğinde ne değişmiş olacak |
| Yönetici özeti | Düz dille birkaç cümle, sayı kartları, "bugün" ve "bittiğinde" kutuları |
| Senin kararın gereken konular | Proje sahibinden beklenen her karar: seçenekler, öneri ve nedeni, beklerse neyin duracağı |
| Bağlam ve sorun | Bugünkü durum ve kanıtı; neden şimdi |
| Hedefler ve kapsam | Hedefler, bilerek kapsam dışı bırakılanlar, sınanabilir başarı ölçütleri |
| Varsayımlar ve kısıtlar | Doğru çıkmazsa planı değiştirecek varsayımlar; bütçe, süre, teknoloji, yetki |
| Yaklaşım ve seçenekler | Seçilen yol, en az bir elenen seçenek ve neden elendiği |
| İş kırılımı | Lane'ler: kapsam ve dosya sahipliği, rol ve model, önkoşul, teslim, doğrulama. Görevler ve bağımlılık şeması |
| Zamanlama | Aşamalar, sıra, kilometre taşları; sürelerin neye dayandığı |
| Riskler ve önlemler | Olasılık, etki, önlem, gerçekleşirse ne yapılacağı |
| Doğrulama ve kabul | Hangi test, inceleme ve kapı hangi başarı ölçütünü kanıtlıyor |
| Değişiklik günlüğü | Plan onaydan sonra değiştiyse ne, ne zaman, neden |

Yazılım planında ayrıca:

| Bölüm | İçerik |
|---|---|
| Kullanım durumları | Aktörler ve kullanım durumları şeması; her durum için amaç, ön koşul, ana akış, hata ve alternatif |
| Sistem tasarımı | Bağlam ve bileşen şeması, ana akışın sıra şeması, veri modeli, arayüz sözleşmeleri; güvenlik, performans, veri taşıma ve izleme |
| Ekran taslakları | Tasarlanacak her ekranın cihaz çerçevesi içinde gri taslağı: hangi parça nerede; renk, yazı tipi ve metin tasarım aşamasının işidir |
| Yayın ve geri alma | Devreye alma sırası; geri almanın adımı, süresi ve veri etkisi |

Araştırma planında yöntem ve kaynaklar; marketing planında kitle, mesaj ve kanallar bölümü bulunur.

## Şemalar

Plan yalın HTML'dir: başlık, paragraf, liste, tablo, `pre` ve bağlantı; anlatım için sayı kartı (`<div data-kartlar><div data-kart><b>sayı</b><span>ne</span><small>açıklama</small></div></div>`) ve kutu (`<div data-kutu="bilgi|uyari|karar|bugun|sonra">`, yan yana iki kutu `<div data-ikili>` içinde) kullanılır; görsel yalnız gövdeye gömülü (`data:`) olabilir. Betik, `style` ve `id` niteliği, çerçeve, form ve SVG yazılmaz; pano bunları sayfaya almaz ve kaç parçanın gösterilmediğini planın üstünde söyler. Planı `onayli` yapan proje sahibinin panodaki cevabıdır; `plan durum` komutu onayın yerine geçmez. Onay planın **içeriğine** verilir: defter tutma (durum, "Değişiklik günlüğü", "Senin kararın gereken konular" bölümü, onaydan sonra doldurulan "Görevler" tablosu) dışındaki bir bölüm (kapsam, yaklaşım, lane kırılımı) onaydan sonra değişirse plan yeniden onaya sunulur; plana bağlı lane (`claim --plan`) ve `plan durum … uygulaniyor` o zamana kadar reddedilir. Şablonun yer tutucu cümlelerini hâlâ taşıyan plan onaya sunulamaz. Şema elle çizilmez; `<pre data-sema="tür">` içine metin olarak yazılır, pano çizer. Dört tür vardır:

| Tür | Ne için | Yazımı |
|---|---|---|
| `akis` | Bağımlılık, bileşen, kullanım durumu, durum ve veri modeli şeması | `A[Kutu] --> B(Oval)`, `A -.->|etiket| B` kesikli, `A --- B` oksuz; `((Aktör))`, `{Karar}`; `grup Ad: A, B`; ilk satırda `yon LR` veya `yon TB`; satır kırmak için `\n` |
| `sira` | Kim kime ne gönderiyor | `Kullanıcı -> API: istek`, `API --> Kullanıcı: yanıt` (kesikli dönüş), `not: açıklama` |
| `zaman` | Aşamalar ve kilometre taşları | `birim: gün`, `bolum Ad`, `Görev: 3-5`, `Teslim: 9 *` |
| `ekran` | Cihaz çerçevesi içinde gerçeğe yakın gri ekran taslağı | `ekran Ad (mobil\|tablet\|masaüstü)`, sonra satırlar: `yükseklik: [Parça genişlik] …`; genişlikler satırda oranlanır. Parça türü işaretle seçilir: `[!Başlık]`, `[=Giriş alanı]`, `[#Liste]`, `[%Grafik]`, `["Metin]`, `[@Sekme 1, Sekme 2]`, `[~Görsel]`, `[Ana düğme*]`, `[İkincil düğme>]`, `[_ 3]` boşluk; işaretsiz kutu karttır |

Örnekleri şablonda durur. Çizilemeyen şema panoda hatasıyla görünür; düzeltilmeden onay istenmez.

## Onay ve sonrası

1. Plan yazılınca `plan onaya-sun <kod>` çalıştırılır: durum `onay-bekliyor` olur ve panonun **Beni bekleyenler** sayfasında "Onayla" ve "Değişiklik iste" düğmeli bir onay sorusu açılır. Yönetici cevabı her soru gibi [arka planda bekler](communication.md#proje-sahibine-soru).
2. Proje sahibi "Onayla"ya basınca durum kendiliğinden `onayli` olur ("Değişiklik iste" planı `taslak` yapar ve notu cevapla gelir); onay [karar](../../decisions/README.md) olarak kaydedilir. Değişiklik isterse plan düzeltilir ve yeniden sorulur.
3. Onaylı plandaki her lane kendi görevi ve [brief'i](../../templates/LANE.md) olarak açılır; brief planın koduna bağlanır. İş başlayınca durum `uygulaniyor`, bitince `tamamlandi`, vazgeçilirse `iptal` olur.
4. Uygulama sırasında plan değişmek zorundaysa önce plan güncellenir ve değişiklik günlüğüne yazılır; kapsamı, süreyi veya yaklaşımı değiştiren fark yeniden onaya gider.

## Lane sayısı

Her lane ayrı bir brief, inceleme ve kapı demektir; lane sayısı işin süresini doğrudan belirler. Bu yüzden:

- **Tek teslim edilen şey en çok iki lane'dir**: tek sayfa, tek betik, tek belge, tek ekran. Tipik bölünme "sözleşme ya da tasarım" ve "uygulama"dır.
- Lane, ancak ayrı ayrı incelenip birleştirilebilen ve tek başına anlamlı bir parça içindir. Aynı dosyaların üstünde art arda çalışan adımlar ayrı lane değil, aynı lane'in ayrı brief'leridir.
- İkiden fazla lane öneren plan, iş kırılımında her fazla lane'in neden ayrı birleştirilmesi gerektiğini bir cümleyle yazar. Gerekçe yoksa birleştir.

Plan, [iş akışının](workflow.md) ilk adımının yazılı hâlidir. Plandaki her lane kendi [boyutuna](workflow.md#iş-boyutu-üç-yol) göre yürür: küçük lane kısa yoldan, normal lane sekiz adımdan.

[Protokoller](README.md) · [İş akışı](workflow.md)
