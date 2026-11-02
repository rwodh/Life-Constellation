import { expect, test } from "vitest";
import { hexRgb, rgba, tint } from "../src/color.js";
import { clamp, easeIn, easeInOut, easeOut, lerp, mulberry32, smooth } from "../src/math.js";

test("colour helpers", () => {
  expect(hexRgb("#FFA45C")).toEqual([255, 164, 92]);
  expect(rgba([1, 2, 3], 2)).toBe("rgba(1,2,3,1)");
  expect(rgba([1, 2, 3], -1)).toBe("rgba(1,2,3,0)");
  expect(tint([0, 100, 255], 0.5)).toEqual([127.5, 177.5, 255]);
});

test("easing clamps to [0, 1]", () => {
  expect(clamp(5, 0, 1)).toBe(1);
  expect(lerp(2, 4, 0.5)).toBe(3);
  for (const f of [smooth, easeIn, easeOut, easeInOut]) {
    expect(f(-1)).toBe(0);
    expect(f(2)).toBe(1);
  }
  expect(easeInOut(0.25)).toBe(4 * 0.25 ** 3);
});

test("mulberry32 is seeded and in [0, 1)", () => {
  const a = mulberry32(7),
    b = mulberry32(7);
  for (let i = 0; i < 100; i++) {
    const v = a();
    expect(v).toBe(b());
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  }
});
