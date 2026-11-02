// Prints the clock and every event time, and writes the composition length into index.html.
// Usage: node tools/events.cjs [--table]
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
global.window = global;
for (const f of ["cast.js", "vendor/life-engine.js"]) vm.runInThisContext(fs.readFileSync(path.join(root, f), "utf8"), { filename: f });

const core = LifeCore.create(window.LIFE);
const ev = core.events();

console.log(`clock: ${core.CLOCK}s to age ${core.END}, ending ${core.mode}, total ${core.duration}s`);
console.log(`age table: ${core.AGE_TABLE.length} entries (every 0.1 s)`);
if (process.argv.includes("--table")) {
  for (let t = 0; t <= core.CLOCK; t += 5) console.log(`  t=${String(t).padStart(3)}s  age ${core.ageAt(t).toFixed(2)}`);
}
for (const e of ev) console.log(`  ${e.t.toFixed(1).padStart(6)}s  age ${core.ageAt(e.t).toFixed(2).padStart(6)}  ${e.what}`);
console.log(`\n--at ${ev.map((e) => e.t.toFixed(1)).join(",")}`);

const html = path.join(root, "index.html");
const src = fs.readFileSync(html, "utf8");
const out = src.replace(/data-duration="[\d.]+"/g, `data-duration="${core.duration}"`);
if (out !== src) { fs.writeFileSync(html, out); console.log(`index.html duration set to ${core.duration}s`); }
fs.writeFileSync(path.join(root, "events.json"), JSON.stringify({ duration: core.duration, events: ev }, null, 2));
