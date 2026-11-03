import { expect, test } from "vitest";
import { install } from "../src/compat.js";
import { FONT_SPECS } from "../src/render.js";

// The four font strings v0's loadFonts used, copied from test/reference/life.v0.js. Since Handoff 1.3
// compat loads all of FONT_SPECS, which must stay a superset of v0's list.
const V0_LOADFONTS = [
  '600 26px "Inter", sans-serif',
  '500 22px "Inter", sans-serif',
  '500 88px "Cormorant Garamond", Georgia, serif',
  'italic 400 46px "Cormorant Garamond", Georgia, serif',
];

test("FONT_SPECS contains v0's loadFonts list plus the two age fonts", () => {
  for (const spec of V0_LOADFONTS) expect(FONT_SPECS).toContain(spec);
  expect(FONT_SPECS).toContain('500 30px "Inter", sans-serif');
  expect(FONT_SPECS).toContain('700 36px "Inter", sans-serif');
  expect(FONT_SPECS).toHaveLength(6);
});

test("install sets LifeCore and LifeRender on the target only", () => {
  const g = globalThis as Record<string, unknown>;
  const before = [g.LifeCore, g.LifeRender];
  const ns: Record<string, unknown> = {};
  install(ns);
  expect(Object.keys(ns).sort()).toEqual(["LifeCore", "LifeRender"]);
  expect([g.LifeCore, g.LifeRender]).toEqual(before);
  expect(before).toEqual([undefined, undefined]);
  const core = ns.LifeCore as { W: number; H: number; create: unknown };
  expect(core.W).toBe(1080);
  expect(core.H).toBe(1920);
  expect(typeof core.create).toBe("function");
});

test("LifeRender.loadFonts resolves without a document", async () => {
  const ns: { LifeRender?: { loadFonts(): Promise<void> } } = {};
  install(ns);
  await expect(ns.LifeRender!.loadFonts()).resolves.toBeUndefined();
});
