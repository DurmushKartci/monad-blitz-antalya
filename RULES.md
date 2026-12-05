# Proje kuralları

Bu projeye özel çalışma talimatları buraya yazılır. [Agent sözleşmesi](AGENTS.md) ve [protokoller](orchestration/protocols/README.md) her projede aynı kalan varsayılanlardır ve projede düzenlenmez; bu dosyadaki bir kural onlarla çelişirse **bu dosya geçerlidir**. [Güvenlik protokolü](orchestration/protocols/safety.md) gevşetilmez.

Buraya **nasıl çalışılacağı** yazılır (dil, model, araç, üslup, yasak). **Ne yapılacağına** dair seçimler (kapsam, teknoloji, tasarım yönü) karardır ve [kararlara](decisions/README.md) gider. Her kural tek satırdır ve tarih ile sözün sahibini taşır; geçerliliği biten kural silinir. Yönetici bu dosyayı kendisi yazar. İlk kural eklenirken "Henüz … yok" satırı silinir.

Örnek: `- 16 Kasım 2026, Ayşe: Commit mesajları İngilizce yazılır.`

## Kurallar

- 5 Aralık 2026, Durmuş: Raster görselleri (resim, render, sahne) Codex image_gen üretir; SVG çizimleri (logo, maskot, ikon, illüstrasyon) ve animasyonlarını Claude elle yazar. Magnific yalnız ses (seslendirme, müzik, efekt) için kullanılır.
- 5 Aralık 2026, Durmuş: Blitz modu, 4 saat var: uzun testler yapılmaz. Her lane yalnız kısa, hedefli testlerle (birkaç saniye) kanıtlanır; ağır uçtan uca takım, yük testi ve uzun tarayıcı turları yok. İnceleme kısa ve tek turdur. Güvenlik kuralları gevşemez.
- 5 Aralık 2026, Durmuş: Ürün ve 90 saniyelik tanıtım filmi 16:00'da bitmiş ve push edilmiş olur; 16:00–16:30 yalnız demo provası ve teslim içindir.
- 5 Aralık 2026, Durmuş: Dosya sahipliği tektir. Zeynep yalnız `design/` ve `apps/web/` altına yazar; Durmuş `contracts/`, `apps/api/`, `apps/mcp/`, `packages/shared/` ve `scripts/tunel/` altına yazar. `marketing/film/` ortak işidir ama her dosyanın tek yazarı olur.
- 5 Aralık 2026, Durmuş: Ekranlarla sunucu arasındaki veri sözleşmesi `packages/shared/` içindedir; yalnız Durmuş değiştirir ve değişikliği Zeynep'e yüz yüze bildirir.
- 5 Aralık 2026, Durmuş: Cüzdan özel anahtarları, faucet ve deploy anahtarları repoya yazılmaz; yalnız makinede `~/.config/gunes-payi/` altında ve sunucunun ortam dosyasında durur.
- 5 Aralık 2026, Durmuş: İki makine düzeni: her makinedeki ana Claude oturumu kendi makinesinin yöneticisidir (Durmuş: L0–L3, L6; Zeynep: L4). Her yönetici kendi lane'lerini ve worker'larını açar, kendi lane'ini kapıdan geçirip birleştirir. Panolar makineye özeldir; ortak yüzey GitHub `main`'dir (tünelden vazgeçildi, S-15).
- 5 Aralık 2026, Durmuş: Görev kodları çakışmasın diye Durmuş'un görevleri `GPD`, Zeynep'in görevleri `GPZ` önekiyle açılır.
- 5 Aralık 2026, Durmuş: Karar kayıtlarını (`decisions/`), `PROJECT.md`, `STATUS.md` ve planları yalnız Durmuş'un oturumu yazar. Zeynep'in tasarım kararları `design/DESIGN.md` dosyasına; proje kararı gerektiren konular yüz yüze Durmuş'a sorulur.
- 5 Aralık 2026, Durmuş: Push öncesi `git pull --rebase origin main` yapılır, sonra düz `git push`; commit mesajı ne değiştiğini söyler.
- 5 Aralık 2026, Durmuş: `main` üzerinde doğrudan çalışılmaz; ürün işi lane dallarında yapılır ve yerel `main`'e birleşir. Uzaktaki `main`'e yalnız Zeynep'e bir şey gönderileceğinde push edilir. Her gönderimde ne yapıldığı commit mesajında ve görev durumlarında (BACKLOG) yazar.
- 5 Aralık 2026, Durmuş: Karşı makinede kapıdan geçmiş (kabul kaydında bağımsız MERGE-OK bulunan) iş, iki makine düzeninin gereği olarak `ROKU_BIRLESIM=sahip-istedi git pull --rebase origin main` ile çekilir; kabul kaydı olmayan ürün değişikliği çekilmez, tünelden sorulur.

- 5 Aralık 2026, Durmuş: GitHub ana sayfada kök README'yi (jüri sayfası) göstersin diye şablonun `.github/README.md` dosyası `.github/REHBER.md` olarak yeniden adlandırıldı; GitHub `.github/README.md`'yi kökün önüne koyuyor.

## Modeller

Hangi rolün hangi modelle çalıştığı [models.json](orchestration/policies/models.json) içindedir ve bu projenindir. Varsayılandan sapma (ör. bir sağlayıcının kullanılmaması, yönetici modeli) buraya bir satır olarak yazılır ve yönetici `models.json` dosyasını buna göre günceller; hangi alanların değişeceği [model politikasındadır](orchestration/policies/MODELS.md#kurallar). Yerine hangi modelin geçeceğini proje sahibi söyler; agent kendisi seçmez.

Henüz sapma yok; varsayılan geçerli. (5 Aralık 2026, Durmuş: backend worker'larını Opus 5.5'e alma kararı hız için geri alındı; Codex varsayılanı geçerli.)

[Proje haritası](README.md)

- 5 Aralık 2026, Durmuş: Hız için aynı anda en çok 4 lane açık olabilir (`.roku/project.json` → `maxActiveLanes: 4`); paralel lane'lerin yazma kapsamları kesişmez.
