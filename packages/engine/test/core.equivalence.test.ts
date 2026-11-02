/* Port vs frozen v0: every number compared with Object.is. */
import { describe, expect, test } from "vitest";
import { createCore, type Core, type ResolvedPerson } from "../src/index.js";
import { referenceCasts, v0Src } from "./helpers/casts.js";
import { loadV0, type V0Core, type V0Person } from "./helpers/load-script.js";

class Tally {
  count = 0;
  readonly mismatches: string[] = [];
  num(a: unknown, b: unknown, what: string) {
    this.count++;
    if (!Object.is(a, b) && this.mismatches.length < 20)
      this.mismatches.push(`${what}: port=${String(a)} v0=${String(b)}`);
  }
  vec(a: readonly number[], b: readonly number[], what: string) {
    this.num(a.length, b.length, `${what}.length`);
    for (let i = 0; i < Math.max(a.length, b.length); i++) this.num(a[i], b[i], `${what}[${i}]`);
  }
}

function compare(port: Core, v0: V0Core, tally: Tally) {
  const scalars = [
    "W",
    "H",
    "NOW_Y",
    "PXY",
    "VIEW_PAST",
    "END",
    "CLOCK",
    "PRE",
    "mode",
    "tEnd",
    "tConst",
    "tText",
    "tFade",
    "duration",
    "nSeg",
  ] as const;
  for (const k of scalars) tally.num(port[k], v0[k], k);
  for (const k of Object.keys(v0.consts))
    tally.num(port.consts[k as keyof Core["consts"]], v0.consts[k], `consts.${k}`);
  tally.num(Object.keys(port.consts).length, Object.keys(v0.consts).length, "consts.keys");
  tally.num(port.order.join("|"), v0.order.join("|"), "order");
  tally.vec(port.AGE_TABLE, v0.AGE_TABLE, "AGE_TABLE");

  const pe = port.events(),
    ve = v0.events();
  tally.num(pe.length, ve.length, "events.length");
  ve.forEach((e, i) => {
    tally.num(pe[i]?.t, e.t, `events[${i}].t`);
    tally.num(pe[i]?.what, e.what, `events[${i}].what`);
  });

  tally.num(port.people.length, v0.people.length, "people.length");
  const pairs: [ResolvedPerson, V0Person][] = port.people.map((q, i) => [q, v0.people[i]!]);
  for (const [q, r] of pairs) {
    const at = `people[${q.index}]`;
    tally.num(q.index, r.index, `${at}.index`);
    tally.num(q.id, r.id, `${at}.id`);
    tally.num(q.kind, r.kind, `${at}.kind`);
    tally.num(q.phase, r.phase, `${at}.phase`);
    tally.num(q.moves.length, r.moves.length, `${at}.moves.length`);
    q.moves.forEach((m, j) => {
      tally.num(m.at, r.moves[j]!.at, `${at}.moves[${j}].at`);
      tally.num(m.to, r.moves[j]!.to, `${at}.moves[${j}].to`);
      tally.num(m.dur, r.moves[j]!.dur, `${at}.moves[${j}].dur`);
    });
    tally.num(q.sA, r.sA, `${at}.sA`);
    tally.num(q.eA, r.eA, `${at}.eA`);
    tally.num(q.alive, r.alive, `${at}.alive`);
    tally.num(q.selfStar, Boolean(r.selfStar), `${at}.selfStar`);
    tally.num(q.dies, r.dies, `${at}.dies`);
    if (q.dies != null && !q.selfStar) tally.num(q.deathX, v0.xAt(r, r.dies!), `${at}.deathX`);
    else tally.num(q.deathX, undefined, `${at}.deathX`);
  }

  // ageAt over t in [-2, duration + 2], step 0.01 (computed from an integer index).
  const tSteps = Math.round((port.duration + 4) / 0.01);
  for (let i = 0; i <= tSteps; i++) {
    const t = -2 + i * 0.01;
    tally.num(port.ageAt(t), v0.ageAt(t), `ageAt(${t})`);
  }
  // tAt, density and xAt over a in [-1, END + 2], step 0.005.
  const aSteps = Math.round((port.END + 3) / 0.005);
  for (let i = 0; i <= aSteps; i++) {
    const a = -1 + i * 0.005;
    tally.num(port.tAt(a), v0.tAt(a), `tAt(${a})`);
    tally.num(port.density(a), v0.density(a), `density(${a})`);
    for (const [q, r] of pairs) tally.num(port.xAt(q, a), v0.xAt(r, a), `xAt(${q.id}, ${a})`);
  }
  // headAge, drift, nodePos per person, t step 0.05.
  const hSteps = Math.round((port.duration + 4) / 0.05);
  for (let i = 0; i <= hSteps; i++) {
    const t = -2 + i * 0.05;
    for (const [q, r] of pairs) {
      tally.num(port.headAge(q, t), v0.headAge(r, t), `headAge(${q.id}, ${t})`);
      tally.vec(port.drift(q, t), v0.drift(r, t), `drift(${q.id}, ${t})`);
      tally.vec(port.nodePos(q, t), v0.nodePos(r, t), `nodePos(${q.id}, ${t})`);
    }
  }
}

describe("core equivalence (port vs v0)", () => {
  for (const { name, cast } of referenceCasts()) {
    test(name, () => {
      const v0 = loadV0(v0Src).LifeCore.create(structuredClone(cast));
      const port = createCore(cast);
      const tally = new Tally();
      compare(port, v0, tally);
      console.log(
        `[core.equivalence] ${name}: ${tally.count} Object.is assertions, ${tally.mismatches.length} mismatches`,
      );
      expect(tally.mismatches).toEqual([]);
      expect(tally.count).toBeGreaterThan(100_000);
    });
  }
});
