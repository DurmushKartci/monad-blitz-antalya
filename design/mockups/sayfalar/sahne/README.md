# Hero sahnesi (hibrit)

Landing hero'sunun hibrit sahnesi (GPZ-Q12): CSS gök degradesi + şeffaf raster binalar + SVG güneş maskotu + CSS ışık topları.

| Dosya | Kaynak | Boyut |
|---|---|---|
| [hero-binalar.png](hero-binalar.png) | Codex image_gen, asset-director üretimi, 5 Aralık 2026 (GPZ2-hero, hero-raster-2.png); olduğu gibi kopyalandı | 1536×1024, gerçek alfa, 1,3 MB (1.295.366 bayt) |

Kullanım: `landing.html` içinde `.hero__sahne`; görüntünün konu bölgesi (340..1200 × 250..950) CSS ile kırpılır, güneş `../../assets/maskot/gunes.svg`, ışık topları satır içi SVG ve `sayfalar.css` animasyonlarıdır (`prefers-reduced-motion` altında durur). Kayıt: [assets.json](../../../assets/assets.json) (`hero-binalar`).

[Sayfalar](../README.md)
