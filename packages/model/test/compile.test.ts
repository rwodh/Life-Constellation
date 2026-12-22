import { Buffer } from "node:buffer";
import { endingSeconds } from "@lc/engine";
import { describe, expect, test } from "vitest";
import { fnv1a } from "../src/compile.js";
import {
  compileTimeline,
  constellationNodeIds,
  type CompileOptions,
  type Story,
  type Timeline,
  type TimelinePerson,
} from "../src/index.js";
import { SYNTHETIC_OPTIONS, TEST_PALETTE, syntheticFamily } from "./fixtures/synthetic-family.js";

const compile = (story: Story = syntheticFamily(), options: CompileOptions = SYNTHETIC_OPTIONS) =>
  compileTimeline(story, options);
function timelineOf(story: Story = syntheticFamily(), options?: CompileOptions): Timeline {
  const { timeline, issues } = compile(story, options);
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return timeline!;
}
const person = (t: Timeline, id: string): TimelinePerson => t.people.find((p) => p.id === id)!;
const near = (actual: number, expected: number) =>
  expect(Math.abs(actual - expected)).toBeLessThan(1e-9);
const codes = (story: Story, options?: CompileOptions) =>
  compile(story, options).issues.map((i) => [i.severity, i.code, i.path]);

describe("the synthetic family", () => {
  test("compiles with no issues", () => {
    expect(compile().issues).toEqual([]);
  });

  test("expected ages", () => {
    const t = timelineOf();
    near(t.endAge, 36 + 2 / 3);
    const at = (id: string) => person(t, id);
    expect(at("grandpa").presence).toEqual({ kind: "family" });
    expect(at("grandpa").exit.kind).toBe("star");
    near((at("grandpa").exit as { at: number }).at, 10.25);
    const sister = at("sister").presence as { kind: "join"; at: number; from: string };
    expect([sister.kind, sister.from]).toEqual(["join", "mom"]);
    near(sister.at, 3 + 5 / 12);
    expect(at("brother").presence).toEqual({ kind: "family" });

    const cross = (id: string, from: number, to: number) => {
      const p = at(id).presence as { kind: "cross"; from: number; to: number };
      expect(p.kind).toBe("cross");
      near(p.from, from);
      near(p.to, to);
      expect(at(id).exit).toEqual({ kind: "stays" });
    };
    cross("kg", 5.5, 6.3);
    cross("school1", 13 + 11 / 12, 14 + 8.6 / 12);
    cross("school2", 14 + 1 / 12, 15 + 1 / 12);
    cross("coworker", 25 + 11 / 12, 27);

    const join = (id: string, joins: number, leaves?: number, from?: string) => {
      const p = at(id).presence as { kind: "join"; at: number; from?: string };
      expect(p.kind).toBe("join");
      near(p.at, joins);
      expect(p.from).toBe(from);
      if (leaves === undefined) expect(at(id).exit).toEqual({ kind: "stays" });
      else {
        expect(at(id).exit.kind).toBe("leaves");
        near((at(id).exit as { at: number }).at, leaves);
      }
    };
    join("neighbour", 7 + 2 / 12, 13 + 1 / 3);
    join("firstlove", 17 + 1 / 12, 18 + 11 / 12);
    join("college", 18.5, 22.25);
    join("best", 18 + 7 / 12);
    join("mentor", 23 + 10 / 12, 29 + 10 / 12);
    join("partner", 25 + 2 / 12);
    join("child", 29 + 8 / 12, undefined, "partner");
    expect(at("me").presence).toEqual({ kind: "join", at: 0, from: "mom" });
    expect(at("me").role).toBe("self");
  });

  test("constellation nodes and clock", () => {
    const t = timelineOf();
    const nodes = constellationNodeIds(t);
    expect(nodes).toEqual([
      "me",
      "grandpa",
      "grandma",
      "mom",
      "dad",
      "brother",
      "sister",
      "best",
      "partner",
      "child",
    ]);
    near(t.clockSeconds, 130 - endingSeconds(10));
    expect(t.preBirthSeconds).toBe(2);
    expect(t.seed).toBe(fnv1a("me"));
  });

  test("roles, colours, sides and parents", () => {
    const t = timelineOf();
    expect(t.people.map((p) => p.role)).toEqual([
      "self",
      "grandparent",
      "grandparent",
      "parent",
      "parent",
      "sibling",
      "sibling",
      "friend",
      "friend",
      "friend",
      "friend",
      "first-love",
      "friend",
      "friend",
      "other",
      "partner",
      "coworker",
      "child",
    ]);
    expect(t.people.map((p) => p.color)).toEqual(["#FFD36E", ...TEST_PALETTE]);
    expect(person(t, "kg").side).toBe("left");
    expect(person(t, "coworker").side).toBe("right");
    expect(t.people.filter((p) => Object.hasOwn(p, "side")).map((p) => p.id)).toEqual([
      "kg",
      "coworker",
    ]);
    expect(person(t, "me").parents).toEqual(["mom", "dad"]);
    expect(person(t, "sister").parents).toEqual(["mom", "dad"]);
    expect(person(t, "brother").parents).toEqual(["mom", "dad"]);
    expect(person(t, "child").parents).toEqual(["me", "partner"]);
    expect(person(t, "grandpa").parents).toEqual([]);
  });

  test("the whole timeline", () => {
    expect(timelineOf()).toMatchInlineSnapshot(`
      {
        "clockSeconds": 111.6,
        "endAge": 36.66666666666674,
        "lines": [
          "Some walk with you for a while.",
          "Others stay in your sky forever.",
        ],
        "ownerId": "me",
        "people": [
          {
            "color": "#FFD36E",
            "exit": {
              "kind": "stays",
            },
            "id": "me",
            "name": "Me",
            "parents": [
              "mom",
              "dad",
            ],
            "presence": {
              "at": 0,
              "from": "mom",
              "kind": "join",
            },
            "role": "self",
          },
          {
            "color": "#FFA45C",
            "exit": {
              "at": 10.25,
              "kind": "star",
            },
            "id": "grandpa",
            "name": "Grandpa",
            "parents": [],
            "presence": {
              "kind": "family",
            },
            "role": "grandparent",
          },
          {
            "color": "#C9A0FF",
            "exit": {
              "kind": "stays",
            },
            "id": "grandma",
            "name": "Grandma",
            "parents": [],
            "presence": {
              "kind": "family",
            },
            "role": "grandparent",
          },
          {
            "color": "#FF7FA8",
            "exit": {
              "kind": "stays",
            },
            "id": "mom",
            "name": "Mom",
            "parents": [],
            "presence": {
              "kind": "family",
            },
            "role": "parent",
          },
          {
            "color": "#4D9BFF",
            "exit": {
              "kind": "stays",
            },
            "id": "dad",
            "name": "Dad",
            "parents": [],
            "presence": {
              "kind": "family",
            },
            "role": "parent",
          },
          {
            "color": "#6FE3C1",
            "exit": {
              "kind": "stays",
            },
            "id": "brother",
            "name": "Big brother",
            "parents": [
              "mom",
              "dad",
            ],
            "presence": {
              "kind": "family",
            },
            "role": "sibling",
          },
          {
            "color": "#5CE1E6",
            "exit": {
              "kind": "stays",
            },
            "id": "sister",
            "name": "Little sister",
            "parents": [
              "mom",
              "dad",
            ],
            "presence": {
              "at": 3.4166666666667425,
              "from": "mom",
              "kind": "join",
            },
            "role": "sibling",
          },
          {
            "color": "#FFB38A",
            "exit": {
              "kind": "stays",
            },
            "id": "kg",
            "name": "Kindergarten friend",
            "parents": [],
            "presence": {
              "from": 5.5,
              "kind": "cross",
              "to": 6.3,
            },
            "role": "friend",
            "side": "left",
          },
          {
            "color": "#F3A6FF",
            "exit": {
              "at": 13.333333333333485,
              "kind": "leaves",
            },
            "id": "neighbour",
            "name": "Neighbour kid",
            "parents": [],
            "presence": {
              "at": 7.1666666666667425,
              "kind": "join",
            },
            "role": "friend",
          },
          {
            "color": "#9DB4FF",
            "exit": {
              "kind": "stays",
            },
            "id": "school1",
            "name": "School friend",
            "parents": [],
            "presence": {
              "from": 13.916666666666742,
              "kind": "cross",
              "to": 14.716666666666743,
            },
            "role": "friend",
          },
          {
            "color": "#5FD08A",
            "exit": {
              "kind": "stays",
            },
            "id": "school2",
            "name": "School friend",
            "parents": [],
            "presence": {
              "from": 14.083333333333485,
              "kind": "cross",
              "to": 15.083333333333485,
            },
            "role": "friend",
          },
          {
            "color": "#E8CF9A",
            "exit": {
              "at": 18.916666666666742,
              "kind": "leaves",
            },
            "id": "firstlove",
            "name": "First love",
            "parents": [],
            "presence": {
              "at": 17.083333333333485,
              "kind": "join",
            },
            "role": "first-love",
          },
          {
            "color": "#FF9F43",
            "exit": {
              "at": 22.25,
              "kind": "leaves",
            },
            "id": "college",
            "name": "College friend",
            "parents": [],
            "presence": {
              "at": 18.5,
              "kind": "join",
            },
            "role": "friend",
          },
          {
            "color": "#B8F2FF",
            "exit": {
              "kind": "stays",
            },
            "id": "best",
            "name": "Best friend",
            "parents": [],
            "presence": {
              "at": 18.583333333333485,
              "kind": "join",
            },
            "role": "friend",
          },
          {
            "color": "#B6F25A",
            "exit": {
              "at": 29.833333333333485,
              "kind": "leaves",
            },
            "id": "mentor",
            "name": "Mentor",
            "parents": [],
            "presence": {
              "at": 23.833333333333485,
              "kind": "join",
            },
            "role": "other",
          },
          {
            "color": "#FF4F5E",
            "exit": {
              "kind": "stays",
            },
            "id": "partner",
            "name": "Partner",
            "parents": [],
            "presence": {
              "at": 25.166666666666742,
              "kind": "join",
            },
            "role": "partner",
          },
          {
            "color": "#FF8AD8",
            "exit": {
              "kind": "stays",
            },
            "id": "coworker",
            "name": "Coworker",
            "parents": [],
            "presence": {
              "from": 25.916666666666742,
              "kind": "cross",
              "to": 27,
            },
            "role": "coworker",
            "side": "right",
          },
          {
            "color": "#7FE8FF",
            "exit": {
              "kind": "stays",
            },
            "id": "child",
            "name": "Child",
            "parents": [
              "me",
              "partner",
            ],
            "presence": {
              "at": 29.666666666666742,
              "from": "partner",
              "kind": "join",
            },
            "role": "child",
          },
        ],
        "preBirthSeconds": 2,
        "seed": 1747856039,
        "title": "Life is a journey",
      }
    `);
  });
});

