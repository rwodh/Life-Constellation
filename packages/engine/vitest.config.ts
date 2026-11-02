import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

// A fresh object per project: Vitest names the instances in place, so a shared object leaks one
// project's name into the other.
const browser = () => ({
  enabled: true,
  provider: playwright(),
  headless: true,
  instances: [{ browser: "chromium" as const }],
});

export default defineConfig({
  // Tests import video/cast.js and video/life.js with ?raw.
  server: { fs: { allow: [repoRoot] } },
  test: {
    coverage: {
      provider: "v8",
      include: [
        "src/core.ts",
        "src/scene.ts",
        "src/labels.ts",
        "src/validate.ts",
        "src/color.ts",
        "src/math.ts",
      ],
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
          exclude: ["test/browser/*.perf.test.ts"],
          testTimeout: 300_000,
          browser: browser(),
        },
      },
      {
        extends: true,
        test: {
          name: "perf",
          include: ["test/browser/*.perf.test.ts"],
          testTimeout: 300_000,
          browser: browser(),
        },
      },
    ],
  },
});
