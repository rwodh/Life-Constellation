import { describe, expect, test } from "vitest";
import { validateStory, type Story, type StoryIssueCode } from "../src/index.js";
import { syntheticFamily } from "./fixtures/synthetic-family.js";

const errorsOf = (story: Story) =>
  validateStory(story)
    .filter((i) => i.severity === "error")
    .map((i) => [i.code, i.path]);

test("the synthetic family story has no issues", () => {
  expect(validateStory(syntheticFamily())).toEqual([]);
});

// One minimal mutation per error: exactly that code at that path, and nothing else.
// People: 0 me, 1 grandpa, 2 grandma, 3 mom, 4 dad, 5 brother, 6 sister, 7 kg, 9 school1,
// 12 college, 13 best, 15 partner, 17 child. Relationships: 1 r-grandma, 6 r-kg, 9 r-school2,
// 12 r-best, 17 r-mom-brother, 21 r-partner-child. Hints: 0 kg, 4 child.
const MUTATIONS: [label: string, code: StoryIssueCode, path: string, mutate: (s: Story) => void][] =
  [
    [
      "two people share an id",
      "duplicate-id",
      "people[18].id",
      (s) => {
        s.people.push({ id: "mom", name: "Another mom" });
      },
    ],
    [
      "a person without an id",
      "duplicate-id",
      "people[18].id",
      (s) => {
        s.people.push({ id: "", name: "Nobody" });
      },
    ],
    [
      "two relationships share an id",
      "duplicate-id",
      "relationships[1].id",
      (s) => {
        s.relationships[1]!.id = "r-grandpa";
      },
    ],
    [
      "a relationship without an id",
      "duplicate-id",
      "relationships[1].id",
      (s) => {
        s.relationships[1]!.id = "";
      },
    ],
    [
      "two hints for one person",
      "duplicate-id",
      "constellation.hints[5].personId",
      (s) => {
        s.constellation.hints.push({ personId: "kg" });
      },
    ],
    [
      "unknown owner",
      "unknown-ref",
      "ownerId",
      (s) => {
        s.ownerId = "nobody";
      },
    ],
    [
      "unknown relationship end",
      "unknown-ref",
      "relationships[21].a",
      (s) => {
        s.relationships[21]!.a = "ghost";
      },
    ],
    [
      "unknown hint person",
      "unknown-ref",
      "constellation.hints[0].personId",
      (s) => {
        s.constellation.hints[0]!.personId = "ghost";
      },
    ],
    [
      "unknown enterFrom",
      "unknown-ref",
      "constellation.hints[4].enterFrom",
      (s) => {
        s.constellation.hints[4]!.enterFrom = "ghost";
      },
    ],
    [
      "a relationship with oneself",
      "self-relationship",
      "relationships[21].b",
      (s) => {
        s.relationships[21]!.b = "partner";
      },
    ],
    [
      "two relationships for one pair",
      "duplicate-relationship",
      "relationships[22]",
      (s) => {
        s.relationships.push({ id: "r-dup", a: "brother", b: "me", kind: "sibling" });
      },
    ],
    [
      "a parent loop",
      "parent-cycle",
      "relationships[17]",
      (s) => {
        s.relationships.push({ id: "r-c1", a: "brother", b: "grandma", kind: "parent" });
        s.relationships.push({ id: "r-c2", a: "grandma", b: "mom", kind: "parent" });
      },
    ],
    [
      "a year out of range",
      "bad-date",
      "people[0].born.year",
      (s) => {
        s.people[0]!.born = { year: 1700 };
      },
    ],
    [
      "a fractional year",
      "bad-date",
      "people[5].born.year",
      (s) => {
        s.people[5]!.born = { year: 1987.5 };
      },
    ],
    [
      "month 13",
      "bad-date",
      "relationships[6].since.month",
      (s) => {
        s.relationships[6]!.since = { year: 1995, month: 13 };
      },
    ],
    [
      "death before birth",
      "date-order",
      "people[1].died",
      (s) => {
        s.people[1]!.born = { year: 2001 };
      },
    ],
    [
      "an end before the start",
      "date-order",
      "relationships[6].until",
      (s) => {
        s.relationships[6]!.until = { year: 1994 };
      },
    ],
    [
      "untilKind without until",
      "date-order",
      "relationships[9].untilKind",
      (s) => {
        s.relationships[9]!.untilKind = "left";
      },
    ],
    [
      "a blank name",
      "bad-name",
      "people[2].name",
      (s) => {
        s.people[2]!.name = "   ";
      },
    ],
    [
      "a 41-character name",
      "bad-name",
      "people[2].name",
      (s) => {
        s.people[2]!.name = "G".repeat(41);
      },
    ],
    [
      "a control character in a name",
      "bad-name",
      "people[3].name",
      (s) => {
        s.people[3]!.name = "Mom\u0007";
      },
    ],
    [
      "a 61-character title",
      "bad-text",
      "title",
      (s) => {
        s.title = "T".repeat(61);
      },
    ],
    [
      "three lines",
      "bad-text",
      "lines",
      (s) => {
        s.lines = ["One.", "Two.", "Three."];
      },
    ],
    [
      "an 81-character line",
      "bad-text",
      "lines[1]",
      (s) => {
        s.lines[1] = "L".repeat(81);
      },
    ],
    [
      "a control character in a line",
      "bad-text",
      "lines[0]",
      (s) => {
        s.lines[0] = "One\u0085";
      },
    ],
    [
      "a bad hint colour",
      "bad-color",
      "constellation.hints[4].color",
      (s) => {
        s.constellation.hints[4]!.color = "red";
      },
    ],
    [
      "19 seconds",
      "bad-duration",
      "durationS",
      (s) => {
        s.durationS = 19;
      },
    ],
    [
      "181 seconds",
      "bad-duration",
      "durationS",
      (s) => {
        s.durationS = 181;
      },
    ],
    [
      "NaN seconds",
      "bad-duration",
      "durationS",
      (s) => {
        s.durationS = Number.NaN;
      },
    ],
    [
      "an unknown show",
      "bad-hint",
      "constellation.hints[0].show",
      (s) => {
        s.constellation.hints[0]!.show = "sometimes" as "auto";
      },
    ],
    [
      "an unknown side",
      "bad-hint",
      "constellation.hints[0].side",
      (s) => {
        s.constellation.hints[0]!.side = "up" as "left";
      },
    ],
    [
      "entering from oneself",
      "bad-hint",
      "constellation.hints[4].enterFrom",
      (s) => {
        s.constellation.hints[4]!.enterFrom = "child";
      },
    ],
    [
      "the owner hidden",
      "bad-hint",
      "constellation.hints[5].show",
      (s) => {
        s.constellation.hints.push({ personId: "me", show: "hidden" });
      },
    ],
    [
      "the owner crossing",
      "bad-hint",
      "constellation.hints[5].show",
      (s) => {
        s.constellation.hints.push({ personId: "me", show: "cross" });
      },
    ],
    [
      "the owner without a birth date",
      "owner-invalid",
      "people[0].born",
      (s) => {
        delete s.people[0]!.born;
      },
    ],
    [
      "the owner has died",
      "owner-invalid",
      "people[0].died",
      (s) => {
        s.people[0]!.died = { year: 2020 };
      },
    ],
    [
      "a grandchild",
      "unsupported-relationship",
      "relationships[1]",
      (s) => {
        s.relationships[1] = { id: "r-grandma", a: "me", b: "grandma", kind: "grandparent" };
      },
    ],
    [
      "a child without a birth date",
      "missing-born",
      "people[17].born",
      (s) => {
        delete s.people[17]!.born;
      },
    ],
    [
      "a friend without since",
      "missing-since",
      "relationships[12].since",
      (s) => {
        delete s.relationships[12]!.since;
      },
    ],
    [
      "a parent crossing",
      "cross-not-allowed",
      "constellation.hints[5].show",
      (s) => {
        s.constellation.hints.push({ personId: "mom", show: "cross" });
      },
    ],
    [
      "61 people",
      "too-many-people",
      "people",
      (s) => {
        for (let i = 0; i < 43; i++) s.people.push({ id: `extra${i}`, name: `Friend ${i}` });
      },
    ],
  ];

