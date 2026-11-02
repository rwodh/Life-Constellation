import { describe, expect, test } from "vitest";
import {
  CastError,
  createCore,
  validateCast,
  type CastInput,
  type CastIssueCode,
} from "../src/index.js";
import { minimal } from "./fixtures/minimal.js";
import { referenceCasts } from "./helpers/casts.js";

type Draft = {
  [k: string]: unknown;
  people: Record<string, unknown>[];
  ending: Record<string, unknown>;
};
const mutate = (fn: (c: Draft) => void): CastInput => {
  const c = structuredClone(minimal) as unknown as Draft;
  fn(c);
  return c as unknown as CastInput;
};
const errors = (c: CastInput) => validateCast(c).filter((i) => i.severity === "error");

describe("validateCast", () => {
  test("the reference casts and the minimal fixture have no errors", () => {
    for (const { name, cast } of referenceCasts()) {
      const issues = validateCast(cast);
      console.log(`[validate] ${name}: ${issues.length} issue(s)`, issues);
      expect(issues.filter((i) => i.severity === "error")).toEqual([]);
    }
    expect(validateCast(minimal)).toEqual([]);
  });

  const errorCases: [CastIssueCode, string, (c: Draft) => void][] = [
    ["duplicate-id", "people[5].id", (c) => void (c.people[5]!.id = "elder")],
    ["me-count", "people", (c) => void (c.people[1]!.me = true)],
    ["presence", "people[4]", (c) => void (c.people[4]!.family = true)],
    ["missing-field", "people[3].x", (c) => void delete c.people[3]!.x],
    ["missing-field", "ending.title", (c) => void delete c.ending.title],
    ["unknown-ref", "people[3].enter", (c) => void (c.people[3]!.enter = "nobody")],
    ["unknown-ref", "ending.order[1]", (c) => void ((c.ending.order as string[])[1] = "nobody")],
    ["self-ref", "people[3].enter", (c) => void (c.people[3]!.enter = "friend")],
    ["bad-color", "people[0].color", (c) => void (c.people[0]!.color = "#FFF")],
    ["bad-number", "people[1].x", (c) => void (c.people[1]!.x = Number.NaN)],
    ["bad-number", "clockSeconds", (c) => void (c.clockSeconds = Number.POSITIVE_INFINITY)],
    ["bad-range", "people[5].cross", (c) => void (c.people[5]!.cross = [5, 4])],
    ["bad-range", "endAge", (c) => void (c.endAge = -1)],
    ["bad-range", "people[0].bend", (c) => void (c.people[0]!.bend = 2)],
    [
      "exit-conflict",
      "people[4]",
      (c) => void Object.assign(c.people[4]!, { dies: 10, star: [1, 1] }),
    ],
  ];
  test.each(errorCases)("%s at %s", (code, path, fn) => {
    const found = errors(mutate(fn));
    expect(found.map((i) => i.code)).toEqual([code]);
    expect(found[0]!.path).toBe(path);
  });

  const warningCases: [CastIssueCode, string, (c: Draft) => void][] = [
    ["unused-field", "people[3].climb", (c) => void (c.people[3]!.climb = true)],
    [
      "unsorted-moves",
      "people[2].moves[1]",
      (c) =>
        void (c.people[2]!.moves = [
          [10, 600],
          [5, 500],
        ]),
    ],
    ["unsorted-moves", "people[2].moves[0]", (c) => void (c.people[2]!.moves = [[10, 600, 0]])],
  ];
  test.each(warningCases)("warning %s at %s", (code, path, fn) => {
    const issues = validateCast(mutate(fn));
    expect(issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(issues.map((i) => [i.code, i.path])).toEqual([[code, path]]);
  });

  test("star-mode warnings: endPos unused, me's dies overridden", () => {
    const issues = validateCast(
      mutate((c) => {
        c.ending.mode = "star";
        c.people[2]!.dies = 15;
      }),
    );
    expect(issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(issues.map((i) => i.path).sort()).toEqual(
      ["people[1].endPos", "people[2].dies", "people[3].endPos"].sort(),
    );
  });

  test("createCore throws CastError carrying the issues", () => {
    const bad = mutate((c) => void (c.people[0]!.color = "red"));
    expect(() => createCore(bad)).toThrow(CastError);
    try {
      createCore(bad);
    } catch (e) {
      expect((e as CastError).issues.map((i) => i.code)).toContain("bad-color");
    }
  });
});
