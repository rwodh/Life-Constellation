import { describe, expect, test } from "vitest";
import { createCore, endingSeconds, type CastInput } from "../src/index.js";
import { minimal } from "./fixtures/minimal.js";

/** The minimal cast with a given clock and an `order` of nSeg segments. */
function castWith(clockSeconds: number, nSeg: number): CastInput {
  const order = Array.from({ length: nSeg + 1 }, (_, i) => (i % 2 ? "parent" : "me"));
  return { ...minimal, clockSeconds, ending: { ...minimal.ending, order } };
}

describe("endingSeconds", () => {
  for (const clock of [20, 60, 116]) {
    test(`clock ${clock}: duration = clock + endingSeconds(nSeg) for nSeg 0-30`, () => {
      for (let nSeg = 0; nSeg <= 30; nSeg++) {
        const core = createCore(castWith(clock, nSeg));
        expect(core.nSeg).toBe(nSeg);
        expect(Math.abs(core.duration - (clock + endingSeconds(nSeg)))).toBeLessThanOrEqual(0.1);
      }
    });
  }
});
