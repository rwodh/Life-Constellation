import { createCore, validateCast, type CastInput, type LoosePerson } from "@lc/engine";
import { compileTimeline, type Timeline, type TimelinePerson } from "@lc/model";
import { describe, expect, test } from "vitest";
import { SYNTHETIC_OPTIONS, syntheticFamily } from "../../model/test/fixtures/synthetic-family.js";
import { columns } from "../src/auto.js";
import { segmentsIntersect } from "../src/geometry.js";
import {
  approxMeasure,
  LAYOUT_CONSTANTS,
  layoutTimeline,
  validateLayout,
  type LayoutResult,
} from "../src/index.js";
import { ownerCast } from "./helpers/casts.js";
import { randomStory, RANDOM_OPTIONS } from "./helpers/random-story.js";
import { timelineFromCast } from "./helpers/timeline-from-cast.js";

const layout = (t: Timeline) => layoutTimeline(t, { measure: approxMeasure });
const person = (r: LayoutResult, id: string) =>
  r.cast.people.find((p) => p.id === id) as unknown as LoosePerson & { endPos?: number[] };

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}
const isDeepFrozen = (v: unknown): boolean =>
  v === null ||
  typeof v !== "object" ||
  (Object.isFrozen(v) && Object.values(v).every(isDeepFrozen));

const hand = validateLayout(ownerCast(), { measure: approxMeasure });
const owner = layout(timelineFromCast(ownerCast()));
const synthetic = layout(compileTimeline(syntheticFamily(), SYNTHETIC_OPTIONS).timeline!);

const countBy = (
  r: { issues: readonly { code: string; severity: string }[] },
  severity: string,
) => {
  const m = new Map<string, number>();
  for (const i of r.issues) if (i.severity === severity) m.set(i.code, (m.get(i.code) ?? 0) + 1);
  return m;
};

describe("reference timelines, approxMeasure", () => {
  test("owner: 0 errors, and no more warnings per code than the hand layout", () => {
    expect(owner.report.errors).toBe(0);
    const handWarnings = countBy(hand, "warning");
    for (const [code, n] of countBy(owner.report, "warning"))
      expect(n, code).toBeLessThanOrEqual(handWarnings.get(code) ?? 0);
  });

  test("synthetic family: no errors other than crosser labels at the screen edge", () => {
    // Waiting on the owner and planner (Handoff 2.3 report): fast crossers' labels touch the age box
    // or the screen edge for one sample. Everything else must be clean.
    const other = synthetic.report.issues.filter(
      (i) => i.severity === "error" && !(i.code === "age-covered" || i.code === "label-clipped"),
    );
    expect(other).toEqual([]);
    const crossers = new Set(["kg", "school1", "school2", "coworker"]);
    for (const i of synthetic.report.issues.filter((x) => x.severity === "error"))
      expect(crossers.has(i.people[0]!), i.people[0]).toBe(true);
  });
});

describe("engine contract and determinism", () => {
  for (const [name, r] of [
    ["owner", owner],
    ["synthetic", synthetic],
  ] as const) {
    test(`${name}: validateCast 0 errors, createCore, deep-frozen, plain`, () => {
      expect(validateCast(r.cast).filter((i) => i.severity === "error")).toEqual([]);
      expect(() => createCore(r.cast)).not.toThrow();
      expect(isDeepFrozen(r)).toBe(true);
      expect(JSON.parse(JSON.stringify(r.cast))).toStrictEqual(r.cast);
    });
  }

  test("two runs are deep-equal, and a deep-frozen input is unchanged", () => {
    const input = deepFreeze(timelineFromCast(ownerCast()));
    const a = layout(input);
    const b = layout(input);
    expect(a).toStrictEqual(b);
    expect(input).toStrictEqual(timelineFromCast(ownerCast()));
  });

  test("the output keeps ages, people order, colours and ending text", () => {
    const t = timelineFromCast(ownerCast());
    expect(owner.cast.people.map((p) => p.id)).toEqual(t.people.map((p) => p.id));
    expect(owner.cast.endAge).toBe(t.endAge);
    expect(owner.cast.ending.mode).toBe("today");
    expect(owner.cast.ending.title).toBe(t.title);
    expect(person(owner, "me").me).toBe(true);
    expect(person(owner, "college1").leaves).toBe(18.7);
  });
});

