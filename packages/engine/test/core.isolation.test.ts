/* ADR-0009 rule 2: the core owns a deep-frozen copy of its cast. */
import { expect, test } from "vitest";
import { createCore, type Core } from "../src/index.js";
import { minimal } from "./fixtures/minimal.js";

type Draft = {
  seed: number;
  ending: { title: string };
  people: { star?: number[]; endPos?: number[]; cross?: number[]; moves?: number[][] }[];
};

function grid(core: Core): number[] {
  const out: number[] = [];
  const n = Math.round((core.duration + 4) / 0.05);
  for (let i = 0; i <= n; i++) {
    const t = -2 + i * 0.05;
    out.push(core.ageAt(t));
    for (const q of core.people) {
      out.push(core.headAge(q, t), ...core.drift(q, t), ...core.nodePos(q, t));
      out.push(core.xAt(q, core.ageAt(t)));
    }
  }
  return out;
}

test("mutating the caller's cast after createCore changes nothing in the core", () => {
  const cast = structuredClone(minimal) as unknown as Draft;
  const core = createCore(cast as never);
  const before = grid(core);

  cast.people[0]!.star![0] = 999; // elder
  cast.people[1]!.endPos![1] = 999; // parent
  cast.people[5]!.cross![0] = 0.5; // passer
  cast.people[2]!.moves![0]![1] = 999; // me
  cast.ending.title = "Changed";
  cast.seed = 123;
  (cast.people as unknown[]).push({ id: "extra", name: "Extra" });

  const after = grid(core);
  expect(after.length).toBe(before.length);
  expect(after.every((v, i) => Object.is(v, before[i]))).toBe(true);
  expect(core.cast.ending.title).toBe("Life is a journey");
  expect(core.cast.seed).toBe(3);
  expect(core.cast.people).toHaveLength(6);
  expect(core.byId.elder!.star).toEqual([400, 300]);
});

test("core.cast, its people and their arrays are frozen", () => {
  const core = createCore(structuredClone(minimal));
  expect(Object.isFrozen(core.cast)).toBe(true);
  expect(Object.isFrozen(core.cast.ending)).toBe(true);
  for (const p of core.cast.people) {
    expect(Object.isFrozen(p)).toBe(true);
    const loose = p as { star?: object; endPos?: object; cross?: object; moves?: object[] };
    for (const arr of [loose.star, loose.endPos, loose.cross, loose.moves, ...(loose.moves ?? [])])
      if (arr) expect(Object.isFrozen(arr)).toBe(true);
  }
  for (const q of core.people) {
    for (const arr of [q.star, q.endPos, q.cross]) if (arr) expect(Object.isFrozen(arr)).toBe(true);
  }
});