test("fnv1a: reference vectors and UTF-8 bytes", () => {
  expect(fnv1a("")).toBe(0x811c9dc5);
  expect(fnv1a("a")).toBe(0xe40c292c);
  expect(fnv1a("foobar")).toBe(0xbf9cf968);
  const reference = (s: string) => {
    let h = 0x811c9dc5;
    for (const b of Buffer.from(s, "utf8")) h = Math.imul(h ^ b, 0x01000193);
    return h >>> 0;
  };
  for (const s of ["é", "€", "😀", "Zoë-€-😀"]) expect(fnv1a(s)).toBe(reference(s));
});

describe("compile rules", () => {
  test("whole-life → unsupported-mode", () => {
    const s = syntheticFamily();
    s.endMode = "whole-life";
    expect(compile(s).timeline).toBeNull();
    expect(codes(s)).toEqual([["error", "unsupported-mode", "endMode"]]);
  });

  test("a validateStory error stops the compile", () => {
    const s = syntheticFamily();
    s.people.push({ id: "mom", name: "Another mom" });
    expect(compile(s).timeline).toBeNull();
    expect(codes(s)).toEqual([["error", "duplicate-id", "people[18].id"]]);
  });

  test("bad options", () => {
    expect(codes(syntheticFamily(), { asOf: { year: 2026, month: 13 }, palette: [] })).toEqual([
      ["error", "bad-date", "asOf.month"],
      ["error", "bad-color", "palette"],
    ]);
    expect(
      codes(syntheticFamily(), {
        asOf: { year: 3000 },
        palette: ["#FFFFFF", "white" as "#"],
        ownerColor: "gold" as "#",
      }),
    ).toEqual([
      ["error", "bad-date", "asOf.year"],
      ["error", "bad-color", "palette[1]"],
      ["error", "bad-color", "ownerColor"],
    ]);
    const { issues } = compile(syntheticFamily(), { ...SYNTHETIC_OPTIONS, asOf: { year: 1.5 } });
    expect(issues[0]!.message).toBe("Today: the year must be 1800–2200.");
  });

  test("the owner must be 1–120 today", () => {
    expect(
      codes(syntheticFamily(), { ...SYNTHETIC_OPTIONS, asOf: { year: 1990, month: 6 } }),
    ).toEqual([["error", "owner-invalid", "people[0].born"]]);
  });

  test("hidden and unrelated people are left out", () => {
    const s = syntheticFamily();
    s.constellation.hints.push({ personId: "grandma", show: "hidden" });
    s.people.push({ id: "stranger", name: "Stranger" });
    const t = timelineOf(s);
    expect(t.people.map((p) => p.id)).not.toContain("grandma");
    expect(t.people.map((p) => p.id)).not.toContain("stranger");
    // Colours count shown people only.
    expect(person(t, "mom").color).toBe(TEST_PALETTE[1]);
  });

  test("died before the owner was born → left out with a warning", () => {
    const s = syntheticFamily();
    s.people[1]!.died = { year: 1985 };
    const { timeline, issues } = compile(s);
    expect(issues.map((i) => [i.severity, i.code, i.path])).toEqual([
      ["warning", "died-before-owner", "people[1].died"],
    ]);
    expect(issues[0]!.message).toBe("Grandpa died before Me was born, so isn't shown yet.");
    expect(timeline!.people.map((p) => p.id)).not.toContain("grandpa");
    expect(constellationNodeIds(timeline!)).toHaveLength(9);
  });

  test("future dates → future-date", () => {
    const s = syntheticFamily();
    s.people[1]!.died = { year: 2027, month: 1 };
    s.relationships[13]!.until = { year: 2027 };
    expect(codes(s)).toEqual([
      ["error", "future-date", "people[1].died"],
      ["error", "future-date", "relationships[13].until"],
    ]);
  });

  test("a join after today → future-date at the date that sets it", () => {
    const s = syntheticFamily();
    s.people[6]!.born = { year: 2026, month: 12 }; // sister
    s.people[17]!.born = { year: 2027 }; // child
    s.relationships[12]!.since = { year: 2026, month: 12 }; // best
    expect(codes(s)).toEqual([
      ["error", "future-date", "people[6].born"],
      ["error", "future-date", "relationships[12].since"],
      ["error", "future-date", "people[17].born"],
    ]);
    expect(compile(s).timeline).toBeNull();
    expect(compile(s).issues[0]!.message).toBe("Little sister arrives after today.");
    expect(compile(s).issues[0]!.personIds).toEqual(["sister"]);
  });

  test("a join in today's month is still a near-today warning", () => {
    const s = syntheticFamily();
    s.relationships[12]!.since = { year: 2026, month: 11 };
    expect(codes(s)).toEqual([["warning", "near-today", "relationships[12].since"]]);
  });

  test("a join and an exit less than a year apart → too-short", () => {
    const s = syntheticFamily();
    s.relationships[7]!.until = { year: 1997, month: 12 };
    expect(codes(s)).toEqual([["error", "too-short", "relationships[7].until"]]);
    expect(compile(s).issues[0]!.message).toContain("crosser");
  });

  test("a friend with the sibling's short dates still gets too-short and crosser advice", () => {
    const s = syntheticFamily();
    s.relationships[7]!.since = { year: 1993, month: 3 };
    delete s.relationships[7]!.until;
    delete s.relationships[7]!.untilKind;
    s.people[8]!.died = { year: 1993, month: 8 };

    expect(codes(s)).toEqual([["error", "too-short", "people[8].died"]]);
    expect(compile(s).issues[0]!.message).toContain("show them as a crosser instead");
  });

  test("a sibling who dies at age 3.4 compiles without issues", () => {
    const s = syntheticFamily();
    s.people[6]!.born = { year: 1993, month: 3 };
    s.people[6]!.died = { year: 1993, month: 8 };

    const result = compile(s);
    expect(result.issues).toEqual([]);
    const sister = person(result.timeline!, "sister");
    expect(sister.presence).toEqual({ kind: "join", at: 3, from: "mom" });
    expect(sister.exit.kind).toBe("star");
    near((sister.exit as { at: number }).at, 3 + 5 / 12);
    expect(Number((sister.exit as { at: number }).at.toFixed(1))).toBe(3.4);
  });

  test("a child who dies at age 3.4 compiles without issues", () => {
    const s = syntheticFamily();
    s.people[17]!.born = { year: 2020, month: 3 };
    s.people[17]!.died = { year: 2020, month: 8 };

    const result = compile(s);
    expect(result.issues).toEqual([]);
    const child = person(result.timeline!, "child");
    expect(child.presence).toEqual({ kind: "join", at: 30, from: "partner" });
    expect(child.exit.kind).toBe("star");
    near((child.exit as { at: number }).at, 30 + 5 / 12);
    expect(Number((child.exit as { at: number }).at.toFixed(1))).toBe(30.4);
  });

  test("a relationship that ended before the owner was born is hidden with a warning", () => {
    const s = syntheticFamily();
    s.relationships[14]!.since = { year: 1987 };
    s.relationships[14]!.until = { year: 1989 };
    // Partner is hidden here, so remove the child's enterFrom reference to it.
    s.constellation.hints = s.constellation.hints.filter((hint) => hint.personId !== "child");

    const result = compile(s);
    expect(codes(s)).toEqual([["warning", "ended-before-owner", "relationships[14].until"]]);
    expect(result.timeline!.people.some((p) => p.id === "partner")).toBe(false);
    expect(result.issues[0]!.message).toBe(
      "Partner's time with Me ended before Me was born, so isn't shown.",
    );
  });

  test("died-before-owner takes precedence over an ended pre-birth relationship", () => {
    const s = syntheticFamily();
    s.people[15]!.died = { year: 1988 };
    s.relationships[14]!.since = { year: 1987 };
    s.relationships[14]!.until = { year: 1989 };
    // Partner is hidden here, so remove the child's enterFrom reference to it.
    s.constellation.hints = s.constellation.hints.filter((hint) => hint.personId !== "child");

    expect(codes(s)).toEqual([["warning", "died-before-owner", "people[15].died"]]);
    expect(compile(s).timeline!.people.some((p) => p.id === "partner")).toBe(false);
  });

  test("a parent who left before birth is omitted and the owner branches from the other parent", () => {
    const s = syntheticFamily();
    s.relationships[2]!.until = { year: 1989 };

    const result = compile(s);
    expect(codes(s)).toEqual([["warning", "ended-before-owner", "relationships[2].until"]]);
    expect(result.timeline!.people.some((p) => p.id === "mom")).toBe(false);
    expect(person(result.timeline!, "me").parents).toEqual(["dad"]);
    expect(person(result.timeline!, "me").presence).toEqual({ kind: "join", at: 0, from: "dad" });
  });

  test("a parent born after the owner → date-order", () => {
    const s = syntheticFamily();
    s.people[3]!.born = { year: 1991 };
    expect(codes(s)).toEqual([["error", "date-order", "people[3].born"]]);
  });

  test("a crossing before birth → date-order; past today → near-today error", () => {
    const s = syntheticFamily();
    s.relationships[6]!.since = { year: 1989 };
    s.relationships[9]!.since = { year: 2026, month: 6 };
    expect(codes(s)).toEqual([
      ["error", "date-order", "relationships[6].since"],
      ["error", "near-today", "relationships[9].since"],
    ]);
  });

  test("crossings last 0.8–1.6 years", () => {
    const s = syntheticFamily();
    s.relationships[15]!.until = { year: 2020 };
    const p = person(timelineOf(s), "coworker").presence as { from: number; to: number };
    near(p.to - p.from, 1.6);
  });

  test("events within 0.3 years of today → near-today warnings", () => {
    const s = syntheticFamily();
    s.relationships[12]!.since = { year: 2026, month: 8 }; // best joins
    s.relationships[13]!.until = { year: 2026, month: 9 }; // mentor leaves
    s.people[1]!.died = { year: 2026, month: 9 }; // grandpa becomes a star
    s.people[17]!.born = { year: 2026, month: 9 }; // child is born
    s.relationships[7]!.until = { year: 2026, month: 10 }; // neighbour leaves
    expect(codes(s).sort()).toEqual(
      [
        ["warning", "near-today", "people[1].died"],
        ["warning", "near-today", "relationships[12].since"],
        ["warning", "near-today", "relationships[13].until"],
        ["warning", "near-today", "people[17].born"],
        ["warning", "near-today", "relationships[7].until"],
      ].sort(),
    );
  });

  test("enterFrom a line that isn't there → enter-from-absent", () => {
    for (const target of ["college", "kg", "grandma"]) {
      const s = syntheticFamily();
      if (target === "grandma") s.constellation.hints.push({ personId: "grandma", show: "hidden" });
      s.constellation.hints[4]!.enterFrom = target;
      expect(codes(s)).toEqual([
        ["error", "enter-from-absent", "constellation.hints[4].enterFrom"],
      ]);
    }
  });

  test("equal-age joiners branching from each other → enter-from-absent", () => {
    const s = syntheticFamily();
    s.relationships[11]!.since = { year: 2008, month: 10 }; // college joins with best
    s.constellation.hints.push({ personId: "best", enterFrom: "college" });
    s.constellation.hints.push({ personId: "college", enterFrom: "best" });
    expect(codes(s)).toEqual([
      ["error", "enter-from-absent", "constellation.hints[6].enterFrom"],
      ["error", "enter-from-absent", "constellation.hints[5].enterFrom"],
    ]);
  });

  test("a child born from a loop of lines → enter-from-absent at the person", () => {
    const s = syntheticFamily();
    s.relationships[14]!.since = { year: 2019, month: 11 }; // partner joins when the child is born
    s.constellation.hints.push({ personId: "partner", enterFrom: "child" });
    expect(codes(s)).toEqual([
      ["error", "enter-from-absent", "constellation.hints[5].enterFrom"],
      ["error", "enter-from-absent", "constellation.hints[4].enterFrom"],
    ]);
  });

  test("durationS 20 with 10 nodes → too-short", () => {
    const s = syntheticFamily();
    s.durationS = 20;
    expect(codes(s)).toEqual([["error", "too-short", "durationS"]]);
  });

  test("a fast clock → fast-clock warning, and the timeline is still made", () => {
    const s = syntheticFamily();
    s.durationS = 40;
    expect(codes(s)).toEqual([["warning", "fast-clock", "durationS"]]);
    expect(compile(s).timeline).not.toBeNull();
  });
});