/** A tiny timeline: the owner plus `others`, ages 0–30, 60 clock seconds. */
function tiny(others: Partial<TimelinePerson>[]): Timeline {
  const me: TimelinePerson = {
    id: "me",
    name: "Me",
    color: "#FFD36E",
    role: "self",
    presence: { kind: "join", at: 0 },
    exit: { kind: "stays" },
    parents: [],
  };
  return {
    ownerId: "me",
    endAge: 30,
    clockSeconds: 60,
    preBirthSeconds: 2,
    seed: 1,
    title: "Life is a journey",
    lines: [],
    people: [
      me,
      ...others.map((o, i): TimelinePerson => ({
        id: `p${i}`,
        name: `Friend ${i}`,
        color: "#9DB4FF",
        role: "friend",
        presence: { kind: "family" },
        exit: { kind: "stays" },
        parents: [],
        ...o,
      })),
    ],
  };
}
const xOf = (r: LayoutResult, id: string) => person(r, id).x!;

describe("rules", () => {
  test("columns: evenly spaced, centred, capped at the maximum spacing", () => {
    expect(columns(1, 170)).toEqual([LAYOUT_CONSTANTS.X_MID]);
    const three = columns(3, 170);
    expect(three[1]! - three[0]!).toBe(170);
    expect(three[1]).toBe(LAYOUT_CONSTANTS.X_MID);
    const many = columns(10, 170);
    expect(many[0]).toBe(LAYOUT_CONSTANTS.X_MIN);
    expect(many[9]).toBeCloseTo(LAYOUT_CONSTANTS.X_MAX, 9);
    expect(columns(10, 170, 170)[0]).toBe(170);
  });

  test("parents flank the owner; grandparents sit outside; a child is born next to its parent", () => {
    const r = layout(
      tiny([
        { id: "mom", role: "parent" },
        { id: "dad", role: "parent" },
        { id: "gran", role: "grandparent" },
        {
          id: "kid",
          role: "sibling",
          presence: { kind: "join", at: 4, from: "mom" },
          parents: ["mom"],
        },
      ]),
    );
    expect(xOf(r, "gran")).toBeLessThan(xOf(r, "mom"));
    expect(xOf(r, "mom")).toBeLessThan(xOf(r, "me"));
    expect(xOf(r, "dad")).toBeGreaterThan(xOf(r, "me"));
    const kid = person(r, "kid");
    expect(kid.enter).toBe("mom");
    // Between Mom and the owner once everyone has moved.
    const core = createCore(r.cast);
    const at = (id: string) => core.xAt(core.byId[id]!, 10);
    expect(at("kid")).toBeGreaterThan(at("mom"));
    expect(at("kid")).toBeLessThan(at("me"));
  });

  test("an edge joiner takes the outermost slot and enters from that side", () => {
    const r = layout(
      tiny([
        { id: "mom", role: "parent" },
        { id: "dad", role: "parent" },
        { id: "pal", presence: { kind: "join", at: 8 } },
      ]),
    );
    const pal = person(r, "pal");
    const core = createCore(r.cast);
    const xs = ["mom", "me", "dad", "pal"].map((id) => core.xAt(core.byId[id]!, 12));
    const side = pal.enter;
    if (side === "right") expect(Math.max(...xs)).toBe(xs[3]);
    else expect(Math.min(...xs)).toBe(xs[3]);
  });

  test("a leaver exits on its slot's side; a death bends toward the nearer edge", () => {
    const r = layout(
      tiny([
        { id: "mom", role: "parent", exit: { kind: "star", at: 12 } },
        { id: "dad", role: "parent" },
        { id: "pal", presence: { kind: "join", at: 5 }, exit: { kind: "leaves", at: 9 } },
      ]),
    );
    const pal = person(r, "pal");
    expect(pal.exit).toBe(xOf(r, "pal") < xOf(r, "me") ? "left" : "right");
    const mom = person(r, "mom");
    expect(mom.bend).toBe(-1);
    expect(mom.star).toBeDefined();
  });

  test("side hints are honoured, for family and joiners", () => {
    const r = layout(
      tiny([
        { id: "mom", role: "parent", side: "right" },
        { id: "dad", role: "parent", side: "right" },
        { id: "pal", presence: { kind: "join", at: 5 }, side: "left" },
      ]),
    );
    expect(xOf(r, "mom")).toBeGreaterThan(xOf(r, "me"));
    expect(xOf(r, "dad")).toBeGreaterThan(xOf(r, "me"));
    expect(person(r, "pal").enter).toBe("left");
  });

  test("crossers alternate direction and are staggered by at most 0.4 years", () => {
    const r = layout(
      tiny([
        { id: "a", presence: { kind: "cross", from: 10, to: 11 } },
        { id: "b", presence: { kind: "cross", from: 10.05, to: 11.05 } },
        { id: "c", presence: { kind: "cross", from: 10.1, to: 11.1 }, side: "right" },
        { id: "d", presence: { kind: "cross", from: 15, to: 16 } },
      ]),
    );
    const cross = (id: string) => person(r, id).cross!;
    expect([person(r, "a").dir, person(r, "b").dir, person(r, "c").dir]).toEqual([
      "ltr",
      "rtl",
      "rtl",
    ]);
    expect(cross("b")[0] - cross("a")[0]).toBeCloseTo(0.2, 9);
    expect(cross("c")[0] - cross("b")[0]).toBeCloseTo(0.2, 9);
    expect(cross("c")[0] - 10.1).toBeLessThanOrEqual(0.4);
    expect(cross("d")).toEqual([15, 16]);
    expect(r.decisions.some((d) => d.includes("crosses"))).toBe(true);
  });

  test("arcs: inner anchors lowest (stars, which never drift), and order is a simple polygon", () => {
    const r = layout(
      tiny([
        { id: "far", role: "grandparent", exit: { kind: "star", at: 20 } },
        { id: "near", role: "parent", exit: { kind: "star", at: 22 } },
        { id: "dad", role: "parent" },
      ]),
    );
    const [, farY] = person(r, "far").star!;
    const [, nearY] = person(r, "near").star!;
    expect(xOf(r, "far")).toBeLessThan(xOf(r, "near"));
    expect(nearY).toBeGreaterThan(farY);
    const order = r.cast.ending.order!;
    expect(order[0]).toBe("me");
    expect(order[order.length - 1]).toBe("me");
    expect(r.report.issues.some((i) => i.code === "constellation-crossing")).toBe(false);
  });

  test("the constellation stays inside the sky and clear of the owner's node", () => {
    for (const r of [owner, synthetic]) {
      for (const p of r.cast.people) {
        const pos =
          (p as { endPos?: number[]; star?: number[] }).endPos ?? (p as { star?: number[] }).star;
        if (!pos) continue;
        expect(pos[0]).toBeGreaterThanOrEqual(110);
        expect(pos[0]).toBeLessThanOrEqual(970);
        expect(pos[1]).toBeGreaterThanOrEqual(200);
        expect(pos[1]).toBeLessThanOrEqual(960);
      }
    }
  });
});

