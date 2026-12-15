import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// Keep the .mjs extension: ESLint type-checks every .ts file against tsconfig.json.
export default defineConfig({
  resolve: { alias: { "@": resolve(import.meta.dirname, "src") } },
});
