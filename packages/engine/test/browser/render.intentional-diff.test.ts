/* The intentional pixel change of Handoff 1.3: port vs v0 without the lineCap reset, drawn in ascending order
 * like a sequential render. Every frame that differs must have t > tConst. The count isn't asserted. v0 gets
 * the Handoff 2.4 label re-clamp, so this test keeps measuring the 1.3 change alone. */
import { beforeAll, describe, expect, test } from "vitest";
import { createCore } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts, v0Src } from "../helpers/casts.js";
import { loadV0, withLabelClamp } from "../helpers/load-script.js";
import { canvas, diff, docSurface, fontsReady, pixels, sampleTimes } from "./setup.js";

beforeAll(fontsReady);

describe("intentional diff vs raw v0", () => {
  for (const { name, cast } of referenceCasts()) {
    test(name, () => {
      const v0 = loadV0(withLabelClamp(v0Src), document);
      const a = canvas();
      const v0r = v0.LifeRender!.create(a, v0.LifeCore.create(structuredClone(cast)));
      const core = createCore(cast);
      const b = canvas();
      const port = createRenderer(b.getContext("2d")!, core, { createSurface: docSurface });

      const rows: { t: number; px: number; bbox: string }[] = [];
      for (const t of sampleTimes(core).sort((x, y) => x - y)) {
        v0r.draw(t);
        port.draw(t);
        const d = diff(pixels(a), pixels(b));
        if (d.differing) {
          const bb = d.bbox!;
          rows.push({
            t,
            px: Math.ceil(d.differing / 4),
            bbox: `x ${bb.x0}-${bb.x1}, y ${bb.y0}-${bb.y1}`,
          });
        }
      }
      console.log(
        `[render.intentional-diff] ${name}: tConst=${core.tConst.toFixed(3)}, ${rows.length} differing frames\n` +
          rows.map((r) => `  t=${r.t.toFixed(3)}  ~${r.px} px  ${r.bbox}`).join("\n"),
      );
      expect(rows.filter((r) => !(r.t > core.tConst))).toEqual([]);
    });
  }
});
