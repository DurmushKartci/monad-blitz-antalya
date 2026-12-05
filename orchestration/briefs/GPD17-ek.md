# GPD17 ek (1 dosya)
Workspace .worktrees/lane-gpd17. İzinli: apps/api/test/e2e/auth.spec.ts (yalnız bu). Model codex gpt-6.1-sol low.
Sorun: test/e2e/auth.spec.ts 'registers despite failed gas topup…' kayıt artık onboarding'i beklemediği için düşüyor. Testi yeni davranışa uyarla (register hemen döner, onboarding.status pending/failed; gaz hatası arka planda); sır sızıntısı kontrolleri aynen kalsın. Testi zayıflatma, yalnız beklentiyi yeni sözleşmeye göre güncelle.
API testlerini test_kaydi.py ile koş (amaç: "Kayıt e2e yeni sözleşme"). Commit "GPD17: auth e2e yeni kayıt sözleşmesi" + Co-Authored-By. 4 dk.
