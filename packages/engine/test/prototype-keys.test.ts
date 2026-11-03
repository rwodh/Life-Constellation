/* Q7 / ADR-0009 rule 3: user-typed names and ids such as "constructor" or "__proto__" are ordinary keys. */
import { expect, test } from "vitest";
import {
  createCore,
  labelsAt,
  smoothLabelOffsets,
  validateCast,
  type CastInput,
  type TextMeasure,
} from "../src/index.js";
import { PROTOTYPE_KEYS, prototypeKeysCast } from "./fixtures/prototype-keys.js";

const measure: TextMeasure = (s) => s.length * 13;

test("validateCast and createCore accept prototype-sensitive ids", () => {
  expect(validateCast(prototypeKeysCast)).toEqual([]);
  const core = createCore(prototypeKeysCast);
  for (const key of PROTOTYPE_KEYS) {
    expect(Object.hasOwn(core.byId, key)).toBe(true);
    expect(core.byId[key]!.name).toBe(key);
  }
});

test("every prototype-key label gets a finite, own offset", () => {
  const core = createCore(prototypeKeysCast);
  const t = core.tEnd - 5;
  const keys = labelsAt(core, t).map((l) => l.key);
  for (const key of PROTOTYPE_KEYS) expect(keys).toContain(key);
  const { offsets } = smoothLabelOffsets(core, t, measure);
  for (const key of PROTOTYPE_KEYS) {
    expect(Object.hasOwn(offsets, key)).toBe(true);
    expect(Number.isFinite(offsets[key]![0])).toBe(true);
    expect(Number.isFinite(offsets[key]![1])).toBe(true);
  }
});

test('enter: "constructor" with no such person is unknown-ref', () => {
  const draft = structuredClone(prototypeKeysCast) as unknown as {
    people: Record<string, unknown>[];
  };
  draft.people = draft.people.filter((p) => p.id !== "constructor");
  draft.people[0]!.enter = "constructor";
  const issues = validateCast(draft as unknown as CastInput);
  expect(issues.map((i) => [i.code, i.path])).toEqual([["unknown-ref", "people[0].enter"]]);
});
