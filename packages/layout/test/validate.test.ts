import { createCore, type CastInput } from "@lc/engine";
import { afterEach, describe, expect, test, vi } from "vitest";
import { prototypeKeysCast } from "../../engine/test/fixtures/prototype-keys.js";
import {
  approxMeasure,
  validateLayout,
  type LayoutIssueCode,
  type LayoutReport,
  type Thresholds,
} from "../src/index.js";
import { Runs } from "../src/validate.js";
import { defaultStarCast, ownerCast } from "./helpers/casts.js";

type Editable = Record<string, unknown> & { moves?: (readonly number[])[] };
const person = (cast: CastInput, id: string) =>
  cast.people.find((p) => p.id === id) as unknown as Editable;
const setOrder = (cast: CastInput, order: readonly string[]) => {
  (cast.ending as unknown as Editable).order = order;
};
const report = (cast: CastInput): LayoutReport => validateLayout(cast, { measure: approxMeasure });
const codes = (r: LayoutReport) => new Set(r.issues.map((i) => i.code));

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

afterEach(() => {
  vi.restoreAllMocks();
});

const owner = report(ownerCast());

describe("mutations of the owner's cast", () => {
  const sorted = (moves: (readonly number[])[]) => moves.slice().sort((a, b) => a[0]! - b[0]!);
  const CASES: [
    name: string,
    expected: [LayoutIssueCode, "error" | "warning"][],
    mutate: (c: CastInput) => void,
  ][] = [
    [
      "M1 dad moves across",
      [["line-crossing", "error"]],
      (c) => {
        const dad = person(c, "dad");
        dad.moves = sorted([...dad.moves!, [8, 300, 1.2]]);
      },
    ],
    [
      "M3 swapped endPos",
      [["drift-crossing", "error"]],
      (c) => {
        const [grandma, dad] = [person(c, "grandma"), person(c, "dad")];
        [grandma.endPos, dad.endPos] = [dad.endPos, grandma.endPos];
      },
    ],
    [
      "M4 a star on the title",
      [
        ["node-out-of-bounds", "error"],
        ["title-overlap", "error"],
      ],
      (c) => {
        person(c, "grandpa").star = [540, 1500];
      },
    ],
    [
      "M5 two nodes together",
      [["node-too-close", "error"]],
      (c) => {
        person(c, "grandma").endPos = [560, 290];
      },
    ],
    [
      "M6 a person missing from order",
      [["order-incomplete", "error"]],
      (c) => {
        setOrder(
          c,
          c.ending.order!.filter((id) => id !== "dad"),
        );
      },
    ],
    [
      "M7 no endPos",
      [["missing-endpos", "error"]],
      (c) => {
        delete person(c, "best").endPos;
      },
    ],
    [
      "M9 a column on the age",
      [
        ["age-covered", "error"],
        ["edge-column", "warning"],
      ],
      (c) => {
        const grandpa = person(c, "grandpa");
        grandpa.x = 70;
        grandpa.moves = [];
      },
    ],
    [
      "M10 a star off screen",
      [
        ["label-clipped", "error"],
        ["node-out-of-bounds", "error"],
      ],
      (c) => {
        person(c, "grandpa").star = [1060, 500];
      },
    ],
    [
      "M11 a tangled order",
      [["constellation-crossing", "error"]],
      (c) => {
        const order = [...c.ending.order!];
        [order[2], order[5]] = [order[5]!, order[2]!];
        setOrder(c, order);
      },
    ],
  ];
  for (const [name, expected, mutate] of CASES) {
    test(name, () => {
      const cast = ownerCast();
      mutate(cast);
      const r = report(cast);
      for (const [code, severity] of expected) {
        expect(codes(owner).has(code), `clean cast has ${code}`).toBe(false);
        expect(
          r.issues.some((i) => i.code === code && i.severity === severity),
          code,
        ).toBe(true);
      }
    });
  }

  test("M2 sister moves onto mom's column", () => {
    const cast = ownerCast();
    const core = createCore(cast);
    const momX = Math.round(core.xAt(core.byId["mom"]!, 10));
    person(cast, "sister").moves = [[10, momX, 1.0]];
    const found = codes(report(cast));
    expect(codes(owner).has("line-crossing")).toBe(false);
    expect(codes(owner).has("lines-too-close")).toBe(false);
    expect(found.has("lines-too-close") || found.has("line-crossing")).toBe(true);
  });

  test("M8 default-star: a star label on Grandpa's adds a label-overlap", () => {
    const clean = report(defaultStarCast());
    const cast = defaultStarCast();
    person(cast, "grandma").star = [600, 262];
    const count = (r: LayoutReport) => r.issues.filter((i) => i.code === "label-overlap").length;
    expect(count(report(cast))).toBeGreaterThan(count(clean));
  });
});

test("order-incomplete: a crosser, a leaver and an unclosed path", () => {
  const with_ = (order: readonly string[]) => {
    const cast = ownerCast();
    setOrder(cast, order);
    return report(cast).issues.filter((i) => i.code === "order-incomplete");
  };
  const good = ownerCast().ending.order!;
  expect(with_(good)).toEqual([]);
  expect(with_([...good.slice(0, -1), "child1", "me"])[0]!.people).toEqual(["child1"]);
  expect(with_([...good.slice(0, -1), "firstlove", "me"])[0]!.people).toEqual(["firstlove"]);
  expect(with_(good.slice(0, -1))[0]!.people).toEqual(["me"]);
  expect(with_([...good.slice(0, -1), "dad", "me"])[0]!.people).toEqual(["dad"]);
});

