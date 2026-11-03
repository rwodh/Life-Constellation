import { describe, expect, test } from "vitest";
import { parseStory, type StoryIssue } from "../src/index.js";
import { syntheticFamily } from "./fixtures/synthetic-family.js";

type Obj = Record<string, unknown>;
type Json = Obj & {
  people: Obj[];
  relationships: Obj[];
  constellation: Obj & { hints: Obj[] };
};
/** The synthetic story as untyped JSON data, the way IndexedDB or a file hands it over. */
const rawStory = (): Json => JSON.parse(JSON.stringify(syntheticFamily())) as Json;
const pick = (issues: readonly StoryIssue[], code: string) =>
  issues.filter((i) => i.code === code).map((i) => i.path);

test("a JSON round trip of the synthetic story parses to a deep-equal story", () => {
  const { story, issues } = parseStory(rawStory());
  expect(issues).toEqual([]);
  expect(story).toStrictEqual(syntheticFamily());
});

describe("wrong types are bad-structure errors at their path", () => {
  const CASES: [path: string, mutate: (s: Json) => void][] = [
    ["ownerId", (s) => (s.ownerId = 5)],
    ["people", (s) => (s.people = {} as never)],
    ["people[2]", (s) => (s.people[2] = "Grandma" as never)],
    ["people[0].name", (s) => (s.people[0]!.name = 1)],
    ["people[0].born", (s) => (s.people[0]!.born = 1990)],
    ["people[0].born.month", (s) => (s.people[0]!.born = { year: 1990, month: "3" })],
    ["relationships[3].kind", (s) => (s.relationships[3]!.kind = "cousin")],
    ["relationships[6].since.year", (s) => (s.relationships[6]!.since = { year: null })],
    ["relationships[7].untilKind", (s) => (s.relationships[7]!.untilKind = "ghosted")],
    ["relationships[0].a", (s) => (s.relationships[0]!.a = ["grandpa"])],
    ["durationS", (s) => (s.durationS = "130")],
    ["endMode", (s) => (s.endMode = "forever")],
    ["title", (s) => delete s.title],
    ["lines[1]", (s) => ((s.lines as unknown[])[1] = 3)],
    ["constellation", (s) => (s.constellation = null as never)],
    ["constellation.hints[0].show", (s) => (s.constellation.hints[0]!.show = true)],
    ["constellation.hints[4].personId", (s) => delete s.constellation.hints[4]!.personId],
  ];
  for (const [path, mutate] of CASES) {
    test(path, () => {
      const raw = rawStory();
      mutate(raw);
      const { story, issues } = parseStory(raw);
      expect(story).toBeNull();
      expect(issues.filter((i) => i.severity === "error").map((i) => [i.code, i.path])).toEqual([
        ["bad-structure", path],
      ]);
    });
  }
});

test("schemaVersion 2, missing or not a number → unsupported-version", () => {
  for (const v of [2, undefined, "1", 0]) {
    const raw = rawStory();
    if (v === undefined) delete raw.schemaVersion;
    else raw.schemaVersion = v;
    const { story, issues } = parseStory(raw);
    expect(story).toBeNull();
    expect(issues.map((i) => [i.severity, i.code, i.path])).toEqual([
      ["error", "unsupported-version", "schemaVersion"],
    ]);
  }
  expect(parseStory({ ...rawStory(), schemaVersion: 2 }).issues[0]!.message).toContain("newer");
});

test("unknown fields are dropped with warnings", () => {
  const raw = rawStory();
  raw.music = "track-1";
  raw.people[0]!.nickname = "Me!";
  (raw.people[0]!.born as Obj).day = 14;
  raw.relationships[0]!.note = "x";
  raw.constellation.hints[0]!.x = 300;
  raw.constellation.zoom = 2;
  const { story, issues } = parseStory(raw);
  expect(story).toStrictEqual(syntheticFamily());
  expect(issues.map((i) => [i.severity, i.code, i.path])).toEqual([
    ["warning", "unknown-field", "music"],
    ["warning", "unknown-field", "people[0].nickname"],
    ["warning", "unknown-field", "people[0].born.day"],
    ["warning", "unknown-field", "relationships[0].note"],
    ["warning", "unknown-field", "constellation.zoom"],
    ["warning", "unknown-field", "constellation.hints[0].x"],
  ]);
});

test("null, arrays, strings and numbers are rejected", () => {
  for (const raw of [null, undefined, [], [rawStory()], "story", 42, true]) {
    const { story, issues } = parseStory(raw);
    expect(story).toBeNull();
    expect(pick(issues, "bad-structure")).toEqual([""]);
  }
});

test("only own properties count: inherited fields are missing", () => {
  const raw = rawStory();
  const title = raw.title;
  delete raw.title;
  const withProto = Object.assign(Object.create({ title }) as object, raw);
  expect(pick(parseStory(withProto).issues, "bad-structure")).toEqual(["title"]);
});

test("semantic issues come from validateStory, and the story is still returned", () => {
  const raw = rawStory();
  raw.people.push({ id: "mom", name: "Another mom" });
  const { story, issues } = parseStory(raw);
  expect(story).not.toBeNull();
  expect(pick(issues, "duplicate-id")).toEqual(["people[18].id"]);
});

test("the result shares no objects with the input", () => {
  const raw = rawStory();
  const { story } = parseStory(raw);
  const objects = (root: unknown) => {
    const seen = new Set<object>();
    const walk = (v: unknown) => {
      if (v === null || typeof v !== "object" || seen.has(v)) return;
      seen.add(v);
      for (const c of Object.values(v)) walk(c);
    };
    walk(root);
    return seen;
  };
  const input = objects(raw);
  const output = [...objects(story)];
  expect(output.length).toBeGreaterThan(50);
  expect(output.filter((o) => input.has(o))).toEqual([]);
});
