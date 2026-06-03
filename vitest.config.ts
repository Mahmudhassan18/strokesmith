import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // The engine is pure TypeScript, so plain Node is enough (no jsdom).
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
