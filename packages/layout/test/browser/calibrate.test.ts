/* Calibration on the owner's hand layout (Handoff 2.2): 0 errors with the real measure. */
import { beforeAll, expect, test } from "vitest";
import { commands } from "vitest/browser";
import { validateLayout } from "../../src/index.js";
import { defaultStarCast, ownerCast } from "../helpers/casts.js";
import { fontsReady, realMeasure, saveFrame } from "./setup.js";

beforeAll(fontsReady);

test("owner hand layout, real measure", async () => {
  const cast = ownerCast();
  const t0 = performance.now();
  const report = validateLayout(cast, { measure: realMeasure() });
  const ms = performance.now() - t0;
  await commands.writeFile("test/__artifacts__/owner.report.json", JSON.stringify(report, null, 1));
  for (const issue of report.issues.filter((i) => i.severity === "error").slice(0, 40)) {
    const t = issue.tFrom ?? 0;
    await saveFrame(cast, t, `error-${issue.code}-${issue.people.join("+")}-${t.toFixed(1)}`);
  }
  console.log(`owner: ${report.errors} errors, ${report.warnings} warnings, ${ms.toFixed(0)} ms`);
  expect(report.errors).toBe(0);
  expect(ms).toBeLessThan(2000);
});

test("default-star report (not a target)", async () => {
  const report = validateLayout(defaultStarCast(), { measure: realMeasure() });
  await commands.writeFile("test/__artifacts__/star.report.json", JSON.stringify(report, null, 1));
  console.log(`default-star: ${report.errors} errors, ${report.warnings} warnings`);
});
