# Rol–model politikası

Hangi rolün hangi sağlayıcı, model ve effort ile çalıştığı [models.json](models.json) içindedir; o dosya projenindir ve proje sahibinin seçimini taşır. Bu belge kuralları ve çağrı biçimini verir, projede düzenlenmez. Sapma [proje kurallarına](../../RULES.md#modeller) bir satır olarak yazılır ve `models.json` buna göre güncellenir.

## Roller

| Rol | `models.json` anahtarı | Claude profili | Sorumluluk |
|---|---|---|---|
| Yönetici | `managerModels` (izinli liste) | — | Proje sahibinin seçtiği model; kapsam, brief, kabul |
| Yazar | `implementer` | `implementer` | Arayüz dışı kod, veri, CLI, altyapı ve testleri; teknik araştırma |
| Arayüz yazarı | `ui-implementer` | `ui-implementer` | Bileşen, sayfa, etkileşim, stil |
| Tasarımcı | `design` | `designer` | Tasarım yönü, UX ve görsel kararlar, içerik işinde gönderi düzeni |
| İçerik yazarı | `content-writer` | `content-writer` | Strateji notu, kampanya ve gönderi metni, pazar araştırması |
| İnceleyici | `verifier` | `verifier` | Bağımsız inceleme; yazardan ayrı, yeni, salt okunur oturum |
| Tasarım hakemi | `design-referee` | `design-referee` | Tasarım değerlendirmesi; yazardan ayrı, yeni oturum |
| Görsel yönetmeni | `asset-director` | `asset-director` | Görsel yönü ve istemi |
| Görsel üretici | `image-generator` | — | Görsel üretimi ve düzenlemesi; [görsel hattı](../protocols/assets.md) başlatır |

## Kurallar

- **Seçim proje sahibinindir.** Son açık görev veya proje seçimi geçerlidir. Agent başka bir model önerebilir, gerekçesiyle; kendisi değiştiremez.
- **Sessiz geçiş yoktur.** Modele veya kotaya erişim yoksa iş `BLOCKED` olur ve proje sahibine bildirilir. Başka modele, başka sağlayıcıya veya üst sürüme kendiliğinden geçilmez. Ek API bütçesi 0.
- **Her çağrıda rol, model ve effort açık verilir.** Profil dosyasındaki varsayılana güvenilmez; `models.json` ile profil çelişirse `models.json` geçerlidir.
- **Effort:** rolün `effort` alanı varsayılandır. Güvenlik işinde ve zor teşhiste, yazan ve inceleyen her rol için bir üstü kullanılır. Aynı sorunda iki başarısız turdan sonra bir üst effort'a geçilir; bu, üç tur sınırını uzatmaz. Üstü yoksa proje sahibine bildirilir.
- **Kanıt:** her rapor istenen modeli, oturumun gerçekte bildirdiği modeli, bu bilginin kaynağını ve belirsizliği taşır. Komut satırı argümanı gerçek model kanıtı değildir. Görsel modeli araçta açıklanmıyorsa `UNKNOWN` yazılır; metin modeli görsel modeli diye yazılmaz.
- **Bağımsızlık:** inceleyici ve tasarım hakemi, yazarla aynı oturum olamaz; aynı model olabilir.
- **Tasarım yüzeyi:** tasarım rolü bir tasarım aracı gerektiriyorsa (`requiredSurface`), tasarımcının raporu o aracın gerçek çıktısına bağlantı verir; bir komut satırı oturumu başlatmak araçta çalışıldığının kanıtı değildir. Araca erişilemiyorsa iş `BLOCKED` olur ve proje sahibine sorulur; araçsız ilerleme onun kararıdır.
- **Bir sağlayıcı kullanılmayacaksa** o sağlayıcıdaki her rol (görsel üretici dahil) ve `managerModels` listesindeki modelleri değişir. Yerine geçecek modeli proje sahibi söyler. Karşılığı olmayan rol (ör. başka bir görsel aracı yoksa görsel üretici) kullanılamaz sayılır; o işe ihtiyaç doğduğunda proje sahibine sorulur. `models.json` dosyasını yönetici düzenler.

## Çağrı

Worker, lane'in çalışma ağacında ve brief'i girdi alarak başlatılır. Sağlayıcı rolün `provider` alanıdır. Komut ana çalışma ağacının kökünden çalıştırılır; brief yolu oraya göredir (`orchestration/briefs/<kimlik>.md`).

**Codex:**

```sh
codex exec --skip-git-repo-check -m <model> -c model_reasoning_effort=<effort> -C <worktree> --dangerously-bypass-approvals-and-sandbox --trust --dangerously-bypass-hook-trust - < <brief.md>
ROKU_ROL=inceleyici codex exec --skip-git-repo-check -m <model> -c model_reasoning_effort=<effort> -C <worktree> -s read-only --trust --dangerously-bypass-hook-trust - < <inceleme.md>
```

İlki yazma işi, ikincisi inceleme içindir. `ROKU_ROL=inceleyici` (tasarım hakeminde `ROKU_ROL=hakem`) oturumun rolünü maliyet günlüğüne yazdırır; verilmezse lane ağacındaki her oturum "worker" sayılır. Aynı görevde birden çok worker aynı anda çalışacaksa her çağrının başına `ROKU_SATIR=<panodaki satır adı>` eklenir; oturum o satıra bağlanır ve hareketleri onun adıyla görünür. Verilmezse oturum, o görev için en son açılmış boş satıra bağlanır ve satırlar karışabilir. Claude'da rol profilden (`verifier`, `design-referee`) anlaşılır. `--trust --dangerously-bypass-hook-trust` çifti zorunludur: Codex bir projenin [hook'larını](../protocols/hooks.md) ancak proje güvenilen olarak kayıtlıysa yükler; bu iki bayrak olmadan worker oturum kartını almaz, güvenlik engeli çalışmaz ve oturum maliyet günlüğüne yazılmaz. `--trust` projeyi kullanıcının Codex ayarına güvenilen proje olarak kaydeder; çalıştırılan hook'lar bu deponun kendi `scripts/core/hook.py` betiğidir. Yazma işini salt okunur başlatmak sessiz takılmaya yol açar.

**Claude:**

```sh
(cd <worktree> && claude -p --agent <profil> --model <model> --effort <effort>) < <brief.md>
```

Her rolün profili [.claude/agents](../../.claude/agents/README.md) içindedir; yazma ve salt okunur araç izinleri profilde tanımlıdır. Yönetici bir Claude Code oturumuysa aynı profili yerleşik alt ajan olarak da başlatabilir; o durumda model profil dosyasından gelir, `models.json` farklıysa komut satırı çağrısı kullanılır. Alt ajan yöneticinin oturumunda ve onun kotasıyla çalışır; pano satırı `calisan --ajan <profil>` ile profile bağlanır ki maliyet göreve yazılsın ([yönetici, 5. adım](../roles/manager.md#normal-iş-sekiz-adım)).

Bir sağlayıcının oturumu diğerinin modelini kendi model alanında çalıştıramaz; karşı sağlayıcının işi her zaman ayrı komut satırı çağrısıdır. Codex çağrısı profil gerektirmez; model ve effort komutta verilir. Hazır Codex profilleri [.codex/agents](../../.codex/agents/README.md) içindedir.

İnceleme istemi de bir brief'tir (`<KOD>-inceleme`) ve aynı komutla verilir.

[Politikalar](README.md) · [Roller](../roles/README.md) · [İş akışı](../protocols/workflow.md)
