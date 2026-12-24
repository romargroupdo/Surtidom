import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };
export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unidad", include: ["tests/unidad/**/*.test.ts"] } },
      {
        resolve: { alias },
        test: { name: "seguridad", include: ["tests/seguridad/**/*.test.ts"], testTimeout: 15_000, hookTimeout: 60_000 },
      },
    ],
  },
});