test("label-overlap: an error from 1 s, a warning from 0.2 s, nothing shorter", () => {
  const cast = defaultStarCast();
  person(cast, "grandma").star = [600, 262];
  const overlaps = (thresholds: Partial<Thresholds>) =>
    validateLayout(cast, { measure: approxMeasure, thresholds })
      .issues.filter((i) => i.code === "label-overlap")
      .map((i) => i.severity);
  expect(overlaps({})).toContain("error");
  const warned = overlaps({ labelOverlapSeconds: 1e6 });
  expect(warned.length).toBeGreaterThan(0);
  expect(warned.every((s) => s === "warning")).toBe(true);
  expect(overlaps({ labelOverlapSeconds: 1e6, labelOverlapWarnSeconds: 1e6 })).toEqual([]);
});

test("the hand layout's baseline: 0 errors; warnings by code", () => {
  const counts = new Map<string, number>();
  for (const i of owner.issues)
    counts.set(`${i.severity} ${i.code}`, (counts.get(`${i.severity} ${i.code}`) ?? 0) + 1);
  expect(Object.fromEntries(counts)).toEqual({
    "warning crossing-in-transit": 6,
    "warning label-overlap": 7,
  });
});

test("approxMeasure uses the median width for characters outside the table", () => {
  expect(approxMeasure("漢")).toBeGreaterThan(0);
  expect(approxMeasure("Mom")).toBeGreaterThan(approxMeasure("M"));
});

test("approxMeasure applies pair kerning", () => {
  expect(approxMeasure("To")).toBeLessThan(approxMeasure("T") + approxMeasure("o"));
});

test("owner hand layout, approxMeasure: 0 errors", () => {
  expect(owner.errors).toBe(0);
});

test("thresholds are honoured", () => {
  const cast = ownerCast();
  const r = validateLayout(cast, { measure: approxMeasure, thresholds: { nodeGapPx: 300 } });
  expect(r.issues.some((i) => i.code === "node-too-close")).toBe(true);
});

test("the stats add up", () => {
  const { stats } = owner;
  expect(stats.samples).toBeGreaterThan(1300);
  expect(stats.moves).toBe(38);
  expect(stats.moveDistancePx).toBe(1770);
  expect(stats.transitCrossings).toBe(
    owner.issues.filter((i) => i.code === "crossing-in-transit").length,
  );
  expect(stats.minLineGapPx).toBeGreaterThan(60);
  expect(stats.minNodeGapPx).toBeGreaterThan(70);
});

test("issues are sorted and name people in cast order", () => {
  const key = (i: LayoutReport["issues"][number]) => i.tFrom ?? i.ageFrom ?? Infinity;
  const keys = owner.issues.map(key);
  expect(keys).toEqual(keys.slice().sort((a, b) => a - b));
  const ids = ownerCast().people.map((p) => p.id);
  for (const issue of owner.issues) {
    const at = issue.people.map((id) => ids.indexOf(id));
    expect(at).toEqual(at.slice().sort((a, b) => a - b));
  }
});

test("messages use names and a whole age", () => {
  const cast = ownerCast();
  person(cast, "grandpa").star = [1060, 500];
  const clipped = report(cast).issues.find((i) => i.code === "label-clipped")!;
  expect(clipped.message).toMatch(/^Grandpa's name is cut off by the screen edge around age \d+$/);
});

test("merging: consecutive samples become one issue, a gap starts another", () => {
  const runs = new Runs();
  for (let i = 0; i <= 10; i++) runs.atTime("label-overlap", [0, 1], 10 + i / 10, 3 + i / 100, 0.1);
  expect(runs.finish()).toMatchObject([{ tFrom: 10, tTo: 11, ageFrom: 3, ageTo: 3.1 }]);
  runs.atTime("label-overlap", [0, 1], 11.2, 3.2, 0.1);
  expect(runs.finish()).toHaveLength(2);
  const ages = new Runs();
  for (const a of [1, 1.02, 1.04, 2]) ages.atAge("line-crossing", [0, 1], a, 0.02);
  expect(ages.finish()).toMatchObject([
    { ageFrom: 1, ageTo: 1.04 },
    { ageFrom: 2, ageTo: 2 },
  ]);
});

test("determinism: deep-frozen input, two runs deep-equal, no clocks or randomness", () => {
  const cast = deepFreeze(ownerCast());
  const spies = [vi.spyOn(Date, "now"), vi.spyOn(Math, "random"), vi.spyOn(performance, "now")];
  const a = report(cast);
  const b = report(cast);
  expect(spies.map((s) => s.mock.calls.length)).toEqual([0, 0, 0]);
  expect(a).toStrictEqual(b);
  expect(cast).toStrictEqual(ownerCast());
});

test("prototype-key people validate with finite stats", () => {
  const { stats } = report(prototypeKeysCast);
  for (const v of Object.values(stats)) expect(Number.isFinite(v)).toBe(true);
});

test("an invalid cast throws the engine's CastError", () => {
  const cast = ownerCast();
  delete person(cast, "dad").x;
  expect(() => report(cast)).toThrow("Invalid cast");
});

test("Node with approxMeasure: < 4 s", () => {
  const t0 = performance.now();
  report(ownerCast());
  const ms = performance.now() - t0;
  console.log(`validateLayout (Node, approxMeasure): ${ms.toFixed(0)} ms`);
  expect(ms).toBeLessThan(4000);
});
