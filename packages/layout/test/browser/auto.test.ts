/* Auto-layout with the real measure (Handoff 2.3): the owner and the synthetic family. */
import { compileTimeline } from "@lc/model";
import { beforeAll, expect, test } from "vitest";
import { commands } from "vitest/browser";
import {
  SYNTHETIC_OPTIONS,
  syntheticFamily,
} from "../../../model/test/fixtures/synthetic-family.js";
import { layoutTimeline, validateLayout, type LayoutReport } from "../../src/index.js";
import { ownerCast } from "../helpers/casts.js";
import { timelineFromCast } from "../helpers/timeline-from-cast.js";
import { fontsReady, realMeasure } from "./setup.js";

beforeAll(fontsReady);

const countBy = (r: LayoutReport, severity: string) => {
  const m = new Map<string, number>();
  for (const i of r.issues) if (i.severity === severity) m.set(i.code, (m.get(i.code) ?? 0) + 1);
  return m;
};

test("owner: 0 errors, warnings per code ≤ hand layout, < 3 s", async () => {
  const measure = realMeasure();
  const hand = validateLayout(ownerCast(), { measure });
  const t0 = performance.now();
  const auto = layoutTimeline(timelineFromCast(ownerCast()), { measure });
  const ms = performance.now() - t0;
  const rows = (Object.keys(hand.stats) as (keyof typeof hand.stats)[]).map(
    (k) => `| ${k} | ${round(hand.stats[k])} | ${round(auto.report.stats[k])} |`,
  );
  await commands.writeFile(
    "test/__artifacts__/owner-auto.md",
    [
      `layoutTimeline ${ms.toFixed(0)} ms; ${auto.report.errors} errors, ${auto.report.warnings} warnings`,
      "",
      "| LayoutStats | hand | auto |",
      "|---|---|---|",
      ...rows,
      "",
      ...auto.decisions.map((d) => `- ${d}`),
      "",
      ...auto.report.issues.map((i) => `- ${i.severity} ${i.code}: ${i.message}`),
    ].join("\n"),
  );
  expect(auto.report.errors).toBe(0);
  const handWarnings = countBy(hand, "warning");
  for (const [code, n] of countBy(auto.report, "warning"))
    expect(n, code).toBeLessThanOrEqual(handWarnings.get(code) ?? 0);
  expect(ms).toBeLessThan(3000);
});

test("synthetic family: 0 errors, warnings per code ≤ hand layout", async () => {
  const measure = realMeasure();
  const hand = validateLayout(ownerCast(), { measure });
  const timeline = compileTimeline(syntheticFamily(), SYNTHETIC_OPTIONS).timeline!;
  const auto = layoutTimeline(timeline, { measure });
  await commands.writeFile(
    "test/__artifacts__/synthetic-auto.md",
    [
      `${auto.report.errors} errors, ${auto.report.warnings} warnings`,
      JSON.stringify(auto.report.stats),
      ...auto.decisions.map((d) => `- ${d}`),
      ...auto.report.issues.map(
        (i) =>
          `- ${i.severity} ${i.code} (${i.people.join(", ")}) t ${i.tFrom?.toFixed(1)}: ${i.message}`,
      ),
    ].join("\n"),
  );
  expect(auto.report.errors).toBe(0);
  const handWarnings = countBy(hand, "warning");
  for (const [code, n] of countBy(auto.report, "warning"))
    expect(n, code).toBeLessThanOrEqual(handWarnings.get(code) ?? 0);
});

const round = (v: number) => Math.round(v * 100) / 100;
