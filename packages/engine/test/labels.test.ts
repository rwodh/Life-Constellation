import { describe, expect, test } from "vitest";
import {
  clampLabelDx,
  createCore,
  labelBounds,
  labelsAt,
  layoutLabels,
  smoothLabelOffsets,
  W,
  type TextMeasure,
  type Vec2,
} from "../src/index.js";
import { referenceCasts } from "./helpers/casts.js";

const measure: TextMeasure = (s) => s.length * 13;
const casts = referenceCasts();
const owner = createCore(casts.find((c) => c.name === "owner")!.cast);
const star = createCore(casts.find((c) => c.name === "default-star")!.cast);

function handAverage(core: typeof owner, t: number) {
  const sums: Record<string, [number, number, number]> = {};
  for (let k = -3; k <= 3; k++) {
    const w = 4 - Math.abs(k);
    const { offsets } = layoutLabels(labelsAt(core, t + k * 0.1), measure);
    for (const key in offsets) {
      const s = sums[key] || (sums[key] = [0, 0, 0]);
      s[0] += offsets[key]![0] * w;
      s[1] += offsets[key]![1] * w;
      s[2] += w;
    }
  }
  return sums;
}

describe("labels", () => {
  for (const core of [owner, star]) {
    const times = core.events().map((e) => e.t);
    test(`smoothLabelOffsets is the 7-tap average, re-clamped (${core.mode})`, () => {
      for (const t of times) {
        const { labels, offsets } = smoothLabelOffsets(core, t, measure);
        const sums = handAverage(core, t);
        for (const l of labels) {
          const s = sums[l.key]!;
          const [lo, hi] = labelBounds(l, measure);
          const dx = s[0] / s[2];
          const out = !l.fixed && (l.cx + dx < lo || l.cx + dx > hi);
          expect(Object.is(offsets[l.key]![0], out ? clampLabelDx(l, dx, measure) : dx)).toBe(true);
          expect(Object.is(offsets[l.key]![1], s[1] / s[2])).toBe(true);
        }
      }
    });

    test(`fixed labels never move and boxes stay on screen (${core.mode})`, () => {
      let fixedSeen = 0;
      for (let i = 0; i <= 400; i++) {
        const t = (core.duration * i) / 400;
        const labels = labelsAt(core, t);
        const { offsets, boxes } = layoutLabels(labels, measure);
        for (const l of labels) {
          if (l.fixed) {
            fixedSeen++;
            expect(offsets[l.key]).toEqual([0, 0]);
          }
        }
        for (const b of boxes) {
          if (labels.find((l) => l.key === b.key)?.fixed) continue;
          expect(b.l).toBeGreaterThanOrEqual(100 - 1e-9);
          expect(b.r).toBeLessThanOrEqual(W - 14 + 1e-9);
        }
      }
      expect(fixedSeen).toBeGreaterThan(0);
    });
  }

  test("label offsets at every owner event (regression baseline for Phase 2)", () => {
    const baseline: Record<string, Record<string, Vec2>> = {};
    for (const e of owner.events()) {
      const { offsets } = smoothLabelOffsets(owner, e.t, measure);
      const rounded: Record<string, Vec2> = {};
      for (const k of Object.keys(offsets).sort())
        rounded[k] = [+offsets[k]![0].toFixed(6), +offsets[k]![1].toFixed(6)];
      baseline[`${e.t.toFixed(1)}s ${e.what}`] = rounded;
    }
    expect(baseline).toMatchSnapshot();
  });
});
