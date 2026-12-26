import { defineConfig } from "@playwright/test";

// Usa el Edge instalado en Windows: no hay que descargar navegadores.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  workers: 3,
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:3100", channel: "msedge", locale: "es-DO", trace: "retain-on-failure" },
  projects: [
    { name: "celular", testIgnore: /fase8/, use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
    // Cambia cómo cobra el envío toda la tienda: corre sola, después de las demás.
    { name: "juyendo-tienda", testMatch: /fase8/, dependencies: ["celular"], use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
  ],
  webServer: [
    { command: "node tests/e2e/juyendo-falso.mjs", url: "http://127.0.0.1:3199/salud", reuseExistingServer: false, timeout: 20_000 },
    { command: "npm run start -- -p 3100", url: "http://localhost:3100", reuseExistingServer: false, timeout: 60_000, env: { JUYENDO_TOKEN: "jy_test_e2e", JUYENDO_WEBHOOK_SECRET: "whsec_e2e", JUYENDO_URL_PRUEBAS: "http://127.0.0.1:3199" } },
  ],
});
