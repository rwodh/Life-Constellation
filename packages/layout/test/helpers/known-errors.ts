/* The synthetic family's known errors after Handoff 2.3 (PR 9 corrections). */
import { expect } from "vitest";
import type { LayoutIssue } from "../../src/index.js";

/** The 5 errors left on the synthetic family before Handoff 2.4: crossers' names at the screen edge. */
export const SYNTHETIC_KNOWN_ERRORS = [
  ["age-covered", "kg", 19.5],
  ["label-clipped", "kg", 21.9],
  ["age-covered", "school1", 43.1],
  ["age-covered", "school2", 48.1],
  ["age-covered", "coworker", 84.5],
] as const;

/** Exactly the known errors (code, person, tFrom within ±0.15 s), and nothing else. */
export function expectKnownErrors(issues: readonly LayoutIssue[]): void {
  // Handoff 2.4 tightens this to 0
  const errors = issues.filter((i) => i.severity === "error");
  expect(errors.map((i) => [i.code, i.people.join("+")])).toEqual(
    SYNTHETIC_KNOWN_ERRORS.map(([code, who]) => [code, who]),
  );
  for (const [k, [, , t]] of SYNTHETIC_KNOWN_ERRORS.entries())
    expect(Math.abs(errors[k]!.tFrom! - t)).toBeLessThanOrEqual(0.15);
}
