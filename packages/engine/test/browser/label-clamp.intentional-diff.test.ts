/* Handoff 2.4, the intentional pixel change: smoothed labels re-clamped to their bounds. v0 with and without
 * the re-clamp (both with the 1.3 lineCap reset), at the usual sampled times. A frame where no label moves
 * is byte-identical; in one where some do, every differing pixel lies within the union of those labels'
 * old and new rectangles, expanded by 6 px. A label's rectangle is what drawLabels paints: the text
 * (measure wide, 26 px high: FONTS.name) plus its shadow (shadowBlur 10). */
import { beforeAll, describe, expect, test } from "vitest";
import { createCore, FONTS, type TextMeasure } from "../../src/index.js";
import { referenceCasts, v0Src } from "../helpers/casts.js";
import { reclampChanges } from "../helpers/label-clamp.js";
import { v0Oracle } from "../helpers/load-script.js";
import { canvas, fontsReady, pixels, sampleTimes } from "./setup.js";

beforeAll(fontsReady);

const PAD = 6;
const HALF_HEIGHT = 13; // FONTS.name is 26 px, drawn with textBaseline "middle"
const SHADOW = 10; // drawLabels' shadowBlur

function realMeasure(): TextMeasure {
  const ctx = canvas(1, 1).getContext("2d")!;
  ctx.font = FONTS.name;
  return (s) => ctx.measureText(s).width;
}

describe("label re-clamp, intentional diff", () => {
  for (const { name, cast } of referenceCasts()) {
    test(name, () => {
      const a = canvas();
      const b = canvas();
      const before = v0Oracle(v0Src, cast, a, document, { labelClamp: false });
      const after = v0Oracle(v0Src, cast, b, document);
      const core = createCore(cast);
      const measure = realMeasure();
      const rows: string[] = [];
      const failures: string[] = [];
      for (const t of sampleTimes(core).sort((x, y) => x - y)) {
        before.draw(t);
        after.draw(t);
        const pa = pixels(a),
          pb = pixels(b);
        const moved = reclampChanges(core, t, measure);
        const boxes = moved.flatMap((m) =>
          [m.before, m.after].map((dx) => ({
            l: m.cx + dx - (m.w - 14) / 2 - SHADOW - PAD,
            r: m.cx + dx + (m.w - 14) / 2 + SHADOW + PAD,
            t: m.cy + m.dy - HALF_HEIGHT - SHADOW - PAD,
            b: m.cy + m.dy + HALF_HEIGHT + SHADOW + PAD,
          })),
        );
        let differing = 0,
          outside = 0;
        const box = [1e9, 1e9, -1, -1];
        for (let i = 0; i < pa.length; i += 4) {
          if (
            pa[i] === pb[i] &&
            pa[i + 1] === pb[i + 1] &&
            pa[i + 2] === pb[i + 2] &&
            pa[i + 3] === pb[i + 3]
          )
            continue;
          differing++;
          const x = (i / 4) % 1080,
            y = Math.floor(i / 4 / 1080);
          if (!boxes.some((q) => x + 1 > q.l && x < q.r && y + 1 > q.t && y < q.b)) {
            outside++;
            box[0] = Math.min(box[0]!, x);
            box[1] = Math.min(box[1]!, y);
            box[2] = Math.max(box[2]!, x);
            box[3] = Math.max(box[3]!, y);
          }
        }
        if (moved.length || differing)
          rows.push(
            `t=${t.toFixed(3)} labels ${moved.map((m) => `${m.key} ${m.before.toFixed(1)}→${m.after.toFixed(1)} at x ${(m.cx + m.after).toFixed(0)}, y ${(m.cy + m.dy).toFixed(0)}`).join(", ") || "none"}: ${differing} px differ, ${outside} outside${outside ? ` (x ${box[0]}-${box[2]}, y ${box[1]}-${box[3]})` : ""}`,
          );
        if ((!moved.length && differing) || outside)
          failures.push(
            `t=${t.toFixed(3)}: ${differing} px differ, ${outside} outside (${box.join(", ")})`,
          );
      }
      console.log(
        `[label-clamp.intentional-diff] ${name}\n` + rows.map((r) => `  ${r}`).join("\n"),
      );
      expect(failures).toEqual([]);
    });
  }
});
