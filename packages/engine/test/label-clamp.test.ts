/* Handoff 2.4, Node half: every video frame (30 fps) where the re-clamp moves a label, for both reference
 * casts. The list is written to test/__artifacts__/ for the PNG-sequence proof. */
import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { clampLabelDx, createCore, labelsAt, smoothLabelOffsets, W } from "../src/index.js";
import { referenceCasts } from "./helpers/casts.js";
import { reclampChanges, tableMeasure } from "./helpers/label-clamp.js";
import { minimal } from "./fixtures/minimal.js";

const FPS = 30;

describe("re-clamped labels", () => {
  for (const { name, cast } of referenceCasts()) {
    test(`${name}: frames where the re-clamp moves a label`, () => {
      const core = createCore(cast);
      const measure = tableMeasure();
      const rows: { frame: number; t: number; key: string; before: number; after: number }[] = [];
      for (let i = 0; i <= Math.round(core.duration * FPS); i++) {
        const t = i / FPS;
        for (const r of reclampChanges(core, t, measure))
          rows.push({ frame: i, t, key: r.key, before: r.before, after: r.after });
      }
      mkdirSync("test/__artifacts__", { recursive: true });
      writeFileSync(`test/__artifacts__/label-clamp-${name}.json`, JSON.stringify(rows, null, 1));
      console.log(
        `[label-clamp] ${name}: ${rows.length} (frame, label) pairs\n` +
          rows
            .map(
              (r) =>
                `  frame ${r.frame} t=${r.t.toFixed(3)} ${r.key}: dx ${r.before.toFixed(2)} → ${r.after.toFixed(2)}`,
            )
            .join("\n"),
      );
      for (const r of rows) expect(r.after).not.toBe(r.before);
    });
  }
});

test("smoothed labels stay inside the bounds layoutLabels keeps", () => {
  const measure = (s: string) => s.length * 13;
  for (const { cast } of [...referenceCasts(), { cast: minimal }]) {
    const core = createCore(cast);
    for (let t = 0; t <= core.duration; t += 0.05) {
      const { labels, offsets } = smoothLabelOffsets(core, t, measure);
      for (const l of labels) {
        if (l.fixed) continue;
        const w = measure(l.text) + 14;
        const x = l.cx + offsets[l.key]![0];
        expect(x).toBeGreaterThanOrEqual(100 + w / 2 - 1e-9);
        expect(x).toBeLessThanOrEqual(W - 14 - w / 2 + 1e-9);
      }
    }
  }
});

test("clampLabelDx is the clamp layoutLabels applies", () => {
  const measure = (s: string) => s.length * 10;
  const core = createCore(minimal);
  const [l] = labelsAt(core, core.tEnd - 1);
  expect(clampLabelDx({ ...l!, cx: 0 }, 0, measure)).toBe(100 + (measure(l!.text) + 14) / 2);
  expect(clampLabelDx({ ...l!, cx: 2000 }, 0, measure)).toBe(
    W - 14 - (measure(l!.text) + 14) / 2 - 2000,
  );
  expect(clampLabelDx({ ...l!, cx: 500 }, 3, measure)).toBe(3);
});
