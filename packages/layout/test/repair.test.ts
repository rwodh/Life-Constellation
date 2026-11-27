/* Each repair strategy of layoutTimeline (Handoff 2.3, step 7), on hand-made issues. */
import type { Timeline, TimelinePerson } from "@lc/model";
import { describe, expect, test } from "vitest";
import { INITIAL_PARAMS, LAYOUT_CONSTANTS as C, repair, type Placement } from "../src/auto.js";
import { approxMeasure, layoutTimeline, type LayoutIssue } from "../src/index.js";
import { ownerCast } from "./helpers/casts.js";
import { timelineFromCast } from "./helpers/timeline-from-cast.js";

const timeline = timelineFromCast(ownerCast());
const T_END = timeline.clockSeconds;
const placement: Placement = {
  cast: ownerCast(),
  changes: [
    { index: 0, start: 4.2, moved: new Set(["mom", "dad"]) },
    { index: 1, start: 16.1, moved: new Set(["mom", "sister"]) },
  ],
  slotsAt: () => ["firstlove", "best", "mom", "me", "dad", "college1", "college2"],
};
const issue = (code: LayoutIssue["code"], people: string[], more: Partial<LayoutIssue> = {}) =>
  ({ severity: "error", code, people, message: "", ...more }) as LayoutIssue;

describe("repair", () => {
  test("overlapping names during the clock: wider spacing, then a swap of adjacent friends", () => {
    const names = issue("label-overlap", ["firstlove", "best"], { tFrom: 50, ageFrom: 18 });
    const first = repair(names, INITIAL_PARAMS, placement, timeline, T_END)!;
    expect(first.params.spacingMax).toBe(C.SPACING_MAX + C.SPACING_STEP);
    const wide = { ...INITIAL_PARAMS, spacingMax: C.SPACING_LIMIT };
    const swap = repair(names, wide, placement, timeline, T_END)!;
    expect(swap.params.swaps).toEqual([["firstlove", "best"]]);
    expect(repair(names, swap.params, placement, timeline, T_END)).toBeNull();
    const family = issue("label-overlap", ["mom", "dad"], { tFrom: 50, ageFrom: 18 });
    expect(repair(family, wide, placement, timeline, T_END)).toBeNull();
    const apart = issue("label-overlap", ["firstlove", "college2"], { tFrom: 50, ageFrom: 18 });
    expect(repair(apart, wide, placement, timeline, T_END)).toBeNull();
    expect(
      repair(issue("label-overlap", ["best"], { tFrom: 50 }), wide, placement, timeline, T_END),
    ).toBeNull();
  });

  test("overlapping names after the clock are a constellation repair", () => {
    const late = issue("label-overlap", ["mom", "dad"], { tFrom: T_END + 5 });
    expect(repair(late, INITIAL_PARAMS, placement, timeline, T_END)!.params.arcShift).toBe(1);
  });

  test("crossing lines: the latest slot change that moved them starts earlier", () => {
    const cross = issue("line-crossing", ["mom", "sister"], { ageFrom: 17 });
    const fix = repair(cross, INITIAL_PARAMS, placement, timeline, T_END)!;
    expect([...fix.params.retime]).toEqual([[1, C.RETIME_STEP]]);
    const again = repair(cross, fix.params, placement, timeline, T_END)!;
    expect([...again.params.retime]).toEqual([[1, 2 * C.RETIME_STEP]]);
    expect(
      repair(
        issue("line-crossing", ["best", "firstlove"], { ageFrom: 17 }),
        INITIAL_PARAMS,
        placement,
        timeline,
        T_END,
      ),
    ).toBeNull();
  });

  test("a covered age or an edge column moves the leftmost column in, up to its limit", () => {
    const age = issue("age-covered", ["grandpa"], { tFrom: 10 });
    expect(repair(age, INITIAL_PARAMS, placement, timeline, T_END)!.params.xMin).toBe(
      C.X_MIN + C.X_MIN_STEP,
    );
    expect(
      repair(age, { ...INITIAL_PARAMS, xMin: C.X_MIN_LIMIT }, placement, timeline, T_END),
    ).toBeNull();
    expect(
      repair(issue("edge-column", ["grandpa"]), INITIAL_PARAMS, placement, timeline, T_END),
    ).not.toBeNull();
  });

  test("a crowded constellation: shift the arcs, then move nodes across, then stop", () => {
    const close = issue("node-too-close", ["mom", "dad"]);
    const shift = repair(close, INITIAL_PARAMS, placement, timeline, T_END)!;
    expect(shift.params.arcShift).toBe(1);
    const move1 = repair(close, shift.params, placement, timeline, T_END)!;
    const move2 = repair(
      issue("title-overlap", ["mom"]),
      move1.params,
      placement,
      timeline,
      T_END,
    )!;
    expect(move2.params.arcMoves).toBe(2);
    expect(repair(close, move2.params, placement, timeline, T_END)).toBeNull();
  });

  test("anything else stops", () => {
    expect(
      repair(issue("drift-crossing", ["mom", "dad"]), INITIAL_PARAMS, placement, timeline, T_END),
    ).toBeNull();
  });
});