describe("validateStory: one mutation per error code", () => {
  for (const [label, code, path, mutate] of MUTATIONS) {
    test(`${label} → ${code} at ${path}`, () => {
      const story = syntheticFamily();
      mutate(story);
      expect(errorsOf(story)).toEqual([[code, path]]);
    });
  }

  test("every validateStory error code is covered", () => {
    const covered = new Set(MUTATIONS.map(([, code]) => code));
    expect([...covered].sort()).toEqual(
      [
        "bad-color",
        "bad-date",
        "bad-duration",
        "bad-hint",
        "bad-name",
        "bad-text",
        "cross-not-allowed",
        "date-order",
        "duplicate-id",
        "duplicate-relationship",
        "missing-born",
        "missing-since",
        "owner-invalid",
        "parent-cycle",
        "self-relationship",
        "too-many-people",
        "unknown-ref",
        "unsupported-relationship",
      ].sort(),
    );
  });
});

test("messages name people by name", () => {
  const story = syntheticFamily();
  story.relationships.push({ id: "r-dup", a: "brother", b: "me", kind: "sibling" });
  const [issue] = validateStory(story);
  expect(issue!.message).toContain("Big brother");
  expect(issue!.personIds).toEqual(["brother", "me"]);
});

test("a parent loop names only the people in the loop", () => {
  const story = syntheticFamily();
  story.relationships.push({ id: "r-c1", a: "brother", b: "grandma", kind: "parent" });
  story.relationships.push({ id: "r-c2", a: "grandma", b: "mom", kind: "parent" });
  const [issue] = validateStory(story);
  expect(issue!.personIds).toEqual(["grandma", "mom", "brother"]);
});

test("a person with no relationship to the owner is not-shown (info)", () => {
  const story = syntheticFamily();
  story.people.push({ id: "stranger", name: "Stranger" });
  expect(validateStory(story)).toEqual([
    {
      severity: "info",
      code: "not-shown",
      path: "people[18]",
      message: "Stranger has no relationship with Me, so isn't in the constellation.",
      personIds: ["stranger"],
    },
  ]);
});
