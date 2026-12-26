import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** The `@/` alias, so tests import exactly what the app imports. No extra dep. */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
