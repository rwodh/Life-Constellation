/* Random synthetic stories for the stress test (Handoff 2.3): fictional people with generic names only. */
import { mulberry32 } from "../../../engine/src/math.js";
import {
  compileTimeline,
  type PartialDate,
  type Person,
  type PersonHint,
  type Relationship,
  type Story,
} from "@lc/model";
import { TEST_PALETTE } from "../../../model/test/fixtures/synthetic-family.js";

export const RANDOM_AS_OF = { year: 2026, month: 11 } as const;
export const RANDOM_OPTIONS = { asOf: RANDOM_AS_OF, palette: TEST_PALETTE } as const;

/** A valid Story (compiles with no errors) from `seed`: 8–30 people, owner aged 10–70, ≤ 20 % crossers. */
export function randomStory(seed: number): Story {
  const r = mulberry32(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const story = draw(r);
    const { issues } = compileTimeline(story, RANDOM_OPTIONS);
    if (!issues.some((i) => i.severity === "error")) return story;
  }
  throw new Error(`no valid story for seed ${seed}`);
}

function draw(r: () => number): Story {
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const ownerAge = int(10, 70);
  const bornYear = 2026 - ownerAge;
  const born = { year: bornYear, month: int(1, 12) };
  const END = ownerAge - (born.month - 11) / 12; // approximately; compile checks the rest
  const at = (age: number): PartialDate => {
    const y = bornYear + (born.month - 0.5) / 12 + age;
    const year = Math.floor(y);
    return { year, month: Math.min(12, Math.max(1, Math.floor((y - year) * 12) + 1)) };
  };
  const total = int(8, 30);
  const people: Person[] = [{ id: "me", name: "Me", born }];
  const relationships: Relationship[] = [];
  const hints: PersonHint[] = [];
  const counts = new Map<string, number>();
  const add = (
    base: string,
    person: Omit<Person, "id" | "name">,
    rel: Omit<Relationship, "id" | "a" | "b">,
  ) => {
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);
    const id = `${base.toLowerCase().replace(/ /g, "")}${n}`;
    people.push({ id, name: `${base} ${n}`, ...person });
    const directed = rel.kind === "parent" || rel.kind === "grandparent";
    relationships.push({ id: `r-${id}`, a: directed ? id : "me", b: directed ? "me" : id, ...rel });
    return id;
  };

  const parents = [add("Parent", {}, { kind: "parent" })];
  if (r() < 0.8) parents.push(add("Parent", {}, { kind: "parent" }));
  for (let i = int(0, 4); i > 0 && people.length < total; i--) {
    const died = r() < 0.5 && END > 3 ? { died: at(1 + r() * (END - 2.5)) } : {};
    add("Grandparent", died, { kind: "grandparent" });
  }
  for (let i = int(0, 2); i > 0 && people.length < total; i--) {
    const id = add("Sibling", { born: at(-6 + r() * Math.min(14, END - 2)) }, { kind: "sibling" });
    for (const p of parents)
      relationships.push({ id: `r-${p}-${id}`, a: p, b: id, kind: "parent" });
  }
  let partner: string | undefined;
  if (END > 22 && r() < 0.7 && people.length < total) {
    partner = add("Partner", {}, { kind: "partner", since: at(18 + r() * (END - 21)) });
    for (let i = int(0, 2); i > 0 && people.length < total; i--) {
      const since = partner ? 20 : 0;
      const id = add(
        "Child",
        { born: at(since + r() * Math.max(0.5, END - since - 2)) },
        { kind: "parent" },
      );
      relationships[relationships.length - 1] = { id: `r-${id}`, a: "me", b: id, kind: "parent" };
      relationships.push({ id: `r-${partner}-${id}`, a: partner, b: id, kind: "parent" });
    }
  }
  const crossBudget = Math.floor(total * 0.2);
  let crossers = 0;
  while (people.length < total) {
    const KINDS = ["friend", "friend", "friend", "coworker", "first-love", "other"] as const;
    const kind = KINDS[int(0, KINDS.length - 1)]!;
    const start = 1 + r() * (END - 3);
    if (crossers < crossBudget && r() < 0.3) {
      const id = add("Friend", {}, { kind, since: at(start), until: at(start + 0.5 + r()) });
      hints.push({ personId: id, show: "cross" });
      crossers++;
      continue;
    }
    const leaves = r() < 0.5 && END - start > 3;
    add(
      kind === "coworker" ? "Coworker" : "Friend",
      {},
      leaves
        ? {
            kind,
            since: at(start),
            until: at(start + 1.5 + r() * (END - start - 2.5)),
            untilKind: "left",
          }
        : { kind, since: at(start) },
    );
  }
  return {
    schemaVersion: 1,
    ownerId: "me",
    people,
    relationships,
    endMode: "today",
    durationS: 130,
    palette: "test",
    title: "Life is a journey",
    lines: ["Some walk with you for a while.", "Others stay in your sky forever."],
    constellation: { hints },
  };
}
