import { expect, test } from "vitest";
import { age, position } from "../src/index.js";

test("position: mid-month, or mid-year without a month", () => {
  expect(position({ year: 2000, month: 1 })).toBeCloseTo(2000 + 0.5 / 12, 12);
  expect(position({ year: 2000, month: 12 })).toBeCloseTo(2000 + 11.5 / 12, 12);
  expect(position({ year: 2000 })).toBe(2000.5);
});

test("age is the difference of positions", () => {
  // ADR-0010 §4: born Nov 2002, today Nov 2026 → 24.0.
  expect(age({ year: 2026, month: 11 }, { year: 2002, month: 11 })).toBeCloseTo(24, 12);
  expect(age({ year: 2000 }, { year: 1990, month: 3 })).toBeCloseTo(10.5 - 2.5 / 12, 12);
  expect(age({ year: 1989, month: 6 }, { year: 1990, month: 6 })).toBeCloseTo(-1, 12);
  expect(age({ year: 1990 }, { year: 1990 })).toBe(0);
});
