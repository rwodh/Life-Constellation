/* The advance table against real canvas text (ADR-0011 §2): |approx − real| ≤ max(2, 3 % of real). */
import { mulberry32 } from "../../../engine/src/math.js";
import { beforeAll, expect, test } from "vitest";
import { syntheticFamily } from "../../../model/test/fixtures/synthetic-family.js";
import { approxMeasure } from "../../src/index.js";
import { defaultStarCast, ownerCast } from "../helpers/casts.js";
import { fontsReady, realMeasure } from "./setup.js";

beforeAll(fontsReady);

const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ   ";

function randomStrings(n: number): string[] {
  const r = mulberry32(3);
  return Array.from({ length: n }, () => {
    const len = 1 + Math.floor(r() * 24);
    return Array.from({ length: len }, () => LETTERS[Math.floor(r() * LETTERS.length)]!).join("");
  });
}

test("every reference name and 200 random strings stay within the bound", () => {
  const measure = realMeasure();
  const names = [
    ...ownerCast().people.map((p) => p.name),
    ...defaultStarCast().people.map((p) => p.name),
    ...syntheticFamily().people.map((p) => p.name),
  ];
  const rows = [...new Set(names), ...randomStrings(200)].map((s) => {
    const real = measure(s);
    const error = Math.abs(approxMeasure(s) - real);
    return { s, real, error, limit: Math.max(2, 0.03 * real) };
  });
  const worst = rows.slice().sort((a, b) => b.error / b.limit - a.error / a.limit);
  console.log(
    worst
      .slice(0, 5)
      .map((w) => `${JSON.stringify(w.s)}: ${w.error.toFixed(2)} px of ${w.real.toFixed(1)}`)
      .join("; "),
  );
  expect(rows.filter((r) => r.error > r.limit)).toEqual([]);
});
