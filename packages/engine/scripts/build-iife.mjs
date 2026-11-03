// Builds dist/life-engine.iife.js, the bundle video/ loads as a classic <script> (ADR-0006 §4).
// The output must be byte-identical on every OS: no version, date, hash or absolute path in it.
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const packageDir = fileURLToPath(new URL("..", import.meta.url));

await build({
  absWorkingDir: packageDir,
  entryPoints: ["src/compat-entry.ts"],
  outfile: "dist/life-engine.iife.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  minify: false,
  sourcemap: false,
  legalComments: "none",
  charset: "utf8",
  banner: {
    js: "/* GENERATED from packages/engine (scripts/build-iife.mjs). Do not edit. Run: pnpm --filter @lc/video sync-engine */",
  },
  logLevel: "warning",
});
