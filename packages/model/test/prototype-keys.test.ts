/* ADR-0009 rule 3: user-chosen ids such as "constructor" or "__proto__" are ordinary keys. */
import { expect, test } from "vitest";
import {
  compileTimeline,
  constellationNodeIds,
  parseStory,
  validateStory,
  type Story,
} from "../src/index.js";
import { SYNTHETIC_OPTIONS } from "./fixtures/synthetic-family.js";

/** Every id, for people and relationships alike, is a prototype-sensitive key. */
const story = (): Story => ({
  schemaVersion: 1,
  ownerId: "valueOf",
  people: [
    { id: "valueOf", name: "Me", born: { year: 1990, month: 3 } },
    { id: "constructor", name: "Parent" },
    { id: "toString", name: "Friend" },
    { id: "__proto__", name: "Neighbour" },
    { id: "hasOwnProperty", name: "Child", born: { year: 2015 } },
  ],
  relationships: [
    { id: "constructor", a: "constructor", b: "valueOf", kind: "parent" },
    {
      id: "toString",
      a: "valueOf",
      b: "toString",
      kind: "friend",
      since: { year: 2000 },
      until: { year: 2005 },
    },
    { id: "__proto__", a: "valueOf", b: "__proto__", kind: "friend", since: { year: 2010 } },
    { id: "hasOwnProperty", a: "valueOf", b: "hasOwnProperty", kind: "parent" },
    { id: "valueOf", a: "constructor", b: "hasOwnProperty", kind: "grandparent" },
  ],
  endMode: "today",
  durationS: 60,
  palette: "test",
  title: "Life is a journey",
  lines: [],
  constellation: {
    hints: [
      { personId: "__proto__", show: "cross" },
      { personId: "hasOwnProperty", enterFrom: "constructor" },
    ],
  },
});

test("validation and compile treat prototype keys as ordinary ids", () => {
  expect(validateStory(story())).toEqual([]);
  const { timeline, issues } = compileTimeline(story(), SYNTHETIC_OPTIONS);
  expect(issues).toEqual([]);
  expect(timeline!.people.map((p) => [p.id, p.role, p.presence.kind, p.exit.kind])).toEqual([
    ["valueOf", "self", "join", "stays"],
    ["constructor", "parent", "family", "stays"],
    ["toString", "friend", "join", "leaves"],
    ["__proto__", "friend", "cross", "stays"],
    ["hasOwnProperty", "child", "join", "stays"],
  ]);
  expect(timeline!.people[0]!.presence).toEqual({ kind: "join", at: 0, from: "constructor" });
  expect(timeline!.people[4]!.presence).toMatchObject({ from: "constructor" });
  expect(timeline!.people[4]!.parents).toEqual(["valueOf"]);
  expect(constellationNodeIds(timeline!)).toEqual(["valueOf", "constructor", "hasOwnProperty"]);
});

test("duplicate prototype-key ids are still caught", () => {
  const s = story();
  s.people.push({ id: "__proto__", name: "Again" });
  s.relationships.push({
    id: "constructor",
    a: "toString",
    b: "constructor",
    kind: "friend",
  });
  expect(validateStory(s).map((i) => [i.code, i.path])).toEqual([
    ["duplicate-id", "people[5].id"],
    ["duplicate-id", "relationships[5].id"],
  ]);
});

test('parseStory drops a "__proto__" field and keeps the prototype intact', () => {
  const json = JSON.stringify(story()).replace('"ownerId"', '"__proto__":{"polluted":1},"ownerId"');
  const { story: parsed, issues } = parseStory(JSON.parse(json));
  expect(issues.map((i) => [i.code, i.path])).toEqual([["unknown-field", "__proto__"]]);
  expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  expect(parsed).toStrictEqual(story());
  expect(({} as Record<string, unknown>).polluted).toBeUndefined();
});
