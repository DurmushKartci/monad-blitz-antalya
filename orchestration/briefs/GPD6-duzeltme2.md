# GPD6 düzeltme 2
Görev: GPD6 — packages/shared kontrol betiği `clock` ucu için düşüyor. Workspace .worktrees/lane-gpd6. Model codex gpt-6.1-sol, low.
Yapılacak: packages/shared/mocks/clock.json (ClockResponse örneği, "_ornek": true) ekle ve packages/shared/test/check.mjs'te clock'u doğrula. Başka dosyaya dokunma.
Test: `python3 scripts/core/test_kaydi.py --amac "Shared sözleşme kontrolü (clock)" -- node --test packages/shared/test/check.mjs` ve `npm --prefix apps/web run typecheck`.
Teslim: tek commit "GPD6: clock örneği ve sözleşme kontrolü" + Co-Authored-By. Push yok. 5 dk.
