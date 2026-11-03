import { afterEach, expect, test, vi } from "vitest";
import { compileTimeline, parseStory, validateStory } from "../src/index.js";
import { SYNTHETIC_OPTIONS, syntheticFamily } from "./fixtures/synthetic-family.js";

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

afterEach(() => {
  vi.restoreAllMocks();
});

test("a deep-frozen story compiles and is left unchanged", () => {
  const frozen = deepFreeze(syntheticFamily());
  const options = deepFreeze({ ...SYNTHETIC_OPTIONS, palette: [...SYNTHETIC_OPTIONS.palette] });
  const { timeline, issues } = compileTimeline(frozen, options);
  expect(issues).toEqual([]);
  expect(timeline).not.toBeNull();
  expect(frozen).toStrictEqual(syntheticFamily());
});

test("two runs give deep-equal timelines that share no objects", () => {
  const a = compileTimeline(syntheticFamily(), SYNTHETIC_OPTIONS);
  const b = compileTimeline(syntheticFamily(), SYNTHETIC_OPTIONS);
  expect(a).toStrictEqual(b);
  expect(a.timeline!.people[0]).not.toBe(b.timeline!.people[0]);
});

test("the timeline is deep-frozen plain data that survives a JSON round trip", () => {
  const { timeline } = compileTimeline(syntheticFamily(), SYNTHETIC_OPTIONS);
  expect(isDeepFrozen(timeline)).toBe(true);
  expect(JSON.parse(JSON.stringify(timeline))).toStrictEqual(timeline);
});

test("no clocks and no randomness", () => {
  const spies = [vi.spyOn(Date, "now"), vi.spyOn(Math, "random"), vi.spyOn(performance, "now")];
  const raw: unknown = JSON.parse(JSON.stringify(syntheticFamily()));
  parseStory(raw);
  validateStory(syntheticFamily());
  compileTimeline(syntheticFamily(), SYNTHETIC_OPTIONS);
  expect(spies.map((s) => s.mock.calls.length)).toEqual([0, 0, 0]);
});
