/* Port vs the Handoff 1.3 two-part oracle (see oracle.ts), drawn in the same browser, in ascending and in
 * shuffled order: 0 differing bytes for t ≤ tConst; for t > tConst only the title-rule end points and the
 * "today" glint strokes may differ, within the caps in oracle.ts. */
import { beforeAll, describe, expect, test } from "vitest";
import { commands } from "vitest/browser";
import { createCore } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts, v0Src } from "../helpers/casts.js";
import { v0Oracle } from "../helpers/load-script.js";
import { checkOracle, formatRow, type OracleResult } from "./oracle.js";
import { canvas, docSurface, fontsReady, pixels, sampleTimes, shuffled } from "./setup.js";

beforeAll(fontsReady);

async function saveArtifact(name: string, c: HTMLCanvasElement) {
  try {
    const b64 = c.toDataURL("image/png").split(",")[1]!;
    await commands.writeFile(`test/__artifacts__/${name}.png`, b64, "base64");
  } catch {
    // Artefacts are best effort.
  }
}

describe("render equivalence (port vs v0 oracle)", () => {
  for (const { name, cast } of referenceCasts()) {
    for (const order of ["ascending", "shuffled"] as const) {
      test(`${name}, ${order}`, async () => {
        const a = canvas();
        const oracle = v0Oracle(v0Src, cast, a, document);
        const core = createCore(cast);
        const b = canvas();
        const port = createRenderer(b.getContext("2d")!, core, { createSurface: docSurface });

        const sorted = sampleTimes(core).sort((x, y) => x - y);
        const times = order === "ascending" ? sorted : shuffled(sorted);
        const rows: OracleResult[] = [];
        const failures: string[] = [];
        for (const t of times) {
          oracle.draw(t);
          port.draw(t);
          const r = checkOracle(core, t, pixels(a), pixels(b));
          if (!r.differingPx) continue;
          rows.push(r);
          if (r.failure) {
            failures.push(formatRow(r));
            if (failures.length === 1) {
              await saveArtifact(`${name}-${order}-${t.toFixed(3)}-v0`, a);
              await saveArtifact(`${name}-${order}-${t.toFixed(3)}-port`, b);
            }
          }
        }
        rows.sort((x, y) => x.t - y.t);
        console.log(
          `[render.equivalence] ${name} ${order}: ${times.length} frames, tConst=${core.tConst.toFixed(3)}, ` +
            `${rows.length} differ (all must be t > tConst, within the allowances)\n  ` +
            rows.map(formatRow).join("\n  "),
        );
        expect(failures).toEqual([]);
      });
    }
  }
});
