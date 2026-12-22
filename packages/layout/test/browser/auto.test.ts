/* Auto-layout with the real measure (Handoff 2.3): the owner and the synthetic family. */
import { createCore, validateCast } from "@lc/engine";
import { compileTimeline, type Story } from "@lc/model";
import { beforeAll, expect, test } from "vitest";
import { commands } from "vitest/browser";
import {
  SYNTHETIC_OPTIONS,
  syntheticFamily,
} from "../../../model/test/fixtures/synthetic-family.js";
import { layoutTimeline, validateLayout, type LayoutReport } from "../../src/index.js";
import { ownerCast } from "../helpers/casts.js";
import { timelineFromCast } from "../helpers/timeline-from-cast.js";
import { fontsReady, realMeasure, saveFrame } from "./setup.js";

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

test("short-stay family: generic names, valid cast, and frames around the sibling's stay", async () => {
  const story: Story = {
    schemaVersion: 1,
    ownerId: "owner",
    people: [
      { id: "owner", name: "Owner", born: { year: 1990, month: 3 } },
      { id: "mom", name: "Mom" },
      { id: "dad", name: "Dad" },
      {
        id: "sibling-2",
        name: "Sibling 2",
        born: { year: 1993, month: 3 },
        died: { year: 1993, month: 8 },
      },
    ],
    relationships: [
      { id: "r-mom-owner", a: "mom", b: "owner", kind: "parent" },
      { id: "r-dad-owner", a: "dad", b: "owner", kind: "parent" },
      { id: "r-owner-sibling", a: "owner", b: "sibling-2", kind: "sibling" },
      { id: "r-mom-sibling", a: "mom", b: "sibling-2", kind: "parent" },
      { id: "r-dad-sibling", a: "dad", b: "sibling-2", kind: "parent" },
    ],
    endMode: "today",
    durationS: 130,
    palette: "test",
    title: "Life is a journey",
    lines: ["Some walk with you for a while.", "Others stay in your sky forever."],
    constellation: { hints: [] },
  };
  const compiled = compileTimeline(story, SYNTHETIC_OPTIONS);
  expect(compiled.issues).toEqual([]);
  const timeline = compiled.timeline!;
  const result = layoutTimeline(timeline, { measure: realMeasure() });
  const castErrors = validateCast(result.cast).filter((issue) => issue.severity === "error");
  const core = createCore(result.cast);
  const ages = [2.9, 3.2, 3.5, 4.0];

  await commands.writeFile(
    "test/__artifacts__/short-stays-layout.md",
    [
      `${result.report.errors} layout errors, ${result.report.warnings} warnings`,
      `${castErrors.length} cast errors`,
      ...result.report.issues.map(
        (i) => `- ${i.severity} ${i.code} (${i.people.join(", ")}): ${i.message}`,
      ),
    ].join("\n"),
  );
  for (const age of ages)
    await saveFrame(result.cast, core.tAt(age), `short-stays-age-${age.toFixed(1)}`);

  expect(castErrors).toEqual([]);
  expect(result.report.errors).toBe(0);

  const leavingStory = structuredClone(story);
  delete leavingStory.people[3]!.died;
  leavingStory.relationships[2]!.until = { year: 1993, month: 8 };
  const leavingCompiled = compileTimeline(leavingStory, SYNTHETIC_OPTIONS);
  expect(leavingCompiled.issues).toEqual([]);
  const leavingTimeline = leavingCompiled.timeline!;
  const sibling = leavingTimeline.people.find((person) => person.id === "sibling-2")!;
  expect(sibling.exit.kind).toBe("leaves");
  expect(Math.abs((sibling.exit as { at: number }).at - (3 + 5 / 12))).toBeLessThan(1e-9);
  const leaving = layoutTimeline(leavingTimeline, { measure: realMeasure() });
  const leavingCastErrors = validateCast(leaving.cast).filter(
    (issue) => issue.severity === "error",
  );
  const leavingCore = createCore(leaving.cast);
  await saveFrame(leaving.cast, leavingCore.tAt(3.5), "short-family-leaving-age-3.5");
  await commands.writeFile(
    "test/__artifacts__/short-family-leaving-layout.md",
    [
      `family exit: ${sibling.exit.kind} at ${(sibling.exit as { at: number }).at.toFixed(4)}`,
      `${leaving.report.errors} layout errors, ${leaving.report.warnings} warnings`,
      `${leavingCastErrors.length} cast errors`,
      ...leaving.report.issues.map(
        (issue) => `- ${issue.severity} ${issue.code}: ${issue.message}`,
      ),
    ].join("\n"),
  );
  expect(leavingCastErrors).toEqual([]);
  expect(leaving.report.errors).toBe(0);
});

const round = (v: number) => Math.round(v * 100) / 100;
