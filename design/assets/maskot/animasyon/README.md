# Maskot animasyonları

[gunes-animasyon.css](gunes-animasyon.css): [mimiklerin](../mimikler/README.md) yeniden kullanılabilir hareket parçaları. Yalnız film ve pazarlama yüzeyleri içindir. SVG satır içi konmalıdır (`<img>` ile sınıflar işlemez).

| Sınıf | Hareket | Süre değişkeni |
|---|---|---|
| `.gm-nefes` | ölçek 1 → 1,04 | `--gm-nefes-sure` |
| `.gm-kirp` / `.gm-kirp-ac` | göz kırpma (süreli / mimik değişiminde tek sefer) | `--gm-kirp-sure` |
| `.gm-isin-don` | ışın halkası kendi ekseninde döner | `--gm-don-sure` |
| `.gm-zipla` | dikey sıçrama | `--gm-zipla-sure`, `--gm-zipla-yuk` |
| `.gm-isaret` | `anlatici` ışını yön gösterir | `--isaret-aci`, `--gm-isaret-sure` |
| `.gm-salla` | `veda` ışını sallanır | `--gm-salla-sure` |
| `.gm-top-dus` | ışık topu düşüşü | `--gm-dus-sure`, `--gm-dus-mesafe` |
| `.gm-bak` | yüz öğeleri bakış yönüne kayar | `--gm-bakis-x`, `--gm-bakis-y` (px, SVG birimi, ±5 içinde) |
| `.gm-logoya` | yüz solar, işaret boyutuna küçülür | `--gm-logoya-sure`, `--gm-logoya-olcek` |

Easing `--gm-ease` (cubic-bezier(.4,0,.2,1)). `prefers-reduced-motion: reduce` altında hepsi durur. Gövde döndürülmez ve gerilmez.

[Maskot](../README.md)
