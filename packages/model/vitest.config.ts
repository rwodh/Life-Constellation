import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Test against the engine's source, so `pnpm test` needs no engine build first.
  resolve: {
    alias: { "@lc/engine": fileURLToPath(new URL("../engine/src/index.ts", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["test/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/dates.ts", "src/parse.ts", "src/validate.ts", "src/compile.ts"],
      reporter: [["text", { skipFull: false }]],
      thresholds: { lines: 90, branches: 85, perFile: true },
    },
  },
});
