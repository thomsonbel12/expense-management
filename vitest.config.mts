import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // tsconfig keeps JSX as-is for Next.js; component tests need it compiled
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // server-only throws outside the Next.js server bundle; stub it in unit tests
      "server-only": path.resolve(import.meta.dirname, "test-stubs/server-only.ts"),
    },
  },
  test: { environment: "node", include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.mjs"] },
});
