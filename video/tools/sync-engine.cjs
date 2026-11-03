// Copies the engine's generated IIFE bundle into video/vendor/ byte for byte.
// Usage: node tools/sync-engine.cjs   (or: pnpm --filter @lc/video sync-engine, which builds first)
const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "..", "packages", "engine", "dist", "life-engine.iife.js");
const dest = path.join(__dirname, "..", "vendor", "life-engine.js");

if (!fs.existsSync(src)) {
  console.error(`Missing ${path.relative(process.cwd(), src)}. Run: pnpm --filter @lc/engine build`);
  process.exit(1);
}
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.copyFileSync(src, dest);
console.log(`synced ${path.relative(process.cwd(), dest)} (${fs.statSync(dest).size} bytes)`);