describe("stress: random stories", () => {
  const rows: string[] = [];
  for (let seed = 1; seed <= 10; seed++) {
    test(`seed ${seed}: never throws, a valid cast with simple paths`, { timeout: 30_000 }, () => {
      const timeline = compileTimeline(randomStory(seed), RANDOM_OPTIONS).timeline!;
      const t0 = performance.now();
      const r = layout(timeline);
      const ms = performance.now() - t0;
      const passes = r.decisions.filter((d) => d.startsWith("Pass ")).length - 1;
      rows.push(
        `| ${seed} | ${timeline.people.length} | ${r.report.errors} | ${r.report.warnings} | ${passes} | ${ms.toFixed(0)} |`,
      );
      expect(validateCast(r.cast).filter((i) => i.severity === "error")).toEqual([]);
      const core = createCore(r.cast);
      const pts = r.cast.ending.order!.map((id) => core.nodePos(core.byId[id]!, core.tFade));
      for (let a = 0; a < pts.length - 1; a++)
        for (let b = a + 2; b < pts.length - 1; b++)
          if (!(a === 0 && b === pts.length - 2))
            expect(segmentsIntersect(pts[a]!, pts[a + 1]!, pts[b]!, pts[b + 1]!)).toBe(false);
    });
  }
  test("stress table", () => {
    console.log(["| seed | people | errors | warnings | passes | ms |", ...rows].join("\n"));
  });
});

export type { CastInput };