describe("the repair loop", () => {
  test("stops at the pass limit and keeps the best pass", () => {
    // Strict node spacing forces constellation repairs that can't succeed.
    const r = layoutTimeline(timeline, {
      measure: approxMeasure,
      thresholds: { nodeGapPx: 400 },
      maxRepairPasses: 2,
    });
    const passes = r.decisions.filter((d) => d.startsWith("Pass "));
    expect(passes).toHaveLength(3);
    expect(r.report.errors).toBeGreaterThan(0);
  });

  test("an unrepairable error ends the loop with a decision", () => {
    const r = layoutTimeline(timeline, { measure: approxMeasure, thresholds: { nodeGapPx: 400 } });
    expect(r.decisions.some((d) => d.startsWith("No repair for"))).toBe(true);
  });

  test("a worse pass is not kept", () => {
    const r = layoutTimeline(timeline, {
      measure: approxMeasure,
      thresholds: { labelOverlapSeconds: 0 },
    });
    expect(r.decisions.some((d) => d.includes("spacing up to"))).toBe(true);
    const best = Math.min(
      ...r.decisions
        .map((d) => /→ (\d+) errors|^Pass 0: (\d+) errors/.exec(d))
        .filter((m) => m)
        .map((m) => Number(m![1] ?? m![2])),
    );
    expect(r.report.errors).toBe(best);
  });
});

describe("placement details", () => {
  const base = (extra: Partial<TimelinePerson>[]): Timeline => ({
    ...timeline,
    endAge: 30,
    people: [
      { ...timeline.people.find((p) => p.role === "self")!, presence: { kind: "join", at: 0 } },
      ...extra.map((o, i): TimelinePerson => ({
        id: `q${i}`,
        name: `Friend ${i}`,
        color: "#9DB4FF",
        role: "friend",
        presence: { kind: "family" },
        exit: { kind: "stays" },
        parents: [],
        ...o,
      })),
    ],
  });

  test("family friends, a family partner and a child branching from the owner", () => {
    const r = layoutTimeline(
      base([
        { id: "pal", role: "friend" },
        { id: "mate", role: "partner" },
        {
          id: "kid",
          role: "child",
          presence: { kind: "join", at: 6, from: "me" },
          parents: ["me"],
        },
        {
          id: "baby",
          role: "child",
          presence: { kind: "join", at: 8, from: "me" },
          parents: ["me"],
          side: "left",
        },
        { id: "late", role: "partner", presence: { kind: "join", at: 10 } },
      ]),
      { measure: approxMeasure },
    );
    const by = (id: string) =>
      r.cast.people.find((p) => p.id === id) as { enter?: string; family?: boolean };
    expect(by("pal").family).toBe(true);
    expect(by("kid").enter).toBe("me");
    expect(by("baby").enter).toBe("me");
    expect(["left", "right"]).toContain(by("late").enter);
  });

  test("a crosser that can't be staggered without passing today is left alone", () => {
    const r = layoutTimeline(
      base([
        { id: "a", presence: { kind: "cross", from: 28.5, to: 29.4 } },
        { id: "b", presence: { kind: "cross", from: 28.6, to: 29.95 } },
      ]),
      { measure: approxMeasure },
    );
    expect(r.decisions.some((d) => d.includes("left as is"))).toBe(true);
  });
});