describe("presence and exit details", () => {
  test("a sibling without born is family", () => {
    const s = syntheticFamily();
    delete s.people[6]!.born;
    expect(person(timelineOf(s), "sister").presence).toEqual({ kind: "family" });
  });

  test("a friend from before the owner's birth is family", () => {
    const s = syntheticFamily();
    s.relationships[12]!.since = { year: 1989 };
    expect(person(timelineOf(s), "best").presence).toEqual({ kind: "family" });
  });

  test("the default line is the first shown parent who is still there", () => {
    const s = syntheticFamily();
    s.relationships[2]!.until = { year: 1992 }; // Mom leaves before the sister is born
    expect((person(timelineOf(s), "sister").presence as { from: string }).from).toBe("dad");
  });

  test("parents follow the order of people, not relationships, and leave out hidden people", () => {
    const s = syntheticFamily();
    s.relationships.reverse();
    expect(person(timelineOf(s), "me").parents).toEqual(["mom", "dad"]);
    expect(person(timelineOf(s), "child").parents).toEqual(["me", "partner"]);
    s.constellation.hints.push({ personId: "mom", show: "hidden" });
    expect(person(timelineOf(s), "me").parents).toEqual(["dad"]);
  });

  test("a sibling with no parent line has no from", () => {
    const s = syntheticFamily();
    s.relationships = s.relationships.filter((r) => r.b !== "sister" || r.kind !== "parent");
    const presence = person(timelineOf(s), "sister").presence;
    expect(presence.kind).toBe("join");
    expect(Object.hasOwn(presence, "from")).toBe(false);
  });

  test("a child without a hint branches from the first parent in story order", () => {
    const s = syntheticFamily();
    s.constellation.hints.pop();
    expect((person(timelineOf(s), "child").presence as { from: string }).from).toBe("me");
  });

  test("the owner's enterFrom hint", () => {
    const s = syntheticFamily();
    s.constellation.hints.push({ personId: "me", enterFrom: "dad", color: "#FFFFFF" });
    const me = person(timelineOf(s), "me");
    expect(me.presence).toEqual({ kind: "join", at: 0, from: "dad" });
    expect(me.color).toBe("#FFFFFF");
  });

  test("colour overrides: ownerColor option and hint colour", () => {
    const s = syntheticFamily();
    s.constellation.hints[4]!.color = "#123456";
    const t = timelineOf(s, { ...SYNTHETIC_OPTIONS, ownerColor: "#ABCDEF", palette: ["#000001"] });
    expect(person(t, "me").color).toBe("#ABCDEF");
    expect(person(t, "child").color).toBe("#123456");
    expect(person(t, "mom").color).toBe("#000001");
  });

  test("a hint colour still uses up its palette index; the owner never does", () => {
    const palette = ["#000001", "#000002", "#000003"] as const;
    const s = syntheticFamily();
    s.constellation.hints.push({ personId: "me", color: "#ABCDEF" });
    s.constellation.hints.push({ personId: "grandpa", color: "#123456" });
    const t = timelineOf(s, { ...SYNTHETIC_OPTIONS, palette });
    expect(t.people.slice(0, 6).map((p) => p.color)).toEqual([
      "#ABCDEF", // me: no index
      "#123456", // grandpa: index 0, unused
      "#000002", // grandma: index 1
      "#000003", // mom: index 2
      "#000001", // dad: index 3 wraps
      "#000002", // brother: index 4 wraps
    ]);
  });

  test("leaving before dying leaves; ending at death becomes a star", () => {
    const s = syntheticFamily();
    s.relationships[0]!.until = { year: 1998 };
    expect(person(timelineOf(s), "grandpa").exit.kind).toBe("leaves");
    s.relationships[0]!.until = { year: 2000, month: 6 };
    expect(person(timelineOf(s), "grandpa").exit.kind).toBe("star");
  });

  test("names are trimmed", () => {
    const s = syntheticFamily();
    s.people[3]!.name = "  Mom ";
    expect(person(timelineOf(s), "mom").name).toBe("Mom");
  });
});
