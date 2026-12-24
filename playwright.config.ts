import { defineConfig } from "@playwright/test";

// Usa el Edge instalado en Windows: no hay que descargar navegadores.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  workers: 3,
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:3100", channel: "msedge", locale: "es-DO", trace: "retain-on-failure" },
  projects: [{ name: "celular", use: { viewport: { width: 360, height: 740 }, hasTouch: true } }],
  webServer: { command: "npm run start -- -p 3100", url: "http://localhost:3100", reuseExistingServer: false, timeout: 60_000 },
});
