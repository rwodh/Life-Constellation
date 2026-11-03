import { createCore, validateCast } from "@lc/engine";
import { expect, test } from "vitest";
import { compileTimeline } from "../src/index.js";
import { SYNTHETIC_OPTIONS, syntheticFamily } from "./fixtures/synthetic-family.js";
import { naivePlace } from "./helpers/naive-place.js";

for (const durationS of [30, 60, 90, 130]) {
  test(`synthetic family at ${durationS} s: the engine accepts it and the length matches`, () => {
    const story = syntheticFamily();
    story.durationS = durationS;
    const { timeline, issues } = compileTimeline(story, SYNTHETIC_OPTIONS);
    expect(issues.filter((i) => i.severity === "error")).toEqual([]);
    const cast = naivePlace(timeline!);
    expect(validateCast(cast).filter((i) => i.severity === "error")).toEqual([]);
    const core = createCore(cast);
    expect(core.nSeg).toBe(10);
    expect(Math.abs(core.duration - durationS)).toBeLessThanOrEqual(0.1);
  });
}
