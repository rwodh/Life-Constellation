/* Port vs frozen v0, drawn in the same browser: 0 differing bytes at every sampled time. */
import { beforeAll, describe, expect, test } from "vitest";
import { commands } from "vitest/browser";
import { createCore } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts, v0Src } from "../helpers/casts.js";
import { loadV0 } from "../helpers/load-script.js";
import { canvas, diff, docSurface, fontsReady, pixels, sampleTimes } from "./setup.js";

beforeAll(fontsReady);

async function saveArtifact(name: string, c: HTMLCanvasElement) {
  try {
    const b64 = c.toDataURL("image/png").split(",")[1]!;
    await commands.writeFile(`test/__artifacts__/${name}.png`, b64, "base64");
  } catch {
    // Artefacts are best effort.
  }
}

describe("render equivalence (port vs v0)", () => {
  for (const { name, cast } of referenceCasts()) {
    test(name, async () => {
      const v0 = loadV0(v0Src, document);
      const v0Core = v0.LifeCore.create(structuredClone(cast));
      const a = canvas();
      const v0r = v0.LifeRender!.create(a, v0Core);

      const core = createCore(cast);
      const b = canvas();
      const port = createRenderer(b.getContext("2d")!, core, { createSurface: docSurface });

      const times = sampleTimes(core);
      const failures: string[] = [];
      for (const t of times) {
        v0r.draw(t);
        port.draw(t);
        const d = diff(pixels(a), pixels(b));
        if (d.differing > 0) {
          failures.push(
            `t=${t}: ${d.differing} bytes differ, first at (${d.first!.x}, ${d.first!.y}) ` +
              `v0=${d.first!.a.join(",")} port=${d.first!.b.join(",")}, max delta ${d.maxDelta}`,
          );
          if (failures.length === 1) {
            await saveArtifact(`${name}-${t.toFixed(3)}-v0`, a);
            await saveArtifact(`${name}-${t.toFixed(3)}-port`, b);
          }
        }
      }
      console.log(
        `[render.equivalence] ${name}: ${times.length} frames compared, ${failures.length} differ`,
      );
      expect(failures).toEqual([]);
    });
  }
});
