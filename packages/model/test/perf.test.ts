import { expect, test } from "vitest";
import { compileTimeline } from "../src/index.js";
import { SYNTHETIC_OPTIONS, syntheticFamily } from "./fixtures/synthetic-family.js";

test("compileTimeline on the synthetic story: median of 100 runs < 5 ms", () => {
  const story = syntheticFamily();
  for (let i = 0; i < 20; i++) compileTimeline(story, SYNTHETIC_OPTIONS); // warm up
  const times: number[] = [];
  for (let i = 0; i < 100; i++) {
    const t0 = performance.now();
    compileTimeline(story, SYNTHETIC_OPTIONS);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const median = (times[49]! + times[50]!) / 2;
  console.log(`compileTimeline median ${median.toFixed(3)} ms, p95 ${times[94]!.toFixed(3)} ms`);
  expect(median).toBeLessThan(5);
});
