import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// A fresh object per project: Vitest names the instances in place.
const browser = () => ({
  enabled: true,
  provider: playwright(),
  headless: true,
  instances: [{ browser: "chromium" as const }],
});

export default defineConfig({
  // Test against the sources, so `pnpm test` needs no engine or model build first.
  resolve: {
    alias: [
      { find: /^@lc\/engine$/, replacement: source("../engine/src/index.ts") },
      { find: /^@lc\/engine\/render$/, replacement: source("../engine/src/render.ts") },
      { find: /^@lc\/model$/, replacement: source("../model/src/index.ts") },
    ],
  },
  // Tests import video/cast.js and the engine's default-star cast with ?raw.
  server: { fs: { allow: [repoRoot] } },
  test: {
    coverage: {
      provider: "v8",
      include: ["src/geometry.ts", "src/measure.ts", "src/validate.ts", "src/auto.ts"],
      reporter: [["text", { skipFull: false }]],
      thresholds: { lines: 90, branches: 80, perFile: true },
    },
    projects: [
      {
        extends: true,
        test: { name: "node", environment: "node", include: ["test/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "browser",
          include: ["test/browser/*.test.ts"],
          testTimeout: 300_000,
          browser: browser(),
        },
      },
      {
        extends: true,
        test: {
          name: "visual",
          include: ["test/visual/*.test.ts"],
          testTimeout: 600_000,
          browser: browser(),
        },
      },
      {
        extends: true,
        test: {
          name: "metrics",
          include: ["scripts/gen-metrics.browser.ts"],
          testTimeout: 300_000,
          browser: browser(),
        },
      },
    ],
  },
});
