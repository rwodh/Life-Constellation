import { expect, test } from "vitest";
import { install, V0_FONT_SPECS } from "../src/compat.js";
import { FONT_SPECS } from "../src/render.js";

// The four font strings v0's loadFonts used, copied from test/reference/life.v0.js.
const V0_LOADFONTS = [
  '600 26px "Inter", sans-serif',
  '500 22px "Inter", sans-serif',
  '500 88px "Cormorant Garamond", Georgia, serif',
  'italic 400 46px "Cormorant Garamond", Georgia, serif',
];

test("V0_FONT_SPECS is v0's loadFonts list, and each is in FONT_SPECS", () => {
  expect([...V0_FONT_SPECS]).toEqual(V0_LOADFONTS);
  for (const spec of V0_FONT_SPECS) expect(FONT_SPECS).toContain(spec);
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
