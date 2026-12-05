# GPD16 ek (tip kırığı)
Workspace .worktrees/lane-gpd16 (main'in üzerine alındı). Model codex gpt-6.1-sol, low. İzinli: ek olarak apps/web/components/PriceChart.tsx (yalnız tip; görünüm aynı).
Sorun: main'de npm --prefix apps/web run typecheck düşüyor: packages/shared PoolSnapshot.demoTime artık string | null; PriceChart ChartPoint demoTime?: string bekliyor. Düzelt: ChartPoint demoTime?: string | null kabul etsin; null'u yok say. Başka tip hatası varsa onları da (yalnız tip) düzelt.
Test: npm --prefix apps/web run typecheck VE npm --prefix apps/web run build geçmeli (build Google Fonts indirir; ağ hatasıysa raporla). python3 scripts/core/test_kaydi.py --amac "Web tip denetimi (GPD10+GPD12 birleşimi)" -- npm --prefix apps/web run typecheck
Teslim: commit "GPD16: demoTime null tip uyumu" + Co-Authored-By. Push yok. 5 dk.
