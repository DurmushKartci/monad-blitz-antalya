<!-- roku-record type=brief id=GPZ12 -->
# Kısa brief

Görev: GPZ12 — Favicon'a dört çapraz ışın ekle (toplam 8). Proje sahibinin sözü aynen: "Favikonda 4 tane daha olsun güneşin ışını, aralara yerleştir."
Lane: .worktrees/lane-gpz12 (lane/gpz12). Rol: designer. Model claude-sonnet-5-5.
Dosyalar (üçü aynı içerik): design/assets/ikon/favicon.svg, apps/web/app/icon.svg, apps/web/public/assets/ikon/favicon.svg. DESIGN.md satır 97'deki "(dört ışın, yüzsüz)" → "(sekiz ışın, yüzsüz)".
Yap: mevcut dört dik ışının (N/S/E/W, stroke 14, yuvarlak uç) aralarına 45°'lik dört çapraz ışın ekle; çapraz ışınlar dikeylerle aynı merkezden aynı uzaklıkta ve aynı kalınlıkta (16 px'de okunurluk için daire r=36 korunur; gerekiyorsa çapraz ışın uzunluğu/kalınlığı biraz azaltılabilir, ışınlar birbirine ve daireye değmesin). Yalnız #FFC23D. viewBox 0 0 120 120, role="img", Türkçe title kalır.
Test: `python3 scripts/core/test_kaydi.py --amac "GPZ12 favicon SVG geçerli, 8 ışın, üç kopya aynı" -- python3 -I -c "<xml parse; path komut sayısı 8; üç dosya bayt-eş>"` lane içinden. 16, 32, 128 px'de render edip kendin bak (scratchpad/gpz12/).
Teslim: tek commit "GPZ12: favicon sekiz ışın" + Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>; teslimde `python3 scripts/izleme/izleme.py calisan --worker gpz12-favicon --task GPZ12 --model "claude-sonnet-5-5" --effort medium --step 3 --durum bekliyor --olay "teslim edildi"`. Başka dosyaya dokunma; push yok.

[İlgili görev](../../tasks/GPZ12.md)
